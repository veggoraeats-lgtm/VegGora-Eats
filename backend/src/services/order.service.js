const crypto = require('crypto');
const Order = require('../models/Order');
const Payment = require('../models/Payment');
const Address = require('../models/Address');
const Vendor = require('../models/Vendor');
const env = require('../config/env');
const ApiError = require('../utils/ApiError');
const { generateOrderNumber, round2 } = require('../utils/helpers');
const {
  ORDER_STATUS, ORDER_TRANSITIONS, CUSTOMER_CANCELLABLE, SELLER_CANCELLABLE,
  PAYMENT_MODE, PAYMENT_STATUS, STOCK_REASON,
} = require('../constants');
const pricing = require('./pricing.service');
const inventory = require('./inventory.service');
const couponService = require('./coupon.service');
const gateway = require('./gateway.service');
const refundService = require('./refund.service');
const { notify } = require('./notification.service');
const { sendMail, templates } = require('./mail.service');

const lineOf = (order, item) => ({
  product: item.product, variant: item.variant, quantity: item.quantity, name: item.name, order: order._id, trackStock: item.trackStock,
});

async function notifyVendorOfOrder(order, title) {
  const vendor = await Vendor.findById(order.vendor).select('user');
  if (vendor) {
    await notify(vendor.user, {
      title, message: `Order ${order.orderNumber} • ₹${order.totalAmount}`, type: 'order',
      link: `/vendor/orders/${order._id}`, meta: { orderId: order._id },
    });
  }
}

const emailOf = (order) => order.shippingAddress?.email;

/* ------------------------------------------------------------------ */
/* PLACE ORDER                                                         */
/* ------------------------------------------------------------------ */

/**
 * Creates one order per vendor for a single checkout, reserves stock atomically
 * and (for online payments) creates the Razorpay order.
 */
async function placeOrder({ user, items, addressId, couponCode, paymentMode, notes }) {
  const address = await Address.findOne({ _id: addressId, user: user._id });
  if (!address) throw ApiError.notFound('Delivery address not found', 'ADDRESS_NOT_FOUND');
  if (paymentMode === PAYMENT_MODE.ONLINE && !env.razorpayEnabled) {
    throw new ApiError(503, 'Online payment is currently unavailable, please choose Cash on Delivery', 'PAYMENTS_DISABLED');
  }

  const checkout = await pricing.buildCheckout({ userId: user._id, items, couponCode, pincode: address.pincode });
  if (paymentMode === PAYMENT_MODE.COD && env.COD_MAX_AMOUNT > 0 && checkout.total > env.COD_MAX_AMOUNT) {
    throw ApiError.badRequest(`Cash on Delivery is available only up to ₹${env.COD_MAX_AMOUNT}`, 'COD_LIMIT');
  }

  const checkoutId = `CHK-${crypto.randomUUID()}`;
  const shippingAddress = {
    name: address.name, mobile: address.mobile, email: address.email || user.email, addressLine: address.addressLine,
    landmark: address.landmark, city: address.city, district: address.district, state: address.state,
    country: address.country, pincode: address.pincode,
  };
  const expectedDelivery = new Date(Date.now() + 5 * 24 * 60 * 60 * 1000);
  const isOnline = paymentMode === PAYMENT_MODE.ONLINE;

  const orders = checkout.groups.map((g) => {
    const order = new Order({
      orderNumber: generateOrderNumber(),
      checkoutId,
      customer: user._id,
      vendor: g.vendor._id,
      items: g.lines.map(({ vendor, ...line }) => line),
      shippingAddress,
      subtotal: g.subtotal,
      discount: g.discount,
      shippingFee: g.shippingFee,
      totalAmount: g.total,
      couponCode: checkout.couponCode,
      paymentMode,
      paymentStatus: PAYMENT_STATUS.PENDING,
      orderStatus: ORDER_STATUS.PENDING,
      expectedDelivery,
      notes: notes || '',
    });
    order.addTimeline(ORDER_STATUS.PENDING, isOnline ? 'Order placed, waiting for payment' : 'Order placed successfully', 'customer');
    order.recalculate();
    return order;
  });

  const lines = orders.flatMap((o) => o.items.map((i) => lineOf(o, i)));
  await inventory.reserveStock(lines); // throws (and rolls back) if anything is short

  let payment = null;
  let gatewayOrder = null;
  try {
    await Promise.all(orders.map((o) => o.save()));
    if (checkout.coupon) await couponService.redeem(checkout.coupon, user._id, checkoutId, checkout.discount);

    if (isOnline) {
      gatewayOrder = await gateway.createOrder({ amount: checkout.total, receipt: checkoutId, notes: { checkoutId } });
      payment = await Payment.create({
        checkoutId, customer: user._id, orders: orders.map((o) => o._id), amount: checkout.total,
        razorpayOrderId: gatewayOrder.id,
        expiresAt: new Date(Date.now() + env.PAYMENT_EXPIRY_MINUTES * 60 * 1000),
      });
      await Order.updateMany({ checkoutId }, { $set: { payment: payment._id } });
      orders.forEach((o) => { o.payment = payment._id; });
    }
  } catch (err) {
    // compensate: nothing must stay reserved if the checkout failed
    await couponService.release(checkoutId).catch(() => {});
    await Order.deleteMany({ checkoutId }).catch(() => {});
    await Payment.deleteOne({ checkoutId }).catch(() => {});
    await inventory.restoreStock(lines, STOCK_REASON.CANCEL_RESTOCK).catch(() => {});
    throw err;
  }

  if (!isOnline) {
    orders.forEach((o) => notifyVendorOfOrder(o, 'New order received'));
    orders.forEach((o) => sendMail(emailOf(o), `Order ${o.orderNumber} placed`, templates.orderPlaced(o)));
  }

  return {
    checkoutId,
    totalAmount: checkout.total,
    orders,
    payment: isOnline ? gatewayPayload(payment) : null,
  };
}

function gatewayPayload(payment) {
  return {
    razorpayOrderId: payment.razorpayOrderId,
    amount: Math.round(payment.amount * 100), // paise, as Razorpay checkout expects
    currency: payment.currency,
    key: env.RAZORPAY_KEY_ID,
    expiresAt: payment.expiresAt,
  };
}

/* ------------------------------------------------------------------ */
/* CANCEL (whole order or selected items)                              */
/* ------------------------------------------------------------------ */

/**
 * Cancels all (or some) items of an order, returns stock to inventory and
 * refunds the value of the cancelled items when the order was paid online.
 */
async function cancelOrder(order, { itemIds = [], reason = '', by = 'customer', userId } = {}) {
  const allowed = by === 'customer' ? CUSTOMER_CANCELLABLE : by === 'system' ? [ORDER_STATUS.PENDING] : SELLER_CANCELLABLE;
  if (!allowed.includes(order.orderStatus)) {
    throw ApiError.badRequest(`An order that is "${order.orderStatus.replace(/_/g, ' ')}" can no longer be cancelled`, 'CANNOT_CANCEL');
  }

  const active = order.items.filter((i) => i.status === 'active');
  let targets = active;
  if (itemIds.length) {
    targets = itemIds.map((id) => {
      const item = order.items.id(id);
      if (!item) throw ApiError.badRequest(`Item ${id} is not part of this order`, 'INVALID_ITEM');
      if (item.status !== 'active') throw ApiError.badRequest(`Item "${item.name}" is already cancelled`, 'ALREADY_CANCELLED');
      return item;
    });
    targets = [...new Set(targets)];
  }
  if (!targets.length) throw ApiError.badRequest('There is nothing left to cancel', 'NOTHING_TO_CANCEL');

  const cancelsEverything = targets.length === active.length;
  let amount = 0;
  const now = new Date();
  targets.forEach((item) => {
    item.status = 'cancelled';
    item.cancelledAt = now;
    item.cancelReason = reason;
    item.refundAmount = round2(item.lineTotal - item.discountShare);
    amount += item.refundAmount;
  });
  if (cancelsEverything) amount += order.shippingFee;
  amount = round2(amount);

  order.cancelledAmount = round2(order.cancelledAmount + amount);
  if (cancelsEverything) {
    order.orderStatus = ORDER_STATUS.CANCELLED;
    order.cancelledAt = now;
    order.cancelledBy = by;
    order.cancelReason = reason;
    order.addTimeline(ORDER_STATUS.CANCELLED, `Order cancelled${reason ? `: ${reason}` : ''}`, by);
  } else {
    order.addTimeline(order.orderStatus, `${targets.length} item(s) cancelled: ${targets.map((t) => t.name).join(', ')}`, by);
  }
  order.recalculate();
  await order.save();

  await inventory.restoreStock(
    targets.map((i) => lineOf(order, i)),
    by === 'system' ? STOCK_REASON.EXPIRED_RESTOCK : STOCK_REASON.CANCEL_RESTOCK,
    { userId },
  );

  const refund = await refundService.refundOrderAmount(order, amount, {
    reason: reason || 'Order cancelled', itemIds: targets.map((t) => t._id), initiatedBy: by,
  });

  if (by === 'customer') {
    notifyVendorOfOrder(order, cancelsEverything ? 'Order cancelled by customer' : 'Items cancelled by customer');
  } else if (by !== 'system') {
    notify(order.customer, {
      title: 'Order cancelled', message: `Order ${order.orderNumber}${reason ? `: ${reason}` : ''}`, type: 'order', link: `/orders/${order._id}`,
    });
  }
  if (by !== 'system') {
    sendMail(emailOf(order), `Order ${order.orderNumber} cancelled`, templates.orderStatus(order, cancelsEverything ? 'Your order has been cancelled.' : 'Some items of your order were cancelled.'));
  }

  return { order, cancelledAmount: amount, refund };
}

/* ------------------------------------------------------------------ */
/* STATUS UPDATES (vendor / admin)                                     */
/* ------------------------------------------------------------------ */

const STATUS_MESSAGES = {
  processing: 'Your order is being processed.',
  packed: 'Your order has been packed.',
  shipped: 'Your order has been shipped.',
  out_for_delivery: 'Your order is out for delivery.',
  delivered: 'Your order has been delivered.',
  rto_initiated: 'Delivery could not be completed. The order is being returned to the seller.',
  rto_in_transit: 'Your order is on its way back to the seller.',
  rto_delivered: 'Your order has been returned to the seller.',
};

async function updateStatus(order, status, { by = 'vendor', note, tracking, expectedDelivery, rtoReason } = {}) {
  if (status === ORDER_STATUS.CANCELLED) {
    throw ApiError.badRequest('Use the cancel endpoint to cancel an order', 'USE_CANCEL');
  }
  if (!ORDER_TRANSITIONS[order.orderStatus]?.includes(status)) {
    throw ApiError.badRequest(
      `Cannot move an order from "${order.orderStatus}" to "${status}"`, 'INVALID_TRANSITION',
    );
  }
  const paidish = [PAYMENT_STATUS.PAID, PAYMENT_STATUS.PARTIALLY_REFUNDED].includes(order.paymentStatus);
  if (order.paymentMode === PAYMENT_MODE.ONLINE && !paidish) {
    throw ApiError.badRequest('Payment for this order has not been received yet', 'PAYMENT_PENDING');
  }

  order.orderStatus = status;
  if (tracking) order.tracking = { ...(order.tracking?.toObject?.() || {}), ...tracking };
  if (expectedDelivery) order.expectedDelivery = expectedDelivery;
  if (rtoReason) order.rtoReason = rtoReason;

  let refundPromise = null;
  if (status === ORDER_STATUS.DELIVERED) {
    order.deliveredAt = new Date();
    if (order.paymentMode === PAYMENT_MODE.COD) { // cash collected by courier
      order.paymentStatus = PAYMENT_STATUS.PAID;
      order.paidAt = order.deliveredAt;
    }
  }

  if (status === ORDER_STATUS.RTO_DELIVERED) {
    if (!order.rtoStockRestored) {
      const activeItems = order.items.filter((i) => i.status === 'active');
      await inventory.restoreStock(activeItems.map((i) => lineOf(order, i)), STOCK_REASON.RTO_RESTOCK);
      order.rtoStockRestored = true;
    }
    order.cancelledAmount = order.totalAmount; // everything goes back to the customer
    order.commissionTotal = 0;
    order.vendorEarning = 0;
  }

  order.addTimeline(status, note || STATUS_MESSAGES[status] || '', by);
  await order.save();

  if (status === ORDER_STATUS.RTO_DELIVERED) {
    refundPromise = refundService.refundOrderAmount(order, refundService.pendingRefundAmount(order), {
      reason: 'Order returned to seller (RTO)', initiatedBy: by,
    });
  }
  const refund = refundPromise ? await refundPromise : null;

  notify(order.customer, {
    title: `Order ${status.replace(/_/g, ' ')}`, message: `Order ${order.orderNumber}`, type: 'order',
    link: `/orders/${order._id}`, meta: { orderId: order._id, status },
  });
  if ([ORDER_STATUS.SHIPPED, ORDER_STATUS.DELIVERED, ORDER_STATUS.OUT_FOR_DELIVERY].includes(status)) {
    sendMail(emailOf(order), `Order ${order.orderNumber}: ${status.replace(/_/g, ' ')}`, templates.orderStatus(order, STATUS_MESSAGES[status]));
  }

  return { order, refund };
}

/* ------------------------------------------------------------------ */
/* Unpaid online checkouts                                              */
/* ------------------------------------------------------------------ */

/** Cancels every still-unpaid order of an expired checkout and gives the coupon back. */
async function cancelUnpaidCheckout(checkoutId, reason = 'Payment was not completed in time') {
  const orders = await Order.find({
    checkoutId, orderStatus: ORDER_STATUS.PENDING, paymentStatus: PAYMENT_STATUS.PENDING,
  });
  for (const order of orders) {
    // eslint-disable-next-line no-await-in-loop
    await cancelOrder(order, { reason, by: 'system' });
  }
  await couponService.release(checkoutId);
  return orders.length;
}

module.exports = { placeOrder, cancelOrder, updateStatus, cancelUnpaidCheckout, gatewayPayload };
