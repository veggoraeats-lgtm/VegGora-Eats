const paymentService = require('../services/payment.service');
const workflow = require('../services/vendorWorkflow.service');
const logger = require('../utils/logger');

let timer = null;
let dailyTimer = null;

/**
 * Releases stock held by online checkouts that were never paid.
 * Runs in-process every 5 minutes. If you run several instances, it is safe
 * (all operations are idempotent) but you may prefer one dedicated worker.
 */
function startJobs() {
  const run = async () => {
    try {
      const r = await paymentService.expireUnpaidCheckouts();
      if (r.checked) logger.info(`expired checkouts: ${r.checked}, orders cancelled: ${r.cancelled}`);
    } catch (err) {
      logger.error('expire job failed:', err.message);
    }
  };
  timer = setInterval(run, 5 * 60 * 1000);
  timer.unref();
  run();

  // FSSAI expiry check: once at start and then every 12 hours
  const compliance = () => workflow.checkComplianceExpiry().catch((e) => logger.error('compliance job failed:', e.message));
  dailyTimer = setInterval(compliance, 12 * 3600 * 1000);
  dailyTimer.unref();
  compliance();
}

const stopJobs = () => { if (timer) clearInterval(timer); if (dailyTimer) clearInterval(dailyTimer); };

module.exports = { startJobs, stopJobs };
