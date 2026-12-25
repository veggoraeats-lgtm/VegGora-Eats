/** Every backend call the UI makes, typed in one place. */
import { del, get, getPaged, getRaw, patch, post, put } from "./api";
import type * as T from "./types";
import { currentPincode } from "@/src/store/locationStore";

/** Adds the customer's pincode (if chosen) so the server only returns restaurants that deliver there. */
const withPin = <Q extends Record<string, unknown>>(q?: Q) => ({ ...(q ?? {}), pincode: currentPincode() });

export type Query = Record<string, unknown>;
export type ProductQuery = {
  page?: number; limit?: number; q?: string; category?: string; subCategory?: string; vendor?: string;
  tag?: string; minPrice?: number; maxPrice?: number; rating?: number; inStock?: boolean;
  sort?: "newest" | "price_asc" | "price_desc" | "popular" | "rating";
};

/* ---------------------------- storefront ---------------------------- */
export const catalog = {
  home: () => get<{
    banners: T.Banner[]; carousels: T.Carousel[]; categories: T.Category[]; collections: T.Collection[];
    newArrivals: T.Product[]; bestSellers: T.Product[]; topRated: T.Product[];
    restaurants: T.Restaurant[]; serviceable?: boolean;
  }>("/home", withPin()),
  config: () => get<{ currency: string; shippingFee: number; freeShippingAbove: number; codMaxAmount: number; onlinePaymentsEnabled: boolean; paymentWindowMinutes: number }>("/config"),
  categories: () => get<T.Category[]>("/categories"),
  products: (q: ProductQuery) => getPaged<T.Product>("/products", withPin(q)),
  product: (idOrSlug: string) => get<T.Product>(`/products/${encodeURIComponent(idOrSlug)}`, withPin()),
  related: (id: string) => get<T.Product[]>(`/products/${id}/related`, withPin()),
  reviews: (id: string, page = 1) =>
    getRaw<{ data: { reviews: T.Review[]; summary: T.ReviewSummary }; pagination: T.Pagination }>(`/products/${id}/reviews`, { page, limit: 6 }),
  suggestions: (q: string) =>
    get<{ products: { _id: string; name: string; slug: string; image?: string; price: number }[]; categories: { _id: string; name: string; slug: string }[] }>(
      "/products/search/suggestions", withPin({ q })),
  restaurants: (q: { q?: string; activity?: string; sort?: string; open?: boolean; page?: number; limit?: number } = {}) =>
    getPaged<T.Restaurant>("/restaurants", withPin(q)),
  store: (slug: string) => get<T.RestaurantDetail>(`/stores/${slug}`, withPin()),
  storeProducts: (slug: string, q: ProductQuery) => getPaged<T.Product>(`/stores/${slug}/products`, withPin(q)),
  pincode: (pin: string) => get<T.PincodeInfo>(`/location/pincode/${pin}`),
  collection: (slug: string, q: ProductQuery) =>
    getRaw<{ data: { collection: T.Collection; products: T.Product[] }; pagination: T.Pagination }>(`/collections/${slug}`, withPin(q)),
  banners: (position?: string) => get<T.Banner[]>("/banners", { position }),
  subscribe: (email: string) => post("/subscribe", { email }),
  contact: (body: { name: string; email: string; phone?: string; subject: string; message: string }) => post("/contact", body),
};

/* ------------------------------ customer ------------------------------ */
export const account = {
  addresses: () => get<T.Address[]>("/addresses"),
  addAddress: (b: Partial<T.Address>) => post<T.Address>("/addresses", b),
  updateAddress: (id: string, b: Partial<T.Address>) => put<T.Address>(`/addresses/${id}`, b),
  deleteAddress: (id: string) => del(`/addresses/${id}`),
  setDefaultAddress: (id: string) => patch(`/addresses/${id}/default`),
  updateProfile: (b: { name?: string; mobile?: string }) => patch("/auth/me", b),
  changePassword: (b: { currentPassword: string; newPassword: string }) => patch<{ token: string }>("/auth/change-password", b),
  notifications: (page = 1, unread?: boolean) =>
    getRaw<{ data: T.AppNotification[]; unreadCount: number; pagination: T.Pagination }>("/notifications", { page, limit: 20, unread }),
  markRead: (id: string) => patch(`/notifications/${id}/read`),
  markAllRead: () => patch("/notifications/read-all"),
  myReviews: (page = 1) => getPaged<T.Review>("/reviews/mine", { page }),
};

export type CartInput = { productId: string; variantId?: string; quantity: number }[];
export const orders = {
  preview: (items: CartInput, couponCode?: string) =>
    post<T.Checkout>("/checkout/preview", { items, couponCode: couponCode || undefined, pincode: currentPincode() }),
  place: (b: { items: CartInput; addressId: string; couponCode?: string; paymentMode: "COD" | "ONLINE"; notes?: string }) =>
    post<T.PlacedOrder>("/orders", b),
  list: (q: Query) => getPaged<T.Order>("/orders", q),
  get: (id: string) => get<{ order: T.Order; refunds: T.Refund[] }>(`/orders/${id}`),
  cancel: (id: string, b: { reason?: string; itemIds?: string[] }) =>
    post<{ order: T.Order; cancelledAmount: number; refund: { amount: number; status: string } | null }>(`/orders/${id}/cancel`, b),
  paymentDetails: (checkoutId: string) => get<NonNullable<T.PlacedOrder["payment"]>>(`/checkout/${checkoutId}/payment`),
  verifyPayment: (b: { razorpay_order_id: string; razorpay_payment_id: string; razorpay_signature: string }) =>
    post<{ orders: { _id: string; orderNumber: string }[] }>("/payments/verify", b),
};

export const reviews = {
  create: (productId: string, b: { rating: number; title?: string; comment?: string; images?: T.Img[] }) =>
    post<T.Review>(`/products/${productId}/reviews`, b),
  remove: (id: string) => del(`/reviews/${id}`),
};

/* ------------------------------- vendor ------------------------------- */
export const vendor = {
  application: () => get<{ vendor: T.VendorProfile; completeness: T.Completeness }>("/vendor/application"),
  saveApplication: (b: unknown) => put<{ vendor: T.VendorProfile; completeness: T.Completeness }>("/vendor/application", b),
  submitApplication: () => post<{ vendor: T.VendorProfile; completeness: T.Completeness }>("/vendor/application/submit"),
  dashboard: (q?: Query) => get<T.VendorDashboard>("/vendor/dashboard", q),
  products: (q: Query) => getPaged<T.Product>("/vendor/products", q),
  product: (id: string) => get<T.Product>(`/vendor/products/${id}`),
  createProduct: (b: unknown) => post<T.Product>("/vendor/products", b),
  updateProduct: (id: string, b: unknown) => put<T.Product>(`/vendor/products/${id}`, b),
  toggleProduct: (id: string, isActive: boolean) => patch(`/vendor/products/${id}/active`, { isActive }),
  deleteProduct: (id: string) => del(`/vendor/products/${id}`),
  inventory: (q: Query) => getPaged<T.InventoryRow>("/vendor/inventory", q),
  adjustStock: (productId: string, variantId: string, b: { mode: "set" | "add"; quantity: number; note?: string }) =>
    patch(`/vendor/inventory/${productId}/variants/${variantId}`, b),
  stockMovements: (q: Query) => getPaged<T.StockMovement>("/vendor/stock-movements", q),
  orders: (q: Query) => getPaged<T.Order>("/vendor/orders", q),
  order: (id: string) => get<{ order: T.Order; refunds: T.Refund[] }>(`/vendor/orders/${id}`),
  updateOrderStatus: (id: string, b: Query) => patch(`/vendor/orders/${id}/status`, b),
  cancelOrder: (id: string, b: { reason: string; itemIds?: string[] }) => post(`/vendor/orders/${id}/cancel`, b),
  payouts: (q: Query) =>
    getRaw<{ data: T.Payout[]; balance: { lifetimeEarnings: number; paidOut: number; availableBalance: number }; pagination: T.Pagination }>("/vendor/payouts", q),
  reviews: (q: Query) => getPaged<T.Review>("/vendor/reviews", q),
  replyReview: (id: string, text: string) => post(`/vendor/reviews/${id}/reply`, { text }),
};

/* -------------------------------- admin -------------------------------- */
export const admin = {
  dashboard: (q?: Query) => get<T.AdminDashboard>("/admin/dashboard", q),
  vendors: (q: Query) => getPaged<T.VendorProfile>("/admin/vendors", q),
  vendor: (id: string) => get<{ vendor: T.VendorProfile; stats: T.VendorProfile["stats"]; dashboard: T.VendorDashboard }>(`/admin/vendors/${id}`),
  setVendorStatus: (id: string, b: { status: string; reason?: string }) => patch(`/admin/vendors/${id}/status`, b),
  reviewVendor: (id: string, b: { action: string; note?: string; fields?: string[] }) => post<T.VendorProfile>(`/admin/vendors/${id}/review`, b),
  verifyVendor: (id: string, b: { fssaiStatus?: "verified" | "rejected"; verifiedBadge?: boolean; veganReviewed?: boolean; note?: string }) =>
    patch<T.VendorProfile>(`/admin/vendors/${id}/verification`, b),
  saveVendorApplication: (id: string, b: unknown) => put<T.VendorProfile>(`/admin/vendors/${id}/application`, b),
  addVendorNote: (id: string, note: string) => post(`/admin/vendors/${id}/notes`, { note }),
  createVendor: (b: unknown) => post<T.VendorProfile>("/admin/vendors", b),
  createProduct: (b: unknown) => post<T.Product>("/admin/products", b),
  updateProduct: (id: string, b: unknown) => put<T.Product>(`/admin/products/${id}`, b),
  product: (id: string) => get<T.Product>(`/admin/products/${id}`),
  setCommission: (id: string, commissionRate: number | null) => patch(`/admin/vendors/${id}/commission`, { commissionRate }),
  users: (q: Query) => getPaged<T.UserRow>("/admin/users", q),
  setUserStatus: (id: string, status: "active" | "blocked") => patch(`/admin/users/${id}/status`, { status }),
  products: (q: Query) => getPaged<T.Product>("/admin/products", q),
  moderateProduct: (id: string, b: { status: "approved" | "rejected"; reason?: string }) => patch(`/admin/products/${id}/moderate`, b),
  deleteProduct: (id: string) => del(`/admin/products/${id}`),
  orders: (q: Query) => getPaged<T.Order>("/admin/orders", q),
  order: (id: string) => get<{ order: T.Order; refunds: T.Refund[] }>(`/admin/orders/${id}`),
  updateOrderStatus: (id: string, b: Query) => patch(`/admin/orders/${id}/status`, b),
  cancelOrder: (id: string, b: { reason: string; itemIds?: string[] }) => post(`/admin/orders/${id}/cancel`, b),
  refunds: (q: Query) => getPaged<T.Refund>("/admin/refunds", q),
  retryRefund: (id: string) => post(`/admin/refunds/${id}/retry`),
  payouts: (q: Query) => getPaged<T.Payout>("/admin/payouts", q),
  createPayout: (b: { vendorId: string; amount: number; method?: string; reference?: string; note?: string }) => post("/admin/payouts", b),
  reviews: (q: Query) => getPaged<T.Review>("/admin/reviews", q),
  moderateReview: (id: string, status: "published" | "hidden") => patch(`/admin/reviews/${id}`, { status }),
  deleteReview: (id: string) => del(`/admin/reviews/${id}`),
  contacts: (q: Query) => getPaged<{ _id: string; name: string; email: string; phone?: string; subject: string; message: string; isResolved: boolean; createdAt: string }>("/admin/contacts", q),
  resolveContact: (id: string) => patch(`/admin/contacts/${id}/resolve`),
  subscribers: (q: Query) => getPaged<{ _id: string; email: string; isActive: boolean; createdAt: string }>("/admin/subscribers", q),
  stockMovements: (q: Query) => getPaged<T.StockMovement>("/admin/stock-movements", q),
};

/** Generic admin CRUD for resources that follow the same shape (categories, banners, coupons...). */
export const resource = (path: string) => ({
  list: (q: Query = {}) => getPaged<Record<string, unknown> & { _id: string }>(`/admin/${path}`, { limit: 100, ...q }),
  create: (b: unknown) => post(`/admin/${path}`, b),
  update: (id: string, b: unknown) => put(`/admin/${path}/${id}`, b),
  remove: (id: string) => del(`/admin/${path}/${id}`),
});
