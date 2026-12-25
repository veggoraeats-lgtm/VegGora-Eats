const http = require('http');
const env = require('./src/config/env');
const connectDB = require('./src/config/db');
const app = require('./src/app');
const { initSocket } = require('./src/socket');
const { startJobs, stopJobs } = require('./src/jobs');
const logger = require('./src/utils/logger');

async function main() {
  await connectDB();
  const server = http.createServer(app);
  initSocket(server);
  server.listen(env.PORT, () => logger.info(`API running on port ${env.PORT} (${env.NODE_ENV})`));
  startJobs();

  const shutdown = (signal) => {
    logger.info(`${signal} received, shutting down`);
    stopJobs();
    server.close(() => process.exit(0));
    setTimeout(() => process.exit(1), 10000).unref();
  };
  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}

process.on('unhandledRejection', (err) => logger.error('Unhandled rejection:', err));
main().catch((err) => { logger.error('Failed to start:', err); process.exit(1); });
