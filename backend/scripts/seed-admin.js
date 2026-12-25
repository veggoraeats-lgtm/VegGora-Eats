/** Creates (or promotes) the first admin account from ADMIN_EMAIL / ADMIN_PASSWORD. */
const mongoose = require('mongoose');
const env = require('../src/config/env');
const User = require('../src/models/User');

(async () => {
  if (!env.ADMIN_EMAIL || !env.ADMIN_PASSWORD) {
    console.error('Set ADMIN_EMAIL and ADMIN_PASSWORD in your .env first');
    process.exit(1);
  }
  await mongoose.connect(env.MONGO_URI);
  const email = env.ADMIN_EMAIL.toLowerCase();
  let user = await User.findOne({ email }).select('+password');
  if (user) {
    user.role = 'admin';
    user.status = 'active';
    user.isEmailVerified = true;
    await user.save({ validateBeforeSave: false });
    console.log(`Existing user ${email} promoted to admin`);
  } else {
    user = await User.create({ name: env.ADMIN_NAME, email, password: env.ADMIN_PASSWORD, role: 'admin', isEmailVerified: true });
    console.log(`Admin created: ${email}`);
  }
  await mongoose.disconnect();
})().catch((e) => { console.error(e); process.exit(1); });
