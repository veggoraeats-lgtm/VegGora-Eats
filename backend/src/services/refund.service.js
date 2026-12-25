const Refund = require('../models/Refund');
const Payment = require('../models/Payment');
const Vendor = require('../models/Vendor');
const gateway = require('./gateway.service');
const { round2 } = require('../utils/helpers');
const logger = require('../utils/logger');
const { PAYMENT_MODE, PAYMENT_STATUS } = require('../constants');
const { notify, notifyAdmins } = require('./notification.service');
const { sendMail, templates } = require('./mail.service');

const REFUNDABLE = [PAYMENT_STATUS.PAID, PAYMENT_STATUS.PARTIALLY_REFUNDED];

/** Amount that was cancelled but not yet refunded to the customer. */
const pendingRefundAmount = (order) => round2(Math.max(order.cancelledAmount - order.refundedAmount, 0));

async function execute(refund, order) {
  const payment = await Payment.findById(order.payment);
  try {
    if (!payment?.razorpayPaymentId) throw new Error('No captured payment found for this order');
    const res = await gateway.refund(payment.razorpayPaymentId, refund.amount, {
      orderNumber: order.orderNumber, reason: refund.reason?.slice(0, 200),
    });
    refund.razorpayRefundId = res.id;
    refund.status = res.status === 'processed' ? 'processed' : 'pending';
    if (refund.status === 'processed') refund.processedAt = new Date();
    refund.failureReason = undefined;

    order.refundedAmount = round2(order.refundedAmount + refund.amount);
    order.paymentStatus = order.refundedAmount >= order.totalAmount - 0.001 ? PAYMENT_STATUS.REFUNDED : PAYMENT_STATUS.PARTIALLY_REFUNDED;
    await order.save();
    await refund.save();

    notify(order.customer, {
      title: 'Refund initiated', message: `₹${refund.amount} for order ${order.orderNumber}`, type: 'refund', link: `/orders/${order._id}`,
    });
    if (order.shippingAddress?.email) sendMail(order.shippingAddress.email, 'Refund initiated', templates.refund(order, refund.amount));
  } catch (err) {
    refund.status = 'failed';
    refund.failureReason = err?.error?.description || err.message;
    await refund.save();
    logger.error(`refund failed for ${order.orderNumber}:`, refund.failureReason);
    notifyAdmins({
      title: 'Refund failed', message: `Order ${order.orderNumber}: ${refund.failureReason}`, type: 'refund', link: '/admin/refunds', meta: { refundId: refund._id },
    });
  }
  return refund;
}

/**
 * Refunds `amount` of an online-paid order back through the gateway.
 * Returns null when nothing needs to be (or can be) refunded, e.g. COD or unpaid orders.
 */
async function refundOrderAmount(order, amount, { reason = '', itemIds = [], initiatedBy = 'system' } = {}) {
  if (order.paymentMode !== PAYMENT_MODE.ONLINE || !REFUNDABLE.includes(order.paymentStatus)) return null;
  const remaining = round2(order.totalAmount - order.refundedAmount);
  const value = round2(Math.min(amount, remaining));
  if (value <= 0) return null;

  const vendor = await Vendor.findById(order.vendor).select('_id');
  const refund = await Refund.create({
    order: order._id, payment: order.payment, customer: order.customer, vendor: vendor?._id || order.vendor,
    amount: value, items: itemIds, reason, initiatedBy, status: 'pending',
  });
  return execute(refund, order);
}

/** Retries a failed refund (admin action). */
async function retry(refund, order) {
  refund.status = 'pending';
  return execute(refund, order);
}

module.exports = { refundOrderAmount, retry, pendingRefundAmount };
