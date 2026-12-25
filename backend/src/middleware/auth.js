const jwt = require('jsonwebtoken');
const env = require('../config/env');
const ApiError = require('../utils/ApiError');
const User = require('../models/User');
const Vendor = require('../models/Vendor');
const { ROLES, USER_STATUS, VENDOR_STATUS } = require('../constants');

function extractToken(req) {
  const header = req.headers.authorization || '';
  if (header.startsWith('Bearer ')) return header.slice(7).trim();
  return null;
}

async function resolveUser(token) {
  let payload;
  try {
    payload = jwt.verify(token, env.JWT_SECRET);
  } catch (err) {
    throw ApiError.unauthorized(err.name === 'TokenExpiredError' ? 'Session expired, please login again' : 'Invalid token', 'INVALID_TOKEN');
  }
  const user = await User.findById(payload.id);
  if (!user) throw ApiError.unauthorized('User no longer exists', 'INVALID_TOKEN');
  if (user.status !== USER_STATUS.ACTIVE) throw ApiError.forbidden('Your account has been blocked', 'ACCOUNT_BLOCKED');
  if (user.passwordChangedAt && payload.iat * 1000 < user.passwordChangedAt.getTime()) {
    throw ApiError.unauthorized('Password was changed, please login again', 'INVALID_TOKEN');
  }
  return user;
}

/** Requires a valid token. */
const authenticate = async (req, res, next) => {
  const token = extractToken(req);
  if (!token) throw ApiError.unauthorized();
  req.user = await resolveUser(token);
  next();
};

/** Attaches req.user when a valid token is present, otherwise continues anonymously. */
const optionalAuth = async (req, res, next) => {
  const token = extractToken(req);
  if (token) {
    try { req.user = await resolveUser(token); } catch { /* anonymous */ }
  }
  next();
};

/** Role-based access control. Use after `authenticate`. */
const authorize = (...roles) => (req, res, next) => {
  if (!req.user) throw ApiError.unauthorized();
  if (!roles.includes(req.user.role)) throw ApiError.forbidden();
  next();
};

/**
 * Loads the vendor profile for the logged-in vendor into req.vendor.
 * Pass { approvedOnly: true } for routes that need an approved store.
 */
const vendorContext = ({ approvedOnly = false } = {}) => async (req, res, next) => {
  if (!req.user || req.user.role !== ROLES.VENDOR) throw ApiError.forbidden('Vendor access only');
  const vendor = await Vendor.findOne({ user: req.user._id });
  if (!vendor) throw ApiError.notFound('Vendor profile not found');
  if (approvedOnly && vendor.status !== VENDOR_STATUS.APPROVED) {
    throw ApiError.forbidden(`Your application is "${vendor.status.replace(/_/g, ' ')}". This action needs an approved vendor account.`, 'VENDOR_NOT_APPROVED');
  }
  req.vendor = vendor;
  next();
};

module.exports = { authenticate, optionalAuth, authorize, vendorContext, resolveUser };
