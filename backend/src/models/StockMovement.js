const mongoose = require('mongoose');
const { STOCK_REASON } = require('../constants');

/** Immutable inventory ledger: every stock change leaves a row here. */
const stockMovementSchema = new mongoose.Schema(
  {
    product: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', required: true, index: true },
    variant: { type: mongoose.Schema.Types.ObjectId, required: true },
    vendor: { type: mongoose.Schema.Types.ObjectId, ref: 'Vendor', required: true, index: true },
    change: { type: Number, required: true }, // signed
    before: { type: Number, required: true },
    after: { type: Number, required: true },
    reason: { type: String, enum: Object.values(STOCK_REASON), required: true },
    order: { type: mongoose.Schema.Types.ObjectId, ref: 'Order' },
    note: String,
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);

stockMovementSchema.index({ vendor: 1, createdAt: -1 });

module.exports = mongoose.model('StockMovement', stockMovementSchema);
