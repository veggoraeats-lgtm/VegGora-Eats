require('dotenv').config({ quiet: true });
const { z } = require('zod');

const bool = z.enum(['true', 'false']).default('false').transform((v) => v === 'true');

const schema = z.object({
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  PORT: z.coerce.number().default(5000),
  MONGO_URI: z.string().min(1, 'MONGO_URI is required'),
  JWT_SECRET: z.string().min(16, 'JWT_SECRET must be at least 16 characters'),
  JWT_EXPIRES_IN: z.string().default('7d'),
  CLIENT_URLS: z.string().default('http://localhost:3000'),

  // Marketplace rules
  DEFAULT_COMMISSION_RATE: z.coerce.number().min(0).max(100).default(10),
  SHIPPING_FEE: z.coerce.number().min(0).default(49),
  FREE_SHIPPING_ABOVE: z.coerce.number().min(0).default(499),
  COD_MAX_AMOUNT: z.coerce.number().min(0).default(0), // 0 = unlimited
  PAYMENT_EXPIRY_MINUTES: z.coerce.number().min(5).default(30),
  VENDOR_AUTO_APPROVE: bool,
  PRODUCT_AUTO_APPROVE: bool,

  // Razorpay (optional: COD works without it)
  RAZORPAY_KEY_ID: z.string().optional().default(''),
  RAZORPAY_KEY_SECRET: z.string().optional().default(''),
  RAZORPAY_WEBHOOK_SECRET: z.string().optional().default(''),

  // Cloudinary (optional until image upload is used)
  CLOUDINARY_CLOUD_NAME: z.string().optional().default(''),
  CLOUDINARY_API_KEY: z.string().optional().default(''),
  CLOUDINARY_API_SECRET: z.string().optional().default(''),
  CLOUDINARY_FOLDER: z.string().default('marketplace'),

  // Mail (optional). RESEND_API_KEY wins over SMTP when both are set.
  RESEND_API_KEY: z.string().optional().default(''),
  MAIL_FROM: z.string().default('Veggora <onboarding@resend.dev>'),
  // Location lookups (free public APIs)
  GEO_USER_AGENT: z.string().default('Veggora/1.0 (support@veggora.in)'),
  DEFAULT_DELIVERY_RADIUS_KM: z.coerce.number().min(0).default(5),

  // Mail via SMTP (optional)
  SMTP_HOST: z.string().optional().default(''),
  SMTP_PORT: z.coerce.number().default(587),
  EMAIL_USER: z.string().optional().default(''),
  EMAIL_PASS: z.string().optional().default(''),
  MAIL_FROM_NAME: z.string().default('Marketplace'),
  BCC_EMAIL: z.string().optional().default(''),

  // Seed
  ADMIN_NAME: z.string().default('Super Admin'),
  ADMIN_EMAIL: z.string().optional().default(''),
  ADMIN_PASSWORD: z.string().optional().default(''),
});

const parsed = schema.safeParse(process.env);
if (!parsed.success) {
  const issues = parsed.error.issues.map((i) => `  - ${i.path.join('.')}: ${i.message}`).join('\n');
  console.error(`Invalid environment configuration:\n${issues}`);
  process.exit(1);
}

const env = parsed.data;
env.isProd = env.NODE_ENV === 'production';
env.isTest = env.NODE_ENV === 'test';
env.clientUrls = env.CLIENT_URLS.split(',').map((s) => s.trim()).filter(Boolean);
env.razorpayEnabled = Boolean(env.RAZORPAY_KEY_ID && env.RAZORPAY_KEY_SECRET);
env.cloudinaryEnabled = Boolean(env.CLOUDINARY_CLOUD_NAME && env.CLOUDINARY_API_KEY && env.CLOUDINARY_API_SECRET);
env.resendEnabled = Boolean(env.RESEND_API_KEY);
env.smtpEnabled = Boolean(env.SMTP_HOST && env.EMAIL_USER && env.EMAIL_PASS);
env.mailEnabled = env.resendEnabled || env.smtpEnabled;

module.exports = env;
