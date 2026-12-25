const Vendor = require('../models/Vendor');
const { lookupPincode } = require('./geo.service');
const { roadKm, etaMinutes, isPincode } = require('../utils/geo');
const { LIVE_FILTER, openStatus } = require('../utils/vendor');

const CARD_FIELDS = 'storeName slug logo banner description cuisines activities address location serviceablePincodes deliveryRadiusKm deliveryTerms operating isHomeBased verifiedBadge veganReviewed dineIn pickupOffered deliveryOffered preOrders';
const cache = new Map(); // pincode -> { at, list }
const TTL_MS = 60 * 1000;

/** Does this vendor deliver to `pin`? Either the pincode is on its list, or it is inside its delivery radius. */
function servesPincode(vendor, pin, ctx) {
  if (vendor.deliveryOffered === false) return { serves: false, distanceKm: null };
  const loc = vendor.location?.lat != null ? vendor.location : null;
  const km = ctx?.lat != null && loc ? roadKm(ctx, loc) : null;
  const byPin = (vendor.serviceablePincodes || []).includes(pin) || vendor.address?.pincode === pin;
  const byRadius = vendor.deliveryRadiusKm > 0 && km != null && km <= vendor.deliveryRadiusKm;
  return { serves: byPin || byRadius, distanceKm: km };
}

/** Live vendors that deliver to the pincode, nearest first, with distance / ETA / open status. */
async function vendorsServing(pin) {
  if (!isPincode(pin)) return { ctx: null, list: [] };
  const ctx = await lookupPincode(pin);
  const hit = cache.get(pin);
  if (hit && Date.now() - hit.at < TTL_MS) return { ctx, list: hit.list };

  const vendors = await Vendor.find({ ...LIVE_FILTER }).select(CARD_FIELDS).lean();
  const list = [];
  for (const v of vendors) {
    const { serves, distanceKm } = servesPincode(v, pin, ctx);
    if (!serves) continue;
    list.push({ vendor: v, distanceKm, etaMins: etaMinutes(distanceKm, v.operating?.prepTimeMins), status: openStatus(v) });
  }
  list.sort((a, b) => (a.distanceKm ?? 999) - (b.distanceKm ?? 999));
  cache.set(pin, { at: Date.now(), list });
  return { ctx, list };
}

const clearServiceabilityCache = () => cache.clear();

module.exports = { servesPincode, vendorsServing, clearServiceabilityCache };
