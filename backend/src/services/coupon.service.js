const Coupon = require('../models/Coupon');
const CouponRedemption = require('../models/CouponRedemption');
const ApiError = require('../utils/ApiError');
const { round2 } = require('../utils/helpers');

/** Validates a coupon against the cart subtotal and returns the discount. */
async function evaluate(code, userId, subtotal) {
  const coupon = await Coupon.findOne({ code: String(code).toUpperCase().trim() });
  const invalid = (msg) => ApiError.badRequest(msg, 'INVALID_COUPON');

  if (!coupon || !coupon.isActive) throw invalid('Invalid coupon code');
  const now = new Date();
  if (now < coupon.startDate) throw invalid('This coupon is not active yet');
  if (now > coupon.endDate) throw invalid('This coupon has expired');
  if (subtotal < coupon.minOrderAmount) throw invalid(`Minimum order amount for this coupon is ₹${coupon.minOrderAmount}`);
  if (coupon.usageLimit !== null && coupon.usedCount >= coupon.usageLimit) throw invalid('This coupon has reached its usage limit');
  if (coupon.perUserLimit !== null) {
    const used = await CouponRedemption.countDocuments({ coupon: coupon._id, user: userId });
    if (used >= coupon.perUserLimit) throw invalid('You have already used this coupon the maximum number of times');
  }

  let discount = coupon.type === 'percentage' ? (subtotal * coupon.value) / 100 : coupon.value;
  if (coupon.type === 'percentage' && coupon.maxDiscountAmount) discount = Math.min(discount, coupon.maxDiscountAmount);
  discount = round2(Math.min(discount, subtotal));
  return { coupon, discount };
}

/** Atomically consumes one usage of the coupon for a checkout. */
async function redeem(coupon, userId, checkoutId, discountAmount) {
  const updated = await Coupon.findOneAndUpdate(
    { _id: coupon._id, $or: [{ usageLimit: null }, { $expr: { $lt: ['$usedCount', '$usageLimit'] } }] },
    { $inc: { usedCount: 1 } },
  );
  if (!updated) throw ApiError.conflict('This coupon has just reached its usage limit', 'COUPON_EXHAUSTED');
  await CouponRedemption.create({ coupon: coupon._id, user: userId, checkoutId, discountAmount });
}

/** Gives the usage back (checkout cancelled / expired before payment). */
async function release(checkoutId) {
  const r = await CouponRedemption.findOneAndDelete({ checkoutId });
  if (r) await Coupon.updateOne({ _id: r.coupon, usedCount: { $gt: 0 } }, { $inc: { usedCount: -1 } });
}

module.exports = { evaluate, redeem, release };
