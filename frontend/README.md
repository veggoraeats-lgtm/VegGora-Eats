# Veggora (frontend)

Next.js 16 · React 19 · Tailwind 4 · Zustand · connects to the Veggora backend (`marketplace-backend.zip`).

```bash
npm install
cp .env.local.example .env.local     # set NEXT_PUBLIC_API_URL
npm run dev                          # http://localhost:3000
```
In the backend `.env` set `CLIENT_URLS=http://localhost:3000` (CORS).

## What is in here
**Customer:** pincode popup on first visit ("This service is not available for this location" when nobody delivers there), Swiggy-style home
(kitchens near you with distance + delivery time), restaurants list, restaurant menu page, dish page with sizes, cart, checkout (COD + Razorpay),
email-OTP login (no passwords), orders with tracking / cancel / refund, addresses (pre-filled from the chosen pincode), wishlist, reviews, notifications.

**Vendor panel `/vendor`:** sign-up with email OTP, full application wizard from the onboarding PDF (conditional FSSAI / GST / dine-in / pre-order fields, save draft, submit,
respond to "more information"), dishes (no SKU, food details), inventory, orders (accept → prepare → ready → on the way → delivered, cancel with refund), payouts, reviews.

**Admin `/admin` (sign in at `/admin/login`):** dashboard, vendor applications (start review / approve / request info / hold / reject / suspend, FSSAI verification,
badges, notes, status history), add a dish **for a vendor you pick**, product approvals, orders, refunds, payouts, categories + sub-categories, coupons, banners,
hero slides, collections, reviews, customers, messages, stock ledger.

Colours, fonts and radii live in `src/app/globals.css` (design tokens). Change them there and the whole site follows.

## Notes
* Image upload needs Cloudinary keys in the backend; until then every image field also accepts a pasted image URL.
* Not built yet (in the proposal, not in this version): table reservations, custom-cake ordering flow, product subscriptions, blog / SEO CMS, Google Maps.
