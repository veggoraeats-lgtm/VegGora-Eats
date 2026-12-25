/**
 * Fills the database with demo kitchens, dishes, banners and reviews so every page has something to show.
 *
 *   npm run seed:demo                       (default pincode 226001, Lucknow)
 *   DEMO_PINCODE=110001 DEMO_CITY="New Delhi" DEMO_STATE=Delhi npm run seed:demo
 *   npm run seed:demo -- --reset            (remove the old demo data first)
 *
 * Demo images are generated artwork. Replace them with real photos from the admin / vendor panel.
 * Demo accounts use @veggora.demo emails (they never receive mail).
 */
const crypto = require('crypto');
const mongoose = require('mongoose');
const env = require('../src/config/env');
const User = require('../src/models/User');
const Vendor = require('../src/models/Vendor');
const Product = require('../src/models/Product');
const Category = require('../src/models/Category');
const SubCategory = require('../src/models/SubCategory');
const Review = require('../src/models/Review');
const Coupon = require('../src/models/Coupon');
const PincodeCache = require('../src/models/PincodeCache');
const { Banner, Carousel, Collection } = require('../src/models/Cms');
const { uniqueSlug, toSlug } = require('../src/utils/helpers');
const { refreshProductRating } = require('../src/services/review.service');

const PIN = process.env.DEMO_PINCODE || '226001';
const CITY = process.env.DEMO_CITY || 'Lucknow';
const STATE = process.env.DEMO_STATE || 'Uttar Pradesh';
const LAT = Number(process.env.DEMO_LAT || 26.8467);
const LNG = Number(process.env.DEMO_LNG || 80.9462);
const rnd = (a, b) => Math.floor(a + Math.random() * (b - a + 1));
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];

/** Soft gradient artwork with a "plate" in the middle, returned as a data URI (no internet needed). */
function art(label, [c1, c2], { w = 800, h = 800, plate = true } = {}) {
  const initial = label.trim().charAt(0).toUpperCase();
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${c1}"/><stop offset="1" stop-color="${c2}"/></linearGradient></defs>
<rect width="100%" height="100%" fill="url(#g)"/>
<circle cx="${w * 0.85}" cy="${h * 0.12}" r="${h * 0.22}" fill="#fff" opacity=".10"/><circle cx="${w * 0.1}" cy="${h * 0.95}" r="${h * 0.3}" fill="#fff" opacity=".08"/>
${plate ? `<g transform="translate(${w / 2} ${h / 2})"><circle r="${h * 0.3}" fill="#fff" opacity=".92"/><circle r="${h * 0.24}" fill="${c1}" opacity=".25"/><circle r="${h * 0.15}" fill="${c2}" opacity=".5"/><circle cx="${h * 0.07}" cy="-${h * 0.05}" r="${h * 0.05}" fill="#fff" opacity=".7"/></g>` : ''}
<text x="50%" y="${plate ? '53%' : '54%'}" text-anchor="middle" font-family="Georgia,serif" font-size="${h * 0.2}" font-weight="700" fill="#fff" opacity="${plate ? 0 : 0.9}">${initial}</text>
</svg>`;
  return { url: `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`, public_id: '' };
}
const PALETTES = [['#1b5e3f', '#7bc27a'], ['#c0602b', '#f2b36b'], ['#8a2b5e', '#e58fb7'], ['#2563a8', '#7ab8e8'], ['#6b8e23', '#d4e27a'], ['#b8893b', '#f0d58a'], ['#3b6b6b', '#9ad0c2']];

const CATEGORIES = [
  ['Meals & Bowls', ['Buddha Bowls', 'Thalis & Curries']],
  ['Burgers & Wraps', ['Burgers', 'Wraps & Rolls']],
  ['Desserts & Bakes', ['Cakes', 'Cookies & Brownies']],
  ['Beverages', ['Smoothies', 'Coffee & Tea']],
  ['Snacks', ['Dips & Spreads', 'Healthy Munchies']],
  ['Daily Essentials', ['Plant Milks', 'Pantry']],
];

const VENDORS = [
  { name: 'Green Bowl Kitchen', owner: 'Aman Verma', activities: ['restaurant', 'cloud_kitchen'], cuisines: ['Bowls', 'Indian', 'Healthy'], radius: 8, fee: 30, min: 199, prep: 20, dishes: [
    ['Rainbow Buddha Bowl', 'Buddha Bowls', 'Quinoa, roasted veg, chickpeas and tahini dressing.', [['Regular', 260, 229], ['Large', 340, 299]], 'Quinoa, chickpeas, sweet potato, kale, tahini', ['sesame'], ['gluten_free', 'high_protein'], 'mild', 15, 1, ['best-seller', 'featured']],
    ['Paneer-Style Tofu Tikka Bowl', 'Buddha Bowls', 'Smoky tofu tikka over jeera rice with mint chutney.', [['Regular', 280, 249]], 'Tofu, rice, yoghurt-free marinade, spices', ['soy'], ['high_protein'], 'medium', 20, 1, ['trending']],
    ['Dal Makhani (Cashew Cream)', 'Thalis & Curries', 'Slow-cooked black lentils finished with cashew cream.', [['Half', 190, 170], ['Full', 320, 289]], 'Black lentils, rajma, cashew cream, tomato', ['cashew'], ['gluten_free'], 'mild', 25, 2, ['best-seller']],
    ['Vegan Thali', 'Thalis & Curries', 'Dal, seasonal sabzi, rice, roti, salad and a sweet.', [['Thali', 349, 319]], 'Seasonal vegetables, lentils, rice, wheat', ['gluten'], [], 'mild', 25, 1, ['recommended']],
    ['Chole Kulche Bowl', 'Thalis & Curries', 'Punjabi chole with soft kulcha and pickled onion.', [['Regular', 220, 199]], 'Chickpeas, spices, wheat flour', ['gluten'], [], 'hot', 20, 1, ['new-arrival']],
  ] },
  { name: 'Sattvik Burger Co.', owner: 'Neha Singh', activities: ['restaurant', 'cafe'], cuisines: ['Burgers', 'Wraps', 'Street food'], radius: 6, fee: 25, min: 149, prep: 18, dishes: [
    ['Smoky Beyond Burger', 'Burgers', 'Plant patty, vegan cheese, caramelised onion, smoky mayo.', [['Single', 229, 199], ['Double', 329, 289]], 'Plant protein patty, bun, vegan cheese, mayo', ['soy', 'gluten'], ['high_protein'], 'mild', 15, 1, ['best-seller', 'featured']],
    ['Crispy Aloo Tikki Burger', 'Burgers', 'Desi street-style aloo tikki with mint-coriander chutney.', [['Regular', 149, 129]], 'Potato, peas, bun, chutney', ['gluten'], [], 'medium', 12, 1, ['trending']],
    ['Falafel Wrap', 'Wraps & Rolls', 'Crunchy falafel, hummus, pickles and greens in a warm wrap.', [['Regular', 179, 159]], 'Chickpeas, tahini, wrap, vegetables', ['sesame', 'gluten'], ['high_protein'], 'mild', 12, 1, ['new-arrival']],
    ['Peri-Peri Soya Roll', 'Wraps & Rolls', 'Spicy peri-peri soya chunks with crunchy slaw.', [['Regular', 169, 149]], 'Soya chunks, peri-peri, wrap, slaw', ['soy', 'gluten'], ['high_protein'], 'hot', 12, 1, []],
  ] },
  { name: 'Sweet Leaf Bakery', owner: 'Ritika Rao', activities: ['bakery', 'home_chef'], cuisines: ['Cakes', 'Cookies', 'Brownies'], radius: 10, fee: 40, min: 299, prep: 45, dishes: [
    ['Dark Chocolate Truffle Cake', 'Cakes', 'Rich eggless, dairy-free chocolate cake with ganache. Pre-order.', [['500 g', 699, 629], ['1 kg', 1299, 1149]], 'Flour, cocoa, coconut cream, dark chocolate, jaggery', ['gluten'], [], 'none', 60, 6, ['featured', 'hot-deal'], { preorder: 12 }],
    ['Walnut Fudge Brownie (Box of 6)', 'Cookies & Brownies', 'Fudgy brownies with toasted walnuts.', [['Box of 6', 449, 399]], 'Flour, cocoa, walnuts, coconut oil, jaggery', ['gluten', 'walnut'], [], 'none', 30, 6, ['best-seller']],
    ['Oat & Raisin Cookies', 'Cookies & Brownies', 'Chewy oat cookies sweetened with dates.', [['Pack of 8', 249, 219]], 'Oats, raisins, dates, flour, coconut oil', ['gluten'], ['sugar_free'], 'none', 20, 4, ['new-arrival']],
    ['Mango Cheesecake Jar', 'Cakes', 'No-bake cashew cheesecake with fresh mango.', [['Jar', 189, 169]], 'Cashew, mango, coconut cream, dates', ['cashew'], ['gluten_free'], 'none', 20, 1, ['trending']],
  ] },
  { name: 'Pure Pantry Co.', owner: 'Karan Mehta', activities: ['daily_essentials'], sellsPackagedFood: true, cuisines: ['Plant milks', 'Spreads', 'Pantry'], radius: 15, fee: 49, min: 0, prep: 15, dishes: [
    ['Almond Milk (Unsweetened)', 'Plant Milks', 'Smooth, creamy almond milk with no added sugar.', [['500 ml', 130, 119], ['1 L', 240, 219]], 'Water, almonds (7%), sea salt', ['almond'], ['gluten_free', 'sugar_free'], 'none', 0, 1, ['featured'], { kind: 'packaged_food', net: '1 L', shelf: '6 months unopened' }],
    ['Crunchy Peanut Butter', 'Dips & Spreads', '100% roasted peanuts. 24 g protein per 100 g.', [['250 g', 199, 175], ['500 g', 349, 315]], 'Roasted peanuts, rock salt', ['peanut'], ['high_protein', 'sugar_free'], 'none', 0, 1, ['best-seller'], { kind: 'packaged_food', net: '500 g', shelf: '9 months' }],
    ['Millet Cookies', 'Healthy Munchies', 'Ragi and jowar cookies sweetened with jaggery.', [['200 g', 149, 129]], 'Ragi, jowar, jaggery, coconut oil', ['gluten'], ['organic'], 'none', 0, 1, ['new-arrival'], { kind: 'packaged_food', net: '200 g', shelf: '4 months' }],
    ['Cold-Pressed Coconut Oil', 'Pantry', 'Pure, unrefined coconut oil for cooking and skin.', [['500 ml', 350, 319]], '100% coconut', [], ['organic', 'gluten_free'], 'none', 0, 1, [], { kind: 'daily_essential', net: '500 ml', shelf: '12 months' }],
  ] },
];

async function main() {
  await mongoose.connect(env.MONGO_URI);
  const reset = process.argv.includes('--reset');
  const demoUsers = await User.find({ email: /@veggora\.demo$/ }).select('_id');
  if (demoUsers.length && !reset) {
    console.log('Demo data already exists. Run with --reset to rebuild it.');
    return mongoose.disconnect();
  }
  if (reset) {
    const vendors = await Vendor.find({ user: { $in: demoUsers.map((u) => u._id) } }).select('_id');
    await Product.deleteMany({ vendor: { $in: vendors.map((v) => v._id) } });
    await Review.deleteMany({ vendor: { $in: vendors.map((v) => v._id) } });
    await Vendor.deleteMany({ _id: { $in: vendors.map((v) => v._id) } });
    await User.deleteMany({ _id: { $in: demoUsers.map((u) => u._id) } });
    await Promise.all([Banner, Carousel, Collection].map((m) => m.deleteMany({ 'demo': true }).catch(() => {})));
    console.log('Old demo data removed.');
  }

  // location: so the pincode popup works even without internet
  await PincodeCache.updateOne({ pincode: PIN }, { $set: { pincode: PIN, city: CITY, district: CITY, state: STATE, lat: LAT, lng: LNG, fetchedAt: new Date() } }, { upsert: true });

  // categories
  const cat = {};
  for (const [i, [name, subs]] of CATEGORIES.entries()) {
    let c = await Category.findOne({ name });
    if (!c) c = await Category.create({ name, slug: await uniqueSlug(Category, name), sortOrder: i, image: art(name, PALETTES[i % PALETTES.length], { w: 400, h: 400, plate: true }) });
    cat[name] = { doc: c, subs: {} };
    for (const sub of subs) {
      let s = await SubCategory.findOne({ category: c._id, name: sub });
      if (!s) s = await SubCategory.create({ category: c._id, name: sub, slug: toSlug(sub) });
      cat[name].subs[sub] = s;
    }
  }
  const catOf = (subName) => { for (const v of Object.values(cat)) if (v.subs[subName]) return [v.doc, v.subs[subName]]; return []; };

  // reviewer
  const reviewer = await User.create({ name: 'Demo Customer', email: 'customer@veggora.demo', password: `${crypto.randomBytes(12).toString('hex')}Aa1`, role: 'customer', isEmailVerified: true });

  let dishCount = 0;
  for (const [vi, v] of VENDORS.entries()) {
    const user = await User.create({ name: v.owner, email: `kitchen${vi + 1}@veggora.demo`, password: `${crypto.randomBytes(12).toString('hex')}Aa1`, mobile: `98765000${10 + vi}`, role: 'vendor', isEmailVerified: true });
    const pal = PALETTES[(vi + 2) % PALETTES.length];
    const vendor = await Vendor.create({
      user: user._id, storeName: v.name, slug: await uniqueSlug(Vendor, v.name), ownerName: v.owner, phone: user.mobile,
      description: `${v.name} serves 100% vegan ${v.cuisines.join(', ').toLowerCase()} made fresh with honest ingredients. No dairy, eggs, honey or animal products. Ever.`,
      activities: v.activities, sellsPackagedFood: !!v.sellsPackagedFood, constitution: 'individual', yearEstablished: 2019 + vi, cuisines: v.cuisines,
      logo: art(v.name, pal, { w: 300, h: 300, plate: false }), banner: art(v.name, pal, { w: 1400, h: 700, plate: true }),
      address: { line1: `${12 + vi * 7} Market Road`, city: CITY, state: STATE, pincode: PIN, country: 'India' },
      location: { lat: LAT + (vi - 1.5) * 0.006, lng: LNG + (vi - 1.5) * 0.006 },
      isHomeBased: v.activities.includes('home_chef'), deliveryOffered: true, serviceablePincodes: [PIN], deliveryRadiusKm: v.radius,
      deliveryTerms: { minOrderValue: v.min, fee: v.fee }, operating: { days: ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'], openTime: '09:00', closeTime: '23:30', prepTimeMins: v.prep, acceptingOrders: true },
      gst: { registered: false, willInformIfChanged: true }, vegan: { declared: true, handlesNonVegan: false },
      fssai: { number: `1${String(rnd(1e12, 9e12 - 1))}`, type: 'state_licence', validTill: new Date('2030-12-31'), status: 'verified', verifiedAt: new Date() },
      declarations: { accepted: true, acceptedAt: new Date() }, verifiedBadge: vi !== 3, veganReviewed: true,
      status: 'approved', approvedAt: new Date(), statusHistory: [{ status: 'approved', note: 'Demo kitchen', at: new Date() }],
    });

    for (const [di, d] of v.dishes.entries()) {
      const [name, sub, description, variants, ingredients, allergens, dietaryTags, spice, prep, serves, tags, extra = {}] = d;
      const [category, subCategory] = catOf(sub);
      const dpal = PALETTES[(vi * 3 + di) % PALETTES.length];
      const packaged = extra.kind && extra.kind !== 'prepared_food';
      const product = await Product.create({
        vendor: vendor._id, name, slug: await uniqueSlug(Product, name), shortDescription: description, description,
        category: category._id, subCategory: subCategory._id, status: 'approved', vendorActive: true, tags,
        images: [art(name, dpal), art(name, [dpal[1], dpal[0]])],
        variants: variants.map(([label, price, disc]) => ({ label, price, discountedPrice: disc, stock: packaged ? 40 : 0 })),
        kind: extra.kind || 'prepared_food', ingredients, allergens, dietaryTags, spiceLevel: spice, prepTimeMins: prep || undefined, serves, netQuantity: extra.net,
        shelfLife: extra.shelf, trackStock: !!packaged, isPreorder: !!extra.preorder, leadTimeHours: extra.preorder, veganConfirmed: true, soldCount: rnd(5, 240),
      });
      for (let r = 0; r < rnd(2, 4); r += 1) {
        await Review.create({ product: product._id, vendor: vendor._id, user: reviewer._id, order: new mongoose.Types.ObjectId(), rating: pick([4, 4, 5, 5, 5, 3]), title: pick(['Absolutely loved it', 'Fresh and tasty', 'Will order again', 'Great value']), comment: pick(['Cannot believe this is vegan. Packed fresh and on time.', 'Generous portion and full of flavour.', 'Better than the non-vegan version I used to order.', 'Delivery was quick and the food was still hot.']) }).catch(() => {});
      }
      await refreshProductRating(product._id);
      dishCount += 1;
    }
  }

  // home page content
  await Carousel.deleteMany({}); await Banner.deleteMany({}); await Collection.deleteMany({});
  await Carousel.create([
    { title: 'Plant-based food, delivered fresh', caption: '100% vegan · always', description: 'Bowls, burgers, bakes and pantry staples from kitchens near you.', buttonText: 'Explore kitchens', link: '/restaurants', images: [art('Veggora', ['#0f2319', '#1b5e3f'], { w: 1600, h: 640, plate: false })], displayOrder: 1 },
    { title: 'Bake the world kinder', caption: 'Eggless · Dairy-free', description: 'Celebration cakes and brownies you can feel good about.', buttonText: 'See desserts', link: '/shop?category=desserts-and-bakes', images: [art('Bakes', ['#8a2b5e', '#e58fb7'], { w: 1600, h: 640, plate: false })], displayOrder: 2 },
  ]);
  await Banner.create([
    { title: 'Free delivery on bowls', subtitle: 'THIS WEEK', description: 'Healthy bowls from Green Bowl Kitchen.', buttonText: 'Order now', link: '/restaurants', image: art('Bowls', ['#1b5e3f', '#7bc27a'], { w: 1000, h: 600 }), displayOrder: 1 },
    { title: 'Burgers that love you back', subtitle: 'NEW', buttonText: 'Order now', link: '/shop?category=burgers-and-wraps', image: art('Burgers', ['#c0602b', '#f2b36b'], { w: 700, h: 600 }), displayOrder: 2 },
    { title: 'Stock the pantry', subtitle: 'DAILY ESSENTIALS', buttonText: 'Shop now', link: '/shop?category=daily-essentials', image: art('Pantry', ['#2563a8', '#7ab8e8'], { w: 700, h: 600 }), displayOrder: 3 },
  ]);
  await Collection.create([
    { name: 'Bestsellers', slug: 'bestsellers', type: 'auto', tag: 'best-seller', description: 'What everyone is ordering.', isFeatured: true, sortOrder: 1, image: art('Best', ['#b8893b', '#f0d58a']) },
    { name: 'New on the menu', slug: 'new-on-the-menu', type: 'auto', tag: 'new-arrival', description: 'Fresh from our kitchens.', isFeatured: true, sortOrder: 2, image: art('New', ['#3b6b6b', '#9ad0c2']) },
    { name: 'Trending now', slug: 'trending-now', type: 'auto', tag: 'trending', description: 'Popular this week.', isFeatured: true, sortOrder: 3, image: art('Hot', ['#c0602b', '#f2b36b']) },
  ]);
  await Coupon.updateOne({ code: 'WELCOME10' }, { $setOnInsert: { code: 'WELCOME10', description: '10% off your order', type: 'percentage', value: 10, maxDiscountAmount: 100, minOrderAmount: 199, startDate: new Date(), endDate: new Date(Date.now() + 365 * 864e5), isActive: true } }, { upsert: true });

  console.log(`\nDemo data ready: ${VENDORS.length} kitchens, ${dishCount} dishes, ${CATEGORIES.length} categories, banners, slides, collections and the coupon WELCOME10.`);
  console.log(`Open the site and enter pincode ${PIN} (${CITY}) to see everything.\n`);
  await mongoose.disconnect();
}

main().catch((e) => { console.error(e); process.exit(1); });
