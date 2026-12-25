const crypto = require('crypto');
const { getRazorpay } = require('../config/razorpay');
const env = require('../config/env');

/** Thin wrapper over Razorpay so the rest of the app (and tests) can swap it out. */
const gateway = {
  async createOrder({ amount, receipt, notes }) {
    return getRazorpay().orders.create({ amount: Math.round(amount * 100), currency: 'INR', receipt: receipt.slice(0, 40), notes });
  },

  verifyPaymentSignature(orderId, paymentId, signature) {
    if (!env.RAZORPAY_KEY_SECRET || !signature) return false;
    const expected = crypto.createHmac('sha256', env.RAZORPAY_KEY_SECRET).update(`${orderId}|${paymentId}`).digest('hex');
    return safeEqual(expected, signature);
  },

  verifyWebhookSignature(rawBody, signature) {
    if (!env.RAZORPAY_WEBHOOK_SECRET || !signature) return false;
    const expected = crypto.createHmac('sha256', env.RAZORPAY_WEBHOOK_SECRET).update(rawBody).digest('hex');
    return safeEqual(expected, signature);
  },

  async refund(paymentId, amount, notes = {}) {
    return getRazorpay().payments.refund(paymentId, { amount: Math.round(amount * 100), speed: 'normal', notes });
  },
};

function safeEqual(a, b) {
  const x = Buffer.from(String(a));
  const y = Buffer.from(String(b));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}

module.exports = gateway;
