const mongoose = require('mongoose');
const Category = require('../models/Category');
const SubCategory = require('../models/SubCategory');
const Vendor = require('../models/Vendor');
const { escapeRegex } = require('../utils/helpers');

const isObjectId = (v) => mongoose.isValidObjectId(v) && String(v).length === 24;

/** Fields returned in product listings (the long description is only on the detail page). */
const PRODUCT_LIST_SELECT = '-description -__v';

/** Removes internal fields and adds convenience flags for customer-facing responses. */
function publicProduct(doc) {
  const p = typeof doc.toJSON === 'function' ? doc.toJSON() : doc;
  p.variants = (p.variants || []).filter((v) => v.isActive !== false).map((v) => {
    const { lowStockThreshold, ...rest } = v;
    return { ...rest, inStock: v.stock > 0 };
  });
  p.inStock = p.variants.some((v) => v.inStock);
  delete p.vendorActive;
  delete p.rejectionReason;
  return p;
}

/** Resolves a category given as ObjectId or slug. */
async function resolveCategoryId(value) {
  if (isObjectId(value)) return value;
  const c = await Category.findOne({ slug: String(value).toLowerCase() }).select('_id');
  return c ? c._id : null;
}

async function resolveSubCategoryIds(value) {
  if (isObjectId(value)) return [value];
  const subs = await SubCategory.find({ slug: String(value).toLowerCase() }).select('_id');
  return subs.map((s) => s._id);
}

async function resolveVendorId(value) {
  if (isObjectId(value)) return value;
  const v = await Vendor.findOne({ slug: String(value).toLowerCase() }).select('_id');
  return v ? v._id : null;
}

/** Builds the Mongo filter + sort for the public product listing. */
async function buildProductQuery(query, baseFilter = {}) {
  const filter = { status: 'approved', isActive: true, vendorActive: true, ...baseFilter };
  const none = { filter: { _id: null }, sort: {} }; // matches nothing

  if (query.q) {
    const rx = new RegExp(escapeRegex(query.q), 'i');
    filter.$or = [{ name: rx }, { brand: rx }, { tags: rx }];
  }
  if (query.category) {
    const id = await resolveCategoryId(query.category);
    if (!id) return none;
    filter.category = id;
  }
  if (query.subCategory) {
    const ids = await resolveSubCategoryIds(query.subCategory);
    if (!ids.length) return none;
    filter.subCategory = { $in: ids };
  }
  if (query.vendor) {
    const id = await resolveVendorId(query.vendor);
    if (!id) return none;
    filter.vendor = id;
  }
  if (query.tag) filter.tags = query.tag;
  if (query.minPrice !== undefined) filter.maxSellingPrice = { $gte: query.minPrice };
  if (query.maxPrice !== undefined) filter.minSellingPrice = { $lte: query.maxPrice };
  if (query.rating) filter.ratingAvg = { $gte: query.rating };
  if (query.inStock) filter.variants = { $elemMatch: { isActive: true, stock: { $gt: 0 } } };

  const sorts = {
    newest: { createdAt: -1 },
    price_asc: { minSellingPrice: 1, _id: 1 },
    price_desc: { minSellingPrice: -1, _id: 1 },
    popular: { soldCount: -1, _id: 1 },
    rating: { ratingAvg: -1, ratingCount: -1, _id: 1 },
  };
  return { filter, sort: sorts[query.sort] || sorts.newest };
}

module.exports = {
  isObjectId, PRODUCT_LIST_SELECT, publicProduct, buildProductQuery, resolveVendorId, resolveCategoryId,
};
