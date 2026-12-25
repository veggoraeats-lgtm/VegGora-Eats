process.env.NODE_ENV = 'test';
process.env.MONGO_URI = process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/mv_test';
process.env.JWT_SECRET = 'test-secret-test-secret-123';
process.env.RAZORPAY_KEY_ID = 'rzp_test_key';
process.env.RAZORPAY_KEY_SECRET = 'rzp_test_secret';
process.env.RAZORPAY_WEBHOOK_SECRET = 'whsec_test';
process.env.DEFAULT_COMMISSION_RATE = '10';
process.env.SHIPPING_FEE = '50';
process.env.FREE_SHIPPING_ABOVE = '500';

const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('crypto');
const http = require('http');
const mongoose = require('mongoose');

const app = require('../src/app');
const gateway = require('../src/services/gateway.service');
const paymentService = require('../src/services/payment.service');
const User = require('../src/models/User');
const Otp = require('../src/models/Otp');
const Product = require('../src/models/Product');
const Order = require('../src/models/Order');
const Refund = require('../src/models/Refund');
const Payment = require('../src/models/Payment');
const Coupon = require('../src/models/Coupon');
const StockMovement = require('../src/models/StockMovement');
const { geo } = require('../src/services/geo.service');

// no internet in tests: stub the free pincode APIs
geo.http.indiaPost = async (pin) => (pin === '226001' ? { city: 'Lucknow', district: 'Lucknow', state: 'Uttar Pradesh' } : null);
geo.http.nominatim = async (pin) => (pin === '226001' ? { lat: 26.8467, lng: 80.9462 } : null);

let server; let base;
const refundCalls = [];
let rzpCounter = 0;
gateway.createOrder = async ({ amount }) => ({ id: `order_test_${++rzpCounter}`, amount: amount * 100 });
gateway.refund = async (paymentId, amount) => { refundCalls.push({ paymentId, amount }); return { id: `rfnd_${refundCalls.length}`, status: 'processed' }; };

async function api(method, path, { token, body, headers } = {}) {
  const res = await fetch(`${base}/api/v1${path}`, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}), ...headers },
    body: body ? JSON.stringify(body) : undefined,
  });
  const json = await res.json().catch(() => ({}));
  return { status: res.status, body: json, data: json.data };
}

const otpHash = (email, code) => crypto.createHash('sha256').update(`${email}:${code}:${process.env.JWT_SECRET}`).digest('hex');
async function registerVendor(email, storeName) {
  await api('POST', '/auth/send-otp', { body: { email, purpose: 'register' } });
  await Otp.updateOne({ email, purpose: 'register' }, { codeHash: otpHash(email, '123456') });
  return api('POST', '/auth/vendor/register', { body: { email, otp: '123456', storeName, password: 'Passw0rd!', confirmPassword: 'Passw0rd!' } });
}
const signPayment = (orderId, paymentId) => crypto.createHmac('sha256', 'rzp_test_secret').update(`${orderId}|${paymentId}`).digest('hex');

const ctx = {};
const variants = (extra = {}) => [
  { label: '1 Litre', price: 100, discountedPrice: 90, stock: 10, ...extra },
  { label: '2 Litre', price: 190, discountedPrice: 170, stock: 10 },
  { label: '5 Litre', price: 450, discountedPrice: 400, stock: 3 },
];
const img = [{ url: 'https://example.com/a.jpg', public_id: 'a' }];

test.before(async () => {
  await mongoose.connect(process.env.MONGO_URI);
  await mongoose.connection.dropDatabase();
  await Promise.all(mongoose.modelNames().map((m) => mongoose.model(m).syncIndexes()));
  server = http.createServer(app).listen(0);
  base = `http://127.0.0.1:${server.address().port}`;
});
test.after(async () => { server.close(); await mongoose.disconnect(); });

test('setup: admin, vendors, categories, products', async () => {
  await User.create({ name: 'Admin', email: 'admin@x.com', password: 'Admin1234', role: 'admin' });
  const login = await api('POST', '/auth/login', { body: { email: 'admin@x.com', password: 'Admin1234' } });
  assert.equal(login.status, 200);
  ctx.admin = login.data.token;

  const a = await registerVendor('va@x.com', 'Green Farm');
  const b = await registerVendor('vb@x.com', 'Organic Hub');
  assert.equal(a.status, 201); assert.equal(a.data.vendor.status, 'draft');
  ctx.va = a.data.token; ctx.vb = b.data.token;
  ctx.vendorA = a.data.vendor._id; ctx.vendorB = b.data.vendor._id;

  // pending vendor cannot create products
  const early = await api('POST', '/vendor/products', { token: ctx.va, body: {} });
  assert.equal(early.status, 403);

  for (const id of [ctx.vendorA, ctx.vendorB]) {
    const r = await api('PATCH', `/admin/vendors/${id}/status`, { token: ctx.admin, body: { status: 'approved' } });
    assert.equal(r.status, 200);
  }

  // approved vendors tell us where they deliver
  for (const t of [ctx.va, ctx.vb]) {
    const r = await api('PUT', '/vendor/application', { token: t, body: { address: { line1: '1 Market Road', pincode: '226001' }, serviceablePincodes: ['226001'] } });
    assert.equal(r.status, 200, JSON.stringify(r.body));
    assert.equal(r.data.vendor.address.city, 'Lucknow'); // filled from the pincode
  }

  const cat = await api('POST', '/admin/categories', { token: ctx.admin, body: { name: 'Oils' } });
  assert.equal(cat.status, 201);
  ctx.cat = cat.data._id;
  const sub = await api('POST', '/admin/subcategories', { token: ctx.admin, body: { name: 'Cold Pressed', category: ctx.cat } });
  assert.equal(sub.status, 201);
  ctx.sub = sub.data._id;
  // same sub-category name under another category must be allowed
  const cat2 = await api('POST', '/admin/categories', { token: ctx.admin, body: { name: 'Snacks' } });
  const sub2 = await api('POST', '/admin/subcategories', { token: ctx.admin, body: { name: 'Cold Pressed', category: cat2.data._id } });
  assert.equal(sub2.status, 201);

  const mk = async (token, name, extra) => api('POST', '/vendor/products', { token, body: { name, category: ctx.cat, subCategory: ctx.sub, images: img, variants: variants(extra), tags: ['featured'] } });
  const p1 = await mk(ctx.va, 'Groundnut Oil');
  const p2 = await mk(ctx.vb, 'Mustard Oil');
  assert.equal(p1.status, 201); assert.equal(p1.data.status, 'pending');
  ctx.p1 = p1.data; ctx.p2 = p2.data;

  // invalid discounted price is rejected
  const bad = await api('POST', '/vendor/products', { token: ctx.va, body: { name: 'Bad', category: ctx.cat, subCategory: ctx.sub, images: img, variants: [{ label: 'x', price: 10, discountedPrice: 20 }] } });
  assert.equal(bad.status, 400);
  // sub-category from a different category is rejected
  const mismatch = await api('POST', '/vendor/products', { token: ctx.va, body: { name: 'Mismatch', category: cat2.data._id, subCategory: ctx.sub, images: img, variants: variants() } });
  assert.equal(mismatch.status, 400);

  // pending products are not public
  assert.equal((await api('GET', '/products')).body.pagination.total, 0);
  for (const p of [ctx.p1, ctx.p2]) {
    assert.equal((await api('PATCH', `/admin/products/${p._id}/moderate`, { token: ctx.admin, body: { status: 'approved' } })).status, 200);
  }
  const list = await api('GET', '/products?sort=price_asc');
  assert.equal(list.body.pagination.total, 2);
  assert.equal(list.data[0].minSellingPrice, 90);
  const detail = await api('GET', `/products/${ctx.p1.slug}`);
  assert.equal(detail.data.variants.length, 3);
  assert.equal(detail.data.variants[0].sellingPrice, 90);
  assert.equal(detail.data.variants[0].lowStockThreshold, undefined, 'internal field must not leak');
  assert.equal((await api('GET', `/products?minPrice=1000`)).body.pagination.total, 0);
  assert.equal((await api('GET', `/products?q=mustard`)).body.pagination.total, 1);
  ctx.p1v = detail.data.variants; // [1L,2L,5L]
  const d2 = await api('GET', `/products/${ctx.p2.slug}`);
  ctx.p2v = d2.data.variants;
});

test('security: authentication and role isolation', async () => {
  assert.equal((await api('GET', '/admin/dashboard')).status, 401);
  assert.equal((await api('GET', '/admin/dashboard', { token: ctx.va })).status, 403);
  assert.equal((await api('GET', '/vendor/dashboard', { token: ctx.admin })).status, 403);
  assert.equal((await api('GET', '/orders')).status, 401);
  // vendor B cannot touch vendor A's product
  const r = await api('PUT', `/vendor/products/${ctx.p1._id}`, { token: ctx.vb, body: { brand: 'hack' } });
  assert.equal(r.status, 404);
  assert.equal((await api('GET', '/auth/me', { token: 'garbage' })).status, 401);
  // injection style payloads are rejected by validation, not executed
  const inj = await api('POST', '/auth/login', { body: { email: { $gt: '' }, password: { $gt: '' } } });
  assert.equal(inj.status, 400);
});

test('customer: register, address, wishlist, preview with coupon', async () => {
  const reg = await api('POST', '/auth/register', { body: { name: 'Riya', email: 'riya@x.com', password: 'Passw0rd1' } });
  assert.equal(reg.status, 201);
  ctx.c = reg.data.token;
  const addr = await api('POST', '/addresses', { token: ctx.c, body: { name: 'Riya', mobile: '9876543210', addressLine: '12 MG Road', city: 'Lucknow', state: 'UP', pincode: '226001' } });
  assert.equal(addr.status, 201); assert.equal(addr.data.isDefault, true);
  ctx.addr = addr.data._id;

  assert.equal((await api('POST', `/wishlist/${ctx.p1._id}`, { token: ctx.c })).status, 200);
  assert.equal((await api('GET', '/wishlist', { token: ctx.c })).data.length, 1);

  await Coupon.create({ code: 'SAVE10', type: 'percentage', value: 10, maxDiscountAmount: 50, startDate: new Date(Date.now() - 1000), endDate: new Date(Date.now() + 86400000), usageLimit: 2, perUserLimit: 1 });
  const items = [{ productId: ctx.p1._id, variantId: ctx.p1v[1]._id, quantity: 2 }, { productId: ctx.p2._id, variantId: ctx.p2v[0]._id, quantity: 1 }];
  const pv = await api('POST', '/checkout/preview', { token: ctx.c, body: { items, couponCode: 'save10' } });
  assert.equal(pv.status, 200);
  // 2*170 = 340 (vendor A) + 90 (vendor B) = 430; 10% = 43 (< cap 50)
  assert.equal(pv.data.subtotal, 430);
  assert.equal(pv.data.discount, 43);
  assert.equal(pv.data.shipments.length, 2);
  assert.equal(pv.data.shippingFee, 100); // both under 500 => 50 each
  assert.equal(pv.data.total, 430 - 43 + 100);
  assert.equal((await api('POST', '/checkout/preview', { token: ctx.c, body: { items, couponCode: 'NOPE' } })).status, 400);
  ctx.items = items;
});

test('COD order across two vendors, stock, vendor isolation, delivery and revenue', async () => {
  const r = await api('POST', '/orders', { token: ctx.c, body: { items: ctx.items, addressId: ctx.addr, couponCode: 'SAVE10', paymentMode: 'COD' } });
  assert.equal(r.status, 201, JSON.stringify(r.body));
  assert.equal(r.data.orders.length, 2);
  const oA = r.data.orders.find((o) => o.vendor === ctx.vendorA);
  const oB = r.data.orders.find((o) => o.vendor === ctx.vendorB);
  // vendor A: subtotal 340, 80% share of discount; commission 10% of 340 = 34
  assert.equal(oA.subtotal, 340);
  assert.equal(oA.commissionTotal, 34);
  assert.equal(oA.vendorEarning, 340 - 34 + 50);
  assert.equal(oA.discount + oB.discount, 43);
  ctx.orderA = oA._id; ctx.orderB = oB._id;

  // stock reduced immediately (COD too) and ledger written
  const p1 = await Product.findById(ctx.p1._id);
  assert.equal(p1.variants.id(ctx.p1v[1]._id).stock, 8);
  assert.equal(await StockMovement.countDocuments({ order: oA._id, reason: 'sale' }), 1);

  // vendor isolation
  const listA = await api('GET', '/vendor/orders', { token: ctx.va });
  assert.equal(listA.body.pagination.total, 1);
  assert.equal((await api('GET', `/vendor/orders/${ctx.orderB}`, { token: ctx.va })).status, 404);
  assert.equal((await api('GET', `/orders/${ctx.orderA}`, { token: ctx.vb })).status, 404);

  // coupon exhausted for same user (perUserLimit 1)
  const again = await api('POST', '/checkout/preview', { token: ctx.c, body: { items: ctx.items, couponCode: 'SAVE10' } });
  assert.equal(again.status, 400);

  // invalid jump rejected, valid flow works
  assert.equal((await api('PATCH', `/vendor/orders/${ctx.orderA}/status`, { token: ctx.va, body: { status: 'delivered' } })).status, 400);
  for (const s of ['processing', 'packed', 'shipped', 'out_for_delivery']) {
    const u = await api('PATCH', `/vendor/orders/${ctx.orderA}/status`, { token: ctx.va, body: { status: s, ...(s === 'shipped' ? { courierName: 'Delhivery', trackingId: 'T123' } : {}) } });
    assert.equal(u.status, 200, JSON.stringify(u.body));
  }
  // customer cannot cancel a shipped order
  assert.equal((await api('POST', `/orders/${ctx.orderA}/cancel`, { token: ctx.c, body: {} })).status, 400);
  const del = await api('PATCH', `/vendor/orders/${ctx.orderA}/status`, { token: ctx.va, body: { status: 'delivered' } });
  assert.equal(del.data.order.paymentStatus, 'paid'); // cash collected

  const dash = await api('GET', '/vendor/dashboard', { token: ctx.va });
  assert.equal(dash.data.revenue.orders, 1);
  assert.equal(dash.data.revenue.earnings, 356);
  assert.equal(dash.data.revenue.commission, 34);
  assert.equal(dash.data.revenue.grossSales, 340);
  assert.equal(dash.data.wallet.availableBalance, 356);
  // vendor B sees none of A's revenue
  const dashB = await api('GET', '/vendor/dashboard', { token: ctx.vb });
  assert.equal(dashB.data.revenue.earnings, 0);
  assert.equal(dashB.data.wallet.pendingOrders, 1);
});

test('reviews: only after delivery, one per product, rating cache', async () => {
  const noBuy = await api('POST', `/products/${ctx.p2._id}/reviews`, { token: ctx.c, body: { rating: 5 } });
  assert.equal(noBuy.status, 403); // order B not delivered
  const ok1 = await api('POST', `/products/${ctx.p1._id}/reviews`, { token: ctx.c, body: { rating: 4, title: 'Good', comment: 'Fresh oil' } });
  assert.equal(ok1.status, 201);
  assert.equal((await api('POST', `/products/${ctx.p1._id}/reviews`, { token: ctx.c, body: { rating: 5 } })).status, 409);
  const p = await api('GET', `/products/${ctx.p1._id}`);
  assert.equal(p.data.ratingAvg, 4); assert.equal(p.data.ratingCount, 1);
  const list = await api('GET', `/products/${ctx.p1._id}/reviews`);
  assert.equal(list.data.summary.breakdown['4'], 1);
  const reply = await api('POST', `/vendor/reviews/${ok1.data._id}/reply`, { token: ctx.va, body: { text: 'Thank you!' } });
  assert.equal(reply.status, 200);
  // admin hides -> rating recalculated
  await api('PATCH', `/admin/reviews/${ok1.data._id}`, { token: ctx.admin, body: { status: 'hidden' } });
  assert.equal((await api('GET', `/products/${ctx.p1._id}`)).data.ratingCount, 0);
});

test('concurrency: stock can never be oversold', async () => {
  // 5 Litre variant of product 1 has stock 3
  const v5 = ctx.p1v[2]._id;
  const attempts = await Promise.all(Array.from({ length: 8 }, () =>
    api('POST', '/orders', { token: ctx.c, body: { items: [{ productId: ctx.p1._id, variantId: v5, quantity: 1 }], addressId: ctx.addr, paymentMode: 'COD' } })));
  const okCount = attempts.filter((a) => a.status === 201).length;
  const conflicts = attempts.filter((a) => a.status === 409).length;
  assert.equal(okCount, 3);
  assert.equal(conflicts, 5);
  const p = await Product.findById(ctx.p1._id);
  assert.equal(p.variants.id(v5).stock, 0);
  // out of stock is reported on preview too
  assert.equal((await api('POST', '/checkout/preview', { token: ctx.c, body: { items: [{ productId: ctx.p1._id, variantId: v5, quantity: 1 }] } })).status, 409);
});

test('customer cancels a COD order: stock restored, no refund needed', async () => {
  const before = (await Product.findById(ctx.p2._id)).variants.id(ctx.p2v[0]._id).stock;
  const c = await api('POST', `/orders/${ctx.orderB}/cancel`, { token: ctx.c, body: { reason: 'Changed my mind' } });
  assert.equal(c.status, 200);
  assert.equal(c.data.order.orderStatus, 'cancelled');
  assert.equal(c.data.refund, null);
  const after = (await Product.findById(ctx.p2._id)).variants.id(ctx.p2v[0]._id).stock;
  assert.equal(after, before + 1);
  assert.equal((await api('POST', `/orders/${ctx.orderB}/cancel`, { token: ctx.c, body: {} })).status, 400);
});

test('online payment: signature check, item-level cancel with refund, stock restore', async () => {
  const items = [
    { productId: ctx.p1._id, variantId: ctx.p1v[0]._id, quantity: 3 }, // 3 x 90 = 270
    { productId: ctx.p1._id, variantId: ctx.p1v[1]._id, quantity: 2 }, // 2 x 170 = 340  => 610 (free shipping)
  ];
  const r = await api('POST', '/orders', { token: ctx.c, body: { items, addressId: ctx.addr, paymentMode: 'ONLINE' } });
  assert.equal(r.status, 201, JSON.stringify(r.body));
  assert.equal(r.data.totalAmount, 610);
  assert.equal(r.data.payment.amount, 61000);
  const order = r.data.orders[0];
  ctx.onlineOrder = order._id;
  const rz = r.data.payment.razorpayOrderId;

  // vendor cannot see or process an unpaid online order
  assert.equal((await api('GET', '/vendor/orders', { token: ctx.va })).body.data.filter((o) => o._id === order._id).length, 0);
  assert.equal((await api('PATCH', `/vendor/orders/${order._id}/status`, { token: ctx.va, body: { status: 'processing' } })).status, 404);

  // forged signature is rejected, order stays unpaid
  const forged = await api('POST', '/payments/verify', { token: ctx.c, body: { razorpay_order_id: rz, razorpay_payment_id: 'pay_fake1', razorpay_signature: 'f'.repeat(64) } });
  assert.equal(forged.status, 400);
  assert.equal((await Order.findById(order._id)).paymentStatus, 'pending');
  // another customer cannot verify someone else's payment
  const other = await api('POST', '/auth/register', { body: { name: 'Other', email: 'other@x.com', password: 'Passw0rd1' } });
  const stolen = await api('POST', '/payments/verify', { token: other.data.token, body: { razorpay_order_id: rz, razorpay_payment_id: 'pay_x1', razorpay_signature: signPayment(rz, 'pay_x1') } });
  assert.equal(stolen.status, 404);

  const payId = 'pay_real1';
  const good = await api('POST', '/payments/verify', { token: ctx.c, body: { razorpay_order_id: rz, razorpay_payment_id: payId, razorpay_signature: signPayment(rz, payId) } });
  assert.equal(good.status, 200, JSON.stringify(good.body));
  // idempotent
  assert.equal((await api('POST', '/payments/verify', { token: ctx.c, body: { razorpay_order_id: rz, razorpay_payment_id: payId, razorpay_signature: signPayment(rz, payId) } })).status, 200);
  assert.equal((await Order.findById(order._id)).paymentStatus, 'paid');
  assert.equal((await api('GET', '/vendor/orders', { token: ctx.va })).body.data.some((o) => o._id === order._id), true);

  // cancel only the 2 Litre line => refund 340
  const fresh = await Order.findById(order._id);
  const line2 = fresh.items.find((i) => i.variantLabel === '2 Litre');
  const stockBefore = (await Product.findById(ctx.p1._id)).variants.id(ctx.p1v[1]._id).stock;
  const c = await api('POST', `/orders/${order._id}/cancel`, { token: ctx.c, body: { itemIds: [String(line2._id)], reason: 'Ordered by mistake' } });
  assert.equal(c.status, 200, JSON.stringify(c.body));
  assert.equal(c.data.cancelledAmount, 340);
  assert.equal(refundCalls.at(-1).amount, 340);
  assert.equal(refundCalls.at(-1).paymentId, payId);
  assert.equal(c.data.order.orderStatus, 'pending'); // one item still active
  assert.equal(c.data.order.paymentStatus, 'partially_refunded');
  assert.equal((await Product.findById(ctx.p1._id)).variants.id(ctx.p1v[1]._id).stock, stockBefore + 2);
  // vendor earning now only reflects the remaining 270 (commission 27)
  assert.equal(c.data.order.commissionTotal, 27);
  assert.equal(c.data.order.vendorEarning, 270 - 27 + 0);
  // cancel the rest => remaining 270 refunded, order cancelled
  const c2 = await api('POST', `/orders/${order._id}/cancel`, { token: ctx.c, body: { reason: 'Not needed' } });
  assert.equal(c2.status, 200);
  assert.equal(refundCalls.at(-1).amount, 270);
  assert.equal(c2.data.order.orderStatus, 'cancelled');
  assert.equal(c2.data.order.paymentStatus, 'refunded');
  assert.equal(await Refund.countDocuments({ order: order._id, status: 'processed' }), 2);
});

test('online: unpaid checkout expires, releases stock and coupon; late payment is refunded', async () => {
  await Coupon.create({ code: 'FLAT20', type: 'flat', value: 20, startDate: new Date(Date.now() - 1000), endDate: new Date(Date.now() + 86400000), usageLimit: 1 });
  const stockOf = async () => (await Product.findById(ctx.p2._id)).variants.id(ctx.p2v[1]._id).stock;
  const before = await stockOf();
  const r = await api('POST', '/orders', { token: ctx.c, body: { items: [{ productId: ctx.p2._id, variantId: ctx.p2v[1]._id, quantity: 2 }], addressId: ctx.addr, couponCode: 'FLAT20', paymentMode: 'ONLINE' } });
  assert.equal(r.status, 201, JSON.stringify(r.body));
  assert.equal(await stockOf(), before - 2);
  assert.equal((await Coupon.findOne({ code: 'FLAT20' })).usedCount, 1);
  const rz = r.data.payment.razorpayOrderId;

  await Payment.updateOne({ razorpayOrderId: rz }, { expiresAt: new Date(Date.now() - 1000) });
  const job = await paymentService.expireUnpaidCheckouts();
  assert.equal(job.cancelled, 1);
  assert.equal(await stockOf(), before);
  assert.equal((await Coupon.findOne({ code: 'FLAT20' })).usedCount, 0);
  assert.equal((await Order.findById(r.data.orders[0]._id)).orderStatus, 'cancelled');
  assert.equal((await api('GET', `/checkout/${r.data.checkoutId}/payment`, { token: ctx.c })).status, 400);

  // customer pays anyway after expiry (webhook) => money must be returned automatically
  const body = JSON.stringify({ event: 'payment.captured', payload: { payment: { entity: { id: 'pay_late1', order_id: rz, method: 'upi' } } } });
  const sig = crypto.createHmac('sha256', 'whsec_test').update(body).digest('hex');
  const badWh = await fetch(`${base}/api/v1/payments/webhook`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-razorpay-signature': 'bad' }, body });
  assert.equal(badWh.status, 400);
  const callsBefore = refundCalls.length;
  const wh = await fetch(`${base}/api/v1/payments/webhook`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-razorpay-signature': sig }, body });
  assert.equal(wh.status, 200);
  assert.equal(refundCalls.length, callsBefore + 1);
  assert.equal(refundCalls.at(-1).amount, r.data.totalAmount);
  assert.equal((await Order.findById(r.data.orders[0]._id)).paymentStatus, 'refunded');
});

test('online paid order: shipped, RTO delivered => stock back and full refund', async () => {
  const stockOf = async () => (await Product.findById(ctx.p2._id)).variants.id(ctx.p2v[0]._id).stock;
  const before = await stockOf();
  const r = await api('POST', '/orders', { token: ctx.c, body: { items: [{ productId: ctx.p2._id, variantId: ctx.p2v[0]._id, quantity: 2 }], addressId: ctx.addr, paymentMode: 'ONLINE' } });
  const rz = r.data.payment.razorpayOrderId;
  await api('POST', '/payments/verify', { token: ctx.c, body: { razorpay_order_id: rz, razorpay_payment_id: 'pay_rto1', razorpay_signature: signPayment(rz, 'pay_rto1') } });
  const id = r.data.orders[0]._id;
  for (const s of ['processing', 'packed', 'shipped', 'rto_initiated', 'rto_in_transit']) {
    assert.equal((await api('PATCH', `/vendor/orders/${id}/status`, { token: ctx.vb, body: { status: s } })).status, 200, s);
  }
  const fin = await api('PATCH', `/vendor/orders/${id}/status`, { token: ctx.vb, body: { status: 'rto_delivered' } });
  assert.equal(fin.status, 200);
  assert.equal(await stockOf(), before);
  assert.equal(refundCalls.at(-1).amount, r.data.totalAmount);
  assert.equal(fin.data.order.vendorEarning, 0);
});

test('payouts: admin pays only up to the vendor balance; vendor and admin dashboards agree', async () => {
  const tooMuch = await api('POST', '/admin/payouts', { token: ctx.admin, body: { vendorId: ctx.vendorA, amount: 5000 } });
  assert.equal(tooMuch.status, 400);
  const pay = await api('POST', '/admin/payouts', { token: ctx.admin, body: { vendorId: ctx.vendorA, amount: 300, reference: 'UTR123' } });
  assert.equal(pay.status, 201);
  const dash = await api('GET', '/vendor/dashboard', { token: ctx.va });
  assert.equal(dash.data.wallet.paidOut, 300);
  assert.equal(dash.data.wallet.availableBalance, 56);

  const vendors = await api('GET', '/admin/vendors', { token: ctx.admin });
  const va = vendors.data.find((v) => v._id === ctx.vendorA);
  assert.equal(va.stats.revenue, 356);
  assert.equal(va.stats.products, 1);
  assert.equal(va.stats.deliveredOrders, 1);

  const ad = await api('GET', '/admin/dashboard', { token: ctx.admin });
  assert.equal(ad.status, 200);
  assert.equal(ad.data.revenue.lifetime.commission, 34);
  assert.equal(ad.data.vendors.approved, 2);
  assert.equal(ad.data.payouts.paidToVendors, 300);
  assert.ok(ad.data.refunds.totalRefunded > 0);
});

test('vendor inventory: manual stock adjust is atomic, logged and validated', async () => {
  const inv = await api('GET', '/vendor/inventory?stock=out', { token: ctx.va });
  assert.equal(inv.status, 200);
  assert.ok(inv.data.some((i) => i.variantLabel === '5 Litre' && i.stock === 0));
  const r = await api('PATCH', `/vendor/inventory/${ctx.p1._id}/variants/${ctx.p1v[2]._id}`, { token: ctx.va, body: { mode: 'add', quantity: 25, note: 'Restocked' } });
  assert.equal(r.status, 200); assert.equal(r.data.after, 25);
  assert.equal((await api('PATCH', `/vendor/inventory/${ctx.p1._id}/variants/${ctx.p1v[2]._id}`, { token: ctx.va, body: { mode: 'add', quantity: -100 } })).status, 400);
  // vendor B cannot adjust vendor A's stock
  assert.equal((await api('PATCH', `/vendor/inventory/${ctx.p1._id}/variants/${ctx.p1v[2]._id}`, { token: ctx.vb, body: { mode: 'set', quantity: 1 } })).status, 404);
  const mv = await api('GET', '/vendor/stock-movements', { token: ctx.va });
  assert.ok(mv.data.some((m) => m.reason === 'manual_adjustment' && m.change === 25));
});

test('product edit keeps stock, deletion blocked when orders exist, suspended vendor hides products', async () => {
  const detail = await api('GET', `/vendor/products/${ctx.p1._id}`, { token: ctx.va });
  const vs = detail.data.variants.map((v) => ({ _id: v._id, label: v.label, price: v.price, discountedPrice: v.label === '1 Litre' ? 80 : v.discountedPrice }));
  const up = await api('PUT', `/vendor/products/${ctx.p1._id}`, { token: ctx.va, body: { variants: vs } });
  assert.equal(up.status, 200, JSON.stringify(up.body));
  assert.equal(up.data.variants[2].stock, 25); // stock untouched by product edit
  assert.equal(up.data.variants[0].discountedPrice, 80);
  assert.equal((await api('DELETE', `/vendor/products/${ctx.p1._id}`, { token: ctx.va })).status, 409);

  await api('PATCH', `/admin/vendors/${ctx.vendorB}/status`, { token: ctx.admin, body: { status: 'suspended', reason: 'Policy' } });
  assert.equal((await api('GET', '/products?q=mustard')).body.pagination.total, 0);
  assert.equal((await api('GET', `/products/${ctx.p2.slug}`)).status, 404);
  const blocked = await api('POST', '/orders', { token: ctx.c, body: { items: [{ productId: ctx.p2._id, variantId: ctx.p2v[0]._id, quantity: 1 }], addressId: ctx.addr, paymentMode: 'COD' } });
  assert.equal(blocked.status, 409);
});

test('admin guards: category in use cannot be deleted; blocked users cannot login', async () => {
  assert.equal((await api('DELETE', `/admin/categories/${ctx.cat}`, { token: ctx.admin })).status, 409);
  const u = await User.findOne({ email: 'other@x.com' });
  await api('PATCH', `/admin/users/${u._id}/status`, { token: ctx.admin, body: { status: 'blocked' } });
  assert.equal((await api('POST', '/auth/login', { body: { email: 'other@x.com', password: 'Passw0rd1' } })).status, 403);
});
