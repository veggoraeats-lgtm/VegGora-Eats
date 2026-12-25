const mongoose = require('mongoose');
const { ORDER_STATUS, PAYMENT_MODE, PAYMENT_STATUS } = require('../constants');
const { round2 } = require('../utils/helpers');

const orderItemSchema = new mongoose.Schema({
  product: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', required: true },
  variant: { type: mongoose.Schema.Types.ObjectId, required: true },
  name: { type: String, required: true },
  variantLabel: { type: String, default: '' },
  trackStock: { type: Boolean, default: true },
  image: { type: String, default: '' },
  price: { type: Number, required: true }, // MRP at purchase time
  unitPrice: { type: Number, required: true }, // selling price at purchase time
  quantity: { type: Number, required: true, min: 1 },
  lineTotal: { type: Number, required: true }, // unitPrice * quantity
  discountShare: { type: Number, default: 0 }, // coupon discount allocated to this line
  commissionRate: { type: Number, default: 0 },
  commissionAmount: { type: Number, default: 0 },
  status: { type: String, enum: ['active', 'cancelled'], default: 'active' },
  cancelledAt: Date,
  cancelReason: String,
  refundAmount: { type: Number, default: 0 },
});

const timelineSchema = new mongoose.Schema({
  status: { type: String, required: true },
  message: { type: String, default: '' },
  by: { type: String, default: 'system' },
  date: { type: Date, default: Date.now },
}, { _id: false });

const addressSnapshot = new mongoose.Schema({
  name: String, mobile: String, email: String, addressLine: String, landmark: String,
  city: String, district: String, state: String, country: String, pincode: String,
}, { _id: false });

const orderSchema = new mongoose.Schema(
  {
    orderNumber: { type: String, required: true, unique: true },
    checkoutId: { type: String, required: true, index: true }, // groups the vendor orders of one checkout
    customer: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    vendor: { type: mongoose.Schema.Types.ObjectId, ref: 'Vendor', required: true, index: true },
    items: { type: [orderItemSchema], required: true },
    shippingAddress: addressSnapshot,

    subtotal: { type: Number, required: true },
    discount: { type: Number, default: 0 },
    shippingFee: { type: Number, default: 0 },
    totalAmount: { type: Number, required: true }, // subtotal - discount + shipping (original)
    cancelledAmount: { type: Number, default: 0 }, // value of cancelled items (+ shipping if all cancelled)
    refundedAmount: { type: Number, default: 0 }, // amount actually refunded to the customer
    couponCode: { type: String, default: '' },

    // Marketplace accounting (always reflects the items that are still active)
    commissionTotal: { type: Number, default: 0 },
    vendorEarning: { type: Number, default: 0 },

    paymentMode: { type: String, enum: Object.values(PAYMENT_MODE), required: true },
    paymentStatus: { type: String, enum: Object.values(PAYMENT_STATUS), default: PAYMENT_STATUS.PENDING, index: true },
    payment: { type: mongoose.Schema.Types.ObjectId, ref: 'Payment' },
    paidAt: Date,

    orderStatus: { type: String, enum: Object.values(ORDER_STATUS), default: ORDER_STATUS.PENDING, index: true },
    timeline: [timelineSchema],
    tracking: { courierName: String, trackingId: String, trackingUrl: String },
    expectedDelivery: Date,
    deliveredAt: Date,
    cancelledAt: Date,
    cancelledBy: { type: String, enum: ['customer', 'vendor', 'admin', 'system'] },
    cancelReason: String,
    rtoReason: String,
    rtoStockRestored: { type: Boolean, default: false },
    notes: { type: String, default: '' },
  },
  { timestamps: true },
);

orderSchema.index({ vendor: 1, orderStatus: 1, createdAt: -1 });
orderSchema.index({ createdAt: -1 });

/** Re-derives money fields from the items that are still active. */
orderSchema.methods.recalculate = function recalculate() {
  const active = this.items.filter((i) => i.status === 'active');
  this.commissionTotal = round2(active.reduce((s, i) => s + i.commissionAmount, 0));
  this.vendorEarning = active.length
    ? round2(active.reduce((s, i) => s + (i.lineTotal - i.commissionAmount), 0) + this.shippingFee)
    : 0;
};

orderSchema.methods.addTimeline = function addTimeline(status, message, by = 'system') {
  this.timeline.push({ status, message, by, date: new Date() });
};

module.exports = mongoose.model('Order', orderSchema);
