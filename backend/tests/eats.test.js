process.env.NODE_ENV = 'test';
process.env.MONGO_URI = process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/mv_test';
process.env.JWT_SECRET = 'test-secret-test-secret-123';

const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('crypto');
const http = require('http');
const mongoose = require('mongoose');

const app = require('../src/app');
const { geo } = require('../src/services/geo.service');
const { clearServiceabilityCache } = require('../src/services/serviceability.service');
const workflow = require('../src/services/vendorWorkflow.service');
const User = require('../src/models/User');
const Otp = require('../src/models/Otp');
const Vendor = require('../src/models/Vendor');
const Product = require('../src/models/Product');

const PINS = {
  226001: { city: 'Lucknow', state: 'Uttar Pradesh', lat: 26.8467, lng: 80.9462 },
  226010: { city: 'Lucknow', state: 'Uttar Pradesh', lat: 26.88, lng: 81.0 },
  110001: { city: 'New Delhi', state: 'Delhi', lat: 28.6328, lng: 77.2197 },
};
geo.http.indiaPost = async (pin) => (PINS[pin] ? { city: PINS[pin].city, district: PINS[pin].city, state: PINS[pin].state } : null);
geo.http.nominatim = async (pin) => (PINS[pin] ? { lat: PINS[pin].lat, lng: PINS[pin].lng } : null);

let server; let base;
async function api(method, path, { token, body } = {}) {
  const res = await fetch(`${base}/api/v1${path}`, {
    method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: body ? JSON.stringify(body) : undefined,
  });
  const json = await res.json().catch(() => ({}));
  return { status: res.status, body: json, data: json.data };
}
const hash = (email, code) => crypto.createHash('sha256').update(`${email}:${code}:${process.env.JWT_SECRET}`).digest('hex');
async function sendOtp(path, email, purpose) {
  const r = await api('POST', path, { body: purpose ? { email, purpose } : { email } });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  await Otp.updateOne({ email, purpose: purpose || 'login' }, { codeHash: hash(email, '123456') });
  return r;
}
const img = [{ url: 'https://example.com/a.jpg', public_id: 'a' }];
const ctx = {};

test.before(async () => {
  await mongoose.connect(process.env.MONGO_URI);
  await mongoose.connection.dropDatabase();
  await Promise.all(mongoose.modelNames().map((m) => mongoose.model(m).syncIndexes()));
  server = http.createServer(app).listen(0);
  base = `http://127.0.0.1:${server.address().port}`;
  await User.create({ name: 'Admin', email: 'admin@x.com', password: 'Admin1234', role: 'admin' });
  ctx.admin = (await api('POST', '/auth/login', { body: { email: 'admin@x.com', password: 'Admin1234' } })).data.token;
  const cat = await api('POST', '/admin/categories', { token: ctx.admin, body: { name: 'Meals' } });
  const sub = await api('POST', '/admin/subcategories', { token: ctx.admin, body: { name: 'Bowls', category: cat.data._id } });
  ctx.cat = cat.data._id; ctx.sub = sub.data._id;
});
test.after(async () => { server.close(); await mongoose.disconnect(); });

test('email OTP login: creates the customer on first login, blocks admins and bad codes', async () => {
  const sent = await sendOtp('/auth/otp/send', 'new@x.com');
  assert.equal(sent.data.isNewUser, true);
  const bad = await api('POST', '/auth/otp/verify', { body: { email: 'new@x.com', otp: '000000' } });
  assert.equal(bad.status, 400);
  const ok = await api('POST', '/auth/otp/verify', { body: { email: 'new@x.com', otp: '123456', name: 'Riya Sharma' } });
  assert.equal(ok.status, 200, JSON.stringify(ok.body));
  assert.equal(ok.data.user.role, 'customer'); assert.equal(ok.data.user.name, 'Riya Sharma');
  assert.ok(ok.data.token);
  ctx.customer = ok.data.token;
  // the same code cannot be reused
  assert.equal((await api('POST', '/auth/otp/verify', { body: { email: 'new@x.com', otp: '123456' } })).status, 400);
  // second login: existing user
  const again = await sendOtp('/auth/otp/send', 'new@x.com');
  assert.equal(again.data.isNewUser, false);
  // admins must use their password
  assert.equal((await api('POST', '/auth/otp/send', { body: { email: 'admin@x.com' } })).status, 403);
});

test('vendor application: draft -> incomplete submit blocked -> submit -> review -> more info -> approve', async () => {
  await sendOtp('/auth/send-otp', 'kitchen@x.com', 'register');
  const reg = await api('POST', '/auth/vendor/register', { body: { email: 'kitchen@x.com', otp: '123456', storeName: 'Green Bowl Kitchen', ownerName: 'Aman Verma', phone: '9876500001' } });
  assert.equal(reg.status, 201, JSON.stringify(reg.body));
  assert.equal(reg.data.vendor.status, 'draft');
  ctx.v = reg.data.token; ctx.vid = reg.data.vendor._id;

  // cannot create products or submit while incomplete
  const early = await api('POST', '/vendor/application/submit', { token: ctx.v });
  assert.equal(early.status, 400);
  assert.ok(early.body.errors.some((e) => e.field === 'activities'));
  assert.equal((await api('POST', '/vendor/products', { token: ctx.v, body: {} })).status, 403);

  const full = {
    activities: ['restaurant', 'cafe'], description: '100% vegan comfort food.', constitution: 'individual',
    address: { line1: '12 Hazratganj', pincode: '226001' }, deliveryOffered: true, serviceablePincodes: ['226001'], deliveryRadiusKm: 0,
    operating: { days: ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'], openTime: '00:00', closeTime: '23:59', prepTimeMins: 20 },
    gst: { registered: false, willInformIfChanged: true },
    vegan: { declared: true, handlesNonVegan: false }, declarations: { accepted: true },
    deliveryTerms: { minOrderValue: 200, fee: 30 },
  };
  const saved = await api('PUT', '/vendor/application', { token: ctx.v, body: full });
  assert.equal(saved.status, 200, JSON.stringify(saved.body));
  assert.equal(saved.data.vendor.address.city, 'Lucknow');
  assert.equal(saved.data.vendor.location.lat, 26.8467);
  assert.equal(saved.data.completeness.canSubmit, true);
  assert.ok(saved.data.completeness.activationBlockers.length > 0, 'food vendor needs FSSAI before going live');

  // GST "registered" needs a GSTIN
  const gst = await api('PUT', '/vendor/application', { token: ctx.v, body: { gst: { registered: true } } });
  assert.equal(gst.data.completeness.canSubmit, false);
  await api('PUT', '/vendor/application', { token: ctx.v, body: { gst: { registered: false } } });

  const sub = await api('POST', '/vendor/application/submit', { token: ctx.v });
  assert.equal(sub.status, 200, JSON.stringify(sub.body));
  assert.equal(sub.data.vendor.status, 'submitted');
  // locked while under review
  assert.equal((await api('PUT', '/vendor/application', { token: ctx.v, body: { description: 'x' } })).status, 409);

  const url = `/admin/vendors/${ctx.vid}/review`;
  assert.equal((await api('POST', url, { token: ctx.admin, body: { action: 'start_review' } })).status, 200);
  assert.equal((await api('POST', url, { token: ctx.admin, body: { action: 'request_info' } })).status, 400); // note required
  const info = await api('POST', url, { token: ctx.admin, body: { action: 'request_info', note: 'Please add your FSSAI details', fields: ['fssai'] } });
  assert.equal(info.data.status, 'more_info');
  assert.equal(info.data.infoRequests.length, 1);

  // vendor answers without a new account, then re-submits
  const fssai = await api('PUT', '/vendor/application', { token: ctx.v, body: { fssai: { number: '12345678901234', type: 'state_licence', validTill: '2030-01-01' } } });
  assert.equal(fssai.data.vendor.fssai.status, 'submitted');
  assert.equal((await api('POST', '/vendor/application/submit', { token: ctx.v })).data.vendor.status, 'submitted');

  const approve = await api('POST', url, { token: ctx.admin, body: { action: 'approve', note: 'Welcome aboard' } });
  assert.equal(approve.data.status, 'approved');
  const detail = await api('GET', `/admin/vendors/${ctx.vid}`, { token: ctx.admin });
  const trail = detail.data.vendor.statusHistory.map((h) => h.status);
  assert.deepEqual(trail.slice(0, 6), ['draft', 'submitted', 'under_review', 'more_info', 'submitted', 'approved']);
  assert.ok(detail.data.vendor.statusHistory.at(-1).by.name === 'Admin', 'audit trail records the admin');
});

test('FSSAI is a hard gate: approved food vendor stays hidden until FSSAI is verified', async () => {
  // admin adds a dish on behalf of the vendor (no SKU, restaurant details)
  const p = await api('POST', '/admin/products', { token: ctx.admin, body: {
    vendor: ctx.vid, name: 'Rainbow Buddha Bowl', category: ctx.cat, subCategory: ctx.sub, images: img,
    description: 'Quinoa, roasted veg, tahini.', ingredients: 'Quinoa, chickpeas, tahini', allergens: ['sesame'], dietaryTags: ['gluten_free'],
    spiceLevel: 'mild', prepTimeMins: 15, serves: 1, kind: 'prepared_food', trackStock: false,
    variants: [{ label: 'Regular', price: 240, discountedPrice: 210, stock: 0 }, { label: 'Large', price: 320, stock: 0 }],
  } });
  assert.equal(p.status, 201, JSON.stringify(p.body));
  assert.equal(p.data.status, 'approved');
  assert.equal(p.data.variants[0].sku, undefined);
  ctx.dish = p.data;

  assert.equal((await api('GET', '/products')).body.pagination.total, 0, 'hidden: FSSAI not verified');
  assert.equal((await api('GET', `/products/${ctx.dish.slug}`)).status, 404);

  const wrongStatus = await api('PATCH', `/admin/vendors/${ctx.vid}/verification`, { token: ctx.admin, body: { fssaiStatus: 'verified', verifiedBadge: true, veganReviewed: true } });
  assert.equal(wrongStatus.status, 200);
  assert.equal(wrongStatus.data.fssai.status, 'verified');
  clearServiceabilityCache();
  assert.equal((await api('GET', '/products')).body.pagination.total, 1, 'live after verification');

  // lapsed licence hides everything again and flips the status
  await Vendor.updateOne({ _id: ctx.vid }, { 'fssai.validTill': new Date(Date.now() - 86400000) });
  const job = await workflow.checkComplianceExpiry();
  assert.equal(job.expired, 1);
  assert.equal((await Vendor.findById(ctx.vid)).status, 'compliance_expired');
  assert.equal((await api('GET', '/products')).body.pagination.total, 0);

  // vendor renews, admin verifies, back online
  const renew = await api('PUT', '/vendor/application', { token: ctx.v, body: { fssai: { validTill: '2031-01-01' } } });
  assert.equal(renew.status, 200, JSON.stringify(renew.body));
  await api('PATCH', `/admin/vendors/${ctx.vid}/verification`, { token: ctx.admin, body: { fssaiStatus: 'verified' } });
  clearServiceabilityCache();
  assert.equal((await Vendor.findById(ctx.vid)).status, 'approved');
  assert.equal((await api('GET', '/products')).body.pagination.total, 1);
});

test('pincode: serviceable areas, distance and ETA, restaurants list, not-available message', async () => {
  const ok = await api('GET', '/location/pincode/226001');
  assert.equal(ok.data.serviceable, true); assert.equal(ok.data.city, 'Lucknow'); assert.equal(ok.data.restaurantCount, 1);
  const no = await api('GET', '/location/pincode/110001');
  assert.equal(no.data.serviceable, false); assert.equal(no.data.city, 'New Delhi');
  assert.equal((await api('GET', '/location/pincode/999999')).data.known, false);
  assert.equal((await api('GET', '/location/pincode/12')).status, 400);

  const near = await api('GET', '/products?pincode=226001');
  assert.equal(near.body.serviceable, true);
  assert.equal(near.data.length, 1);
  assert.equal(typeof near.data[0].vendor.distanceKm, 'number');
  assert.ok(near.data[0].vendor.etaMins >= 20);
  assert.equal(near.data[0].vendor.isOpen, true);

  const far = await api('GET', '/products?pincode=110001');
  assert.equal(far.body.serviceable, false); assert.equal(far.data.length, 0);

  const rest = await api('GET', '/restaurants?pincode=226001');
  assert.equal(rest.data.length, 1);
  assert.equal(rest.data[0].storeName, 'Green Bowl Kitchen');
  assert.equal(rest.data[0].verifiedBadge, true);
  assert.equal(rest.data[0].minOrderValue, 200);
  assert.equal((await api('GET', '/restaurants?pincode=110001')).data.length, 0);

  // radius based delivery: a kitchen in 226010 reaches 226001 by distance (not by being listed)
  await Vendor.updateOne({ _id: ctx.vid }, { 'address.pincode': '226010', serviceablePincodes: ['226010'], deliveryRadiusKm: 20, location: { lat: 26.88, lng: 81.0 } });
  clearServiceabilityCache();
  const radius = await api('GET', '/restaurants?pincode=226001');
  assert.equal(radius.data.length, 1);
  assert.ok(radius.data[0].distanceKm > 3 && radius.data[0].distanceKm < 15, `distance ${radius.data[0].distanceKm}`);
  await Vendor.updateOne({ _id: ctx.vid }, { deliveryRadiusKm: 2 });
  clearServiceabilityCache();
  assert.equal((await api('GET', '/restaurants?pincode=226001')).data.length, 0, 'outside radius and not on the list');
  await Vendor.updateOne({ _id: ctx.vid }, { 'address.pincode': '226001', serviceablePincodes: ['226001'], deliveryRadiusKm: 0 });
  clearServiceabilityCache();
});

test('checkout: pincode and minimum order rules, made-to-order items do not use stock', async () => {
  const addr = async (pincode) => (await api('POST', '/addresses', { token: ctx.customer, body: { name: 'Riya', mobile: '9876543210', addressLine: '5 Park Street', city: 'Lucknow', state: 'Uttar Pradesh', pincode } })).data._id;
  const home = await addr('226001'); const delhi = await addr('110001');
  const detail = await api('GET', `/products/${ctx.dish.slug}?pincode=226001`);
  const [regular, large] = detail.data.variants;
  assert.equal(detail.data.serviceable, true);

  // 210 is above the restaurant's minimum order of 200
  const fine = await api('POST', '/checkout/preview', { token: ctx.customer, body: { items: [{ productId: ctx.dish._id, variantId: regular._id, quantity: 1 }], pincode: '226001' } });
  assert.equal(fine.status, 200, JSON.stringify(fine.body));
  assert.equal(fine.data.shipments[0].shippingFee, 30);

  await Vendor.updateOne({ _id: ctx.vid }, { 'deliveryTerms.minOrderValue': 500 });
  const min = await api('POST', '/checkout/preview', { token: ctx.customer, body: { items: [{ productId: ctx.dish._id, variantId: regular._id, quantity: 1 }] } });
  assert.equal(min.status, 400); assert.equal(min.body.code, 'MIN_ORDER');
  await Vendor.updateOne({ _id: ctx.vid }, { 'deliveryTerms.minOrderValue': 200 });

  // does not deliver to Delhi
  const out = await api('POST', '/orders', { token: ctx.customer, body: { items: [{ productId: ctx.dish._id, variantId: regular._id, quantity: 1 }], addressId: delhi, paymentMode: 'COD' } });
  assert.equal(out.status, 409); assert.equal(out.body.code, 'NOT_SERVICEABLE');

  // custom delivery fee of the restaurant (30), not the platform default
  const placed = await api('POST', '/orders', { token: ctx.customer, body: { items: [{ productId: ctx.dish._id, variantId: large._id, quantity: 1 }], addressId: home, paymentMode: 'COD' } });
  assert.equal(placed.status, 201, JSON.stringify(placed.body));
  assert.equal(placed.data.orders[0].shippingFee, 30);
  assert.equal(placed.data.orders[0].subtotal, 320);
  const after = await Product.findById(ctx.dish._id);
  assert.equal(after.variants[1].stock, 0, 'stock untouched for made-to-order dishes');
  assert.equal(after.soldCount, 1);

  // closed kitchen: not accepting orders
  await Vendor.updateOne({ _id: ctx.vid }, { 'operating.acceptingOrders': false });
  const closed = await api('POST', '/orders', { token: ctx.customer, body: { items: [{ productId: ctx.dish._id, variantId: regular._id, quantity: 1 }], addressId: home, paymentMode: 'COD' } });
  assert.equal(closed.status, 409); assert.equal(closed.body.code, 'VENDOR_CLOSED');
});
