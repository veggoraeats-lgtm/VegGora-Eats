/** Vendor panel: store profile, dashboard, inventory and payouts. */
const Vendor = require('../models/Vendor');
const Product = require('../models/Product');
const StockMovement = require('../models/StockMovement');
const Payout = require('../models/Payout');
const ApiError = require('../utils/ApiError');
const { ok, paginated } = require('../utils/response');
const { getPagination, pageMeta, escapeRegex, parseDateRange } = require('../utils/helpers');
const analytics = require('../services/analytics.service');
const inventory = require('../services/inventory.service');
const { destroyImages } = require('../services/upload.service');

const workflow = require('../services/vendorWorkflow.service');

/** Application / store profile: one record, saved as a draft and submitted when complete. */
exports.getApplication = async (req, res) => ok(res, { vendor: req.vendor, completeness: workflow.completeness(req.vendor) });

exports.saveApplication = async (req, res) => {
  const vendor = req.vendor;
  const oldImages = [vendor.logo, vendor.banner].filter((i) => i?.public_id);
  await workflow.saveDraft(vendor, req.body);
  const keep = new Set([vendor.logo?.public_id, vendor.banner?.public_id]);
  destroyImages(oldImages.filter((i) => !keep.has(i.public_id)));
  return ok(res, { vendor, completeness: workflow.completeness(vendor) }, 'Saved');
};

exports.submitApplication = async (req, res) => {
  const vendor = await workflow.submit(req.vendor, req.user);
  return ok(res, { vendor, completeness: workflow.completeness(vendor) }, 'Application submitted. Our team will review it shortly.');
};

exports.dashboard = async (req, res) => ok(res, await analytics.vendorDashboard(req.vendor._id, req.query, parseDateRange(req.query)));

/* ------------------------------- inventory ------------------------------- */
exports.inventoryList = async (req, res) => {
  const { page, limit, skip } = getPagination(req.query);
  const { q, stock } = req.query; // stock: low | out | in
  const variantMatch = { 'variants.isActive': true };
  if (stock === 'out') variantMatch['variants.stock'] = 0;
  if (stock === 'in') variantMatch['variants.stock'] = { $gt: 0 };
  if (stock === 'low') variantMatch.$expr = { $lte: ['$variants.stock', '$variants.lowStockThreshold'] };

  const base = [
    { $match: { vendor: req.vendor._id, ...(q ? { name: new RegExp(escapeRegex(q), 'i') } : {}) } },
    { $unwind: '$variants' },
    { $match: variantMatch },
  ];
  const [res2] = await Product.aggregate([
    ...base,
    {
      $facet: {
        items: [
          { $sort: { 'variants.stock': 1, name: 1 } },
          { $skip: skip },
          { $limit: limit },
          {
            $project: {
              _id: 0, productId: '$_id', name: 1, status: 1, image: { $arrayElemAt: ['$images.url', 0] },
              variantId: '$variants._id', variantLabel: '$variants.label',               stock: '$variants.stock', lowStockThreshold: '$variants.lowStockThreshold',
              price: '$variants.price', discountedPrice: '$variants.discountedPrice',
              isLow: { $lte: ['$variants.stock', '$variants.lowStockThreshold'] },
            },
          },
        ],
        total: [{ $count: 'n' }],
      },
    },
  ]);
  return paginated(res, res2.items, pageMeta(res2.total[0]?.n || 0, page, limit));
};

exports.adjustStock = async (req, res) => {
  const { productId, variantId } = req.params;
  const result = await inventory.adjustStock({
    productId, variantId, vendorId: req.vendor._id, ...req.body, userId: req.user._id,
  });
  return ok(res, result, 'Stock updated');
};

exports.stockMovements = async (req, res) => {
  const { page, limit, skip } = getPagination(req.query);
  const filter = { vendor: req.vendor._id };
  if (req.query.product) filter.product = req.query.product;
  const [items, total] = await Promise.all([
    StockMovement.find(filter).populate('product', 'name').sort({ createdAt: -1 }).skip(skip).limit(limit),
    StockMovement.countDocuments(filter),
  ]);
  return paginated(res, items, pageMeta(total, page, limit));
};

/* -------------------------------- payouts -------------------------------- */
exports.payouts = async (req, res) => {
  const { page, limit, skip } = getPagination(req.query);
  const filter = { vendor: req.vendor._id };
  const [items, total, balance] = await Promise.all([
    Payout.find(filter).sort({ paidAt: -1 }).skip(skip).limit(limit),
    Payout.countDocuments(filter),
    analytics.vendorBalance(req.vendor._id),
  ]);
  return res.json({ success: true, message: 'Success', data: items, balance, pagination: pageMeta(total, page, limit) });
};

exports.vendorOrFail = (vendor) => { if (!vendor) throw ApiError.notFound('Vendor not found'); };
