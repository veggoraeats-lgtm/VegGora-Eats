# Multivendor Marketplace API

Node.js · Express 5 · MongoDB (Mongoose) · Razorpay · Cloudinary · Socket.IO

Roles: **customer**, **vendor**, **admin** (JWT + role based access).
Base URL: `/api/v1` · Response shape: `{ success, message, data, pagination? }` · Errors: `{ success:false, message, code, errors? }`

## Quick start

```bash
npm install
cp .env.example .env        # fill MONGO_URI and JWT_SECRET at minimum
npm run seed:admin          # creates the first admin from ADMIN_EMAIL / ADMIN_PASSWORD
npm run dev                 # or: npm start
npm run seed:demo           # optional: demo kitchens, dishes, banners (open the site with pincode 226001)
npm test                    # needs a MongoDB on mongodb://127.0.0.1:27017 (uses db "mv_test", it is wiped)
```

Without SMTP configured, OTP codes are printed in the server console (development only).
Without Razorpay keys the API runs COD-only.

## Folder structure

```
server.js                 entry point (HTTP + Socket.IO + background job)
src/
  config/                 env validation, db, razorpay, cloudinary
  constants/              roles, statuses, allowed order transitions
  middleware/             auth (JWT, RBAC, vendor context), validate (zod), errors, rate limits, upload
  models/                 User, Vendor, Category, SubCategory, Product(+variants), Order, Payment, Refund,
                          Review, StockMovement, Coupon, Payout, Notification, Address, CMS ...
  services/               business logic: pricing, inventory, order, payment, refund, coupon, analytics, mail, otp
  controllers/ routes/ validators/
  jobs/                   releases stock of unpaid online orders
tests/                    integration tests (real MongoDB, gateway stubbed)
```

## VegGora Eats additions

**Location first.** Customers enter a pincode. `GET /location/pincode/:pin` returns city/state (India Post + OpenStreetMap, both free, cached in MongoDB)
and whether any live restaurant delivers there. Pass `?pincode=` to `/home`, `/products`, `/restaurants`, `/stores/:slug` and every vendor comes back with
`distanceKm`, `etaMins` and `isOpen`. A restaurant delivers to a pincode if it is in its `serviceablePincodes` list or inside its `deliveryRadiusKm`.
Checkout re-validates this, plus the restaurant's minimum order and delivery fee.

**Login.** Customers sign in with an emailed 6-digit code (`POST /auth/otp/send`, `/auth/otp/verify`); the account is created on the first login.
Vendors sign up the same way. Admins use a password. Mail goes through Resend when `RESEND_API_KEY` is set (SMTP otherwise).

**Vendor application** (see the onboarding PDF). `draft -> submitted -> under_review -> more_info -> approved`, plus `rejected / on_hold / suspended / compliance_expired`.
`PUT /vendor/application` saves a draft any time, `POST /vendor/application/submit` validates the required fields.
Admin acts with `POST /admin/vendors/:id/review` (`start_review | approve | reject | hold | request_info | suspend | reactivate`) and every step is kept in `statusHistory`.
Food vendors stay hidden until an admin verifies their FSSAI (`PATCH /admin/vendors/:id/verification`). A background job expires lapsed licences and sends reminders.
Admins can add products for any vendor with `POST /admin/products` (`vendor` = vendor id).

**Products** have no SKU. They carry food details (ingredients, allergens, dietary tags, spice level, prep time, serves, shelf life, label images, pre-order lead time)
and `trackStock: false` for made-to-order dishes.

## Core concepts

**Variants.** Every product has one or more variants (`1 Litre`, `2 Litre`, `5 Litre`...). Each variant has its own
`price` (MRP), `discountedPrice` (selling price, optional, must be <= price), `stock`, `sku`. A simple product is a
product with a single variant. The selling price is `discountedPrice` when set, otherwise `price`. There is no landing price.

**Vendors.** A vendor registers with email + OTP, then waits for admin approval (configurable). Products are approved
by admin too. A vendor can only see and change their own products, stock, orders and reviews.
Suspending a vendor hides all their products immediately.

**One checkout, many vendor orders.** A cart with items of 3 vendors creates 3 `Order` documents sharing one
`checkoutId`; each vendor ships and manages only their own. Online payment is a single Razorpay payment for the whole checkout.
Shipping is charged per vendor shipment. Coupons are platform funded and split proportionally across vendors and items.

**Money.** All prices are computed on the server from the database; the client only sends product, variant and quantity.
For each order item the commission is stored at purchase time (`commissionRate`, `commissionAmount`):
`vendorEarning = sum(lineTotal - commission of active items) + shippingFee`.
Revenue is counted only for **delivered** orders. Vendor balance = delivered earnings - payouts made by admin.

**Inventory.**
* Stock is reserved atomically when the order is placed (COD and online), guarded by `stock >= qty`, so overselling is impossible.
* Stock returns on: cancellation, payment window expiry, RTO delivered.
* Every change is written to the `StockMovement` ledger (sale, cancel, rto, expired, manual adjustment, initial).
* Editing a product never changes stock; use `PATCH /vendor/inventory/...` (set / add) so there is always an audit trail.
* Low stock / out of stock notifications are sent to the vendor.

**Payments & refunds.**
* Razorpay signature is verified on `POST /payments/verify` and the webhook (`POST /payments/webhook`, needs `RAZORPAY_WEBHOOK_SECRET`; subscribe to `payment.captured`, `payment.failed`, `refund.processed`, `refund.failed`).
* Unpaid online orders expire after `PAYMENT_EXPIRY_MINUTES`; stock and coupon are released. If money still arrives later it is refunded automatically.
* Customers can cancel a whole order or selected items while it is `pending` / `processing`. Vendors/admin can cancel up to `packed`.
  Online-paid cancellations are refunded through Razorpay for exactly the cancelled items (plus shipping when everything is cancelled).
  Failed refunds are kept with the reason and can be retried by admin: `POST /admin/refunds/:id/retry`.
* RTO delivered: stock is restored and the paid amount refunded.

**Reviews.** Only customers with a delivered order containing the product can review it (one review per product).
Product rating is cached on the product. Vendors can reply; admin can hide/delete.

## Order status flow

```
pending -> processing -> packed -> shipped -> out_for_delivery -> delivered
   \            \           \         \-> rto_initiated -> rto_in_transit -> rto_delivered
    `------------`-----------`-> cancelled
```

## Endpoint overview

### Auth
| Method | Path | Notes |
|---|---|---|
| POST | /auth/send-otp | `{ email, purpose: register \| reset-password }` |
| POST | /auth/register | customer |
| POST | /auth/vendor/register | `{ email, otp, storeName, password, confirmPassword, phone? }` |
| POST | /auth/login | `{ email (or mobile), password }` |
| POST | /auth/reset-password | `{ email, otp, password }` |
| GET/PATCH | /auth/me | profile |
| PATCH | /auth/change-password | |

### Storefront (public)
`GET /home`, `/categories`, `/categories/:slug`, `/subcategories?category=`,
`/products?q=&category=&subCategory=&vendor=&minPrice=&maxPrice=&rating=&tag=&inStock=&sort=newest|price_asc|price_desc|popular|rating&page=&limit=`,
`/products/:idOrSlug`, `/products/:id/related`, `/products/:id/reviews`, `/products/search/suggestions?q=`,
`/stores/:slug`, `/stores/:slug/products`, `/banners`, `/carousels`, `/reels`, `/collections`, `/collections/:slug`,
`POST /contact`, `POST /subscribe`.

### Customer (login required)
`/addresses` (CRUD, `PATCH /:id/default`), `/wishlist` (GET, `POST|DELETE /:productId`), `/notifications`,
`POST /checkout/preview`, `POST /orders`, `GET /orders`, `GET /orders/:id`, `POST /orders/:id/cancel`,
`GET /checkout/:checkoutId/payment` (retry payment), `POST /payments/verify`,
`POST /products/:id/reviews`, `PATCH|DELETE /reviews/:id`, `GET /reviews/mine`, `POST /uploads?folder=` (multipart field `images`).

Place order body:
```json
{ "items": [{ "productId": "...", "variantId": "...", "quantity": 2 }],
  "addressId": "...", "couponCode": "SAVE10", "paymentMode": "COD" }
```
For `ONLINE` the response contains `payment: { razorpayOrderId, amount, currency, key }` to open Razorpay Checkout; then call `POST /payments/verify` with the three `razorpay_*` values.

### Vendor panel (`/vendor/*`)
`profile`, `dashboard?from=&to=`, `products` (CRUD, `PATCH /:id/active`), `inventory?stock=low|out|in`,
`PATCH /inventory/:productId/variants/:variantId` `{ mode: "set"|"add", quantity, note }`, `stock-movements`,
`orders` (list/get, `PATCH /:id/status`, `POST /:id/cancel`), `payouts`, `reviews`, `POST /reviews/:id/reply`.

Images: upload first with `POST /uploads?folder=products`, then send the returned `{url, public_id}` objects in the JSON body.

Product body:
```json
{ "name": "Groundnut Oil", "category": "<id>", "subCategory": "<id>",
  "images": [{ "url": "...", "public_id": "..." }],
  "variants": [
    { "label": "1 Litre", "price": 200, "discountedPrice": 180, "stock": 50 },
    { "label": "2 Litre", "price": 380, "discountedPrice": 350, "stock": 30 },
    { "label": "5 Litre", "price": 900, "discountedPrice": 830, "stock": 10 } ] }
```
When updating, include the variant `_id` to keep an existing variant (its stock is not touched).

### Admin panel (`/admin/*`)
`dashboard`, `vendors` (list with products / orders / revenue / balance, `PATCH /:id/status`, `PATCH /:id/commission`),
`users` (list, `PATCH /:id/status`), `categories`, `subcategories`, `products` (list, `PATCH /:id/moderate`, edit, delete),
`orders` (all vendors, status, cancel), `refunds` (+ retry), `payouts` (record vendor payouts), `stock-movements`,
`reviews`, `coupons`, `banners`, `carousels`, `reels`, `collections`, `contacts`, `subscribers`.

### Real time
Socket.IO: connect with `auth: { token }`; every user receives `notification` events in their private room.

## Production notes
* Run MongoDB as a replica set / Atlas (recommended). The code does not need transactions: all stock operations are single atomic updates with compensation on failure.
* Set `NODE_ENV=production`, a strong `JWT_SECRET`, exact `CLIENT_URLS`, and configure the Razorpay webhook URL: `https://<host>/api/v1/payments/webhook`.
* Never commit `.env`.
