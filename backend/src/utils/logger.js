const env = require('../config/env');

const stamp = () => new Date().toISOString();
const noop = () => {};

module.exports = {
  info: env.isTest ? noop : (...a) => console.log(stamp(), '[info]', ...a),
  warn: env.isTest ? noop : (...a) => console.warn(stamp(), '[warn]', ...a),
  error: (...a) => console.error(stamp(), '[error]', ...a),
};
