const mongoose = require('mongoose');
const { VENDOR_STATUS, BUSINESS_ACTIVITIES, CONSTITUTIONS } = require('../constants');
const { requiresFssai } = require('../utils/vendor');

const img = new mongoose.Schema({ url: String, public_id: String }, { _id: false });
const doc = new mongoose.Schema({ url: String, public_id: String, name: String }, { _id: false });
const actor = { user: { type: mongoose.Schema.Types.ObjectId, ref: 'User' }, name: String };

/**
 * One vendor record covers the whole VegGora Eats onboarding spec:
 * a single common form (restaurants, cafes, bakeries, home chefs, cloud kitchens, daily essentials)
 * with conditional sections, an application status workflow and compliance gates.
 */
const vendorSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, unique: true },

    // --- identity ---
    storeName: { type: String, required: true, trim: true, maxlength: 80 }, // business / brand name
    slug: { type: String, required: true, unique: true, lowercase: true, index: true },
    ownerName: { type: String, trim: true, maxlength: 100 },
    description: { type: String, default: '', maxlength: 2000 },
    activities: [{ type: String, enum: BUSINESS_ACTIVITIES }],
    sellsPackagedFood: { type: Boolean, default: false },
    requiresFssai: { type: Boolean, default: false, index: true }, // derived on save
    constitution: { type: String, enum: [...CONSTITUTIONS, ''], default: '' },
    yearEstablished: Number,
    logo: img,
    banner: img, // cover image
    gallery: [img],
    cuisines: [{ type: String, trim: true }],
    website: String,
    social: { instagram: String, facebook: String, other: String },

    // --- contact & location ---
    phone: { type: String, trim: true },
    orderContact: { type: String, trim: true }, // who to call about order issues
    address: { line1: String, landmark: String, city: String, state: String, pincode: String, country: { type: String, default: 'India' } },
    location: { lat: Number, lng: Number, mapUrl: String },

    // --- operations ---
    isHomeBased: { type: Boolean, default: false },
    dineIn: { type: Boolean, default: false },
    dineInDetails: { outletAddress: String, seating: Number, reservations: Boolean },
    deliveryOffered: { type: Boolean, default: true },
    pickupOffered: { type: Boolean, default: false },
    serviceablePincodes: [{ type: String, match: /^[1-9][0-9]{5}$/ }],
    deliveryRadiusKm: { type: Number, min: 0, max: 100, default: 0 },
    deliveryTerms: { minOrderValue: { type: Number, default: 0 }, fee: { type: Number, default: null }, timings: String, policy: String },
    operating: {
      days: [{ type: String, enum: ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'] }],
      openTime: String,
      closeTime: String,
      prepTimeMins: { type: Number, default: 20 },
      acceptingOrders: { type: Boolean, default: true },
    },
    preOrders: { enabled: { type: Boolean, default: false }, leadTimeHours: Number, cutoffTime: String, notes: String },
    cancellationPolicy: String,

    // --- compliance ---
    pan: { type: String, trim: true, uppercase: true },
    idProof: doc, // requested by admin during verification
    gst: { registered: { type: Boolean, default: false }, gstin: { type: String, uppercase: true, trim: true }, legalName: String, certificate: doc, willInformIfChanged: Boolean },
    businessProof: { type: { type: String }, number: String, document: doc },
    fssai: {
      number: { type: String, trim: true },
      type: { type: String, enum: ['', 'registration', 'state_licence', 'central_licence'], default: '' },
      validTill: Date,
      certificate: doc,
      status: { type: String, enum: ['not_provided', 'submitted', 'verified', 'rejected', 'expired'], default: 'not_provided' },
      verifiedAt: Date,
      verifiedBy: actor,
      note: String,
      reminderSentAt: Date,
    },
    vegan: {
      declared: { type: Boolean, default: false },
      handlesNonVegan: { type: Boolean, default: false },
      crossContactNotes: String,
      certification: { name: String, document: doc },
    },
    bank: { accountHolder: String, accountNumber: String, ifsc: { type: String, uppercase: true }, bankName: String, upi: String, proof: doc },
    declarations: { accepted: { type: Boolean, default: false }, acceptedAt: Date },

    // --- review workflow ---
    status: { type: String, enum: Object.values(VENDOR_STATUS), default: VENDOR_STATUS.DRAFT, index: true },
    statusReason: { type: String, default: '' },
    statusHistory: [{ status: String, note: String, by: actor, at: { type: Date, default: Date.now }, _id: false }],
    infoRequests: [{ note: String, fields: [String], requestedBy: actor, requestedAt: { type: Date, default: Date.now }, resolvedAt: Date }],
    adminNotes: [{ note: String, by: actor, at: { type: Date, default: Date.now } }],
    verifiedBadge: { type: Boolean, default: false }, // "VegGora Verified"
    veganReviewed: { type: Boolean, default: false }, // "Vegan Compliance Reviewed" (not third-party certification)
    submittedAt: Date,
    approvedAt: Date,
    commissionRate: { type: Number, min: 0, max: 100, default: null },
  },
  { timestamps: true },
);

vendorSchema.index({ 'address.pincode': 1 });
vendorSchema.index({ serviceablePincodes: 1 });

vendorSchema.pre('save', function derive(next) {
  this.requiresFssai = requiresFssai(this);
  next();
});

vendorSchema.methods.pushStatus = function pushStatus(status, note, byUser) {
  this.status = status;
  this.statusHistory.push({ status, note: note || '', by: byUser ? { user: byUser._id, name: byUser.name } : undefined, at: new Date() });
};

module.exports = mongoose.model('Vendor', vendorSchema);
