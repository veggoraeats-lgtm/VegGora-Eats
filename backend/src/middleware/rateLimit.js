const { rateLimit } = require('express-rate-limit');
const env = require('../config/env');

const make = (windowMs, limit, message) =>
  rateLimit({
    windowMs, limit, standardHeaders: true, legacyHeaders: false,
    skip: () => env.isTest,
    message: { success: false, message, code: 'RATE_LIMITED' },
  });

module.exports = {
  apiLimiter: make(15 * 60 * 1000, 600, 'Too many requests, please try again later'),
  authLimiter: make(15 * 60 * 1000, 30, 'Too many attempts, please try again later'),
  otpLimiter: make(10 * 60 * 1000, 8, 'Too many OTP requests, please try again later'),
};
