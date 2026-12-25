const crypto = require('crypto');
const slugify = require('slugify');

const round2 = (n) => Math.round((Number(n) + Number.EPSILON) * 100) / 100;

const escapeRegex = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const toSlug = (text) => slugify(String(text), { lower: true, strict: true, trim: true });

/** Generates a slug that is unique for the given model. */
async function uniqueSlug(Model, text, excludeId = null) {
  const base = toSlug(text) || 'item';
  let slug = base;
  let i = 1;
  // eslint-disable-next-line no-await-in-loop
  while (await Model.exists({ slug, ...(excludeId ? { _id: { $ne: excludeId } } : {}) })) {
    i += 1;
    slug = `${base}-${i}`;
  }
  return slug;
}

const randomCode = (len = 6) =>
  crypto.randomBytes(len).toString('base64').replace(/[^A-Z0-9]/gi, '').toUpperCase().slice(0, len).padEnd(len, 'X');

const generateOrderNumber = () => {
  const d = new Date();
  const ymd = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
  return `ORD-${ymd}-${randomCode(6)}`;
};

const pick = (obj, keys) =>
  keys.reduce((acc, k) => (obj[k] !== undefined ? { ...acc, [k]: obj[k] } : acc), {});

function getPagination(query, { defaultLimit = 20, maxLimit = 100 } = {}) {
  const page = Math.max(parseInt(query.page, 10) || 1, 1);
  const limit = Math.min(Math.max(parseInt(query.limit, 10) || defaultLimit, 1), maxLimit);
  return { page, limit, skip: (page - 1) * limit };
}

const pageMeta = (total, page, limit) => ({
  total, page, limit, totalPages: Math.max(Math.ceil(total / limit), 1),
});

function parseDateRange(query) {
  const range = {};
  if (query.from) { const d = new Date(query.from); if (!Number.isNaN(d.getTime())) range.$gte = d; }
  if (query.to) { const d = new Date(query.to); if (!Number.isNaN(d.getTime())) { d.setHours(23, 59, 59, 999); range.$lte = d; } }
  return Object.keys(range).length ? range : null;
}

module.exports = {
  round2, escapeRegex, toSlug, uniqueSlug, randomCode, generateOrderNumber,
  pick, getPagination, pageMeta, parseDateRange,
};
