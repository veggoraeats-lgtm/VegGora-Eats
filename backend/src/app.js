
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const compression = require('compression');
const env = require('./config/env');
const routes = require('./routes');
const orderC = require('./controllers/order.controller');
const { apiLimiter } = require('./middleware/rateLimit');
const { notFound, errorHandler } = require('./middleware/error');

const app = express();

if (env.isProd) app.set('trust proxy', 1);
app.disable('x-powered-by');

app.use(helmet());


app.use(cors({
  origin: (origin, cb) => {
    console.log('Incoming Origin:', JSON.stringify(origin));
    console.log('Allowed Origins:', JSON.stringify(env.clientUrls));

    if (
      !origin ||
      env.clientUrls.includes('*') ||
      env.clientUrls.includes(origin?.trim())
    ) {
      return cb(null, true);
    }

    return cb(new Error(`Not allowed by CORS: ${origin}`));
  },
  credentials: true,
}));


app.use(compression());

if (!env.isTest) {
  app.use(morgan(env.isProd ? 'combined' : 'dev'));
}

// Razorpay webhook
app.post(
  '/api/v1/payments/webhook',
  express.raw({ type: '*/*', limit: '1mb' }),
  orderC.webhook
);

app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true, limit: '1mb' }));

app.use('/api/v1', apiLimiter, routes);

app.use(notFound);
app.use(errorHandler);

module.exports = app;
