const Razorpay = require('razorpay');
const env = require('./env');

let instance;

function getRazorpay() {
  if (!env.razorpayEnabled) {
    const ApiError = require('../utils/ApiError');
    throw new ApiError(503, 'Online payments are not configured', 'PAYMENTS_DISABLED');
  }
  if (!instance) {
    instance = new Razorpay({ key_id: env.RAZORPAY_KEY_ID, key_secret: env.RAZORPAY_KEY_SECRET });
  }
  return instance;
}

module.exports = { getRazorpay };
