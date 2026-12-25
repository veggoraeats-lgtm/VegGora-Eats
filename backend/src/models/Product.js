const mongoose = require('mongoose');
const { PRODUCT_STATUS, PRODUCT_TAGS, DIETARY_TAGS, PRODUCT_KINDS } = require('../constants');

const imageSchema = new mongoose.Schema({ url: { type: String, required: true }, public_id: { type: String, default: '' } }, { _id: false });

/**
 * Every product has at least one variant. A simple product has a single
 * "Default" variant; a product sold in 1L / 2L / 5L has three variants.
 * Each variant carries its own price, discounted price and stock.
 */
const variantSchema = new mongoose.Schema({
  label: { type: String, required: true, trim: true }, // e.g. "Half" / "Full" / "250 g"
  price: { type: Number, required: true, min: 0 }, // MRP
  discountedPrice: { type: Number, default: 0, min: 0 }, // selling price when > 0 (must be <= price)
  stock: { type: Number, default: 0, min: 0 },
  lowStockThreshold: { type: Number, default: 5, min: 0 },
  images: [imageSchema],
  useProductImages: { type: Boolean, default: true },
  isActive: { type: Boolean, default: true },
}, { toJSON: { virtuals: true }, toObject: { virtuals: true }, id: false });

variantSchema.virtual('sellingPrice').get(function sellingPrice() {
  return this.discountedPrice > 0 ? this.discountedPrice : this.price;
});
variantSchema.virtual('discountPercent').get(function discountPercent() {
  const sp = this.discountedPrice > 0 ? this.discountedPrice : this.price;
  return this.price > 0 ? Math.round(((this.price - sp) / this.price) * 100) : 0;
});

const productSchema = new mongoose.Schema(
  {
    vendor: { type: mongoose.Schema.Types.ObjectId, ref: 'Vendor', required: true, index: true },
    name: { type: String, required: true, trim: true, maxlength: 200 },
    slug: { type: String, required: true, unique: true, lowercase: true },
    brand: { type: String, trim: true, default: '' },
    shortDescription: { type: String, default: '', maxlength: 500 },
    description: { type: String, default: '' },
    category: { type: mongoose.Schema.Types.ObjectId, ref: 'Category', required: true, index: true },
    subCategory: { type: mongoose.Schema.Types.ObjectId, ref: 'SubCategory', required: true, index: true },
    images: { type: [imageSchema], validate: [(v) => v.length > 0, 'At least one product image is required'] },
    variants: { type: [variantSchema], validate: [(v) => v.length > 0, 'At least one variant is required'] },
    tags: { type: [String], enum: PRODUCT_TAGS, default: [] },

    // --- food details (VegGora Eats) ---
    kind: { type: String, enum: PRODUCT_KINDS, default: 'prepared_food', index: true },
    ingredients: { type: String, default: '', maxlength: 3000 },
    allergens: [{ type: String, trim: true }],
    dietaryTags: [{ type: String, enum: DIETARY_TAGS }],
    spiceLevel: { type: String, enum: ['none', 'mild', 'medium', 'hot'], default: 'none' },
    prepTimeMins: { type: Number, min: 0, max: 1440 },
    serves: { type: Number, min: 1, max: 100 },
    netQuantity: { type: String, trim: true }, // e.g. "250 g", "500 ml"
    shelfLife: { type: String, trim: true }, // best-before / expiry info for packaged food
    storageInstructions: { type: String, trim: true, maxlength: 500 },
    manufacturer: { name: String, address: String },
    labelImages: [imageSchema], // pack-label photos for packaged food
    isPreorder: { type: Boolean, default: false },
    leadTimeHours: { type: Number, min: 0, max: 720 },
    veganConfirmed: { type: Boolean, default: true },
    trackStock: { type: Boolean, default: true }, // false = made to order / always available

    status: { type: String, enum: Object.values(PRODUCT_STATUS), default: PRODUCT_STATUS.PENDING, index: true },
    rejectionReason: { type: String, default: '' },
    isActive: { type: Boolean, default: true }, // vendor on/off switch
    vendorActive: { type: Boolean, default: true, index: true }, // mirrors vendor approval; hides products of suspended stores

    // Denormalised, maintained automatically (used for filtering / sorting)
    minPrice: { type: Number, default: 0 },
    minSellingPrice: { type: Number, default: 0, index: true },
    maxSellingPrice: { type: Number, default: 0 },
    ratingAvg: { type: Number, default: 0 },
    ratingCount: { type: Number, default: 0 },
    soldCount: { type: Number, default: 0 },
  },
  { timestamps: true, toJSON: { virtuals: true }, toObject: { virtuals: true } },
);

productSchema.index({ status: 1, isActive: 1, createdAt: -1 });
productSchema.index({ vendor: 1, createdAt: -1 });
productSchema.index({ name: 'text', brand: 'text', tags: 'text' });

productSchema.pre('validate', function computeDerived(next) {
  const seenLabel = new Set();
  for (const v of this.variants) {
    const key = v.label.trim().toLowerCase();
    if (seenLabel.has(key)) return next(new Error(`Duplicate variant "${v.label}"`));
    seenLabel.add(key);
    if (v.discountedPrice > 0 && v.discountedPrice > v.price) {
      return next(new Error(`Variant "${v.label}": discounted price cannot exceed price`));
    }
  }
  const active = this.variants.filter((v) => v.isActive);
  const list = active.length ? active : this.variants;
  const selling = list.map((v) => (v.discountedPrice > 0 ? v.discountedPrice : v.price));
  this.minSellingPrice = Math.min(...selling);
  this.maxSellingPrice = Math.max(...selling);
  this.minPrice = Math.min(...list.map((v) => v.price));
  return next();
});

module.exports = mongoose.model('Product', productSchema);
