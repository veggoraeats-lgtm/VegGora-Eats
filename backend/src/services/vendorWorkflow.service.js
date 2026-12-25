/** VegGora Eats vendor onboarding: draft -> submitted -> review actions -> approved, plus compliance gates. */
const Vendor = require('../models/Vendor');
const Product = require('../models/Product');
const User = require('../models/User');
const ApiError = require('../utils/ApiError');
const logger = require('../utils/logger');
const { VENDOR_STATUS } = require('../constants');
const { isLive, requiresFssai } = require('../utils/vendor');
const { lookupPincode } = require('./geo.service');
const { notify, notifyAdmins } = require('./notification.service');
const { sendMail, templates } = require('./mail.service');

const EDITABLE = [VENDOR_STATUS.DRAFT, VENDOR_STATUS.MORE_INFO, VENDOR_STATUS.APPROVED, VENDOR_STATUS.COMPLIANCE_EXPIRED];

/** Shows/hides every product of the vendor according to whether the vendor is currently live. */
async function syncVisibility(vendor) {
  await Product.updateMany({ vendor: vendor._id }, { vendorActive: isLive(vendor) });
}

/* ---------------------------- saving a draft ---------------------------- */
const isLeaf = (v) => v === null || typeof v !== 'object' || Array.isArray(v) || v instanceof Date || 'url' in v;

/** Turns { a: { b: 1 } } into { 'a.b': 1 } so a partial update never wipes sibling fields. */
function flatten(obj, prefix = '', out = {}) {
  for (const [k, v] of Object.entries(obj)) {
    const key = prefix ? `${prefix}.${k}` : k;
    if (isLeaf(v)) out[key] = v; else flatten(v, key, out);
  }
  return out;
}

async function saveDraft(vendor, patch, { force = false } = {}) {
  if (!force && !EDITABLE.includes(vendor.status)) {
    throw ApiError.conflict(`Your application is "${vendor.status.replace(/_/g, ' ')}" and cannot be edited right now.`, 'APPLICATION_LOCKED');
  }
  const before = { fssai: `${vendor.fssai?.number}|${vendor.fssai?.certificate?.url}|${vendor.fssai?.validTill}`, pin: vendor.address?.pincode };
  for (const [path, value] of Object.entries(flatten(patch))) {
    if (['status', 'commissionRate', 'verifiedBadge', 'veganReviewed'].includes(path.split('.')[0])) continue; // never client-settable
    if (path === 'declarations.accepted') { vendor.set('declarations.accepted', !!value); if (value) vendor.set('declarations.acceptedAt', new Date()); continue; }
    vendor.set(path, value);
  }

  // pincode -> city, state and map coordinates (free lookup, cached)
  const pin = vendor.address?.pincode;
  if (pin && pin !== before.pin) {
    const info = await lookupPincode(pin).catch(() => null);
    if (info) {
      if (!vendor.address.city) vendor.set('address.city', info.city);
      if (!vendor.address.state) vendor.set('address.state', info.state);
      if (info.lat != null && !patch.location?.lat) vendor.set('location', { ...vendor.location?.toObject?.(), lat: info.lat, lng: info.lng });
    }
    if (!vendor.serviceablePincodes.length) vendor.serviceablePincodes = [pin];
  }

  // a new / changed FSSAI submission always goes back to "submitted" until an admin verifies it
  const nowFssai = `${vendor.fssai?.number}|${vendor.fssai?.certificate?.url}|${vendor.fssai?.validTill}`;
  if (nowFssai !== before.fssai && vendor.fssai?.number) {
    vendor.set('fssai.status', 'submitted');
    vendor.set('fssai.verifiedAt', undefined);
  }
  await vendor.save();
  await syncVisibility(vendor); // may hide food listings if FSSAI was just changed
  return vendor;
}

/* ------------------------------ completeness ------------------------------ */
/** What is still missing: `missing` blocks submission, `activationBlockers` block going live. */
function completeness(v) {
  const missing = [];
  const need = (ok, section, field, label) => { if (!ok) missing.push({ section, field, label }); };

  need(v.ownerName, 'business', 'ownerName', 'Owner / authorised contact name');
  need(v.storeName, 'business', 'storeName', 'Business / brand name');
  need(v.activities?.length, 'business', 'activities', 'Business activity');
  need(v.description, 'business', 'description', 'Business description');
  need(v.constitution, 'business', 'constitution', 'Business constitution');
  need(v.phone, 'contact', 'phone', 'Mobile number');
  need(v.address?.line1, 'contact', 'address.line1', 'Business address');
  need(v.address?.city, 'contact', 'address.city', 'City');
  need(v.address?.state, 'contact', 'address.state', 'State');
  need(v.address?.pincode, 'contact', 'address.pincode', 'PIN code');
  if (v.deliveryOffered !== false) need(v.serviceablePincodes?.length || v.deliveryRadiusKm > 0, 'operations', 'serviceablePincodes', 'Serviceable areas (at least one PIN code)');
  need(v.operating?.days?.length, 'operations', 'operating.days', 'Operating days');
  need(v.operating?.openTime && v.operating?.closeTime, 'operations', 'operating.openTime', 'Opening and closing time');
  need(v.operating?.prepTimeMins > 0, 'operations', 'operating.prepTimeMins', 'Preparation time');
  if (v.dineIn) need(v.dineInDetails?.outletAddress, 'operations', 'dineInDetails.outletAddress', 'Outlet address (dine-in)');
  if (v.preOrders?.enabled) need(v.preOrders?.leadTimeHours > 0, 'operations', 'preOrders.leadTimeHours', 'Pre-order lead time');
  if (v.gst?.registered) need(v.gst?.gstin, 'compliance', 'gst.gstin', 'GSTIN');
  else need(v.gst?.willInformIfChanged, 'compliance', 'gst.willInformIfChanged', 'GST declaration');
  need(v.vegan?.declared, 'compliance', 'vegan.declared', '100% vegan declaration');
  if (v.vegan?.handlesNonVegan) need(v.vegan?.crossContactNotes, 'compliance', 'vegan.crossContactNotes', 'Cross-contact separation details');
  need(v.declarations?.accepted, 'declarations', 'declarations.accepted', 'Vendor declarations');

  const activationBlockers = [];
  if (requiresFssai(v) && v.fssai?.status !== 'verified') {
    activationBlockers.push(v.fssai?.number ? 'FSSAI details are waiting for verification' : 'Add your FSSAI registration / licence details');
  }
  if (v.fssai?.status === 'expired') activationBlockers.push('Your FSSAI licence has expired. Upload the renewed licence.');
  const payoutBlockers = [];
  if (!v.bank?.accountNumber || !v.bank?.ifsc || !v.bank?.accountHolder) payoutBlockers.push('Add bank account details to receive payouts');

  return { missing, canSubmit: missing.length === 0, activationBlockers, payoutBlockers, isLive: isLive(v) };
}

/* ------------------------------- submitting ------------------------------- */
async function submit(vendor, user) {
  if (![VENDOR_STATUS.DRAFT, VENDOR_STATUS.MORE_INFO].includes(vendor.status)) {
    throw ApiError.conflict('This application has already been submitted.', 'ALREADY_SUBMITTED');
  }
  const c = completeness(vendor);
  if (!c.canSubmit) throw ApiError.badRequest('Please complete the required details before submitting.', 'INCOMPLETE', c.missing.map((m) => ({ field: m.field, message: m.label })));

  const resubmission = vendor.status === VENDOR_STATUS.MORE_INFO;
  vendor.infoRequests.forEach((r) => { if (!r.resolvedAt) r.resolvedAt = new Date(); });
  vendor.pushStatus(VENDOR_STATUS.SUBMITTED, resubmission ? 'Vendor responded to the information request' : 'Application submitted', user);
  vendor.submittedAt = new Date();
  await vendor.save();
  notifyAdmins({ title: resubmission ? 'Vendor updated their application' : 'New vendor application', message: vendor.storeName, type: 'vendor', link: `/admin/vendors/${vendor._id}` });
  return vendor;
}

/* ------------------------------- admin review ------------------------------- */
async function tellVendor(vendor, title, note) {
  notify(vendor.user, { title, message: note || vendor.storeName, type: 'vendor', link: '/vendor/application' });
  const u = await User.findById(vendor.user).select('email');
  if (u) sendMail(u.email, title, templates.applicationStatus(vendor, title, note));
}

async function review(vendor, action, { note, fields = [], admin }) {
  const needNote = () => { if (!note) throw ApiError.badRequest('Please add a note for the vendor.', 'NOTE_REQUIRED'); };
  const S = VENDOR_STATUS;
  switch (action) {
    case 'start_review':
      if (vendor.status !== S.SUBMITTED) throw ApiError.badRequest('Only submitted applications can be moved to review.');
      vendor.pushStatus(S.UNDER_REVIEW, note, admin);
      break;
    case 'approve':
      if (vendor.status === S.APPROVED) throw ApiError.badRequest('This vendor is already approved.');
      vendor.pushStatus(S.APPROVED, note, admin);
      vendor.approvedAt = new Date();
      vendor.statusReason = '';
      break;
    case 'reject': needNote(); vendor.pushStatus(S.REJECTED, note, admin); vendor.statusReason = note; break;
    case 'hold': needNote(); vendor.pushStatus(S.ON_HOLD, note, admin); vendor.statusReason = note; break;
    case 'suspend':
      needNote();
      vendor.pushStatus(S.SUSPENDED, note, admin); vendor.statusReason = note; break;
    case 'request_info':
      needNote();
      vendor.pushStatus(S.MORE_INFO, note, admin);
      vendor.statusReason = note;
      vendor.infoRequests.push({ note, fields, requestedBy: { user: admin._id, name: admin.name }, requestedAt: new Date() });
      break;
    case 'reactivate':
      if (![S.SUSPENDED, S.ON_HOLD, S.COMPLIANCE_EXPIRED, S.REJECTED].includes(vendor.status)) throw ApiError.badRequest('Nothing to reactivate.');
      vendor.pushStatus(S.APPROVED, note || 'Reactivated', admin); vendor.statusReason = ''; break;
    default: throw ApiError.badRequest('Unknown action');
  }
  await vendor.save();
  await syncVisibility(vendor);

  const titles = {
    start_review: 'Your application is under review', approve: 'Your application is approved', reject: 'Your application was not approved',
    hold: 'Your application is on hold', suspend: 'Your account has been suspended', request_info: 'More information needed', reactivate: 'Your account is active again',
  };
  let msg = note;
  if (action === 'approve' && requiresFssai(vendor) && vendor.fssai?.status !== 'verified') {
    msg = `${note ? `${note} ` : ''}Your food listings will go live once your FSSAI details are verified.`;
  }
  await tellVendor(vendor, titles[action], msg);
  return vendor;
}

/** FSSAI verification (hard gate for food listings) and the verification badges. */
async function setVerification(vendor, { fssaiStatus, verifiedBadge, veganReviewed, note, admin }) {
  if (fssaiStatus === 'verified') {
    if (!vendor.fssai?.number) throw ApiError.badRequest('The vendor has not submitted any FSSAI number yet.', 'NO_FSSAI');
    if (vendor.fssai.validTill && new Date(vendor.fssai.validTill) < new Date()) throw ApiError.badRequest('This FSSAI licence is already expired.', 'FSSAI_EXPIRED');
    vendor.set('fssai.status', 'verified');
    vendor.set('fssai.verifiedAt', new Date());
    vendor.set('fssai.verifiedBy', { user: admin._id, name: admin.name });
    vendor.set('fssai.note', note || '');
    if (vendor.status === VENDOR_STATUS.COMPLIANCE_EXPIRED) vendor.pushStatus(VENDOR_STATUS.APPROVED, 'FSSAI verified', admin);
  } else if (fssaiStatus === 'rejected') {
    vendor.set('fssai.status', 'rejected');
    vendor.set('fssai.note', note || '');
  }
  if (verifiedBadge !== undefined) vendor.verifiedBadge = verifiedBadge;
  if (veganReviewed !== undefined) vendor.veganReviewed = veganReviewed;
  await vendor.save();
  await syncVisibility(vendor);
  if (fssaiStatus) {
    await tellVendor(vendor, fssaiStatus === 'verified' ? 'FSSAI verified: your food listings are live' : 'FSSAI details need attention', note);
  }
  return vendor;
}

/** Daily job: expire lapsed FSSAI licences (hiding listings) and send a reminder 15 days before expiry. */
async function checkComplianceExpiry() {
  const now = new Date();
  const soon = new Date(now.getTime() + 15 * 24 * 3600 * 1000);

  const lapsed = await Vendor.find({ 'fssai.status': 'verified', 'fssai.validTill': { $lt: now } });
  for (const v of lapsed) {
    v.set('fssai.status', 'expired');
    if (v.status === VENDOR_STATUS.APPROVED) v.pushStatus(VENDOR_STATUS.COMPLIANCE_EXPIRED, 'FSSAI licence expired');
    await v.save();
    await syncVisibility(v);
    await tellVendor(v, 'Your FSSAI licence has expired', 'Food listings are paused. Upload the renewed licence to resume.');
    notifyAdmins({ title: 'Vendor compliance expired', message: v.storeName, type: 'vendor', link: `/admin/vendors/${v._id}` });
  }

  const expiring = await Vendor.find({ 'fssai.status': 'verified', 'fssai.validTill': { $gte: now, $lt: soon }, 'fssai.reminderSentAt': null });
  for (const v of expiring) {
    v.set('fssai.reminderSentAt', now);
    await v.save();
    await tellVendor(v, 'FSSAI licence expiring soon', `Your licence is valid till ${new Date(v.fssai.validTill).toDateString()}. Please renew it.`);
  }
  logger.info(`compliance check: ${lapsed.length} expired, ${expiring.length} reminders`);
  return { expired: lapsed.length, reminded: expiring.length };
}

module.exports = { syncVisibility, saveDraft, completeness, submit, review, setVerification, checkComplianceExpiry, EDITABLE };
