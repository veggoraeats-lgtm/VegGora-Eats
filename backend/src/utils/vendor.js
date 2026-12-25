const { FOOD_ACTIVITIES, VENDOR_STATUS } = require('../constants');

/** Food businesses (and packaged food sellers) must hold a verified FSSAI licence before going live. */
const requiresFssai = (v) => Boolean(v.sellsPackagedFood || (v.activities || []).some((a) => FOOD_ACTIVITIES.includes(a)));

/** A vendor is visible to customers only when approved AND, for food vendors, FSSAI-verified. */
const isLive = (v) => v.status === VENDOR_STATUS.APPROVED && (!requiresFssai(v) || v.fssai?.status === 'verified');

/** Mongo filter equivalent of isLive (uses the stored requiresFssai flag). */
const LIVE_FILTER = {
  status: VENDOR_STATUS.APPROVED,
  $or: [{ requiresFssai: { $ne: true } }, { 'fssai.status': 'verified' }],
};

const DAYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];

/** Is the kitchen open right now (India time) according to its operating hours? */
function openStatus(vendor, now = new Date()) {
  const op = vendor.operating || {};
  if (op.acceptingOrders === false) return { open: false, label: 'Not accepting orders' };
  if (!op.openTime || !op.closeTime) return { open: true, label: 'Open' };
  const parts = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Kolkata', weekday: 'short', hour: '2-digit', minute: '2-digit', hour12: false }).formatToParts(now);
  const get = (t) => parts.find((p) => p.type === t)?.value;
  const day = String(get('weekday')).toLowerCase().slice(0, 3);
  const mins = Number(get('hour')) * 60 + Number(get('minute'));
  const toMin = (t) => { const [h, m] = t.split(':').map(Number); return h * 60 + (m || 0); };
  const openM = toMin(op.openTime);
  const closeM = toMin(op.closeTime);
  const daysOk = !op.days?.length || op.days.includes(day);
  const inHours = closeM > openM ? mins >= openM && mins < closeM : mins >= openM || mins < closeM; // overnight
  const open = daysOk && inHours;
  return { open, label: open ? `Open until ${op.closeTime}` : `Opens at ${op.openTime}` };
}

module.exports = { requiresFssai, isLive, LIVE_FILTER, DAYS, openStatus };
