const mongoose = require('mongoose');
const Order = require('../models/Order');
const Product = require('../models/Product');
const Payout = require('../models/Payout');
const Refund = require('../models/Refund');
const User = require('../models/User');
const Vendor = require('../models/Vendor');
const { ORDER_STATUS, PAYMENT_MODE, PAYMENT_STATUS } = require('../constants');
const { round2 } = require('../utils/helpers');

const oid = (id) => new mongoose.Types.ObjectId(String(id));
const ACTIVE_STATUSES = [ORDER_STATUS.PENDING, ORDER_STATUS.PROCESSING, ORDER_STATUS.PACKED, ORDER_STATUS.SHIPPED, ORDER_STATUS.OUT_FOR_DELIVERY];
const PAID_STATES = [PAYMENT_STATUS.PAID, PAYMENT_STATUS.PARTIALLY_REFUNDED];
// COD orders are real from the start; online orders only once paid
const PAYMENT_OK = { $or: [{ paymentMode: PAYMENT_MODE.COD }, { paymentStatus: { $in: PAID_STATES } }] };

const defaultRange = (range, days = 30) => range || { $gte: new Date(Date.now() - days * 86400000) };

/** Revenue of delivered orders. Revenue is only counted once an order is delivered. */
async function deliveredSummary(match = {}, range = null) {
  const [row] = await Order.aggregate([
    { $match: { ...match, orderStatus: ORDER_STATUS.DELIVERED, ...(range ? { deliveredAt: range } : {}) } },
    {
      $group: {
        _id: null,
        orders: { $sum: 1 },
        earnings: { $sum: '$vendorEarning' },
        commission: { $sum: '$commissionTotal' },
        shipping: { $sum: '$shippingFee' },
      },
    },
  ]);
  const r = row || { orders: 0, earnings: 0, commission: 0, shipping: 0 };
  return {
    orders: r.orders,
    grossSales: round2(r.earnings + r.commission - r.shipping), // product sales value
    commission: round2(r.commission),
    earnings: round2(r.earnings), // what the vendor(s) keep (incl. shipping fee)
  };
}

async function salesByDay(match, range) {
  const rows = await Order.aggregate([
    { $match: { ...match, orderStatus: ORDER_STATUS.DELIVERED, deliveredAt: range } },
    {
      $group: {
        _id: { $dateToString: { format: '%Y-%m-%d', date: '$deliveredAt' } },
        orders: { $sum: 1 },
        earnings: { $sum: '$vendorEarning' },
        commission: { $sum: '$commissionTotal' },
      },
    },
    { $sort: { _id: 1 } },
  ]);
  return rows.map((r) => ({ date: r._id, orders: r.orders, earnings: round2(r.earnings), commission: round2(r.commission) }));
}

async function topProducts(match, range, limit = 5) {
  return Order.aggregate([
    { $match: { ...match, orderStatus: ORDER_STATUS.DELIVERED, deliveredAt: range } },
    { $unwind: '$items' },
    { $match: { 'items.status': 'active' } },
    {
      $group: {
        _id: '$items.product',
        name: { $first: '$items.name' },
        image: { $first: '$items.image' },
        quantity: { $sum: '$items.quantity' },
        sales: { $sum: '$items.lineTotal' },
      },
    },
    { $sort: { sales: -1 } },
    { $limit: limit },
    { $project: { _id: 0, productId: '$_id', name: 1, image: 1, quantity: 1, sales: { $round: ['$sales', 2] } } },
  ]);
}

async function ordersByStatus(match) {
  const rows = await Order.aggregate([{ $match: match }, { $group: { _id: '$orderStatus', count: { $sum: 1 } } }]);
  return Object.fromEntries(Object.values(ORDER_STATUS).map((s) => [s, rows.find((r) => r._id === s)?.count || 0]));
}

async function lowStockCount(match = {}) {
  const [row] = await Product.aggregate([
    { $match: match },
    { $unwind: '$variants' },
    { $match: { 'variants.isActive': true, $expr: { $lte: ['$variants.stock', '$variants.lowStockThreshold'] } } },
    { $group: { _id: null, lowStock: { $sum: 1 }, outOfStock: { $sum: { $cond: [{ $eq: ['$variants.stock', 0] }, 1, 0] } } } },
  ]);
  return { lowStock: row?.lowStock || 0, outOfStock: row?.outOfStock || 0 };
}

async function productsByStatus(match = {}) {
  const rows = await Product.aggregate([{ $match: match }, { $group: { _id: '$status', count: { $sum: 1 } } }]);
  const out = { total: 0, pending: 0, approved: 0, rejected: 0 };
  rows.forEach((r) => { out[r._id] = r.count; out.total += r.count; });
  return out;
}

/* -------------------------------- vendor --------------------------------- */

async function vendorDashboard(vendorId, query = {}, range = null) {
  const match = { vendor: oid(vendorId) };
  const period = defaultRange(range);

  const [periodSummary, allTime, payoutRows, pendingRows, statuses, products, stock, chart, top, recent] = await Promise.all([
    deliveredSummary(match, period),
    deliveredSummary(match),
    Payout.aggregate([{ $match: { vendor: oid(vendorId) } }, { $group: { _id: null, total: { $sum: '$amount' } } }]),
    Order.aggregate([
      { $match: { ...match, orderStatus: { $in: ACTIVE_STATUSES }, ...PAYMENT_OK } },
      { $group: { _id: null, total: { $sum: '$vendorEarning' }, orders: { $sum: 1 } } },
    ]),
    ordersByStatus(match),
    productsByStatus({ vendor: oid(vendorId) }),
    lowStockCount({ vendor: oid(vendorId) }),
    salesByDay(match, period),
    topProducts(match, period),
    Order.find(match).sort({ createdAt: -1 }).limit(5).select('orderNumber orderStatus totalAmount vendorEarning paymentMode createdAt').lean(),
  ]);

  const paidOut = round2(payoutRows[0]?.total || 0);
  return {
    period: { from: period.$gte || null, to: period.$lte || null },
    revenue: periodSummary, // within the selected period (default: last 30 days)
    wallet: {
      lifetimeEarnings: allTime.earnings,
      paidOut,
      availableBalance: round2(allTime.earnings - paidOut), // delivered earnings not yet paid out
      pendingEarnings: round2(pendingRows[0]?.total || 0), // orders still in progress
      pendingOrders: pendingRows[0]?.orders || 0,
    },
    orders: statuses,
    products,
    inventory: stock,
    salesChart: chart,
    topProducts: top,
    recentOrders: recent,
  };
}

/* --------------------------------- admin --------------------------------- */

async function adminDashboard(range = null) {
  const period = defaultRange(range);

  const [usersRows, vendorRows, products, statuses, periodSummary, allTime, chart, top, refundRows, pendingRefunds, payoutRows, stock, topVendors] = await Promise.all([
    User.aggregate([{ $group: { _id: '$role', count: { $sum: 1 } } }]),
    Vendor.aggregate([{ $group: { _id: '$status', count: { $sum: 1 } } }]),
    productsByStatus(),
    ordersByStatus({}),
    deliveredSummary({}, period),
    deliveredSummary({}),
    salesByDay({}, period),
    topProducts({}, period),
    Refund.aggregate([{ $match: { status: 'processed' } }, { $group: { _id: null, total: { $sum: '$amount' } } }]),
    Refund.countDocuments({ status: { $in: ['pending', 'failed'] } }),
    Payout.aggregate([{ $group: { _id: null, total: { $sum: '$amount' } } }]),
    lowStockCount(),
    Order.aggregate([
      { $match: { orderStatus: ORDER_STATUS.DELIVERED, deliveredAt: period } },
      { $group: { _id: '$vendor', orders: { $sum: 1 }, earnings: { $sum: '$vendorEarning' }, commission: { $sum: '$commissionTotal' } } },
      { $sort: { earnings: -1 } },
      { $limit: 5 },
      { $lookup: { from: 'vendors', localField: '_id', foreignField: '_id', as: 'vendor' } },
      { $unwind: '$vendor' },
      { $project: { _id: 0, vendorId: '$_id', storeName: '$vendor.storeName', orders: 1, earnings: { $round: ['$earnings', 2] }, commission: { $round: ['$commission', 2] } } },
    ]),
  ]);

  const countBy = (rows, keys) => Object.fromEntries(keys.map((k) => [k, rows.find((r) => r._id === k)?.count || 0]));
  const paidToVendors = round2(payoutRows[0]?.total || 0);

  return {
    period: { from: period.$gte || null, to: period.$lte || null },
    users: countBy(usersRows, ['customer', 'vendor', 'admin']),
    vendors: countBy(vendorRows, ['pending', 'approved', 'rejected', 'suspended']),
    products,
    orders: statuses,
    revenue: { ...periodSummary, lifetime: allTime },
    payouts: { paidToVendors, owedToVendors: round2(allTime.earnings - paidToVendors) },
    refunds: { totalRefunded: round2(refundRows[0]?.total || 0), needingAttention: pendingRefunds },
    inventory: stock,
    salesChart: chart,
    topProducts: top,
    topVendors,
  };
}

/** Per-vendor numbers for the admin vendors table. */
async function vendorStats(vendorIds) {
  const ids = vendorIds.map(oid);
  const [productRows, orderRows, payoutRows] = await Promise.all([
    Product.aggregate([{ $match: { vendor: { $in: ids } } }, { $group: { _id: '$vendor', products: { $sum: 1 }, approved: { $sum: { $cond: [{ $eq: ['$status', 'approved'] }, 1, 0] } } } }]),
    Order.aggregate([
      { $match: { vendor: { $in: ids } } },
      {
        $group: {
          _id: '$vendor',
          orders: { $sum: 1 },
          deliveredOrders: { $sum: { $cond: [{ $eq: ['$orderStatus', 'delivered'] }, 1, 0] } },
          earnings: { $sum: { $cond: [{ $eq: ['$orderStatus', 'delivered'] }, '$vendorEarning', 0] } },
          commission: { $sum: { $cond: [{ $eq: ['$orderStatus', 'delivered'] }, '$commissionTotal', 0] } },
        },
      },
    ]),
    Payout.aggregate([{ $match: { vendor: { $in: ids } } }, { $group: { _id: '$vendor', paidOut: { $sum: '$amount' } } }]),
  ]);

  const map = {};
  ids.forEach((id) => { map[String(id)] = { products: 0, approvedProducts: 0, orders: 0, deliveredOrders: 0, revenue: 0, commission: 0, paidOut: 0, balance: 0 }; });
  productRows.forEach((r) => { Object.assign(map[String(r._id)], { products: r.products, approvedProducts: r.approved }); });
  orderRows.forEach((r) => { Object.assign(map[String(r._id)], { orders: r.orders, deliveredOrders: r.deliveredOrders, revenue: round2(r.earnings), commission: round2(r.commission) }); });
  payoutRows.forEach((r) => { map[String(r._id)].paidOut = round2(r.paidOut); });
  Object.values(map).forEach((m) => { m.balance = round2(m.revenue - m.paidOut); });
  return map;
}

async function vendorBalance(vendorId) {
  const [allTime, payoutRows] = await Promise.all([
    deliveredSummary({ vendor: oid(vendorId) }),
    Payout.aggregate([{ $match: { vendor: oid(vendorId) } }, { $group: { _id: null, total: { $sum: '$amount' } } }]),
  ]);
  const paidOut = round2(payoutRows[0]?.total || 0);
  return { lifetimeEarnings: allTime.earnings, paidOut, availableBalance: round2(allTime.earnings - paidOut) };
}

module.exports = { vendorDashboard, adminDashboard, vendorStats, vendorBalance, PAYMENT_OK };
