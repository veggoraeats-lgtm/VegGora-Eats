const crypto = require('crypto');
const Otp = require('../models/Otp');
const env = require('../config/env');
const ApiError = require('../utils/ApiError');
const logger = require('../utils/logger');
const { sendMail, templates } = require('./mail.service');

const OTP_TTL_MS = 5 * 60 * 1000;
const RESEND_COOLDOWN_MS = 60 * 1000;
const MAX_ATTEMPTS = 5;

const hash = (email, code) =>
  crypto.createHash('sha256').update(`${email}:${code}:${env.JWT_SECRET}`).digest('hex');

async function sendOtp(email, purpose) {
  const existing = await Otp.findOne({ email, purpose });
  if (existing && Date.now() - existing.createdAt.getTime() < RESEND_COOLDOWN_MS) {
    const wait = Math.ceil((RESEND_COOLDOWN_MS - (Date.now() - existing.createdAt.getTime())) / 1000);
    throw new ApiError(429, `Please wait ${wait}s before requesting another code`, 'OTP_COOLDOWN');
  }
  const code = String(crypto.randomInt(100000, 1000000));
  await Otp.findOneAndUpdate(
    { email, purpose },
    { codeHash: hash(email, code), attempts: 0, createdAt: new Date(), expiresAt: new Date(Date.now() + OTP_TTL_MS) },
    { upsert: true, new: true, setDefaultsOnInsert: true },
  );
  if (!env.mailEnabled && !env.isProd) logger.info(`[dev] OTP for ${email} (${purpose}): ${code}`);
  await sendMail(email, 'Your verification code', templates.otp(code));
  return { expiresInSeconds: OTP_TTL_MS / 1000 };
}

/** Verifies and consumes the OTP. Throws if invalid. */
async function verifyOtp(email, purpose, code) {
  const record = await Otp.findOne({ email, purpose });
  if (!record || record.expiresAt < new Date()) throw ApiError.badRequest('OTP expired, please request a new one', 'OTP_EXPIRED');
  if (record.attempts >= MAX_ATTEMPTS) {
    await record.deleteOne();
    throw ApiError.badRequest('Too many wrong attempts, please request a new OTP', 'OTP_LOCKED');
  }
  const a = Buffer.from(record.codeHash);
  const b = Buffer.from(hash(email, code));
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    record.attempts += 1;
    await record.save();
    throw ApiError.badRequest('Invalid OTP', 'OTP_INVALID');
  }
  await record.deleteOne();
  return true;
}

module.exports = { sendOtp, verifyOtp };
