const mongoose = require('mongoose');

const paymentSchema = new mongoose.Schema(
  {
    checkoutId: { type: String, required: true, unique: true },
    customer: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    orders: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Order' }],
    amount: { type: Number, required: true }, // rupees
    currency: { type: String, default: 'INR' },
    razorpayOrderId: { type: String, unique: true, sparse: true },
    razorpayPaymentId: { type: String, index: true },
    razorpaySignature: String,
    method: String,
    status: { type: String, enum: ['created', 'paid', 'failed', 'expired'], default: 'created', index: true },
    failureReason: String,
    paidAt: Date,
    expiresAt: { type: Date, required: true, index: true },
  },
  { timestamps: true },
);

module.exports = mongoose.model('Payment', paymentSchema);
