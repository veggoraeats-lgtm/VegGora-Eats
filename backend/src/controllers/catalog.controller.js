const mongoose = require('mongoose');
const Category = require('../models/Category');
const SubCategory = require('../models/SubCategory');
const Product = require('../models/Product');
const Vendor = require('../models/Vendor');
const Review = require('../models/Review');
const ApiError = require('../utils/ApiError');
const { ok, paginated } = require('../utils/response');
const { getPagination, pageMeta, escapeRegex } = require('../utils/helpers');
const { Banner, Carousel, Collection, Reel } = require('../models/Cms');
const { isObjectId, PRODUCT_LIST_SELECT, publicProduct, buildProductQuery, resolveVendorId } = require('./_shared');
const env = require('../config/env');
const { isLive, openStatus, LIVE_FILTER } = require('../utils/vendor');
const { vendorsServing } = require('../services/serviceability.service');
const { restaurantCards } = require('./restaurant.controller');
const { isPincode } = require('../utils/geo');

const populateList = [
  { path: 'vendor', select: 'storeName slug logo' },
  { path: 'category', select: 'name slug' },
  { path: 'subCategory', select: 'name slug' },
];

/**
 * Product listing. When `query.pincode` is given, only restaurants that deliver there are included and
 * each product's vendor is decorated with distanceKm / etaMins / open status.
 */
async function queryProducts(query, baseFilter = {}) {
  const { page, limit, skip } = getPagination(query);
  const { filter, sort } = await buildProductQuery(query, baseFilter);
  const empty = (nearby) => ({ items: [], meta: pageMeta(0, page, limit), serviceable: false, location: nearby?.ctx ?? null });

  let nearby = null;
  if (query.pincode) {
    nearby = await vendorsServing(query.pincode);
    const ids = nearby.list.map((x) => x.vendor._id);
    if (!ids.length) return empty(nearby);
    if (filter.vendor) { if (!ids.some((id) => String(id) === String(filter.vendor))) return empty(nearby); } else filter.vendor = { $in: ids };
  }

  const [docs, total] = await Promise.all([
    Product.find(filter).select(PRODUCT_LIST_SELECT).populate(populateList).sort(sort).skip(skip).limit(limit),
    Product.countDocuments(filter),
  ]);
  const items = docs.map(publicProduct);
  if (nearby) {
    const byVendor = new Map(nearby.list.map((x) => [String(x.vendor._id), x]));
    items.forEach((p) => {
      const hit = p.vendor && byVendor.get(String(p.vendor._id));
      if (hit) p.vendor = { ...p.vendor, distanceKm: hit.distanceKm, etaMins: hit.etaMins, isOpen: hit.status.open, openLabel: hit.status.label };
    });
  }
  return { items, meta: pageMeta(total, page, limit), serviceable: nearby ? true : undefined, location: nearby?.ctx ?? undefined };
}

/* ------------------------------ categories ------------------------------ */
exports.listCategories = async (req, res) => {
  const [categories, subs] = await Promise.all([
    Category.find({ isActive: true }).sort({ sortOrder: 1, name: 1 }).lean(),
    SubCategory.find({ isActive: true }).sort({ sortOrder: 1, name: 1 }).lean(),
  ]);
  const grouped = subs.reduce((acc, s) => { (acc[String(s.category)] ||= []).push(s); return acc; }, {});
  return ok(res, categories.map((c) => ({ ...c, subCategories: grouped[String(c._id)] || [] })));
};

exports.getCategory = async (req, res) => {
  const { idOrSlug } = req.params;
  const category = await Category.findOne({ isActive: true, ...(isObjectId(idOrSlug) ? { _id: idOrSlug } : { slug: idOrSlug.toLowerCase() }) }).lean();
  if (!category) throw ApiError.notFound('Category not found');
  const subCategories = await SubCategory.find({ category: category._id, isActive: true }).sort({ sortOrder: 1, name: 1 }).lean();
  return ok(res, { ...category, subCategories });
};

exports.listSubCategories = async (req, res) => {
  const filter = { isActive: true };
  if (req.query.category) {
    const c = isObjectId(req.query.category) ? { _id: req.query.category } : { slug: String(req.query.category).toLowerCase() };
    const cat = await Category.findOne(c).select('_id');
    if (!cat) return ok(res, []);
    filter.category = cat._id;
  }
  return ok(res, await SubCategory.find(filter).sort({ sortOrder: 1, name: 1 }).populate('category', 'name slug'));
};

/* ------------------------------- products ------------------------------- */
exports.listProducts = async (req, res) => {
  const { items, meta, serviceable, location } = await queryProducts(req.query);
  return paginated(res, items, meta, 'Success', { serviceable, location });
};

exports.getProduct = async (req, res) => {
  const { idOrSlug } = req.params;
  const where = isObjectId(idOrSlug) ? { _id: idOrSlug } : { slug: idOrSlug.toLowerCase() };
  const product = await Product.findOne(where).populate([
    { path: 'vendor', select: 'storeName slug logo description status user activities sellsPackagedFood fssai.status operating address.city verifiedBadge veganReviewed' },
    { path: 'category', select: 'name slug' },
    { path: 'subCategory', select: 'name slug' },
  ]);
  if (!product) throw ApiError.notFound('Product not found');

  const isOwnerOrAdmin = req.user && (req.user.role === 'admin' || String(product.vendor?.user) === String(req.user._id));
  const visible = product.status === 'approved' && product.isActive && product.vendorActive && product.vendor && isLive(product.vendor);
  if (!visible && !isOwnerOrAdmin) throw ApiError.notFound('Product not found');

  const data = publicProduct(product);
  const v = product.vendor;
  data.vendor = v && {
    _id: v._id, storeName: v.storeName, slug: v.slug, logo: v.logo, description: v.description, city: v.address?.city,
    verifiedBadge: v.verifiedBadge, veganReviewed: v.veganReviewed, openLabel: openStatus(v).label, isOpen: openStatus(v).open,
  };
  if (isPincode(req.query.pincode) && v) {
    const hit = (await vendorsServing(req.query.pincode)).list.find((x) => String(x.vendor._id) === String(v._id));
    if (hit) Object.assign(data.vendor, { distanceKm: hit.distanceKm, etaMins: hit.etaMins });
    data.serviceable = !!hit;
  }
  data.defaultVariantId = (data.variants.find((v) => v.inStock) || data.variants[0])?._id || null;
  return ok(res, data);
};

exports.relatedProducts = async (req, res) => {
  const product = await Product.findById(req.params.id).select('subCategory category');
  if (!product) throw ApiError.notFound('Product not found');
  const { items } = await queryProducts({ page: 1, limit: 8, sort: 'popular', pincode: isPincode(req.query.pincode) ? req.query.pincode : undefined }, { subCategory: product.subCategory, _id: { $ne: product._id } });
  return ok(res, items);
};

exports.productReviews = async (req, res) => {
  const { page, limit, skip } = getPagination(req.query, { defaultLimit: 10 });
  const productId = new mongoose.Types.ObjectId(req.params.id);
  const filter = { product: productId, status: 'published' };
  const [reviews, total, dist] = await Promise.all([
    Review.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).populate('user', 'name').lean(),
    Review.countDocuments(filter),
    Review.aggregate([{ $match: filter }, { $group: { _id: '$rating', count: { $sum: 1 } } }]),
  ]);
  const breakdown = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
  dist.forEach((d) => { breakdown[d._id] = d.count; });
  const avg = total ? dist.reduce((s, d) => s + d._id * d.count, 0) / total : 0;
  return res.json({
    success: true, message: 'Success',
    data: { reviews, summary: { average: Math.round(avg * 10) / 10, count: total, breakdown } },
    pagination: pageMeta(total, page, limit),
  });
};

exports.searchSuggestions = async (req, res) => {
  const q = String(req.query.q || '').trim();
  if (q.length < 2) return ok(res, { products: [], categories: [] });
  const rx = new RegExp(escapeRegex(q), 'i');
  let vendorFilter = {};
  if (isPincode(req.query.pincode)) {
    const { list } = await vendorsServing(req.query.pincode);
    vendorFilter = { vendor: { $in: list.map((x) => x.vendor._id) } };
  }
  const [products, categories] = await Promise.all([
    Product.find({ status: 'approved', isActive: true, vendorActive: true, name: rx, ...vendorFilter }).select('name slug images minSellingPrice').limit(8).lean(),
    Category.find({ isActive: true, name: rx }).select('name slug').limit(4).lean(),
  ]);
  return ok(res, {
    products: products.map((p) => ({ _id: p._id, name: p.name, slug: p.slug, image: p.images?.[0]?.url, price: p.minSellingPrice })),
    categories,
  });
};

/* -------------------------------- store menu -------------------------------- */
exports.getStoreProducts = async (req, res) => {
  const vendorId = await resolveVendorId(req.params.slug);
  const vendor = vendorId && (await Vendor.findOne({ _id: vendorId, ...LIVE_FILTER }).select('_id'));
  if (!vendor) throw ApiError.notFound('Store not found');
  const { items, meta, serviceable } = await queryProducts({ ...req.query, vendor: undefined }, { vendor: vendor._id });
  return paginated(res, items, meta, 'Success', { serviceable });
};

/* ----------------------------- home & content ---------------------------- */
exports.home = async (req, res) => {
  const pincode = isPincode(req.query.pincode) ? req.query.pincode : undefined;
  const base = { page: 1, limit: 10, pincode };
  const [banners, carousels, categories, collections, newArrivals, bestSellers, topRated, nearby] = await Promise.all([
    Banner.find({ isActive: true }).sort({ displayOrder: 1 }).lean(),
    Carousel.find({ isActive: true }).sort({ displayOrder: 1 }).lean(),
    Category.find({ isActive: true }).sort({ sortOrder: 1 }).lean(),
    Collection.find({ isActive: true, isFeatured: true }).sort({ sortOrder: 1 }).select('-products').lean(),
    queryProducts({ ...base, sort: 'newest' }),
    queryProducts({ ...base, sort: 'popular' }),
    queryProducts({ ...base, sort: 'rating', rating: 4 }),
    pincode ? vendorsServing(pincode) : null,
  ]);
  const restaurants = nearby ? await restaurantCards(nearby.list.slice(0, 12)) : [];
  return ok(res, {
    banners, carousels, categories, collections, restaurants,
    newArrivals: newArrivals.items, bestSellers: bestSellers.items, topRated: topRated.items,
    serviceable: pincode ? nearby.list.length > 0 : undefined,
    location: nearby?.ctx ?? undefined,
  });
};

exports.listBanners = async (req, res) => ok(res, await Banner.find({ isActive: true, ...(req.query.position ? { position: String(req.query.position) } : {}) }).sort({ displayOrder: 1 }));
exports.listCarousels = async (req, res) => ok(res, await Carousel.find({ isActive: true }).sort({ displayOrder: 1 }));
exports.listReels = async (req, res) => ok(res, await Reel.find({ isActive: true }).sort({ createdAt: -1 }));

exports.listCollections = async (req, res) =>
  ok(res, await Collection.find({ isActive: true, ...(req.query.featured === 'true' ? { isFeatured: true } : {}) }).sort({ sortOrder: 1 }).select('-products'));

exports.getCollection = async (req, res) => {
  const collection = await Collection.findOne({ slug: req.params.slug.toLowerCase(), isActive: true }).lean();
  if (!collection) throw ApiError.notFound('Collection not found');
  const base = collection.type === 'auto'
    ? { tags: collection.tag }
    : { _id: { $in: collection.products || [] } };
  const { items, meta } = await queryProducts(req.query, base);
  const { products, ...info } = collection;
  return res.json({ success: true, message: 'Success', data: { collection: info, products: items }, pagination: meta });
};

exports.queryProducts = queryProducts;

/* ------------------------- public config & stores ------------------------- */
// Lets the frontend show real shipping / payment rules instead of hard-coding them.
exports.config = async (req, res) =>
  ok(res, {
    currency: 'INR',
    shippingFee: env.SHIPPING_FEE,
    freeShippingAbove: env.FREE_SHIPPING_ABOVE,
    codMaxAmount: env.COD_MAX_AMOUNT,
    onlinePaymentsEnabled: env.razorpayEnabled,
    paymentWindowMinutes: env.PAYMENT_EXPIRY_MINUTES,
  });

