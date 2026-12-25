const Notification = require('../models/Notification');
const User = require('../models/User');
const { ROLES } = require('../constants');
const { emitToUser } = require('../socket');
const logger = require('../utils/logger');

/** Creates in-app notifications and pushes them over socket. Never throws. */
async function notify(recipientIds, { title, message, type = 'system', link = '', meta = {} }) {
  try {
    const ids = [...new Set((Array.isArray(recipientIds) ? recipientIds : [recipientIds]).filter(Boolean).map(String))];
    if (!ids.length) return;
    const docs = await Notification.insertMany(ids.map((recipient) => ({ recipient, title, message, type, link, meta })));
    docs.forEach((d) => emitToUser(d.recipient, 'notification', d));
  } catch (err) {
    logger.warn('notify failed:', err.message);
  }
}

async function notifyAdmins(payload) {
  try {
    const admins = await User.find({ role: ROLES.ADMIN, status: 'active' }).select('_id').lean();
    await notify(admins.map((a) => a._id), payload);
  } catch (err) {
    logger.warn('notifyAdmins failed:', err.message);
  }
}

module.exports = { notify, notifyAdmins };
