const ok = (res, data = null, message = 'Success', status = 200, extra = {}) =>
  res.status(status).json({ success: true, message, data, ...extra });

const created = (res, data, message = 'Created') => ok(res, data, message, 201);

const paginated = (res, items, meta, message = 'Success', extra = {}) =>
  res.status(200).json({ success: true, message, data: items, pagination: meta, ...extra });

module.exports = { ok, created, paginated };
