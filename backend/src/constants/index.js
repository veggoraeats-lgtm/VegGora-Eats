const ROLES = Object.freeze({ CUSTOMER: 'customer', VENDOR: 'vendor', ADMIN: 'admin' });

const USER_STATUS = Object.freeze({ ACTIVE: 'active', BLOCKED: 'blocked' });

/** Application lifecycle: draft -> submitted -> under_review -> more_info -> approved (+ rejected / on_hold / suspended / compliance_expired). */
const VENDOR_STATUS = Object.freeze({
  DRAFT: 'draft',
  SUBMITTED: 'submitted',
  UNDER_REVIEW: 'under_review',
  MORE_INFO: 'more_info',
  APPROVED: 'approved',
  REJECTED: 'rejected',
  ON_HOLD: 'on_hold',
  SUSPENDED: 'suspended',
  COMPLIANCE_EXPIRED: 'compliance_expired',
});

const BUSINESS_ACTIVITIES = Object.freeze(['restaurant', 'cafe', 'bakery', 'home_chef', 'cloud_kitchen', 'daily_essentials', 'other']);
// activities that always need an FSSAI licence/registration
const FOOD_ACTIVITIES = Object.freeze(['restaurant', 'cafe', 'bakery', 'home_chef', 'cloud_kitchen']);
const CONSTITUTIONS = Object.freeze(['individual', 'partnership', 'llp', 'company', 'other']);
const DIETARY_TAGS = Object.freeze(['gluten_free', 'nut_free', 'soy_free', 'sugar_free', 'jain', 'organic', 'high_protein', 'low_calorie']);
const PRODUCT_KINDS = Object.freeze(['prepared_food', 'packaged_food', 'daily_essential']);

const PRODUCT_STATUS = Object.freeze({
  PENDING: 'pending',
  APPROVED: 'approved',
  REJECTED: 'rejected',
});

const PRODUCT_TAGS = Object.freeze([
  'featured', 'best-seller', 'new-arrival', 'top-product', 'trending', 'hot-deal', 'recommended',
]);

const ORDER_STATUS = Object.freeze({
  PENDING: 'pending',
  PROCESSING: 'processing',
  PACKED: 'packed',
  SHIPPED: 'shipped',
  OUT_FOR_DELIVERY: 'out_for_delivery',
  DELIVERED: 'delivered',
  CANCELLED: 'cancelled',
  RTO_INITIATED: 'rto_initiated',
  RTO_IN_TRANSIT: 'rto_in_transit',
  RTO_DELIVERED: 'rto_delivered',
});

// Allowed forward transitions (cancel is handled through the cancel flow)
const ORDER_TRANSITIONS = Object.freeze({
  pending: ['processing', 'cancelled'],
  processing: ['packed', 'cancelled'],
  packed: ['shipped', 'cancelled'],
  shipped: ['out_for_delivery', 'delivered', 'rto_initiated'],
  out_for_delivery: ['delivered', 'rto_initiated'],
  rto_initiated: ['rto_in_transit', 'rto_delivered'],
  rto_in_transit: ['rto_delivered'],
  delivered: [],
  cancelled: [],
  rto_delivered: [],
});

const CUSTOMER_CANCELLABLE = Object.freeze(['pending', 'processing']);
const SELLER_CANCELLABLE = Object.freeze(['pending', 'processing', 'packed']);

const PAYMENT_MODE = Object.freeze({ COD: 'COD', ONLINE: 'ONLINE' });

const PAYMENT_STATUS = Object.freeze({
  PENDING: 'pending',
  PAID: 'paid',
  FAILED: 'failed',
  PARTIALLY_REFUNDED: 'partially_refunded',
  REFUNDED: 'refunded',
});

const STOCK_REASON = Object.freeze({
  SALE: 'sale',
  CANCEL_RESTOCK: 'cancel_restock',
  RTO_RESTOCK: 'rto_restock',
  EXPIRED_RESTOCK: 'expired_restock',
  MANUAL: 'manual_adjustment',
  INITIAL: 'initial',
});

module.exports = {
  BUSINESS_ACTIVITIES, FOOD_ACTIVITIES, CONSTITUTIONS, DIETARY_TAGS, PRODUCT_KINDS,
  ROLES, USER_STATUS, VENDOR_STATUS, PRODUCT_STATUS, PRODUCT_TAGS, ORDER_STATUS,
  ORDER_TRANSITIONS, CUSTOMER_CANCELLABLE, SELLER_CANCELLABLE, PAYMENT_MODE,
  PAYMENT_STATUS, STOCK_REASON,
};
