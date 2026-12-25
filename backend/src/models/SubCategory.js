const mongoose = require('mongoose');

const imageSchema = new mongoose.Schema({ url: String, public_id: String }, { _id: false });

const subCategorySchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    slug: { type: String, required: true, lowercase: true },
    category: { type: mongoose.Schema.Types.ObjectId, ref: 'Category', required: true, index: true },
    description: { type: String, default: '' },
    image: imageSchema,
    isActive: { type: Boolean, default: true },
    sortOrder: { type: Number, default: 0 },
  },
  { timestamps: true },
);

// The same sub-category name may exist under different categories
subCategorySchema.index({ category: 1, name: 1 }, { unique: true });
subCategorySchema.index({ category: 1, slug: 1 }, { unique: true });

module.exports = mongoose.model('SubCategory', subCategorySchema);
