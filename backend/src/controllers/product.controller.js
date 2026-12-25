/** Product management for vendors (own products) and admins (any product). */
const Product = require('../models/Product');
const Category = require('../models/Category');
const SubCategory = require('../models/SubCategory');
const Order = require('../models/Order');
const StockMovement = require('../models/StockMovement');
const env = require('../config/env');
const ApiError = require('../utils/ApiError');
const { ok, created, paginated } = require('../utils/response');
const { uniqueSlug, getPagination, pageMeta, escapeRegex } = require('../utils/helpers');
const { isLive } = require('../utils/vendor');
const { PRODUCT_STATUS, STOCK_REASON } = require('../constants');
const { destroyImages, removedImages } = require('../services/upload.service');
const { notifyAdmins, notify } = require('../services/notification.service');
const Vendor = require('../models/Vendor');
const { publicProduct } = require('./_shared');

const POPULATE = [
  { path: 'vendor', select: 'storeName slug' },
  { path: 'category', select: 'name slug' },
  { path: 'subCategory', select: 'name slug' },
];

const withStock = (p) => ({ ...publicProductAdmin(p), totalStock: p.variants.reduce((s, v) => s + (v.isActive ? v.stock : 0), 0) });
function publicProductAdmin(doc) { return typeof doc.toJSON === 'function' ? doc.toJSON() : doc; }

async function assertCategoryPair(categoryId, subCategoryId) {
  const [cat, sub] = await Promise.all([Category.exists({ _id: categoryId }), SubCategory.findOne({ _id: subCategoryId, category: categoryId }).select('_id')]);
  if (!cat) throw ApiError.badRequest('Category does not exist', 'INVALID_CATEGORY');
  if (!sub) throw ApiError.badRequest('Sub-category does not belong to the selected category', 'INVALID_SUBCATEGORY');
}

/** Updates existing variants in place (never touching stock) and appends new ones. */
function mergeVariants(product, incoming) {
  const existing = new Map(product.variants.map((v) => [String(v._id), v]));
  const result = [];
  for (const inc of incoming) {
    if (inc._id) {
      const v = existing.get(String(inc._id));
      if (!v) throw ApiError.badRequest(`Unknown variant ${inc._id}`, 'INVALID_VARIANT');
      ['label', 'price', 'discountedPrice', 'lowStockThreshold', 'images', 'useProductImages', 'isActive'].forEach((k) => {
        if (inc[k] !== undefined) v[k] = inc[k];
      });
      result.push(v);
    } else {
      result.push({
        label: inc.label, price: inc.price, discountedPrice: inc.discountedPrice || 0,
        stock: inc.stock || 0, lowStockThreshold: inc.lowStockThreshold ?? 5, images: inc.images || [],
        useProductImages: inc.useProductImages ?? true, isActive: inc.isActive ?? true,
      });
    }
  }
  product.variants = result;
}

async function logInitialStock(product, previousIds) {
  const rows = product.variants
    .filter((v) => !previousIds.has(String(v._id)) && v.stock > 0)
    .map((v) => ({ product: product._id, variant: v._id, vendor: product.vendor, change: v.stock, before: 0, after: v.stock, reason: STOCK_REASON.INITIAL }));
  if (rows.length) await StockMovement.insertMany(rows).catch(() => {});
}

/* ------------------------------ vendor side ------------------------------ */
exports.create = async (req, res) => {
  const body = req.body;
  await assertCategoryPair(body.category, body.subCategory);
  const approved = env.PRODUCT_AUTO_APPROVE;

  const product = new Product({
    ...body,
    slug: await uniqueSlug(Product, body.name),
    vendor: req.vendor._id,
    variants: body.variants.map((v) => ({ ...v, stock: v.stock || 0, discountedPrice: v.discountedPrice || 0 })),
    status: approved ? PRODUCT_STATUS.APPROVED : PRODUCT_STATUS.PENDING,
    vendorActive: isLive(req.vendor),
  });
  await product.save();
  await logInitialStock(product, new Set());

  if (!approved) {
    notifyAdmins({ title: 'Product awaiting approval', message: `${product.name} by ${req.vendor.storeName}`, type: 'product', link: '/admin/products?status=pending', meta: { productId: product._id } });
  }
  return created(res, product, approved ? 'Product published' : 'Product submitted for approval');
};

exports.listMine = async (req, res) => {
  const { page, limit, skip } = getPagination(req.query);
  const filter = { vendor: req.vendor._id };
  if (req.query.status) filter.status = req.query.status;
  if (req.query.q) filter.name = new RegExp(escapeRegex(req.query.q), 'i');
  const [items, total] = await Promise.all([
    Product.find(filter).populate(POPULATE.slice(1)).sort({ createdAt: -1 }).skip(skip).limit(limit),
    Product.countDocuments(filter),
  ]);
  return paginated(res, items.map(withStock), pageMeta(total, page, limit));
};

exports.getMine = async (req, res) => {
  const product = await Product.findOne({ _id: req.params.id, vendor: req.vendor._id }).populate(POPULATE.slice(1));
  if (!product) throw ApiError.notFound('Product not found');
  return ok(res, withStock(product));
};

exports.update = async (req, res) => {
  const product = await Product.findOne({ _id: req.params.id, vendor: req.vendor._id });
  if (!product) throw ApiError.notFound('Product not found');
  const ctx = await applyUpdate(product, req.body);
  // A rejected product that the vendor fixed goes back to the review queue
  if (product.status === PRODUCT_STATUS.REJECTED) {
    product.status = env.PRODUCT_AUTO_APPROVE ? PRODUCT_STATUS.APPROVED : PRODUCT_STATUS.PENDING;
    product.rejectionReason = '';
    if (!env.PRODUCT_AUTO_APPROVE) notifyAdmins({ title: 'Product resubmitted', message: product.name, type: 'product', link: '/admin/products?status=pending' });
  }
  await product.save();
  await afterUpdate(product, ctx, req.body);
  return ok(res, withStock(product), 'Product updated');
};

async function afterUpdate(product, { previousIds, oldImages }, body) {
  await logInitialStock(product, previousIds);
  if (body.images) destroyImages(removedImages(oldImages, body.images));
}

async function applyUpdate(product, body) {
  const { variants, images, category, subCategory, name, ...rest } = body;
  const targetCategory = category || product.category;
  const targetSub = subCategory || product.subCategory;
  if (category || subCategory) await assertCategoryPair(targetCategory, targetSub);

  const previousIds = new Set(product.variants.map((v) => String(v._id)));
  const oldImages = product.images.map((i) => ({ ...i.toObject() }));

  Object.assign(product, rest);
  if (category) product.category = category;
  if (subCategory) product.subCategory = subCategory;
  if (name && name !== product.name) {
    product.name = name;
    product.slug = await uniqueSlug(Product, name, product._id);
  }
  if (images) product.images = images;
  if (variants) mergeVariants(product, variants);

  await product.validate();
  return { previousIds, oldImages };
}

exports.toggleActive = async (req, res) => {
  const product = await Product.findOne({ _id: req.params.id, vendor: req.vendor._id });
  if (!product) throw ApiError.notFound('Product not found');
  product.isActive = req.body.isActive ?? !product.isActive;
  await product.save();
  return ok(res, { isActive: product.isActive }, product.isActive ? 'Product is now visible' : 'Product hidden from the store');
};

async function removeProduct(filter) {
  const product = await Product.findOne(filter);
  if (!product) throw ApiError.notFound('Product not found');
  if (await Order.exists({ 'items.product': product._id })) {
    throw ApiError.conflict('This product has orders and cannot be deleted. Hide it instead.', 'PRODUCT_HAS_ORDERS');
  }
  await product.deleteOne();
  destroyImages([...product.images, ...product.variants.flatMap((v) => v.images || [])]);
}

exports.remove = async (req, res) => {
  await removeProduct({ _id: req.params.id, vendor: req.vendor._id });
  return ok(res, null, 'Product deleted');
};

/* ------------------------------- admin side ------------------------------ */
exports.adminList = async (req, res) => {
  const { page, limit, skip } = getPagination(req.query);
  const filter = {};
  if (req.query.status) filter.status = req.query.status;
  if (req.query.vendor) filter.vendor = req.query.vendor;
  if (req.query.category) filter.category = req.query.category;
  if (req.query.q) filter.name = new RegExp(escapeRegex(req.query.q), 'i');
  const [items, total] = await Promise.all([
    Product.find(filter).populate(POPULATE).sort({ createdAt: -1 }).skip(skip).limit(limit),
    Product.countDocuments(filter),
  ]);
  return paginated(res, items.map(withStock), pageMeta(total, page, limit));
};

exports.adminGet = async (req, res) => {
  const product = await Product.findById(req.params.id).populate(POPULATE);
  if (!product) throw ApiError.notFound('Product not found');
  return ok(res, withStock(product));
};

/** Admin adds a product on behalf of a vendor (admins do not run a kitchen of their own). */
exports.adminCreate = async (req, res) => {
  const { vendor: vendorId, ...body } = req.body;
  const vendor = await Vendor.findById(vendorId);
  if (!vendor) throw ApiError.notFound('Vendor not found');
  if (vendor.status === 'rejected') throw ApiError.conflict('This vendor was rejected. Reactivate them first.', 'VENDOR_REJECTED');
  await assertCategoryPair(body.category, body.subCategory);

  const product = new Product({
    ...body,
    slug: await uniqueSlug(Product, body.name),
    vendor: vendor._id,
    variants: body.variants.map((v) => ({ ...v, stock: v.stock || 0, discountedPrice: v.discountedPrice || 0 })),
    status: PRODUCT_STATUS.APPROVED, // admin-created products need no further review
    vendorActive: isLive(vendor),
  });
  await product.save();
  await logInitialStock(product, new Set());
  notify(vendor.user, { title: 'A product was added to your menu', message: product.name, type: 'product', link: `/vendor/products/${product._id}` });
  return created(res, withStock(product), isLive(vendor) ? 'Product added' : 'Product added. It becomes visible once the vendor is live.');
};

exports.moderate = async (req, res) => {
  const { status, reason } = req.body;
  const product = await Product.findById(req.params.id);
  if (!product) throw ApiError.notFound('Product not found');
  product.status = status;
  product.rejectionReason = status === 'rejected' ? reason || 'Does not meet marketplace guidelines' : '';
  await product.save();
  const vendor = await Vendor.findById(product.vendor).select('user');
  if (vendor) {
    notify(vendor.user, {
      title: status === 'approved' ? 'Product approved' : 'Product rejected',
      message: status === 'approved' ? `${product.name} is now live` : `${product.name}: ${product.rejectionReason}`,
      type: 'product', link: `/vendor/products/${product._id}`,
    });
  }
  return ok(res, withStock(product), `Product ${status}`);
};

exports.adminUpdate = async (req, res) => {
  const product = await Product.findById(req.params.id);
  if (!product) throw ApiError.notFound('Product not found');
  const ctx = await applyUpdate(product, req.body);
  await product.save();
  await afterUpdate(product, ctx, req.body);
  return ok(res, withStock(product), 'Product updated');
};

exports.adminRemove = async (req, res) => {
  await removeProduct({ _id: req.params.id });
  return ok(res, null, 'Product deleted');
};

exports.publicProduct = publicProduct;
