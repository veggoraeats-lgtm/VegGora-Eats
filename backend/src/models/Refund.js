const mongoose = require('mongoose');

const refundSchema = new mongoose.Schema(
  {
    order: { type: mongoose.Schema.Types.ObjectId, ref: 'Order', required: true, index: true },
    payment: { type: mongoose.Schema.Types.ObjectId, ref: 'Payment' },
    customer: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    vendor: { type: mongoose.Schema.Types.ObjectId, ref: 'Vendor', required: true },
    amount: { type: Number, required: true, min: 0 },
    items: [{ type: mongoose.Schema.Types.ObjectId }],
    reason: { type: String, default: '' },
    status: { type: String, enum: ['pending', 'processed', 'failed'], default: 'pending', index: true },
    razorpayRefundId: { type: String, index: true },
    initiatedBy: { type: String, enum: ['customer', 'vendor', 'admin', 'system'], default: 'system' },
    failureReason: String,
    processedAt: Date,
  },
  { timestamps: true },
);

module.exports = mongoose.model('Refund', refundSchema);
