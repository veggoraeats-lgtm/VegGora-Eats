/** Customer-facing checkout, orders and payments. */
const Order = require('../models/Order');
const Payment = require('../models/Payment');
const Refund = require('../models/Refund');
const ApiError = require('../utils/ApiError');
const { ok, created, paginated } = require('../utils/response');
const { getPagination, pageMeta } = require('../utils/helpers');
const pricing = require('../services/pricing.service');
const orderService = require('../services/order.service');
const paymentService = require('../services/payment.service');
const gateway = require('../services/gateway.service');
const logger = require('../utils/logger');

const VENDOR_POPULATE = { path: 'vendor', select: 'storeName slug logo' };

exports.preview = async (req, res) => {
  const checkout = await pricing.buildCheckout({ userId: req.user._id, items: req.body.items, couponCode: req.body.couponCode });
  return ok(res, pricing.toPreview(checkout));
};

exports.place = async (req, res) => {
  const result = await orderService.placeOrder({ user: req.user, ...req.body });
  return created(res, result, req.body.paymentMode === 'COD' ? 'Order placed successfully' : 'Order created, complete the payment to confirm it');
};

exports.list = async (req, res) => {
  const { page, limit, skip } = getPagination(req.query);
  const filter = { customer: req.user._id };
  if (req.query.status) filter.orderStatus = req.query.status;
  const [items, total] = await Promise.all([
    Order.find(filter).populate(VENDOR_POPULATE).sort({ createdAt: -1 }).skip(skip).limit(limit),
    Order.countDocuments(filter),
  ]);
  return paginated(res, items, pageMeta(total, page, limit));
};

exports.get = async (req, res) => {
  const order = await Order.findOne({ _id: req.params.id, customer: req.user._id }).populate(VENDOR_POPULATE);
  if (!order) throw ApiError.notFound('Order not found');
  const refunds = await Refund.find({ order: order._id }).select('amount status reason createdAt processedAt').sort({ createdAt: -1 });
  return ok(res, { order, refunds });
};

exports.cancel = async (req, res) => {
  const order = await Order.findOne({ _id: req.params.id, customer: req.user._id });
  if (!order) throw ApiError.notFound('Order not found');
  const result = await orderService.cancelOrder(order, { ...req.body, by: 'customer', userId: req.user._id });
  return ok(res, {
    order: result.order,
    cancelledAmount: result.cancelledAmount,
    refund: result.refund ? { amount: result.refund.amount, status: result.refund.status } : null,
  }, result.refund ? 'Order cancelled. Your refund has been initiated.' : 'Order cancelled');
};

/** Returns the gateway details again so the customer can retry a failed/abandoned payment. */
exports.paymentDetails = async (req, res) => {
  const payment = await Payment.findOne({ checkoutId: req.params.checkoutId, customer: req.user._id });
  if (!payment) throw ApiError.notFound('Payment not found');
  if (payment.status === 'paid') throw ApiError.badRequest('This payment is already completed', 'ALREADY_PAID');
  if (payment.status === 'expired' || payment.expiresAt < new Date()) {
    throw ApiError.badRequest('The payment window has expired. Please place the order again.', 'PAYMENT_EXPIRED');
  }
  return ok(res, orderService.gatewayPayload(payment));
};

exports.verifyPayment = async (req, res) => {
  const { razorpay_order_id: razorpayOrderId, razorpay_payment_id: razorpayPaymentId, razorpay_signature: razorpaySignature } = req.body;
  const result = await paymentService.verifyAndConfirm({ userId: req.user._id, razorpayOrderId, razorpayPaymentId, razorpaySignature });
  return ok(res, { orders: result.orders.map((o) => ({ _id: o._id, orderNumber: o.orderNumber, orderStatus: o.orderStatus, paymentStatus: o.paymentStatus })) }, 'Payment successful');
};

/** Razorpay webhook. Needs the RAW body to verify the signature. */
exports.webhook = async (req, res) => {
  const signature = req.headers['x-razorpay-signature'];
  const raw = req.body; // Buffer (express.raw)
  if (!Buffer.isBuffer(raw) || !gateway.verifyWebhookSignature(raw, signature)) {
    return res.status(400).json({ success: false, message: 'Invalid webhook signature' });
  }
  try {
    await paymentService.handleWebhook(JSON.parse(raw.toString('utf8')));
    return res.json({ success: true });
  } catch (err) {
    logger.error('webhook processing failed:', err.message);
    return res.status(500).json({ success: false, message: 'Webhook processing failed' }); // Razorpay will retry
  }
};
