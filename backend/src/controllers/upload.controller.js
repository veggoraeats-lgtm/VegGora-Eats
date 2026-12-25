const ApiError = require('../utils/ApiError');
const { ok } = require('../utils/response');
const { uploadBuffer } = require('../services/upload.service');
const { ROLES } = require('../constants');

const FOLDERS = ['products', 'stores', 'categories', 'cms', 'reviews', 'documents'];

/** POST /uploads?folder=products  (multipart field name: images) */
exports.upload = async (req, res) => {
  const folder = FOLDERS.includes(req.query.folder) ? req.query.folder : 'products';
  // customers can only upload review photos; vendors can't touch CMS/categories
  const role = req.user.role;
  const allowed = {
    [ROLES.CUSTOMER]: ['reviews'],
    [ROLES.VENDOR]: ['products', 'stores', 'reviews', 'documents'],
    [ROLES.ADMIN]: FOLDERS,
  }[role] || [];
  if (!allowed.includes(folder)) throw ApiError.forbidden(`You cannot upload to "${folder}"`);
  if (!req.files?.length) throw ApiError.badRequest('No images received (use the "images" field)', 'NO_FILES');

  const images = await Promise.all(req.files.map((f) => uploadBuffer(f.buffer, folder)));
  return ok(res, images, 'Uploaded', 201);
};
