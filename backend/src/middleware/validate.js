const ApiError = require('../utils/ApiError');

/**
 * Validates and sanitises request parts with zod schemas.
 * Unknown keys are stripped, types are coerced.
 * usage: validate({ body: schema, query: schema, params: schema })
 */
const validate = (schemas) => (req, res, next) => {
  for (const part of ['params', 'query', 'body']) {
    if (!schemas[part]) continue;
    const result = schemas[part].safeParse(req[part] ?? {});
    if (!result.success) {
      throw ApiError.badRequest('Validation failed', 'VALIDATION_ERROR',
        result.error.issues.map((i) => ({ field: i.path.join('.'), message: i.message })));
    }
    if (part === 'query') {
      // req.query is a read-only getter in Express 5
      Object.defineProperty(req, 'query', { value: result.data, writable: true, configurable: true });
    } else {
      req[part] = result.data;
    }
  }
  next();
};

module.exports = validate;
