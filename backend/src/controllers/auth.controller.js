const User = require('../models/User');
const Vendor = require('../models/Vendor');
const env = require('../config/env');
const ApiError = require('../utils/ApiError');
const crypto = require('crypto');
const { ok, created } = require('../utils/response');
const { uniqueSlug } = require('../utils/helpers');
const { ROLES, VENDOR_STATUS } = require('../constants');
const otpService = require('../services/otp.service');
const { notifyAdmins } = require('../services/notification.service');
const { sendMail } = require('../services/mail.service');

const sessionPayload = async (user) => {
  const vendor = user.role === ROLES.VENDOR ? await Vendor.findOne({ user: user._id }) : null;
  return { token: user.generateToken(), user, vendor };
};

exports.sendOtp = async (req, res) => {
  const { email, purpose } = req.body;
  const exists = await User.exists({ email });
  if (purpose === 'register') {
    if (exists) throw ApiError.conflict('An account with this email already exists', 'EMAIL_EXISTS');
    await otpService.sendOtp(email, purpose);
  } else if (exists) {
    await otpService.sendOtp(email, purpose); // never reveal whether the email exists
  }
  return ok(res, null, 'If the email is eligible, a verification code has been sent');
};

exports.register = async (req, res) => {
  const { name, email, mobile, password } = req.body;
  const dup = await User.findOne({ $or: [{ email }, ...(mobile ? [{ mobile }] : [])] });
  if (dup) throw ApiError.conflict('An account with this email or mobile already exists', 'USER_EXISTS');
  const user = await User.create({ name, email, mobile, password, role: ROLES.CUSTOMER });
  notifyAdmins({ title: 'New customer', message: `${user.name} registered`, type: 'user', link: '/admin/users' });
  return created(res, await sessionPayload(user), 'Registration successful');
};

const randomPassword = () => `${crypto.randomBytes(24).toString('base64')}aA1`;

/** Passwordless login: step 1, email a 6-digit code. */
exports.sendLoginOtp = async (req, res) => {
  const { email } = req.body;
  const user = await User.findOne({ email });
  if (user?.role === ROLES.ADMIN) throw ApiError.forbidden('Administrators sign in with a password.', 'USE_PASSWORD');
  if (user && user.status !== 'active') throw ApiError.forbidden('Your account has been blocked', 'ACCOUNT_BLOCKED');
  const info = await otpService.sendOtp(email, 'login');
  return ok(res, { isNewUser: !user, ...info }, 'Verification code sent to your email');
};

/** Step 2: verify the code. Creates the customer account on first login. */
exports.verifyLoginOtp = async (req, res) => {
  const { email, otp, name } = req.body;
  let user = await User.findOne({ email }).select('+password');
  if (user?.role === ROLES.ADMIN) throw ApiError.forbidden('Administrators sign in with a password.', 'USE_PASSWORD');
  if (user && user.status !== 'active') throw ApiError.forbidden('Your account has been blocked', 'ACCOUNT_BLOCKED');
  await otpService.verifyOtp(email, 'login', otp);

  if (!user) {
    user = await User.create({ name: name || email.split('@')[0], email, password: randomPassword(), role: ROLES.CUSTOMER, isEmailVerified: true });
    notifyAdmins({ title: 'New customer', message: `${user.name} joined`, type: 'user', link: '/admin/users' });
  } else {
    user.isEmailVerified = true;
    user.lastLoginAt = new Date();
    await user.save({ validateBeforeSave: false });
  }
  return ok(res, await sessionPayload(user), 'Login successful');
};

/** Vendor journey step 1: verified email + brand name. The detailed application is filled in afterwards. */
exports.registerVendor = async (req, res) => {
  const { email, otp, storeName, ownerName, phone, password } = req.body;
  if (await User.exists({ email })) throw ApiError.conflict('An account with this email already exists', 'EMAIL_EXISTS');
  if (phone && (await User.exists({ mobile: phone }))) throw ApiError.conflict('This mobile number is already in use', 'MOBILE_EXISTS');
  await otpService.verifyOtp(email, 'register', otp);

  const user = await User.create({ name: ownerName || storeName, email, password: password || randomPassword(), mobile: phone, role: ROLES.VENDOR, isEmailVerified: true });
  let vendor;
  try {
    const approved = env.VENDOR_AUTO_APPROVE;
    vendor = await Vendor.create({
      user: user._id, storeName, ownerName: ownerName || undefined, phone, slug: await uniqueSlug(Vendor, storeName),
      status: approved ? VENDOR_STATUS.APPROVED : VENDOR_STATUS.DRAFT, approvedAt: approved ? new Date() : undefined,
      statusHistory: [{ status: VENDOR_STATUS.DRAFT, note: 'Account created', at: new Date() }],
    });
  } catch (err) {
    await User.deleteOne({ _id: user._id });
    throw err;
  }
  notifyAdmins({ title: 'New vendor signed up', message: `${storeName} has started an application`, type: 'vendor', link: `/admin/vendors/${vendor._id}` });
  return created(res, await sessionPayload(user), 'Account created. Complete your application to go live.');
};

exports.login = async (req, res) => {
  const { email: identifier, password } = req.body;
  const query = identifier.includes('@') ? { email: identifier } : { mobile: identifier };
  const user = await User.findOne(query).select('+password');
  if (!user || !(await user.comparePassword(password))) throw ApiError.unauthorized('Invalid credentials', 'INVALID_CREDENTIALS');
  if (user.status !== 'active') throw ApiError.forbidden('Your account has been blocked', 'ACCOUNT_BLOCKED');
  user.lastLoginAt = new Date();
  await user.save({ validateBeforeSave: false });
  return ok(res, await sessionPayload(user), 'Login successful');
};

exports.resetPassword = async (req, res) => {
  const { email, otp, password } = req.body;
  await otpService.verifyOtp(email, 'reset-password', otp);
  const user = await User.findOne({ email }).select('+password');
  if (!user) throw ApiError.badRequest('Invalid request');
  user.password = password;
  await user.save();
  return ok(res, null, 'Password updated. Please login with your new password.');
};

exports.me = async (req, res) => ok(res, { user: req.user, vendor: req.user.role === ROLES.VENDOR ? await Vendor.findOne({ user: req.user._id }) : null });

exports.updateProfile = async (req, res) => {
  const { name, mobile } = req.body;
  if (mobile && mobile !== req.user.mobile && (await User.exists({ mobile, _id: { $ne: req.user._id } }))) {
    throw ApiError.conflict('This mobile number is already in use', 'MOBILE_EXISTS');
  }
  if (name) req.user.name = name;
  if (mobile) req.user.mobile = mobile;
  await req.user.save();
  return ok(res, req.user, 'Profile updated');
};

exports.changePassword = async (req, res) => {
  const user = await User.findById(req.user._id).select('+password');
  if (!(await user.comparePassword(req.body.currentPassword))) throw ApiError.badRequest('Current password is incorrect', 'WRONG_PASSWORD');
  user.password = req.body.newPassword;
  await user.save();
  sendMail(user.email, 'Your password was changed', '<p>Your password was changed. If this was not you, reset it immediately.</p>');
  return ok(res, { token: user.generateToken() }, 'Password changed');
};
