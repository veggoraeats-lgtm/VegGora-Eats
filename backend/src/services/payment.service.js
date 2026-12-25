const Payment = require('../models/Payment');
const Order = require('../models/Order');
const Refund = require('../models/Refund');
const Vendor = require('../models/Vendor');
const ApiError = require('../utils/ApiError');
const logger = require('../utils/logger');
const { PAYMENT_STATUS, ORDER_STATUS } = require('../constants');
const gateway = require('./gateway.service');
const refundService = require('./refund.service');
const orderService = require('./order.service');
const { notify } = require('./notification.service');
const { sendMail, templates } = require('./mail.service');

/**
 * Marks a payment as captured and updates every order of the checkout.
 * Idempotent: the browser callback and the webhook can both call it safely.
 */
async function confirmPayment({ razorpayOrderId, razorpayPaymentId, signature, method }) {
  const payment = await Payment.findOneAndUpdate(
    { razorpayOrderId, status: { $ne: 'paid' } },
    {
      $set: { status: 'paid', razorpayPaymentId, razorpaySignature: signature, method, paidAt: new Date() },
      $unset: { failureReason: 1 },
    },
    { new: true },
  );

  if (!payment) {
    const existing = await Payment.findOne({ razorpayOrderId });
    if (!existing) throw ApiError.notFound('Payment not found', 'PAYMENT_NOT_FOUND');
    return { payment: existing, orders: await Order.find({ checkoutId: existing.checkoutId }), alreadyProcessed: true };
  }

  const orders = await Order.find({ checkoutId: payment.checkoutId });
  for (const order of orders) {
    order.paymentStatus = PAYMENT_STATUS.PAID;
    order.paidAt = payment.paidAt;
    order.addTimeline(order.orderStatus, 'Payment received', 'system');
    // eslint-disable-next-line no-await-in-loop
    await order.save();

    // The order was cancelled (e.g. payment window expired) before the money arrived: give it back.
    const due = refundService.pendingRefundAmount(order);
    if (due > 0) {
      // eslint-disable-next-line no-await-in-loop
      await refundService.refundOrderAmount(order, due, { reason: 'Order was cancelled before payment was received', initiatedBy: 'system' });
    }

    if (order.orderStatus !== ORDER_STATUS.CANCELLED) {
      // eslint-disable-next-line no-await-in-loop
      const vendor = await Vendor.findById(order.vendor).select('user');
      if (vendor) {
        notify(vendor.user, {
          title: 'New order received', message: `Order ${order.orderNumber} • ₹${order.totalAmount}`, type: 'order',
          link: `/vendor/orders/${order._id}`, meta: { orderId: order._id },
        });
      }
      sendMail(order.shippingAddress?.email, `Order ${order.orderNumber} confirmed`, templates.orderPlaced(order));
    }
  }
  notify(payment.customer, { title: 'Payment successful', message: `₹${payment.amount} received`, type: 'payment', link: '/orders' });
  return { payment, orders, alreadyProcessed: false };
}

/** Browser callback: verifies Razorpay's signature, then confirms. */
async function verifyAndConfirm({ userId, razorpayOrderId, razorpayPaymentId, razorpaySignature }) {
  const payment = await Payment.findOne({ razorpayOrderId });
  if (!payment || String(payment.customer) !== String(userId)) throw ApiError.notFound('Payment not found', 'PAYMENT_NOT_FOUND');
  if (!gateway.verifyPaymentSignature(razorpayOrderId, razorpayPaymentId, razorpaySignature)) {
    throw ApiError.badRequest('Payment signature verification failed', 'INVALID_SIGNATURE');
  }
  return confirmPayment({ razorpayOrderId, razorpayPaymentId, signature: razorpaySignature });
}

async function markFailed(razorpayOrderId, reason = 'Payment failed') {
  await Payment.updateOne({ razorpayOrderId, status: { $in: ['created', 'failed'] } }, { $set: { status: 'failed', failureReason: reason } });
}

/** Razorpay webhook events (signature must already be verified by the caller). */
async function handleWebhook(event) {
  const type = event.event;
  const p = event.payload?.payment?.entity;
  const r = event.payload?.refund?.entity;

  switch (type) {
    case 'payment.captured':
    case 'order.paid': {
      const pay = p || event.payload?.order?.entity;
      if (p) await confirmPayment({ razorpayOrderId: p.order_id, razorpayPaymentId: p.id, method: p.method });
      else logger.warn('order.paid without payment entity', pay?.id);
      break;
    }
    case 'payment.failed':
      if (p) await markFailed(p.order_id, p.error_description || 'Payment failed');
      break;
    case 'refund.processed':
      if (r) await Refund.updateOne({ razorpayRefundId: r.id }, { $set: { status: 'processed', processedAt: new Date() } });
      break;
    case 'refund.failed':
      if (r) await Refund.updateOne({ razorpayRefundId: r.id }, { $set: { status: 'failed', failureReason: 'Refund failed at gateway' } });
      break;
    default:
      break; // ignore other events
  }
}

/** Scheduled job: releases stock held by checkouts that were never paid. */
async function expireUnpaidCheckouts(limit = 50) {
  const stale = await Payment.find({ status: { $in: ['created', 'failed'] }, expiresAt: { $lt: new Date() } }).limit(limit);
  let cancelled = 0;
  for (const payment of stale) {
    payment.status = 'expired';
    // eslint-disable-next-line no-await-in-loop
    await payment.save();
    try {
      // eslint-disable-next-line no-await-in-loop
      cancelled += await orderService.cancelUnpaidCheckout(payment.checkoutId);
    } catch (err) {
      logger.error(`failed to expire checkout ${payment.checkoutId}:`, err.message);
    }
  }
  return { checked: stale.length, cancelled };
}

module.exports = { confirmPayment, verifyAndConfirm, markFailed, handleWebhook, expireUnpaidCheckouts };
