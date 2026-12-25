const express = require('express');
const v = require('../validators');
const validate = require('../middleware/validate');
const upload = require('../middleware/upload');
const { authenticate, optionalAuth, authorize, vendorContext } = require('../middleware/auth');
const { authLimiter, otpLimiter } = require('../middleware/rateLimit');
const { ROLES } = require('../constants');
const { makeSellerOrderController } = require('../controllers/sellerOrder.controller');

const authC = require('../controllers/auth.controller');
const accountC = require('../controllers/account.controller');
const catalogC = require('../controllers/catalog.controller');
const restaurantC = require('../controllers/restaurant.controller');
const productC = require('../controllers/product.controller');
const orderC = require('../controllers/order.controller');
const reviewC = require('../controllers/review.controller');
const vendorC = require('../controllers/vendor.controller');
const adminC = require('../controllers/admin.controller');
const cmsC = require('../controllers/cms.controller');
const uploadC = require('../controllers/upload.controller');

const router = express.Router();
const { idParam } = v;
const vendorOnly = [authenticate, authorize(ROLES.VENDOR)];
const approvedVendor = [...vendorOnly, vendorContext({ approvedOnly: true })];
const anyVendor = [...vendorOnly, vendorContext()];
const adminOnly = [authenticate, authorize(ROLES.ADMIN)];

router.get('/health', (req, res) => res.json({ success: true, status: 'ok', time: new Date().toISOString() }));

/* ================================ AUTH ================================ */
router.post('/auth/send-otp', otpLimiter, validate({ body: v.auth.sendOtp }), authC.sendOtp);
router.post('/auth/otp/send', otpLimiter, validate({ body: v.auth.otpSend }), authC.sendLoginOtp);
router.post('/auth/otp/verify', authLimiter, validate({ body: v.auth.otpVerify }), authC.verifyLoginOtp);
router.post('/auth/register', authLimiter, validate({ body: v.auth.register }), authC.register);
router.post('/auth/vendor/register', authLimiter, validate({ body: v.auth.vendorRegister }), authC.registerVendor);
router.post('/auth/login', authLimiter, validate({ body: v.auth.login }), authC.login);
router.post('/auth/reset-password', authLimiter, validate({ body: v.auth.resetPassword }), authC.resetPassword);
router.get('/auth/me', authenticate, authC.me);
router.patch('/auth/me', authenticate, validate({ body: v.auth.updateProfile }), authC.updateProfile);
router.patch('/auth/change-password', authenticate, validate({ body: v.auth.changePassword }), authC.changePassword);

/* ========================== PUBLIC STOREFRONT ========================== */
router.get('/config', catalogC.config);
router.get('/home', catalogC.home);
router.get('/restaurants', restaurantC.listRestaurants);
router.get('/location/pincode/:pin', restaurantC.checkPincode);
router.get('/categories', catalogC.listCategories);
router.get('/categories/:idOrSlug', catalogC.getCategory);
router.get('/subcategories', catalogC.listSubCategories);
router.get('/products', validate({ query: v.productQuery }), catalogC.listProducts);
router.get('/products/search/suggestions', catalogC.searchSuggestions);
router.get('/products/:idOrSlug', optionalAuth, catalogC.getProduct);
router.get('/products/:id/related', validate({ params: idParam }), catalogC.relatedProducts);
router.get('/products/:id/reviews', validate({ params: idParam }), catalogC.productReviews);
router.get('/stores', restaurantC.listRestaurants);
router.get('/stores/:slug', restaurantC.getStore);
router.get('/stores/:slug/products', validate({ query: v.productQuery }), catalogC.getStoreProducts);
router.get('/banners', catalogC.listBanners);
router.get('/carousels', catalogC.listCarousels);
router.get('/reels', catalogC.listReels);
router.get('/collections', catalogC.listCollections);
router.get('/collections/:slug', validate({ query: v.productQuery }), catalogC.getCollection);
router.post('/contact', authLimiter, validate({ body: v.cms.contact }), cmsC.submitContact);
router.post('/subscribe', authLimiter, validate({ body: v.cms.subscribe }), cmsC.subscribe);

/* ============================ CUSTOMER AREA ============================ */
router.get('/addresses', authenticate, accountC.listAddresses);
router.post('/addresses', authenticate, validate({ body: v.address }), accountC.createAddress);
router.put('/addresses/:id', authenticate, validate({ params: idParam, body: v.address.partial() }), accountC.updateAddress);
router.patch('/addresses/:id/default', authenticate, validate({ params: idParam }), accountC.setDefaultAddress);
router.delete('/addresses/:id', authenticate, validate({ params: idParam }), accountC.deleteAddress);

router.get('/wishlist', authenticate, accountC.getWishlist);
router.post('/wishlist/:id', authenticate, validate({ params: idParam }), accountC.addToWishlist);
router.delete('/wishlist/:id', authenticate, validate({ params: idParam }), accountC.removeFromWishlist);

router.get('/notifications', authenticate, validate({ query: v.notificationQuery }), accountC.listNotifications);
router.patch('/notifications/read-all', authenticate, accountC.markAllRead);
router.patch('/notifications/:id/read', authenticate, validate({ params: idParam }), accountC.markRead);

router.post('/checkout/preview', authenticate, validate({ body: v.checkout.preview }), orderC.preview);
router.get('/checkout/:checkoutId/payment', authenticate, orderC.paymentDetails);
router.post('/orders', authenticate, validate({ body: v.checkout.place }), orderC.place);
router.get('/orders', authenticate, validate({ query: v.orderQuery }), orderC.list);
router.get('/orders/:id', authenticate, validate({ params: idParam }), orderC.get);
router.post('/orders/:id/cancel', authenticate, validate({ params: idParam, body: v.orderCancel }), orderC.cancel);
router.post('/payments/verify', authenticate, validate({ body: v.checkout.verifyPayment }), orderC.verifyPayment);

router.get('/reviews/mine', authenticate, reviewC.mine);
router.post('/products/:id/reviews', authenticate, validate({ params: idParam, body: v.review.create }), reviewC.create);
router.patch('/reviews/:id', authenticate, validate({ params: idParam, body: v.review.update }), reviewC.update);
router.delete('/reviews/:id', authenticate, validate({ params: idParam }), reviewC.remove);

router.post('/uploads', authenticate, upload.array('images', 10), uploadC.upload);

/* ============================== VENDOR PANEL ============================== */
const vendorOrders = makeSellerOrderController({ audience: 'vendor' });
router.get('/vendor/profile', ...anyVendor, vendorC.getApplication);
router.patch('/vendor/profile', ...anyVendor, validate({ body: v.vendorApplication }), vendorC.saveApplication);
router.get('/vendor/application', ...anyVendor, vendorC.getApplication);
router.put('/vendor/application', ...anyVendor, validate({ body: v.vendorApplication }), vendorC.saveApplication);
router.post('/vendor/application/submit', ...anyVendor, vendorC.submitApplication);
router.get('/vendor/dashboard', ...anyVendor, validate({ query: v.z.object({ ...v.dateRange }) }), vendorC.dashboard);

router.get('/vendor/products', ...anyVendor, validate({ query: v.listQuery }), productC.listMine);
router.post('/vendor/products', ...approvedVendor, validate({ body: v.product.create }), productC.create);
router.get('/vendor/products/:id', ...anyVendor, validate({ params: idParam }), productC.getMine);
router.put('/vendor/products/:id', ...approvedVendor, validate({ params: idParam, body: v.product.update }), productC.update);
router.patch('/vendor/products/:id/active', ...approvedVendor, validate({ params: idParam, body: v.z.object({ isActive: v.z.boolean().optional() }) }), productC.toggleActive);
router.delete('/vendor/products/:id', ...approvedVendor, validate({ params: idParam }), productC.remove);

router.get('/vendor/inventory', ...anyVendor, validate({ query: v.z.object({ ...v.pageQuery, q: v.z.string().max(100).optional(), stock: v.z.enum(['low', 'out', 'in']).optional() }) }), vendorC.inventoryList);
router.patch('/vendor/inventory/:productId/variants/:variantId', ...approvedVendor, validate({ params: v.z.object({ productId: v.objectId, variantId: v.objectId }), body: v.stockAdjust }), vendorC.adjustStock);
router.get('/vendor/stock-movements', ...anyVendor, vendorC.stockMovements);

router.get('/vendor/orders', ...anyVendor, validate({ query: v.orderQuery }), vendorOrders.list);
router.get('/vendor/orders/:id', ...anyVendor, validate({ params: idParam }), vendorOrders.get);
router.patch('/vendor/orders/:id/status', ...approvedVendor, validate({ params: idParam, body: v.orderStatus }), vendorOrders.updateStatus);
router.post('/vendor/orders/:id/cancel', ...approvedVendor, validate({ params: idParam, body: v.sellerOrderCancel }), vendorOrders.cancel);

router.get('/vendor/payouts', ...anyVendor, vendorC.payouts);
router.get('/vendor/reviews', ...anyVendor, reviewC.vendorList);
router.post('/vendor/reviews/:id/reply', ...approvedVendor, validate({ params: idParam, body: v.review.reply }), reviewC.reply);

/* ============================== ADMIN PANEL ============================== */
const adminOrders = makeSellerOrderController({ audience: 'admin' });
router.get('/admin/dashboard', ...adminOnly, validate({ query: v.z.object({ ...v.dateRange }) }), adminC.dashboard);

router.get('/admin/vendors', ...adminOnly, validate({ query: v.listQuery }), adminC.listVendors);
router.post('/admin/vendors', ...adminOnly, validate({ body: v.adminCreateVendor }), adminC.createVendor);
router.put('/admin/vendors/:id/application', ...adminOnly, validate({ params: idParam, body: v.vendorApplication }), adminC.saveVendorApplication);
router.post('/admin/vendors/:id/review', ...adminOnly, validate({ params: idParam, body: v.vendorReview }), adminC.reviewVendor);
router.patch('/admin/vendors/:id/verification', ...adminOnly, validate({ params: idParam, body: v.vendorVerification }), adminC.setVendorVerification);
router.post('/admin/vendors/:id/notes', ...adminOnly, validate({ params: idParam, body: v.adminNote }), adminC.addVendorNote);
router.get('/admin/vendors/:id', ...adminOnly, validate({ params: idParam }), adminC.getVendor);
router.patch('/admin/vendors/:id/status', ...adminOnly, validate({ params: idParam, body: v.vendorStatus }), adminC.setVendorStatus);
router.patch('/admin/vendors/:id/commission', ...adminOnly, validate({ params: idParam, body: v.vendorCommission }), adminC.setVendorCommission);

router.get('/admin/users', ...adminOnly, validate({ query: v.listQuery.extend({ role: v.z.enum(['customer', 'vendor', 'admin']).optional() }) }), adminC.listUsers);
router.get('/admin/users/:id', ...adminOnly, validate({ params: idParam }), adminC.getUser);
router.patch('/admin/users/:id/status', ...adminOnly, validate({ params: idParam, body: v.userStatus }), adminC.setUserStatus);

router.get('/admin/categories', ...adminOnly, adminC.listCategories);
router.post('/admin/categories', ...adminOnly, validate({ body: v.category }), adminC.createCategory);
router.put('/admin/categories/:id', ...adminOnly, validate({ params: idParam, body: v.category.partial() }), adminC.updateCategory);
router.delete('/admin/categories/:id', ...adminOnly, validate({ params: idParam }), adminC.deleteCategory);
router.get('/admin/subcategories', ...adminOnly, adminC.listSubCategories);
router.post('/admin/subcategories', ...adminOnly, validate({ body: v.subCategory }), adminC.createSubCategory);
router.put('/admin/subcategories/:id', ...adminOnly, validate({ params: idParam, body: v.subCategory.partial() }), adminC.updateSubCategory);
router.delete('/admin/subcategories/:id', ...adminOnly, validate({ params: idParam }), adminC.deleteSubCategory);

router.get('/admin/products', ...adminOnly, validate({ query: v.listQuery }), productC.adminList);
router.post('/admin/products', ...adminOnly, validate({ body: v.product.adminCreate }), productC.adminCreate);
router.get('/admin/products/:id', ...adminOnly, validate({ params: idParam }), productC.adminGet);
router.patch('/admin/products/:id/moderate', ...adminOnly, validate({ params: idParam, body: v.productModeration }), productC.moderate);
router.put('/admin/products/:id', ...adminOnly, validate({ params: idParam, body: v.product.update }), productC.adminUpdate);
router.delete('/admin/products/:id', ...adminOnly, validate({ params: idParam }), productC.adminRemove);

router.get('/admin/orders', ...adminOnly, validate({ query: v.orderQuery }), adminOrders.list);
router.get('/admin/orders/:id', ...adminOnly, validate({ params: idParam }), adminOrders.get);
router.patch('/admin/orders/:id/status', ...adminOnly, validate({ params: idParam, body: v.orderStatus }), adminOrders.updateStatus);
router.post('/admin/orders/:id/cancel', ...adminOnly, validate({ params: idParam, body: v.sellerOrderCancel }), adminOrders.cancel);

router.get('/admin/refunds', ...adminOnly, adminC.listRefunds);
router.post('/admin/refunds/:id/retry', ...adminOnly, validate({ params: idParam }), adminC.retryRefund);
router.get('/admin/payouts', ...adminOnly, adminC.listPayouts);
router.post('/admin/payouts', ...adminOnly, validate({ body: v.payout }), adminC.createPayout);
router.get('/admin/stock-movements', ...adminOnly, adminC.stockMovements);

router.get('/admin/reviews', ...adminOnly, reviewC.adminList);
router.patch('/admin/reviews/:id', ...adminOnly, validate({ params: idParam, body: v.review.moderate }), reviewC.moderate);
router.delete('/admin/reviews/:id', ...adminOnly, validate({ params: idParam }), reviewC.adminRemove);

const mountCrud = (path, controller, schema) => {
  router.get(`/admin/${path}`, ...adminOnly, controller.list);
  router.post(`/admin/${path}`, ...adminOnly, validate({ body: schema }), controller.create);
  router.get(`/admin/${path}/:id`, ...adminOnly, validate({ params: idParam }), controller.get);
  router.put(`/admin/${path}/:id`, ...adminOnly, validate({ params: idParam, body: schema.partial ? schema.partial() : schema }), controller.update);
  router.delete(`/admin/${path}/:id`, ...adminOnly, validate({ params: idParam }), controller.remove);
};
mountCrud('banners', cmsC.banners, v.cms.banner);
mountCrud('carousels', cmsC.carousels, v.cms.carousel);
mountCrud('reels', cmsC.reels, v.cms.reel);
mountCrud('collections', cmsC.collections, v.cms.collection);
router.get('/admin/coupons', ...adminOnly, cmsC.coupons.list);
router.post('/admin/coupons', ...adminOnly, validate({ body: v.coupon }), cmsC.coupons.create);
router.get('/admin/coupons/:id', ...adminOnly, validate({ params: idParam }), cmsC.coupons.get);
router.put('/admin/coupons/:id', ...adminOnly, validate({ params: idParam, body: v.coupon }), cmsC.coupons.update);
router.delete('/admin/coupons/:id', ...adminOnly, validate({ params: idParam }), cmsC.coupons.remove);

router.get('/admin/contacts', ...adminOnly, cmsC.listContacts);
router.patch('/admin/contacts/:id/resolve', ...adminOnly, validate({ params: idParam }), cmsC.resolveContact);
router.get('/admin/subscribers', ...adminOnly, cmsC.listSubscribers);

module.exports = router;
