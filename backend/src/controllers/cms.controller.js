const ApiError = require('../utils/ApiError');
const { ok, created, paginated } = require('../utils/response');
const { getPagination, pageMeta, uniqueSlug } = require('../utils/helpers');
const { destroyImages, removedImages } = require('../services/upload.service');
const { ContactMessage, Subscriber, Collection } = require('../models/Cms');
const Coupon = require('../models/Coupon');
const { notifyAdmins } = require('../services/notification.service');

const asArray = (v) => (Array.isArray(v) ? v : v ? [v] : []);

/**
 * Generic admin CRUD used for banners, carousels, reels, collections and coupons.
 * `imageFields` are cleaned from Cloudinary when replaced or when the record is deleted.
 */
function crud(Model, { imageFields = [], sort = { createdAt: -1 }, slugFrom, label = 'Item', beforeSave } = {}) {
  const imagesOf = (doc) => imageFields.flatMap((f) => asArray(doc[f]).map((i) => (i?.toObject ? i.toObject() : i)));
  return {
    list: async (req, res) => {
      const { page, limit, skip } = getPagination(req.query, { defaultLimit: 50 });
      const filter = req.query.active ? { isActive: req.query.active === 'true' } : {};
      const [items, total] = await Promise.all([Model.find(filter).sort(sort).skip(skip).limit(limit), Model.countDocuments(filter)]);
      return paginated(res, items, pageMeta(total, page, limit));
    },
    get: async (req, res) => {
      const doc = await Model.findById(req.params.id);
      if (!doc) throw ApiError.notFound(`${label} not found`);
      return ok(res, doc);
    },
    create: async (req, res) => {
      const data = { ...req.body };
      if (slugFrom) data.slug = await uniqueSlug(Model, data[slugFrom]);
      if (beforeSave) await beforeSave(data);
      return created(res, await Model.create(data), `${label} created`);
    },
    update: async (req, res) => {
      const doc = await Model.findById(req.params.id);
      if (!doc) throw ApiError.notFound(`${label} not found`);
      const before = imagesOf(doc);
      const data = { ...req.body };
      if (slugFrom && data[slugFrom] && data[slugFrom] !== doc[slugFrom]) doc.slug = await uniqueSlug(Model, data[slugFrom], doc._id);
      if (beforeSave) await beforeSave(data);
      Object.assign(doc, data);
      await doc.save();
      destroyImages(removedImages(before, imagesOf(doc)));
      return ok(res, doc, `${label} updated`);
    },
    remove: async (req, res) => {
      const doc = await Model.findByIdAndDelete(req.params.id);
      if (!doc) throw ApiError.notFound(`${label} not found`);
      destroyImages(imagesOf(doc));
      return ok(res, null, `${label} deleted`);
    },
  };
}

const { Banner, Carousel, Reel } = require('../models/Cms');

module.exports = {
  banners: crud(Banner, { imageFields: ['image'], sort: { displayOrder: 1 }, label: 'Banner' }),
  carousels: crud(Carousel, { imageFields: ['images'], sort: { displayOrder: 1 }, label: 'Carousel' }),
  reels: crud(Reel, { imageFields: ['images'], label: 'Reel' }),
  collections: crud(Collection, { imageFields: ['image'], sort: { sortOrder: 1 }, slugFrom: 'name', label: 'Collection' }),
  coupons: crud(Coupon, { label: 'Coupon' }),

  submitContact: async (req, res) => {
    const msg = await ContactMessage.create(req.body);
    notifyAdmins({ title: 'New contact message', message: `${msg.name}: ${msg.subject}`, type: 'system', link: '/admin/messages' });
    return created(res, null, 'Thanks for reaching out, we will get back to you soon');
  },

  subscribe: async (req, res) => {
    await Subscriber.findOneAndUpdate({ email: req.body.email }, { isActive: true }, { upsert: true, setDefaultsOnInsert: true });
    return ok(res, null, 'Subscribed successfully');
  },

  listContacts: async (req, res) => {
    const { page, limit, skip } = getPagination(req.query);
    const [items, total] = await Promise.all([ContactMessage.find().sort({ createdAt: -1 }).skip(skip).limit(limit), ContactMessage.countDocuments()]);
    return paginated(res, items, pageMeta(total, page, limit));
  },

  resolveContact: async (req, res) => {
    const msg = await ContactMessage.findByIdAndUpdate(req.params.id, { isResolved: true }, { new: true });
    if (!msg) throw ApiError.notFound('Message not found');
    return ok(res, msg);
  },

  listSubscribers: async (req, res) => {
    const { page, limit, skip } = getPagination(req.query, { defaultLimit: 50 });
    const [items, total] = await Promise.all([Subscriber.find().sort({ createdAt: -1 }).skip(skip).limit(limit), Subscriber.countDocuments()]);
    return paginated(res, items, pageMeta(total, page, limit));
  },
};
