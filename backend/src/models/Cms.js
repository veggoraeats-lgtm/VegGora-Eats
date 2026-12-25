const mongoose = require('mongoose');

const imageSchema = new mongoose.Schema({ url: { type: String, required: true }, public_id: { type: String, default: '' } }, { _id: false });

const Banner = mongoose.model('Banner', new mongoose.Schema({
  title: { type: String, required: true, trim: true },
  subtitle: { type: String, default: '' },
  description: { type: String, default: '' },
  buttonText: { type: String, default: 'Shop Now' },
  link: { type: String, default: '' },
  image: { type: imageSchema, required: true },
  position: { type: String, default: 'home-hero' },
  displayOrder: { type: Number, default: 0 },
  isActive: { type: Boolean, default: true },
}, { timestamps: true }));

const Carousel = mongoose.model('Carousel', new mongoose.Schema({
  title: { type: String, required: true, trim: true },
  description: { type: String, default: '' },
  caption: { type: String, default: '' },
  buttonText: { type: String, default: 'Shop Now' },
  link: { type: String, default: '' },
  images: [imageSchema],
  displayOrder: { type: Number, default: 0 },
  isActive: { type: Boolean, default: true },
}, { timestamps: true }));

const Reel = mongoose.model('Reel', new mongoose.Schema({
  title: { type: String, required: true, trim: true },
  link: { type: String, required: true },
  images: [imageSchema],
  isActive: { type: Boolean, default: true },
}, { timestamps: true }));

/** Homepage collections. `manual` uses `products`, `auto` pulls products having `tag`. */
const Collection = mongoose.model('Collection', new mongoose.Schema({
  name: { type: String, required: true, trim: true },
  slug: { type: String, required: true, unique: true, lowercase: true },
  description: { type: String, default: '' },
  image: imageSchema,
  type: { type: String, enum: ['manual', 'auto'], default: 'manual' },
  products: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Product' }],
  tag: { type: String, default: '' },
  isFeatured: { type: Boolean, default: false },
  isActive: { type: Boolean, default: true },
  sortOrder: { type: Number, default: 0 },
}, { timestamps: true }));

const ContactMessage = mongoose.model('ContactMessage', new mongoose.Schema({
  name: { type: String, required: true, trim: true },
  email: { type: String, required: true, lowercase: true, trim: true },
  phone: { type: String, trim: true, default: '' },
  subject: { type: String, required: true, trim: true },
  message: { type: String, required: true, trim: true },
  isResolved: { type: Boolean, default: false },
}, { timestamps: true }));

const Subscriber = mongoose.model('Subscriber', new mongoose.Schema({
  email: { type: String, required: true, unique: true, lowercase: true, trim: true },
  isActive: { type: Boolean, default: true },
}, { timestamps: true }));

module.exports = { Banner, Carousel, Reel, Collection, ContactMessage, Subscriber };
