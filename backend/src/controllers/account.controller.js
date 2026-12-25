const Address = require('../models/Address');
const User = require('../models/User');
const Notification = require('../models/Notification');
const Product = require('../models/Product');
const ApiError = require('../utils/ApiError');
const { ok, created, paginated } = require('../utils/response');
const { getPagination, pageMeta } = require('../utils/helpers');
const { publicProduct, PRODUCT_LIST_SELECT } = require('./_shared');

/* ------------------------------ addresses ------------------------------ */
exports.listAddresses = async (req, res) =>
  ok(res, await Address.find({ user: req.user._id }).sort({ isDefault: -1, createdAt: -1 }));

exports.createAddress = async (req, res) => {
  const count = await Address.countDocuments({ user: req.user._id });
  if (count >= 10) throw ApiError.badRequest('You can save up to 10 addresses', 'ADDRESS_LIMIT');
  const isDefault = req.body.isDefault === true || count === 0;
  if (isDefault) await Address.updateMany({ user: req.user._id }, { isDefault: false });
  const address = await Address.create({ ...req.body, email: req.body.email || req.user.email, user: req.user._id, isDefault });
  return created(res, address, 'Address added');
};

exports.updateAddress = async (req, res) => {
  const address = await Address.findOne({ _id: req.params.id, user: req.user._id });
  if (!address) throw ApiError.notFound('Address not found');
  if (req.body.isDefault) await Address.updateMany({ user: req.user._id, _id: { $ne: address._id } }, { isDefault: false });
  Object.assign(address, req.body);
  await address.save();
  return ok(res, address, 'Address updated');
};

exports.deleteAddress = async (req, res) => {
  const address = await Address.findOneAndDelete({ _id: req.params.id, user: req.user._id });
  if (!address) throw ApiError.notFound('Address not found');
  if (address.isDefault) {
    const next = await Address.findOne({ user: req.user._id }).sort({ createdAt: -1 });
    if (next) { next.isDefault = true; await next.save(); }
  }
  return ok(res, null, 'Address deleted');
};

exports.setDefaultAddress = async (req, res) => {
  const address = await Address.findOne({ _id: req.params.id, user: req.user._id });
  if (!address) throw ApiError.notFound('Address not found');
  await Address.updateMany({ user: req.user._id }, { isDefault: false });
  address.isDefault = true;
  await address.save();
  return ok(res, address, 'Default address updated');
};

/* ------------------------------- wishlist ------------------------------- */
exports.getWishlist = async (req, res) => {
  const user = await User.findById(req.user._id).populate({
    path: 'wishlist',
    match: { status: 'approved', isActive: true, vendorActive: true },
    select: PRODUCT_LIST_SELECT,
    populate: [{ path: 'vendor', select: 'storeName slug' }],
  });
  return ok(res, user.wishlist.map(publicProduct));
};

exports.addToWishlist = async (req, res) => {
  if (!(await Product.exists({ _id: req.params.id }))) throw ApiError.notFound('Product not found');
  await User.updateOne({ _id: req.user._id }, { $addToSet: { wishlist: req.params.id } });
  return ok(res, null, 'Added to wishlist');
};

exports.removeFromWishlist = async (req, res) => {
  await User.updateOne({ _id: req.user._id }, { $pull: { wishlist: req.params.id } });
  return ok(res, null, 'Removed from wishlist');
};

/* ---------------------------- notifications ---------------------------- */
exports.listNotifications = async (req, res) => {
  const { page, limit, skip } = getPagination(req.query);
  const filter = { recipient: req.user._id, ...(req.query.unread ? { isRead: false } : {}) };
  const [items, total, unread] = await Promise.all([
    Notification.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit),
    Notification.countDocuments(filter),
    Notification.countDocuments({ recipient: req.user._id, isRead: false }),
  ]);
  return res.json({ success: true, message: 'Success', data: items, unreadCount: unread, pagination: pageMeta(total, page, limit) });
};

exports.markRead = async (req, res) => {
  const n = await Notification.findOneAndUpdate({ _id: req.params.id, recipient: req.user._id }, { isRead: true }, { new: true });
  if (!n) throw ApiError.notFound('Notification not found');
  return ok(res, n);
};

exports.markAllRead = async (req, res) => {
  await Notification.updateMany({ recipient: req.user._id, isRead: false }, { isRead: true });
  return ok(res, null, 'All notifications marked as read');
};
