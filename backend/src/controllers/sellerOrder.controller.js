/**
 * Order management shared by vendors (scoped to their own orders) and admins (all orders).
 * `makeSellerOrderController` returns the handlers for one of the two audiences.
 */
const Order = require('../models/Order');
const Refund = require('../models/Refund');
const ApiError = require('../utils/ApiError');
const { ok, paginated } = require('../utils/response');
const { getPagination, pageMeta, escapeRegex, parseDateRange } = require('../utils/helpers');
const orderService = require('../services/order.service');

// Vendors never see online orders that were not paid (they are just held stock)
const VENDOR_VISIBLE = { $or: [{ paymentMode: 'COD' }, { paymentStatus: { $in: ['paid', 'partially_refunded', 'refunded'] } }] };

function makeSellerOrderController({ audience }) {
  const isVendor = audience === 'vendor';
  const scope = (req) => (isVendor ? { vendor: req.vendor._id, ...VENDOR_VISIBLE } : {});

  const populate = [
    { path: 'vendor', select: 'storeName slug' },
    { path: 'customer', select: 'name email mobile' },
  ];

  const find = async (req) => {
    const order = await Order.findOne({ _id: req.params.id, ...scope(req) });
    if (!order) throw ApiError.notFound('Order not found');
    return order;
  };

  return {
    list: async (req, res) => {
      const { page, limit, skip } = getPagination(req.query);
      const q = req.query;
      const filter = { ...scope(req) };
      if (q.status) filter.orderStatus = q.status;
      if (q.paymentMode) filter.paymentMode = q.paymentMode;
      if (!isVendor && q.vendor) filter.vendor = q.vendor;
      if (q.q) filter.orderNumber = new RegExp(escapeRegex(q.q), 'i');
      const range = parseDateRange(q);
      if (range) filter.createdAt = range;

      const [items, total] = await Promise.all([
        Order.find(filter).populate(populate).sort({ createdAt: -1 }).skip(skip).limit(limit),
        Order.countDocuments(filter),
      ]);
      return paginated(res, items, pageMeta(total, page, limit));
    },

    get: async (req, res) => {
      const order = await find(req);
      await order.populate(populate);
      const refunds = await Refund.find({ order: order._id }).sort({ createdAt: -1 });
      return ok(res, { order, refunds });
    },

    updateStatus: async (req, res) => {
      const order = await find(req);
      const { status, note, courierName, trackingId, trackingUrl, expectedDelivery, rtoReason } = req.body;
      const tracking = courierName || trackingId || trackingUrl ? { courierName, trackingId, trackingUrl } : undefined;
      const result = await orderService.updateStatus(order, status, {
        by: audience, note, tracking, expectedDelivery, rtoReason,
      });
      return ok(res, { order: result.order, refund: result.refund }, `Order marked as ${status.replace(/_/g, ' ')}`);
    },

    cancel: async (req, res) => {
      const order = await find(req);
      const result = await orderService.cancelOrder(order, { ...req.body, by: audience, userId: req.user._id });
      return ok(res, {
        order: result.order, cancelledAmount: result.cancelledAmount, refund: result.refund,
      }, result.refund ? 'Cancelled and refund initiated' : 'Cancelled');
    },
  };
}

module.exports = { makeSellerOrderController, VENDOR_VISIBLE };
