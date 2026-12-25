export interface Img { url: string; public_id?: string }

export interface Pagination { total: number; page: number; limit: number; totalPages: number }
export interface Paged<T> { items: T[]; pagination: Pagination; serviceable?: boolean }

export interface Category {
  _id: string; name: string; slug: string; description?: string; image?: Img;
  isActive: boolean; sortOrder: number; subCategories?: SubCategory[];
}
export interface SubCategory {
  _id: string; name: string; slug: string; description?: string; image?: Img; isActive: boolean; sortOrder: number;
  category: string | { _id: string; name: string; slug: string };
}

export interface Variant {
  _id: string; label: string; price: number; discountedPrice: number;
  sellingPrice: number; discountPercent: number; stock: number; lowStockThreshold?: number;
  inStock?: boolean; isActive: boolean; images: Img[]; useProductImages: boolean;
}

export interface Product {
  _id: string; name: string; slug: string; brand?: string; shortDescription?: string; description?: string;
  images: Img[]; variants: Variant[]; tags: string[];
  minPrice: number; minSellingPrice: number; maxSellingPrice: number;
  ratingAvg: number; ratingCount: number; soldCount: number; inStock?: boolean;
  status?: "pending" | "approved" | "rejected"; rejectionReason?: string; isActive?: boolean;
  totalStock?: number; defaultVariantId?: string | null; createdAt?: string;
  category?: { _id: string; name: string; slug: string };
  subCategory?: { _id: string; name: string; slug: string };
  vendor?: VendorRef;
  kind?: "prepared_food" | "packaged_food" | "daily_essential";
  ingredients?: string; allergens?: string[]; dietaryTags?: string[]; spiceLevel?: "none" | "mild" | "medium" | "hot";
  prepTimeMins?: number; serves?: number; netQuantity?: string; shelfLife?: string; storageInstructions?: string;
  manufacturer?: { name?: string; address?: string }; labelImages?: Img[]; isPreorder?: boolean; leadTimeHours?: number;
  trackStock?: boolean; veganConfirmed?: boolean; serviceable?: boolean;
}

/** Restaurant reference on a product, enriched with distance when a pincode is known. */
export interface VendorRef {
  _id?: string; storeName: string; slug: string; logo?: Img; description?: string; city?: string;
  distanceKm?: number | null; etaMins?: number | null; isOpen?: boolean; openLabel?: string;
  verifiedBadge?: boolean; veganReviewed?: boolean;
}

export interface Restaurant {
  _id: string; storeName: string; slug: string; logo?: Img; banner?: Img; description?: string; cuisines: string[];
  activities: string[]; city?: string; verifiedBadge?: boolean; veganReviewed?: boolean; isHomeBased?: boolean; dineIn?: boolean;
  distanceKm: number | null; etaMins: number | null; isOpen: boolean; openLabel: string;
  minOrderValue: number; deliveryFee: number | null; rating: { average: number; count: number }; productCount: number;
}
export interface RestaurantDetail extends Omit<Restaurant, "etaMins"> {
  gallery?: Img[]; address?: { line1?: string; landmark?: string; city?: string; state?: string; pincode?: string };
  phone?: string; website?: string; social?: { instagram?: string; facebook?: string; other?: string };
  operating?: { days?: string[]; openTime?: string; closeTime?: string; prepTimeMins?: number; acceptingOrders?: boolean };
  deliveryTerms?: { minOrderValue?: number; fee?: number | null; timings?: string; policy?: string };
  preOrders?: { enabled?: boolean; leadTimeHours?: number; notes?: string };
  fssai?: { number?: string; type?: string; validTill?: string };
  pickupOffered?: boolean; deliveryOffered?: boolean; dineInDetails?: { outletAddress?: string; seating?: number; reservations?: boolean };
  deliversToYou?: boolean; etaMins?: number | null; createdAt?: string;
}
export interface PincodeInfo {
  pincode: string; city: string | null; state: string | null; lat: number | null; lng: number | null;
  known: boolean; serviceable: boolean; restaurantCount: number;
}

export interface Review {
  _id: string; rating: number; title?: string; comment?: string; images?: Img[]; createdAt: string;
  user?: { _id: string; name: string }; product?: { _id: string; name: string; slug: string; images?: Img[] };
  vendorReply?: { text: string; repliedAt: string }; status?: "published" | "hidden";
  vendor?: { storeName: string };
}
export interface ReviewSummary { average: number; count: number; breakdown: Record<string, number> }

export interface Address {
  _id: string; type: "home" | "office" | "other"; name: string; mobile: string; email?: string;
  addressLine: string; landmark?: string; city: string; district?: string; state: string; country: string;
  pincode: string; isDefault: boolean;
}

export type OrderStatus =
  | "pending" | "processing" | "packed" | "shipped" | "out_for_delivery" | "delivered"
  | "cancelled" | "rto_initiated" | "rto_in_transit" | "rto_delivered";
export type PaymentStatus = "pending" | "paid" | "failed" | "partially_refunded" | "refunded";

export interface OrderItem {
  _id: string; product: string; variant: string; name: string; variantLabel: string; sku?: string; image?: string;
  price: number; unitPrice: number; quantity: number; lineTotal: number; discountShare: number;
  commissionRate: number; commissionAmount: number; status: "active" | "cancelled";
  cancelReason?: string; refundAmount: number;
}
export interface Order {
  _id: string; orderNumber: string; checkoutId: string;
  customer: string | { _id: string; name: string; email: string; mobile?: string };
  vendor: string | { _id: string; storeName: string; slug: string; logo?: Img };
  items: OrderItem[];
  shippingAddress: Omit<Address, "_id" | "type" | "isDefault"> & { email?: string };
  subtotal: number; discount: number; shippingFee: number; totalAmount: number;
  cancelledAmount: number; refundedAmount: number; couponCode?: string; cancelledBy?: string;
  commissionTotal: number; vendorEarning: number;
  paymentMode: "COD" | "ONLINE"; paymentStatus: PaymentStatus; paidAt?: string;
  orderStatus: OrderStatus;
  timeline: { status: string; message: string; by: string; date: string }[];
  tracking?: { courierName?: string; trackingId?: string; trackingUrl?: string };
  expectedDelivery?: string; deliveredAt?: string; cancelledAt?: string; cancelReason?: string;
  notes?: string; createdAt: string; updatedAt: string;
}
export interface Refund {
  _id: string; amount: number; status: "pending" | "processed" | "failed"; reason?: string;
  failureReason?: string; createdAt: string; processedAt?: string;
  order?: { _id: string; orderNumber: string; totalAmount: number } | string;
  customer?: { name: string; email: string }; vendor?: { storeName: string };
}

export interface Checkout {
  subtotal: number; discount: number; shippingFee: number; total: number; couponCode: string;
  shipments: {
    vendor: { id: string; storeName: string; slug: string };
    subtotal: number; discount: number; shippingFee: number; total: number;
    items: { productId: string; variantId: string; name: string; variantLabel: string; image: string; price: number; unitPrice: number; quantity: number; lineTotal: number }[];
  }[];
}
export interface PlacedOrder {
  checkoutId: string; totalAmount: number; orders: Order[];
  payment: { razorpayOrderId: string; amount: number; currency: string; key: string; expiresAt: string } | null;
}

export interface Banner {
  _id: string; title: string; subtitle?: string; description?: string; buttonText?: string; link?: string;
  image: Img; position?: string; displayOrder?: number; isActive: boolean;
}
export interface Carousel {
  _id: string; title: string; description?: string; caption?: string; buttonText?: string; link?: string;
  images: Img[]; displayOrder?: number; isActive: boolean;
}
export interface Reel { _id: string; title: string; link: string; images: Img[]; isActive: boolean }
export interface Collection {
  _id: string; name: string; slug: string; description?: string; image?: Img; type: "manual" | "auto";
  products?: string[]; tag?: string; isFeatured: boolean; isActive: boolean; sortOrder: number;
}
export interface Coupon {
  _id: string; code: string; description?: string; type: "percentage" | "flat"; value: number;
  minOrderAmount: number; maxDiscountAmount: number | null; usageLimit: number | null;
  perUserLimit: number | null; usedCount: number; startDate: string; endDate: string; isActive: boolean;
}

export type VendorStatus =
  | "draft" | "submitted" | "under_review" | "more_info" | "approved" | "rejected" | "on_hold" | "suspended" | "compliance_expired";
export interface DocRef { url: string; public_id?: string; name?: string }

/** Full vendor record (application + operations + compliance + review trail). */
export interface VendorProfile {
  _id: string; user?: string | { _id: string; name: string; email: string; mobile?: string; status?: string };
  storeName: string; slug: string; ownerName?: string; description?: string; activities: string[]; sellsPackagedFood?: boolean;
  requiresFssai?: boolean; constitution?: string; yearEstablished?: number; logo?: Img; banner?: Img; gallery?: Img[];
  cuisines?: string[]; website?: string; social?: { instagram?: string; facebook?: string; other?: string };
  phone?: string; orderContact?: string;
  address?: { line1?: string; landmark?: string; city?: string; state?: string; pincode?: string; country?: string };
  location?: { lat?: number; lng?: number; mapUrl?: string };
  isHomeBased?: boolean; dineIn?: boolean; dineInDetails?: { outletAddress?: string; seating?: number; reservations?: boolean };
  deliveryOffered?: boolean; pickupOffered?: boolean; serviceablePincodes?: string[]; deliveryRadiusKm?: number;
  deliveryTerms?: { minOrderValue?: number; fee?: number | null; timings?: string; policy?: string };
  operating?: { days?: string[]; openTime?: string; closeTime?: string; prepTimeMins?: number; acceptingOrders?: boolean };
  preOrders?: { enabled?: boolean; leadTimeHours?: number; cutoffTime?: string; notes?: string };
  cancellationPolicy?: string; pan?: string; idProof?: DocRef;
  gst?: { registered?: boolean; gstin?: string; legalName?: string; certificate?: DocRef; willInformIfChanged?: boolean };
  businessProof?: { type?: string; number?: string; document?: DocRef };
  fssai?: { number?: string; type?: string; validTill?: string; certificate?: DocRef; status?: "not_provided" | "submitted" | "verified" | "rejected" | "expired"; note?: string; verifiedAt?: string };
  vegan?: { declared?: boolean; handlesNonVegan?: boolean; crossContactNotes?: string; certification?: { name?: string; document?: DocRef } };
  bank?: { accountHolder?: string; accountNumber?: string; ifsc?: string; bankName?: string; upi?: string; proof?: DocRef };
  declarations?: { accepted?: boolean; acceptedAt?: string };
  status: VendorStatus; statusReason?: string;
  statusHistory?: { status: string; note?: string; by?: { name?: string }; at: string }[];
  infoRequests?: { note: string; fields: string[]; requestedAt: string; resolvedAt?: string }[];
  adminNotes?: { note: string; by?: { name?: string }; at: string }[];
  verifiedBadge?: boolean; veganReviewed?: boolean; submittedAt?: string; approvedAt?: string;
  commissionRate: number | null; createdAt?: string;
  stats?: { products: number; approvedProducts: number; orders: number; deliveredOrders: number; revenue: number; commission: number; paidOut: number; balance: number };
}
export interface Completeness {
  missing: { section: string; field: string; label: string }[]; canSubmit: boolean;
  activationBlockers: string[]; payoutBlockers: string[]; isLive: boolean;
}

export interface AppNotification {
  _id: string; title: string; message: string; type: string; link?: string; isRead: boolean; createdAt: string;
}

export interface SalesPoint { date: string; orders: number; earnings: number; commission: number }
export interface TopProduct { productId: string; name: string; image?: string; quantity: number; sales: number }
export interface VendorDashboard {
  revenue: { orders: number; grossSales: number; commission: number; earnings: number };
  wallet: { lifetimeEarnings: number; paidOut: number; availableBalance: number; pendingEarnings: number; pendingOrders: number };
  orders: Record<OrderStatus, number>;
  products: { total: number; pending: number; approved: number; rejected: number };
  inventory: { lowStock: number; outOfStock: number };
  salesChart: SalesPoint[]; topProducts: TopProduct[];
  recentOrders: Pick<Order, "_id" | "orderNumber" | "orderStatus" | "totalAmount" | "vendorEarning" | "paymentMode" | "createdAt">[];
}
export interface AdminDashboard {
  users: Record<string, number>; vendors: Record<string, number>;
  products: { total: number; pending: number; approved: number; rejected: number };
  orders: Record<OrderStatus, number>;
  revenue: { orders: number; grossSales: number; commission: number; earnings: number; lifetime: { orders: number; grossSales: number; commission: number; earnings: number } };
  payouts: { paidToVendors: number; owedToVendors: number };
  refunds: { totalRefunded: number; needingAttention: number };
  inventory: { lowStock: number; outOfStock: number };
  salesChart: SalesPoint[]; topProducts: TopProduct[];
  topVendors: { vendorId: string; storeName: string; orders: number; earnings: number; commission: number }[];
}
export interface InventoryRow {
  productId: string; name: string; status: string; image?: string; variantId: string; variantLabel: string;
  sku?: string; stock: number; lowStockThreshold: number; price: number; discountedPrice: number; isLow: boolean;
}
export interface StockMovement {
  _id: string; change: number; before: number; after: number; reason: string; note?: string; createdAt: string;
  product?: { name: string }; vendor?: { storeName: string };
}
export interface Payout {
  _id: string; amount: number; method: string; reference?: string; note?: string; paidAt: string;
  vendor?: { storeName: string } | string; paidBy?: { name: string };
}
export interface UserRow {
  _id: string; name: string; email: string; mobile?: string; role: "customer" | "vendor" | "admin";
  status: "active" | "blocked"; createdAt: string; lastLoginAt?: string;
}
