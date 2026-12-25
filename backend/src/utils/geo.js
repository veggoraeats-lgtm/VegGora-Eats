/** Distance helpers. No external services. */
const toRad = (d) => (d * Math.PI) / 180;

/** Great-circle distance in km. */
function haversineKm(a, b) {
  if (!a || !b || a.lat == null || b.lat == null) return null;
  const R = 6371;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

// Straight-line distance understates what a rider travels; ~25% is a common road factor.
const ROAD_FACTOR = 1.25;
const roadKm = (a, b) => {
  const d = haversineKm(a, b);
  return d == null ? null : Math.round(d * ROAD_FACTOR * 10) / 10;
};

/** Delivery estimate: kitchen prep + ~4 min per km + handover. */
const etaMinutes = (km, prepMins = 20) => Math.round((prepMins + (km ?? 3) * 4 + 5) / 5) * 5;

const isPincode = (v) => /^[1-9][0-9]{5}$/.test(String(v || ''));

module.exports = { haversineKm, roadKm, etaMinutes, isPincode };
