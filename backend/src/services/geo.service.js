const PincodeCache = require('../models/PincodeCache');
const env = require('../config/env');
const logger = require('../utils/logger');
const { isPincode } = require('../utils/geo');

/**
 * Pincode -> city / state / coordinates using free public APIs:
 *  - India Post (api.postalpincode.in): city (district) and state
 *  - OpenStreetMap Nominatim: latitude / longitude (max 1 request per second, so calls are spaced out)
 * Results are cached in MongoDB, so every pincode is fetched from the internet only once.
 * `geo.http` can be replaced (tests, or a paid provider such as Google Maps later).
 */
const geo = {
  http: {
    async indiaPost(pin) {
      const res = await fetch(`https://api.postalpincode.in/pincode/${pin}`, { signal: AbortSignal.timeout(7000) });
      const json = await res.json();
      const first = Array.isArray(json) ? json[0] : null;
      if (!first || first.Status !== 'Success' || !first.PostOffice?.length) return null;
      const po = first.PostOffice[0];
      return { city: po.District || po.Block || po.Name, district: po.District, state: po.State };
    },
    async nominatim(pin) {
      const res = await fetch(`https://nominatim.openstreetmap.org/search?postalcode=${pin}&country=India&format=json&limit=1`, {
        headers: { 'User-Agent': env.GEO_USER_AGENT, Accept: 'application/json' },
        signal: AbortSignal.timeout(7000),
      });
      const json = await res.json();
      return json?.[0] ? { lat: Number(json[0].lat), lng: Number(json[0].lon) } : null;
    },
  },
};

let nominatimGate = Promise.resolve();
const spaced = (fn) => {
  const run = nominatimGate.then(fn);
  nominatimGate = run.catch(() => {}).then(() => new Promise((r) => setTimeout(r, env.isTest ? 0 : 1100)));
  return run;
};

/** Returns { pincode, city, district, state, lat, lng } or null when the pincode is unknown. */
async function lookupPincode(pin) {
  if (!isPincode(pin)) return null;
  const cached = await PincodeCache.findOne({ pincode: pin }).lean();
  const fresh = cached && (cached.lat != null || Date.now() - new Date(cached.fetchedAt).getTime() < 24 * 3600 * 1000);
  if (cached && fresh) return cached;

  let info = null;
  let coords = null;
  try { info = await geo.http.indiaPost(pin); } catch (e) { logger.warn('India Post lookup failed:', e.message); }
  try { coords = await spaced(() => geo.http.nominatim(pin)); } catch (e) { logger.warn('Nominatim lookup failed:', e.message); }

  if (!info && !coords) return cached || null;
  const doc = {
    pincode: pin,
    city: info?.city ?? cached?.city,
    district: info?.district ?? cached?.district,
    state: info?.state ?? cached?.state,
    lat: coords?.lat ?? cached?.lat,
    lng: coords?.lng ?? cached?.lng,
    fetchedAt: new Date(),
  };
  await PincodeCache.updateOne({ pincode: pin }, { $set: doc }, { upsert: true });
  return doc;
}

module.exports = { geo, lookupPincode };
