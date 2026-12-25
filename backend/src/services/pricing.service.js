const Product = require('../models/Product');
const Vendor = require('../models/Vendor');
const env = require('../config/env');
const ApiError = require('../utils/ApiError');
const { round2 } = require('../utils/helpers');
const { PRODUCT_STATUS } = require('../constants');
const { isLive } = require('../utils/vendor');
const { servesPincode } = require('./serviceability.service');
const { lookupPincode } = require('./geo.service');
const couponService = require('./coupon.service');

/** Spreads `total` over `weights` so the parts always add up exactly. */
function allocate(total, weights) {
  const sum = weights.reduce((a, b) => a + b, 0);
  let remaining = round2(total);
  return weights.map((w, i) => {
    if (i === weights.length - 1) return round2(remaining);
    const part = sum > 0 ? round2((total * w) / sum) : 0;
    remaining = round2(remaining - part);
    return part;
  });
}

const sellingPrice = (v) => (v.discountedPrice > 0 ? v.discountedPrice : v.price);

/**
 * Builds a priced, stock-checked checkout from cart items.
 * Prices ALWAYS come from the database, never from the client.
 * items: [{ productId, variantId?, quantity }]
 */
async function buildCheckout({ userId, items, couponCode, pincode }) {
  // merge duplicate lines
  const merged = new Map();
  for (const it of items) {
    const key = `${it.productId}:${it.variantId || ''}`;
    const prev = merged.get(key);
    if (prev) prev.quantity += it.quantity; else merged.set(key, { ...it });
  }
  const wanted = [...merged.values()];

  const products = await Product.find({ _id: { $in: wanted.map((w) => w.productId) } });
  const byId = new Map(products.map((p) => [String(p._id), p]));
  const vendors = await Vendor.find({ _id: { $in: [...new Set(products.map((p) => String(p.vendor)))] } });
  const vendorById = new Map(vendors.map((v) => [String(v._id), v]));

  const groupsMap = new Map();
  const geoCtx = pincode ? await lookupPincode(pincode) : null;

  for (const w of wanted) {
    const product = byId.get(String(w.productId));
    if (!product) throw ApiError.notFound('A product in your cart no longer exists', 'PRODUCT_NOT_FOUND');
    const vendor = vendorById.get(String(product.vendor));
    if (product.status !== PRODUCT_STATUS.APPROVED || !product.isActive || !vendor || !isLive(vendor)) {
      throw ApiError.conflict(`"${product.name}" is currently unavailable`, 'PRODUCT_UNAVAILABLE');
    }
    if (vendor.operating?.acceptingOrders === false) {
      throw ApiError.conflict(`${vendor.storeName} is not accepting orders right now`, 'VENDOR_CLOSED');
    }
    if (pincode && !servesPincode(vendor, pincode, geoCtx).serves) {
      throw ApiError.conflict(`${vendor.storeName} does not deliver to pincode ${pincode}`, 'NOT_SERVICEABLE');
    }
    const trackStock = product.trackStock !== false;

    let variant;
    if (w.variantId) {
      variant = product.variants.id(w.variantId);
    } else {
      const activeVariants = product.variants.filter((v) => v.isActive);
      if (activeVariants.length === 1) [variant] = activeVariants;
      else throw ApiError.badRequest(`Please choose a variant for "${product.name}"`, 'VARIANT_REQUIRED');
    }
    if (!variant || !variant.isActive) throw ApiError.conflict(`Selected variant of "${product.name}" is unavailable`, 'VARIANT_UNAVAILABLE');
    if (trackStock && variant.stock < w.quantity) {
      throw ApiError.conflict(
        variant.stock > 0 ? `Only ${variant.stock} unit(s) of "${product.name}" (${variant.label}) available` : `"${product.name}" (${variant.label}) is out of stock`,
        'OUT_OF_STOCK',
      );
    }

    const unitPrice = sellingPrice(variant);
    const rate = vendor.commissionRate ?? env.DEFAULT_COMMISSION_RATE;
    const lineTotal = round2(unitPrice * w.quantity);
    const useOwn = !variant.useProductImages && variant.images?.length;

    const line = {
      product: product._id,
      variant: variant._id,
      vendor: vendor._id,
      name: product.name,
      variantLabel: variant.label,
      trackStock,
      image: (useOwn ? variant.images[0].url : product.images[0]?.url) || '',
      price: variant.price,
      unitPrice,
      quantity: w.quantity,
      lineTotal,
      discountShare: 0,
      commissionRate: rate,
      commissionAmount: round2((lineTotal * rate) / 100),
    };

    const key = String(vendor._id);
    if (!groupsMap.has(key)) groupsMap.set(key, { vendor, lines: [] });
    groupsMap.get(key).lines.push(line);
  }

  const groups = [...groupsMap.values()];
  groups.forEach((g) => { g.subtotal = round2(g.lines.reduce((s, l) => s + l.lineTotal, 0)); });
  const subtotal = round2(groups.reduce((s, g) => s + g.subtotal, 0));

  // coupon (platform-funded), spread proportionally across vendors and lines
  let coupon = null;
  let discount = 0;
  if (couponCode) {
    ({ coupon, discount } = await couponService.evaluate(couponCode, userId, subtotal));
    const groupShares = allocate(discount, groups.map((g) => g.subtotal));
    groups.forEach((g, gi) => {
      g.discount = groupShares[gi];
      const lineShares = allocate(g.discount, g.lines.map((l) => l.lineTotal));
      g.lines.forEach((l, li) => { l.discountShare = lineShares[li]; });
    });
  } else {
    groups.forEach((g) => { g.discount = 0; });
  }

  // each restaurant can set its own minimum order and delivery fee
  for (const g of groups) {
    const min = g.vendor.deliveryTerms?.minOrderValue || 0;
    if (g.subtotal < min) throw ApiError.badRequest(`Minimum order for ${g.vendor.storeName} is ₹${min}`, 'MIN_ORDER');
  }

  // shipping is charged per vendor shipment
  groups.forEach((g) => {
    const fee = g.vendor.deliveryTerms?.fee ?? env.SHIPPING_FEE;
    g.shippingFee = g.subtotal >= env.FREE_SHIPPING_ABOVE ? 0 : fee;
    g.total = round2(g.subtotal - g.discount + g.shippingFee);
  });
  const shippingFee = round2(groups.reduce((s, g) => s + g.shippingFee, 0));

  return {
    groups,
    subtotal,
    discount,
    shippingFee,
    total: round2(subtotal - discount + shippingFee),
    coupon,
    couponCode: coupon ? coupon.code : '',
  };
}

/** Public-safe view of a checkout for the preview endpoint. */
function toPreview(checkout) {
  return {
    subtotal: checkout.subtotal,
    discount: checkout.discount,
    shippingFee: checkout.shippingFee,
    total: checkout.total,
    couponCode: checkout.couponCode,
    shipments: checkout.groups.map((g) => ({
      vendor: { id: g.vendor._id, storeName: g.vendor.storeName, slug: g.vendor.slug },
      subtotal: g.subtotal,
      discount: g.discount,
      shippingFee: g.shippingFee,
      total: g.total,
      items: g.lines.map((l) => ({
        productId: l.product, variantId: l.variant, name: l.name, variantLabel: l.variantLabel,
        image: l.image, price: l.price, unitPrice: l.unitPrice, quantity: l.quantity, lineTotal: l.lineTotal,
      })),
    })),
  };
}

module.exports = { buildCheckout, toPreview, allocate, sellingPrice };
