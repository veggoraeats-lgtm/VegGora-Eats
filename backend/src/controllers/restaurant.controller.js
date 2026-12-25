/** Public restaurant / store endpoints and pincode serviceability. */
const Vendor = require('../models/Vendor');
const Product = require('../models/Product');
const Review = require('../models/Review');
const ApiError = require('../utils/ApiError');
const { ok, paginated } = require('../utils/response');
const { getPagination, pageMeta, escapeRegex } = require('../utils/helpers');
const { isPincode } = require('../utils/geo');
const { LIVE_FILTER, openStatus } = require('../utils/vendor');
const { lookupPincode } = require('../services/geo.service');
const { vendorsServing, servesPincode } = require('../services/serviceability.service');
const { roadKm, etaMinutes } = require('../utils/geo');

/** Rating, product count and top categories for a set of vendors (single round trip each). */
async function vendorMeta(ids) {
  const [ratings, counts, cats] = await Promise.all([
    Review.aggregate([{ $match: { vendor: { $in: ids }, status: 'published' } }, { $group: { _id: '$vendor', avg: { $avg: '$rating' }, n: { $sum: 1 } } }]),
    Product.aggregate([{ $match: { vendor: { $in: ids }, status: 'approved', isActive: true } }, { $group: { _id: '$vendor', n: { $sum: 1 } } }]),
    Product.aggregate([
      { $match: { vendor: { $in: ids }, status: 'approved', isActive: true } },
      { $group: { _id: { v: '$vendor', c: '$category' }, n: { $sum: 1 } } },
      { $sort: { n: -1 } },
      { $lookup: { from: 'categories', localField: '_id.c', foreignField: '_id', as: 'cat' } },
      { $unwind: '$cat' },
      { $group: { _id: '$_id.v', names: { $push: '$cat.name' } } },
    ]),
  ]);
  const map = new Map(ids.map((id) => [String(id), { rating: { average: 0, count: 0 }, productCount: 0, topCategories: [] }]));
  ratings.forEach((r) => { map.get(String(r._id)).rating = { average: Math.round(r.avg * 10) / 10, count: r.n }; });
  counts.forEach((r) => { map.get(String(r._id)).productCount = r.n; });
  cats.forEach((r) => { map.get(String(r._id)).topCategories = r.names.slice(0, 3); });
  return map;
}

/** Card shape used by the restaurant lists. `hits` come from vendorsServing(). */
async function restaurantCards(hits) {
  const meta = await vendorMeta(hits.map((h) => h.vendor._id));
  return hits.map((h) => {
    const v = h.vendor;
    const m = meta.get(String(v._id));
    return {
      _id: v._id, storeName: v.storeName, slug: v.slug, logo: v.logo, banner: v.banner, description: v.description,
      cuisines: v.cuisines?.length ? v.cuisines : m.topCategories, activities: v.activities, city: v.address?.city,
      verifiedBadge: v.verifiedBadge, veganReviewed: v.veganReviewed, isHomeBased: v.isHomeBased, dineIn: v.dineIn,
      distanceKm: h.distanceKm, etaMins: h.etaMins, isOpen: h.status.open, openLabel: h.status.label,
      minOrderValue: v.deliveryTerms?.minOrderValue || 0, deliveryFee: v.deliveryTerms?.fee ?? null,
      rating: m.rating, productCount: m.productCount,
    };
  }).filter((c) => c.productCount > 0);
}

/** GET /location/pincode/:pin: used by the "enter your pincode" popup. */
exports.checkPincode = async (req, res) => {
  const pin = req.params.pin;
  if (!isPincode(pin)) throw ApiError.badRequest('Enter a valid 6-digit pincode', 'INVALID_PINCODE');
  const [info, { list }] = await Promise.all([lookupPincode(pin), vendorsServing(pin)]);
  const cards = (await restaurantCards(list)).length;
  return ok(res, {
    pincode: pin,
    city: info?.city ?? list[0]?.vendor.address?.city ?? null,
    state: info?.state ?? list[0]?.vendor.address?.state ?? null,
    lat: info?.lat ?? null, lng: info?.lng ?? null,
    known: Boolean(info) || cards > 0,
    serviceable: cards > 0,
    restaurantCount: cards,
  });
};

/** GET /restaurants?pincode=&q=&activity=&sort=distance|rating|eta&page= */
exports.listRestaurants = async (req, res) => {
  const { page, limit, skip } = getPagination(req.query, { defaultLimit: 12 });
  const pin = isPincode(req.query.pincode) ? req.query.pincode : null;

  let cards;
  if (pin) {
    cards = await restaurantCards((await vendorsServing(pin)).list);
  } else {
    const vendors = await Vendor.find({ ...LIVE_FILTER }).sort({ createdAt: -1 }).limit(200).lean();
    cards = await restaurantCards(vendors.map((v) => ({ vendor: v, distanceKm: null, etaMins: null, status: openStatus(v) })));
  }
  if (req.query.q) { const rx = new RegExp(escapeRegex(String(req.query.q)), 'i'); cards = cards.filter((c) => rx.test(c.storeName) || (c.cuisines || []).some((x) => rx.test(x))); }
  if (req.query.activity) cards = cards.filter((c) => (c.activities || []).includes(req.query.activity));
  if (req.query.open === 'true') cards = cards.filter((c) => c.isOpen);
  const sorters = {
    distance: (a, b) => (a.distanceKm ?? 999) - (b.distanceKm ?? 999),
    rating: (a, b) => b.rating.average - a.rating.average,
    eta: (a, b) => (a.etaMins ?? 999) - (b.etaMins ?? 999),
  };
  if (sorters[req.query.sort]) cards.sort(sorters[req.query.sort]);

  return paginated(res, cards.slice(skip, skip + limit), pageMeta(cards.length, page, limit), 'Success', { serviceable: pin ? cards.length > 0 : undefined });
};

/** GET /stores/:slug (a restaurant's public page) */
exports.getStore = async (req, res) => {
  const vendor = await Vendor.findOne({ slug: req.params.slug.toLowerCase(), ...LIVE_FILTER })
    .select('storeName slug description logo banner gallery cuisines activities address location phone operating isHomeBased dineIn dineInDetails pickupOffered deliveryOffered deliveryTerms deliveryRadiusKm serviceablePincodes preOrders verifiedBadge veganReviewed website social fssai.number fssai.type fssai.validTill createdAt')
    .lean();
  if (!vendor) throw ApiError.notFound('Store not found');
  const meta = (await vendorMeta([vendor._id])).get(String(vendor._id));
  const out = { ...vendor, ...meta, ...openStatusPair(vendor) };
  delete out.serviceablePincodes; delete out.location;

  const pin = isPincode(req.query.pincode) ? req.query.pincode : null;
  if (pin) {
    const ctx = await lookupPincode(pin);
    const { serves } = servesPincode(vendor, pin, ctx);
    const km = ctx?.lat != null && vendor.location?.lat != null ? roadKm(ctx, vendor.location) : null;
    Object.assign(out, { deliversToYou: serves, distanceKm: km, etaMins: etaMinutes(km, vendor.operating?.prepTimeMins) });
  }
  return ok(res, out);
};
const openStatusPair = (v) => { const s = openStatus(v); return { isOpen: s.open, openLabel: s.label }; };

exports.restaurantCards = restaurantCards;
