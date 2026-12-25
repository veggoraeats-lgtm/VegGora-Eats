const User = require('../models/User');
const Vendor = require('../models/Vendor');
const Product = require('../models/Product');
const Category = require('../models/Category');
const SubCategory = require('../models/SubCategory');
const Refund = require('../models/Refund');
const Order = require('../models/Order');
const Payout = require('../models/Payout');
const StockMovement = require('../models/StockMovement');
const ApiError = require('../utils/ApiError');
const { ok, created, paginated } = require('../utils/response');
const { getPagination, pageMeta, escapeRegex, uniqueSlug, parseDateRange, toSlug } = require('../utils/helpers');
const analytics = require('../services/analytics.service');
const refundService = require('../services/refund.service');
const { notify } = require('../services/notification.service');
const { sendMail, templates } = require('../services/mail.service');
const { destroyImages } = require('../services/upload.service');
const { VENDOR_STATUS, ROLES } = require('../constants');
const crypto = require('crypto');
const workflow = require('../services/vendorWorkflow.service');

exports.dashboard = async (req, res) => ok(res, await analytics.adminDashboard(parseDateRange(req.query)));

/* -------------------------------- vendors -------------------------------- */
exports.listVendors = async (req, res) => {
  const { page, limit, skip } = getPagination(req.query);
  const filter = {};
  if (req.query.status) filter.status = { $in: String(req.query.status).split(',') };
  if (req.query.q) {
    const rx = new RegExp(escapeRegex(req.query.q), 'i');
    const users = await User.find({ $or: [{ name: rx }, { email: rx }] }).select('_id');
    filter.$or = [{ storeName: rx }, { user: { $in: users.map((u) => u._id) } }];
  }
  const [vendors, total] = await Promise.all([
    Vendor.find(filter).populate('user', 'name email mobile status').sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
    Vendor.countDocuments(filter),
  ]);
  const stats = await analytics.vendorStats(vendors.map((v) => v._id));
  return paginated(res, vendors.map((v) => ({ ...v, stats: stats[String(v._id)] })), pageMeta(total, page, limit));
};

exports.getVendor = async (req, res) => {
  const vendor = await Vendor.findById(req.params.id).populate('user', 'name email mobile status lastLoginAt createdAt').lean();
  if (!vendor) throw ApiError.notFound('Vendor not found');
  const [stats, dashboard] = await Promise.all([analytics.vendorStats([vendor._id]), analytics.vendorDashboard(vendor._id)]);
  return ok(res, { vendor, stats: stats[String(vendor._id)], dashboard });
};

const REVIEW_BY_STATUS = { approved: 'approve', rejected: 'reject', suspended: 'suspend' };

exports.setVendorStatus = async (req, res) => {
  const vendor = await Vendor.findById(req.params.id);
  if (!vendor) throw ApiError.notFound('Vendor not found');
  await workflow.review(vendor, REVIEW_BY_STATUS[req.body.status], { note: req.body.reason, admin: req.user });
  return ok(res, vendor, `Vendor ${req.body.status}`);
};

/** Single endpoint for every review action: start_review, approve, reject, hold, request_info, suspend, reactivate. */
exports.reviewVendor = async (req, res) => {
  const vendor = await Vendor.findById(req.params.id);
  if (!vendor) throw ApiError.notFound('Vendor not found');
  await workflow.review(vendor, req.body.action, { note: req.body.note, fields: req.body.fields, admin: req.user });
  return ok(res, vendor, 'Application updated');
};

exports.setVendorVerification = async (req, res) => {
  const vendor = await Vendor.findById(req.params.id);
  if (!vendor) throw ApiError.notFound('Vendor not found');
  await workflow.setVerification(vendor, { ...req.body, admin: req.user });
  return ok(res, vendor, 'Verification updated');
};

/** Admin edits a vendor's application on their behalf (e.g. FSSAI number or delivery area collected by phone). */
exports.saveVendorApplication = async (req, res) => {
  const vendor = await Vendor.findById(req.params.id);
  if (!vendor) throw ApiError.notFound('Vendor not found');
  await workflow.saveDraft(vendor, req.body, { force: true });
  return ok(res, vendor, 'Saved');
};

exports.addVendorNote = async (req, res) => {
  const vendor = await Vendor.findByIdAndUpdate(
    req.params.id,
    { $push: { adminNotes: { note: req.body.note, by: { user: req.user._id, name: req.user.name }, at: new Date() } } },
    { new: true },
  );
  if (!vendor) throw ApiError.notFound('Vendor not found');
  return ok(res, vendor.adminNotes, 'Note added');
};

/** Offline onboarding: admin creates an approved vendor (e.g. after a phone call). FSSAI still has to be verified for food. */
exports.createVendor = async (req, res) => {
  const { email, storeName, ownerName, phone, activities, pincode, addressLine } = req.body;
  if (await User.exists({ email })) throw ApiError.conflict('An account with this email already exists', 'EMAIL_EXISTS');
  const user = await User.create({ name: ownerName, email, mobile: phone, password: `${crypto.randomBytes(24).toString('base64')}aA1`, role: ROLES.VENDOR, isEmailVerified: true });
  const vendor = await Vendor.create({
    user: user._id, storeName, ownerName, phone, activities, slug: await uniqueSlug(Vendor, storeName),
    address: { line1: addressLine, pincode }, serviceablePincodes: [pincode],
    status: VENDOR_STATUS.APPROVED, approvedAt: new Date(),
    statusHistory: [{ status: VENDOR_STATUS.APPROVED, note: 'Created by admin', by: { user: req.user._id, name: req.user.name }, at: new Date() }],
  });
  await workflow.saveDraft(vendor, { address: { pincode } }).catch(() => {}); // fills city, state and map position
  return created(res, vendor, 'Vendor created. The owner can sign in with an email code.');
};

exports.setVendorCommission = async (req, res) => {
  const vendor = await Vendor.findByIdAndUpdate(req.params.id, { commissionRate: req.body.commissionRate }, { new: true });
  if (!vendor) throw ApiError.notFound('Vendor not found');
  return ok(res, vendor, 'Commission updated. It applies to new orders only.');
};

/* --------------------------------- users --------------------------------- */
exports.listUsers = async (req, res) => {
  const { page, limit, skip } = getPagination(req.query);
  const filter = {};
  if (req.query.role) filter.role = req.query.role;
  if (req.query.status) filter.status = req.query.status;
  if (req.query.q) { const rx = new RegExp(escapeRegex(req.query.q), 'i'); filter.$or = [{ name: rx }, { email: rx }, { mobile: rx }]; }
  const [items, total] = await Promise.all([
    User.find(filter).select('-wishlist').sort({ createdAt: -1 }).skip(skip).limit(limit),
    User.countDocuments(filter),
  ]);
  return paginated(res, items, pageMeta(total, page, limit));
};

exports.getUser = async (req, res) => {
  const user = await User.findById(req.params.id).select('-wishlist');
  if (!user) throw ApiError.notFound('User not found');
  const orders = await Order.aggregate([
    { $match: { customer: user._id } },
    { $group: { _id: null, count: { $sum: 1 }, spent: { $sum: { $cond: [{ $eq: ['$orderStatus', 'delivered'] }, '$totalAmount', 0] } } } },
  ]);
  return ok(res, { user, orders: { count: orders[0]?.count || 0, totalSpent: orders[0]?.spent || 0 } });
};

exports.setUserStatus = async (req, res) => {
  const user = await User.findById(req.params.id);
  if (!user) throw ApiError.notFound('User not found');
  if (user.role === ROLES.ADMIN) throw ApiError.forbidden('Admin accounts cannot be blocked here');
  user.status = req.body.status;
  await user.save({ validateBeforeSave: false });
  return ok(res, user, `User ${req.body.status}`);
};

/* ------------------------- categories & sub-categories ------------------------- */
exports.createCategory = async (req, res) => {
  const slug = await uniqueSlug(Category, req.body.name);
  return created(res, await Category.create({ ...req.body, slug }), 'Category created');
};

exports.updateCategory = async (req, res) => {
  const category = await Category.findById(req.params.id);
  if (!category) throw ApiError.notFound('Category not found');
  if (req.body.image !== undefined && category.image?.public_id !== req.body.image?.public_id) destroyImages([category.image]);
  if (req.body.name && req.body.name !== category.name) category.slug = await uniqueSlug(Category, req.body.name, category._id);
  Object.assign(category, req.body);
  await category.save();
  return ok(res, category, 'Category updated');
};

exports.deleteCategory = async (req, res) => {
  const category = await Category.findById(req.params.id);
  if (!category) throw ApiError.notFound('Category not found');
  if (await SubCategory.exists({ category: category._id })) throw ApiError.conflict('Delete or move its sub-categories first', 'CATEGORY_NOT_EMPTY');
  if (await Product.exists({ category: category._id })) throw ApiError.conflict('Products still use this category', 'CATEGORY_IN_USE');
  await category.deleteOne();
  destroyImages([category.image]);
  return ok(res, null, 'Category deleted');
};

exports.listCategories = async (req, res) => ok(res, await Category.find().sort({ sortOrder: 1, name: 1 }));

exports.listSubCategories = async (req, res) =>
  ok(res, await SubCategory.find(req.query.category ? { category: req.query.category } : {}).populate('category', 'name slug').sort({ sortOrder: 1, name: 1 }));

exports.createSubCategory = async (req, res) => {
  if (!(await Category.exists({ _id: req.body.category }))) throw ApiError.badRequest('Category does not exist', 'INVALID_CATEGORY');
  const slug = toSlug(req.body.name);
  return created(res, await SubCategory.create({ ...req.body, slug }), 'Sub-category created');
};

exports.updateSubCategory = async (req, res) => {
  const sub = await SubCategory.findById(req.params.id);
  if (!sub) throw ApiError.notFound('Sub-category not found');
  if (req.body.category && String(req.body.category) !== String(sub.category) && (await Product.exists({ subCategory: sub._id }))) {
    throw ApiError.conflict('Products use this sub-category, it cannot be moved to another category', 'SUBCATEGORY_IN_USE');
  }
  if (req.body.image !== undefined && sub.image?.public_id !== req.body.image?.public_id) destroyImages([sub.image]);
  if (req.body.name) sub.slug = toSlug(req.body.name);
  Object.assign(sub, req.body);
  await sub.save();
  return ok(res, sub, 'Sub-category updated');
};

exports.deleteSubCategory = async (req, res) => {
  const sub = await SubCategory.findById(req.params.id);
  if (!sub) throw ApiError.notFound('Sub-category not found');
  if (await Product.exists({ subCategory: sub._id })) throw ApiError.conflict('Products still use this sub-category', 'SUBCATEGORY_IN_USE');
  await sub.deleteOne();
  destroyImages([sub.image]);
  return ok(res, null, 'Sub-category deleted');
};

/* --------------------------------- refunds -------------------------------- */
exports.listRefunds = async (req, res) => {
  const { page, limit, skip } = getPagination(req.query);
  const filter = req.query.status ? { status: req.query.status } : {};
  const [items, total] = await Promise.all([
    Refund.find(filter).populate('order', 'orderNumber totalAmount paymentStatus').populate('customer', 'name email').populate('vendor', 'storeName').sort({ createdAt: -1 }).skip(skip).limit(limit),
    Refund.countDocuments(filter),
  ]);
  return paginated(res, items, pageMeta(total, page, limit));
};

exports.retryRefund = async (req, res) => {
  const refund = await Refund.findById(req.params.id);
  if (!refund) throw ApiError.notFound('Refund not found');
  if (refund.status !== 'failed') throw ApiError.badRequest('Only failed refunds can be retried', 'NOT_FAILED');
  const order = await Order.findById(refund.order);
  const result = await refundService.retry(refund, order);
  return ok(res, result, result.status === 'failed' ? 'Retry failed again, see failure reason' : 'Refund initiated');
};

/* --------------------------------- payouts -------------------------------- */
exports.createPayout = async (req, res) => {
  const { vendorId, amount, method, reference, note } = req.body;
  const vendor = await Vendor.findById(vendorId);
  if (!vendor) throw ApiError.notFound('Vendor not found');
  const balance = await analytics.vendorBalance(vendorId);
  if (amount > balance.availableBalance + 0.001) {
    throw ApiError.badRequest(`Amount exceeds the vendor's available balance of ₹${balance.availableBalance}`, 'INSUFFICIENT_BALANCE');
  }
  const payout = await Payout.create({ vendor: vendorId, amount, method, reference, note, paidBy: req.user._id });
  notify(vendor.user, { title: 'Payout sent', message: `₹${amount} has been paid to you`, type: 'payment', link: '/vendor/payouts' });
  return created(res, payout, 'Payout recorded');
};

exports.listPayouts = async (req, res) => {
  const { page, limit, skip } = getPagination(req.query);
  const filter = req.query.vendor ? { vendor: req.query.vendor } : {};
  const [items, total] = await Promise.all([
    Payout.find(filter).populate('vendor', 'storeName').populate('paidBy', 'name').sort({ paidAt: -1 }).skip(skip).limit(limit),
    Payout.countDocuments(filter),
  ]);
  return paginated(res, items, pageMeta(total, page, limit));
};

/* ------------------------------ stock ledger ------------------------------ */
exports.stockMovements = async (req, res) => {
  const { page, limit, skip } = getPagination(req.query);
  const filter = {};
  if (req.query.vendor) filter.vendor = req.query.vendor;
  if (req.query.product) filter.product = req.query.product;
  const [items, total] = await Promise.all([
    StockMovement.find(filter).populate('product', 'name').populate('vendor', 'storeName').sort({ createdAt: -1 }).skip(skip).limit(limit),
    StockMovement.countDocuments(filter),
  ]);
  return paginated(res, items, pageMeta(total, page, limit));
};
