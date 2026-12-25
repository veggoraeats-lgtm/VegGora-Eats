const Review = require('../models/Review');
const Product = require('../models/Product');
const Order = require('../models/Order');
const Vendor = require('../models/Vendor');
const ApiError = require('../utils/ApiError');
const { ok, created, paginated } = require('../utils/response');
const { getPagination, pageMeta } = require('../utils/helpers');
const { refreshProductRating } = require('../services/review.service');
const { notify } = require('../services/notification.service');
const { destroyImages, removedImages } = require('../services/upload.service');

/* ------------------------------- customer ------------------------------- */
exports.create = async (req, res) => {
  const product = await Product.findById(req.params.id).select('vendor name');
  if (!product) throw ApiError.notFound('Product not found');

  // only customers who actually received the product can review it
  const order = await Order.findOne({
    customer: req.user._id,
    orderStatus: 'delivered',
    ...(req.body.orderId ? { _id: req.body.orderId } : {}),
    items: { $elemMatch: { product: product._id, status: 'active' } },
  }).select('_id');
  if (!order) throw ApiError.forbidden('You can review a product only after it has been delivered to you', 'NOT_PURCHASED');

  const { orderId, ...fields } = req.body;
  const review = await Review.create({ ...fields, product: product._id, vendor: product.vendor, user: req.user._id, order: order._id });
  await refreshProductRating(product._id);

  const vendor = await Vendor.findById(product.vendor).select('user');
  if (vendor) notify(vendor.user, { title: 'New review', message: `${req.body.rating}★ on ${product.name}`, type: 'review', link: '/vendor/reviews' });
  return created(res, review, 'Thanks for your review');
};

exports.update = async (req, res) => {
  const review = await Review.findOne({ _id: req.params.id, user: req.user._id });
  if (!review) throw ApiError.notFound('Review not found');
  const oldImages = review.images.map((i) => i.toObject());
  Object.assign(review, req.body);
  await review.save();
  if (req.body.images) destroyImages(removedImages(oldImages, req.body.images));
  await refreshProductRating(review.product);
  return ok(res, review, 'Review updated');
};

exports.remove = async (req, res) => {
  const review = await Review.findOneAndDelete({ _id: req.params.id, user: req.user._id });
  if (!review) throw ApiError.notFound('Review not found');
  destroyImages(review.images);
  await refreshProductRating(review.product);
  return ok(res, null, 'Review deleted');
};

exports.mine = async (req, res) => {
  const { page, limit, skip } = getPagination(req.query);
  const filter = { user: req.user._id };
  const [items, total] = await Promise.all([
    Review.find(filter).populate('product', 'name slug images').sort({ createdAt: -1 }).skip(skip).limit(limit),
    Review.countDocuments(filter),
  ]);
  return paginated(res, items, pageMeta(total, page, limit));
};

/* -------------------------------- vendor -------------------------------- */
exports.vendorList = async (req, res) => {
  const { page, limit, skip } = getPagination(req.query);
  const filter = { vendor: req.vendor._id, status: 'published' };
  const [items, total] = await Promise.all([
    Review.find(filter).populate('product', 'name slug images').populate('user', 'name').sort({ createdAt: -1 }).skip(skip).limit(limit),
    Review.countDocuments(filter),
  ]);
  return paginated(res, items, pageMeta(total, page, limit));
};

exports.reply = async (req, res) => {
  const review = await Review.findOne({ _id: req.params.id, vendor: req.vendor._id });
  if (!review) throw ApiError.notFound('Review not found');
  review.vendorReply = { text: req.body.text, repliedAt: new Date() };
  await review.save();
  notify(review.user, { title: 'The seller replied to your review', message: req.body.text.slice(0, 100), type: 'review', link: `/products/${review.product}` });
  return ok(res, review, 'Reply posted');
};

/* --------------------------------- admin -------------------------------- */
exports.adminList = async (req, res) => {
  const { page, limit, skip } = getPagination(req.query);
  const filter = {};
  if (req.query.status) filter.status = req.query.status;
  if (req.query.product) filter.product = req.query.product;
  const [items, total] = await Promise.all([
    Review.find(filter).populate('product', 'name slug').populate('user', 'name email').populate('vendor', 'storeName').sort({ createdAt: -1 }).skip(skip).limit(limit),
    Review.countDocuments(filter),
  ]);
  return paginated(res, items, pageMeta(total, page, limit));
};

exports.moderate = async (req, res) => {
  const review = await Review.findByIdAndUpdate(req.params.id, { status: req.body.status }, { new: true });
  if (!review) throw ApiError.notFound('Review not found');
  await refreshProductRating(review.product);
  return ok(res, review, `Review ${req.body.status}`);
};

exports.adminRemove = async (req, res) => {
  const review = await Review.findByIdAndDelete(req.params.id);
  if (!review) throw ApiError.notFound('Review not found');
  destroyImages(review.images);
  await refreshProductRating(review.product);
  return ok(res, null, 'Review deleted');
};
