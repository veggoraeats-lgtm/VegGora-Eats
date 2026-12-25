const Product = require('../models/Product');
const StockMovement = require('../models/StockMovement');
const Vendor = require('../models/Vendor');
const ApiError = require('../utils/ApiError');
const logger = require('../utils/logger');
const { STOCK_REASON } = require('../constants');
const { notify } = require('./notification.service');

/**
 * A "line" is { product, variant, quantity, vendor, name, order? } where
 * product/variant/vendor/order are ObjectIds.
 *
 * Stock changes are single atomic updates guarded by `stock >= quantity`,
 * so two buyers can never oversell the same variant, even under load.
 */

async function logMovements(rows) {
  if (!rows.length) return;
  try { await StockMovement.insertMany(rows); } catch (err) { logger.warn('stock ledger write failed:', err.message); }
}

async function alertLowStock(items) {
  for (const it of items) {
    // eslint-disable-next-line no-await-in-loop
    const vendor = await Vendor.findById(it.vendor).select('user');
    if (vendor) {
      // eslint-disable-next-line no-await-in-loop
      await notify(vendor.user, {
        title: it.after === 0 ? 'Out of stock' : 'Low stock',
        message: `${it.name} (${it.label}) has ${it.after} left`,
        type: 'stock',
        link: '/vendor/inventory',
        meta: { productId: it.product, variantId: it.variant },
      });
    }
  }
}

async function restoreSilently(lines, reason) {
  for (const l of lines) {
    // eslint-disable-next-line no-await-in-loop
    await Product.updateOne(
      { _id: l.product, 'variants._id': l.variant },
      l.trackStock === false ? { $inc: { soldCount: -l.quantity } } : { $inc: { 'variants.$.stock': l.quantity, soldCount: -l.quantity } },
    );
  }
  logger.info(`rolled back ${lines.length} stock reservation(s) (${reason})`);
}

/** Atomically reserves stock for all lines, or none (rolls back on first failure). */
async function reserveStock(lines) {
  const reserved = [];
  const rows = [];
  const low = [];

  for (const l of lines) {
    if (l.trackStock === false) { // made-to-order items: nothing to deplete, only count the sale
      // eslint-disable-next-line no-await-in-loop
      await Product.updateOne({ _id: l.product }, { $inc: { soldCount: l.quantity } });
      reserved.push(l);
      continue;
    }
    // eslint-disable-next-line no-await-in-loop
    const doc = await Product.findOneAndUpdate(
      { _id: l.product, variants: { $elemMatch: { _id: l.variant, isActive: true, stock: { $gte: l.quantity } } } },
      { $inc: { 'variants.$.stock': -l.quantity, soldCount: l.quantity } },
      { new: true, projection: { variants: 1, vendor: 1, name: 1 } },
    );
    if (!doc) {
      await restoreSilently(reserved, 'reservation failed');
      throw ApiError.conflict(`"${l.name}" is out of stock or has less quantity than requested`, 'OUT_OF_STOCK');
    }
    reserved.push(l);
    const v = doc.variants.id(l.variant);
    rows.push({
      product: l.product, variant: l.variant, vendor: doc.vendor, change: -l.quantity,
      before: v.stock + l.quantity, after: v.stock, reason: STOCK_REASON.SALE, order: l.order,
    });
    if (v.stock <= v.lowStockThreshold) {
      low.push({ vendor: doc.vendor, name: doc.name, label: v.label, after: v.stock, product: doc._id, variant: v._id });
    }
  }
  await logMovements(rows);
  alertLowStock(low).catch(() => {});
  return reserved;
}

/** Returns stock to inventory (cancellation, RTO, expired payment). */
async function restoreStock(lines, reason = STOCK_REASON.CANCEL_RESTOCK, { userId } = {}) {
  const rows = [];
  for (const l of lines) {
    if (l.trackStock === false) {
      // eslint-disable-next-line no-await-in-loop
      await Product.updateOne({ _id: l.product }, { $inc: { soldCount: -l.quantity } });
      continue;
    }
    // eslint-disable-next-line no-await-in-loop
    const doc = await Product.findOneAndUpdate(
      { _id: l.product, 'variants._id': l.variant },
      { $inc: { 'variants.$.stock': l.quantity, soldCount: -l.quantity } },
      { new: true, projection: { variants: 1, vendor: 1 } },
    );
    if (!doc) continue; // product was hard-deleted
    const v = doc.variants.id(l.variant);
    rows.push({
      product: l.product, variant: l.variant, vendor: doc.vendor, change: l.quantity,
      before: v.stock - l.quantity, after: v.stock, reason, order: l.order, createdBy: userId,
    });
  }
  await logMovements(rows);
}

/** Manual stock correction by a vendor/admin. mode: 'set' | 'add' (add may be negative). */
async function adjustStock({ productId, variantId, vendorId, mode, quantity, note, userId }) {
  const filter = { _id: productId, ...(vendorId ? { vendor: vendorId } : {}) };
  const product = await Product.findOne(filter);
  if (!product) throw ApiError.notFound('Product not found');
  const variant = product.variants.id(variantId);
  if (!variant) throw ApiError.notFound('Variant not found');

  const before = variant.stock;
  const target = mode === 'set' ? quantity : before + quantity;
  if (target < 0) throw ApiError.badRequest('Stock cannot go below zero', 'INVALID_STOCK');

  const updated = await Product.findOneAndUpdate(
    { _id: productId, variants: { $elemMatch: { _id: variantId, stock: before } } },
    { $set: { 'variants.$.stock': target } },
    { new: true },
  );
  if (!updated) throw ApiError.conflict('Stock changed while you were editing, please retry', 'STOCK_CONFLICT');

  await logMovements([{
    product: product._id, variant: variant._id, vendor: product.vendor, change: target - before,
    before, after: target, reason: STOCK_REASON.MANUAL, note, createdBy: userId,
  }]);
  return { productId, variantId, before, after: target };
}

module.exports = { reserveStock, restoreStock, adjustStock };
