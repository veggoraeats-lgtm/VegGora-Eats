const { z } = require('zod');
const { PRODUCT_TAGS, ORDER_STATUS, BUSINESS_ACTIVITIES, CONSTITUTIONS, DIETARY_TAGS, PRODUCT_KINDS } = require('../constants');

/* ---------- primitives ---------- */
const objectId = z.string().regex(/^[0-9a-fA-F]{24}$/, 'Invalid id');
const trimmed = (min = 1, max = 200) => z.string().trim().min(min).max(max);
const email = z.string().trim().toLowerCase().email('Invalid email');
const mobile = z.string().trim().regex(/^[0-9]{10}$/, 'Mobile must be 10 digits');
const password = z.string().min(8, 'Password must be at least 8 characters')
  .regex(/[A-Za-z]/, 'Password must contain a letter').regex(/[0-9]/, 'Password must contain a number');
const image = z.object({ url: z.string().url(), public_id: z.string().default('') });
const pincode = z.string().trim().regex(/^[1-9][0-9]{5}$/, 'Enter a valid 6-digit pincode');
const money = z.coerce.number().min(0).max(10000000);
const bool = z.union([z.boolean(), z.enum(['true', 'false']).transform((v) => v === 'true')]);

const idParam = z.object({ id: objectId });
const pageQuery = { page: z.coerce.number().int().min(1).default(1), limit: z.coerce.number().int().min(1).max(100).default(20) };
const listQuery = z.object({ ...pageQuery, q: z.string().trim().max(100).optional(), status: z.string().trim().max(30).optional() });
const dateRange = { from: z.string().optional(), to: z.string().optional() };

/* ---------- auth ---------- */
const auth = {
  register: z.object({ name: trimmed(2, 100), email, mobile: mobile.optional(), password }),
  sendOtp: z.object({ email, purpose: z.enum(['register', 'reset-password']) }),
  // Step 1 of the vendor journey: email OTP, brand name and owner. The rest is filled in the application form.
  vendorRegister: z.object({
    email, otp: z.string().trim().length(6), storeName: trimmed(2, 80), ownerName: trimmed(2, 100).optional(),
    phone: mobile.optional(), password: password.optional(),
  }),
  otpSend: z.object({ email }),
  otpVerify: z.object({ email, otp: z.string().trim().length(6), name: trimmed(2, 100).optional() }),
  login: z.object({ email: z.string().trim().toLowerCase().min(3), password: z.string().min(1) }),
  resetPassword: z.object({ email, otp: z.string().trim().length(6), password }),
  updateProfile: z.object({ name: trimmed(2, 100).optional(), mobile: mobile.optional() }),
  changePassword: z.object({ currentPassword: z.string().min(1), newPassword: password }),
};

const address = z.object({
  type: z.enum(['home', 'office', 'other']).default('home'),
  name: trimmed(2, 100), mobile, email: email.optional().or(z.literal('')),
  addressLine: trimmed(3, 300), landmark: z.string().trim().max(150).optional(),
  city: trimmed(2, 80), district: z.string().trim().max(80).optional(), state: trimmed(2, 80),
  country: z.string().trim().max(60).default('India'), pincode: z.string().trim().regex(/^[0-9]{6}$/, 'Pincode must be 6 digits'),
  isDefault: bool.optional(),
});

/* ---------- catalog ---------- */
const category = z.object({
  name: trimmed(2, 80), description: z.string().max(500).optional(), image: image.optional().nullable(),
  isActive: bool.optional(), sortOrder: z.coerce.number().int().optional(),
});
const subCategory = category.extend({ category: objectId });

const variant = z.object({
  _id: objectId.optional(),
  label: trimmed(1, 60),
  price: money,
  discountedPrice: money.optional().default(0),
  stock: z.coerce.number().int().min(0).max(1000000).optional(),
  lowStockThreshold: z.coerce.number().int().min(0).optional(),
  images: z.array(image).max(8).optional(),
  useProductImages: bool.optional(),
  isActive: bool.optional(),
}).refine((v) => !v.discountedPrice || v.discountedPrice <= v.price, {
  path: ['discountedPrice'], message: 'Discounted price cannot be greater than price',
});

const productBase = z.object({
  name: trimmed(2, 200),
  brand: z.string().trim().max(80).optional(),
  kind: z.enum(PRODUCT_KINDS).optional(),
  ingredients: z.string().trim().max(3000).optional(),
  allergens: z.array(z.string().trim().min(1).max(40)).max(20).optional(),
  dietaryTags: z.array(z.enum(DIETARY_TAGS)).max(DIETARY_TAGS.length).optional(),
  spiceLevel: z.enum(['none', 'mild', 'medium', 'hot']).optional(),
  prepTimeMins: z.coerce.number().int().min(0).max(1440).optional(),
  serves: z.coerce.number().int().min(1).max(100).optional(),
  netQuantity: z.string().trim().max(40).optional(),
  shelfLife: z.string().trim().max(80).optional(),
  storageInstructions: z.string().trim().max(500).optional(),
  manufacturer: z.object({ name: z.string().trim().max(120).optional(), address: z.string().trim().max(300).optional() }).optional(),
  labelImages: z.array(image).max(6).optional(),
  isPreorder: bool.optional(),
  leadTimeHours: z.coerce.number().int().min(0).max(720).optional(),
  veganConfirmed: bool.optional(),
  trackStock: bool.optional(),
  shortDescription: z.string().trim().max(500).optional(),
  description: z.string().max(20000).optional(),
  category: objectId,
  subCategory: objectId,
  images: z.array(image).min(1, 'At least one image is required').max(10),
  variants: z.array(variant).min(1, 'At least one variant is required').max(30),
  tags: z.array(z.enum(PRODUCT_TAGS)).max(PRODUCT_TAGS.length).optional(),
  isActive: bool.optional(),
});
const product = {
  create: productBase,
  update: productBase.partial(),
  // admins create products on behalf of a vendor
  adminCreate: productBase.extend({ vendor: objectId }),
};

const productQuery = z.object({
  ...pageQuery,
  q: z.string().trim().max(100).optional(),
  category: z.string().trim().max(60).optional(), // id or slug
  subCategory: z.string().trim().max(60).optional(),
  vendor: z.string().trim().max(80).optional(), // id or store slug
  tag: z.enum(PRODUCT_TAGS).optional(),
  minPrice: z.coerce.number().min(0).optional(),
  maxPrice: z.coerce.number().min(0).optional(),
  rating: z.coerce.number().min(1).max(5).optional(),
  inStock: bool.optional(),
  sort: z.enum(['newest', 'price_asc', 'price_desc', 'popular', 'rating']).default('newest'),
  pincode: pincode.optional(),
  kind: z.enum(PRODUCT_KINDS).optional(),
});

const stockAdjust = z.object({
  mode: z.enum(['set', 'add']),
  quantity: z.coerce.number().int().min(-1000000).max(1000000),
  note: z.string().trim().max(200).optional(),
});

/* ---------- orders ---------- */
const cartItems = z.array(z.object({
  productId: objectId, variantId: objectId.optional(), quantity: z.coerce.number().int().min(1).max(50),
})).min(1, 'Cart is empty').max(50);

const checkout = {
  preview: z.object({ items: cartItems, couponCode: z.string().trim().max(30).optional(), pincode: pincode.optional() }),
  place: z.object({
    items: cartItems, addressId: objectId, couponCode: z.string().trim().max(30).optional(),
    paymentMode: z.enum(['COD', 'ONLINE']), notes: z.string().trim().max(300).optional(),
  }),
  verifyPayment: z.object({
    razorpay_order_id: z.string().min(5), razorpay_payment_id: z.string().min(5), razorpay_signature: z.string().min(10),
  }),
};

const orderCancel = z.object({
  reason: z.string().trim().max(300).optional(), itemIds: z.array(objectId).max(50).optional(),
});
const sellerOrderCancel = z.object({
  reason: trimmed(3, 300), itemIds: z.array(objectId).max(50).optional(),
});
const orderStatus = z.object({
  status: z.enum(Object.values(ORDER_STATUS)),
  note: z.string().trim().max(300).optional(),
  courierName: z.string().trim().max(80).optional(),
  trackingId: z.string().trim().max(80).optional(),
  trackingUrl: z.string().trim().url().optional(),
  expectedDelivery: z.coerce.date().optional(),
  rtoReason: z.string().trim().max(300).optional(),
});
const orderQuery = z.object({
  ...pageQuery, q: z.string().trim().max(60).optional(),
  status: z.enum(Object.values(ORDER_STATUS)).optional(),
  paymentMode: z.enum(['COD', 'ONLINE']).optional(),
  vendor: objectId.optional(), ...dateRange,
});

/* ---------- reviews ---------- */
const review = {
  create: z.object({
    orderId: objectId.optional(), rating: z.coerce.number().int().min(1).max(5),
    title: z.string().trim().max(120).optional(), comment: z.string().trim().max(2000).optional(), images: z.array(image).max(4).optional(),
  }),
  update: z.object({
    rating: z.coerce.number().int().min(1).max(5).optional(),
    title: z.string().trim().max(120).optional(), comment: z.string().trim().max(2000).optional(), images: z.array(image).max(4).optional(),
  }),
  reply: z.object({ text: trimmed(1, 1000) }),
  moderate: z.object({ status: z.enum(['published', 'hidden']) }),
};

/* ---------- vendor / admin ---------- */
const docRef = z.object({ url: z.string().url(), public_id: z.string().default(''), name: z.string().max(120).optional() });
const hhmm = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Use HH:MM');
const day = z.enum(['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat']);

/** Everything is optional so the vendor can save a draft at any time. Completeness is checked on submit. */
const vendorApplication = z.object({
  storeName: trimmed(2, 80),
  ownerName: trimmed(2, 100),
  description: z.string().trim().max(2000),
  activities: z.array(z.enum(BUSINESS_ACTIVITIES)).max(BUSINESS_ACTIVITIES.length),
  sellsPackagedFood: bool,
  constitution: z.enum([...CONSTITUTIONS, '']),
  yearEstablished: z.coerce.number().int().min(1900).max(new Date().getFullYear()).nullable(),
  logo: image.nullable(), banner: image.nullable(), gallery: z.array(image).max(8),
  cuisines: z.array(z.string().trim().min(1).max(40)).max(12),
  website: z.string().trim().max(200),
  social: z.object({ instagram: z.string().max(200), facebook: z.string().max(200), other: z.string().max(200) }).partial(),
  phone: mobile, orderContact: mobile,
  address: z.object({
    line1: z.string().trim().max(200), landmark: z.string().trim().max(120), city: z.string().trim().max(80),
    state: z.string().trim().max(80), pincode, country: z.string().trim().max(60),
  }).partial(),
  location: z.object({ lat: z.coerce.number().min(-90).max(90), lng: z.coerce.number().min(-180).max(180), mapUrl: z.string().max(500) }).partial(),
  isHomeBased: bool, deliveryOffered: bool, pickupOffered: bool, dineIn: bool,
  dineInDetails: z.object({ outletAddress: z.string().max(300), seating: z.coerce.number().int().min(0).max(5000), reservations: bool }).partial(),
  serviceablePincodes: z.array(pincode).max(60),
  deliveryRadiusKm: z.coerce.number().min(0).max(100),
  deliveryTerms: z.object({
    minOrderValue: z.coerce.number().min(0), fee: z.coerce.number().min(0).nullable(), timings: z.string().max(120), policy: z.string().max(500),
  }).partial(),
  operating: z.object({
    days: z.array(day), openTime: hhmm, closeTime: hhmm, prepTimeMins: z.coerce.number().int().min(0).max(600), acceptingOrders: bool,
  }).partial(),
  preOrders: z.object({ enabled: bool, leadTimeHours: z.coerce.number().min(0).max(720), cutoffTime: hhmm, notes: z.string().max(300) }).partial(),
  cancellationPolicy: z.string().max(500),
  pan: z.string().trim().max(15),
  idProof: docRef.nullable(),
  gst: z.object({ registered: bool, gstin: z.string().trim().max(20), legalName: z.string().max(150), certificate: docRef.nullable(), willInformIfChanged: bool }).partial(),
  businessProof: z.object({ type: z.string().max(60), number: z.string().max(60), document: docRef.nullable() }).partial(),
  fssai: z.object({
    number: z.string().trim().max(20), type: z.enum(['', 'registration', 'state_licence', 'central_licence']),
    validTill: z.coerce.date().nullable(), certificate: docRef.nullable(),
  }).partial(),
  vegan: z.object({
    declared: bool, handlesNonVegan: bool, crossContactNotes: z.string().max(1000),
    certification: z.object({ name: z.string().max(120), document: docRef.nullable() }).partial(),
  }).partial(),
  bank: z.object({
    accountHolder: z.string().max(100), accountNumber: z.string().max(30), ifsc: z.string().max(15), bankName: z.string().max(80),
    upi: z.string().max(60), proof: docRef.nullable(),
  }).partial(),
  declarations: z.object({ accepted: bool }).partial(),
}).partial();

const vendorReview = z.object({
  action: z.enum(['start_review', 'approve', 'reject', 'hold', 'request_info', 'suspend', 'reactivate']),
  note: z.string().trim().max(600).optional(),
  fields: z.array(z.string().trim().max(60)).max(20).optional(),
});
const vendorVerification = z.object({
  fssaiStatus: z.enum(['verified', 'rejected']).optional(),
  verifiedBadge: bool.optional(), veganReviewed: bool.optional(),
  note: z.string().trim().max(400).optional(),
});
const adminNote = z.object({ note: trimmed(1, 600) });
const adminCreateVendor = z.object({
  email, storeName: trimmed(2, 80), ownerName: trimmed(2, 100), phone: mobile.optional(),
  activities: z.array(z.enum(BUSINESS_ACTIVITIES)).min(1), pincode, addressLine: trimmed(3, 200),
});

const vendorStatus = z.object({ status: z.enum(['approved', 'rejected', 'suspended']), reason: z.string().trim().max(300).optional() });
const vendorCommission = z.object({ commissionRate: z.coerce.number().min(0).max(100).nullable() });
const productModeration = z.object({ status: z.enum(['approved', 'rejected']), reason: z.string().trim().max(300).optional() });
const userStatus = z.object({ status: z.enum(['active', 'blocked']) });
const payout = z.object({
  vendorId: objectId, amount: z.coerce.number().min(1), method: z.string().trim().max(40).optional(),
  reference: z.string().trim().max(100).optional(), note: z.string().trim().max(300).optional(),
});

const coupon = z.object({
  code: z.string().trim().min(3).max(30).transform((v) => v.toUpperCase()),
  description: z.string().max(200).optional(),
  type: z.enum(['percentage', 'flat']), value: z.coerce.number().min(0),
  minOrderAmount: z.coerce.number().min(0).optional(),
  maxDiscountAmount: z.coerce.number().min(0).nullable().optional(),
  usageLimit: z.coerce.number().int().min(1).nullable().optional(),
  perUserLimit: z.coerce.number().int().min(1).nullable().optional(),
  startDate: z.coerce.date(), endDate: z.coerce.date(), isActive: bool.optional(),
}).refine((c) => c.endDate > c.startDate, { path: ['endDate'], message: 'End date must be after start date' })
  .refine((c) => c.type !== 'percentage' || c.value <= 100, { path: ['value'], message: 'Percentage cannot exceed 100' });

/* ---------- CMS ---------- */
const cms = {
  banner: z.object({
    title: trimmed(1, 150), subtitle: z.string().max(200).optional(), description: z.string().max(500).optional(),
    buttonText: z.string().max(40).optional(), link: z.string().max(300).optional(), image,
    position: z.string().max(40).optional(), displayOrder: z.coerce.number().int().optional(), isActive: bool.optional(),
  }),
  carousel: z.object({
    title: trimmed(1, 150), description: z.string().max(500).optional(), caption: z.string().max(200).optional(),
    buttonText: z.string().max(40).optional(), link: z.string().max(300).optional(), images: z.array(image).max(10).optional(),
    displayOrder: z.coerce.number().int().optional(), isActive: bool.optional(),
  }),
  reel: z.object({ title: trimmed(1, 150), link: z.string().url(), images: z.array(image).max(10).optional(), isActive: bool.optional() }),
  collection: z.object({
    name: trimmed(1, 100), description: z.string().max(500).optional(), image: image.optional().nullable(),
    type: z.enum(['manual', 'auto']).default('manual'), products: z.array(objectId).max(100).optional(),
    tag: z.enum(PRODUCT_TAGS).optional().or(z.literal('')), isFeatured: bool.optional(), isActive: bool.optional(),
    sortOrder: z.coerce.number().int().optional(),
  }),
  contact: z.object({ name: trimmed(2, 100), email, phone: mobile.optional().or(z.literal('')), subject: trimmed(2, 150), message: trimmed(5, 2000) }),
  subscribe: z.object({ email }),
};

const notificationQuery = z.object({ ...pageQuery, unread: bool.optional() });

module.exports = {
  z, objectId, idParam, listQuery, pageQuery, dateRange, auth, address, category, subCategory, product, productQuery,
  stockAdjust, checkout, orderCancel, sellerOrderCancel, orderStatus, orderQuery, review, vendorApplication, vendorReview, vendorVerification, adminNote, adminCreateVendor, pincode, vendorStatus,
  vendorCommission, productModeration, userStatus, payout, coupon, cms, notificationQuery, image,
};
