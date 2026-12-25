const multer = require('multer');
const ApiError = require('../utils/ApiError');

module.exports = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024, files: 10 },
  fileFilter: (req, file, cb) => {
    if (/^(image\/(jpeg|png|webp|gif|avif)|application\/pdf)$/.test(file.mimetype)) return cb(null, true);
    return cb(ApiError.badRequest('Only images (JPG, PNG, WEBP, GIF, AVIF) or PDF files are allowed', 'INVALID_FILE'));
  },
});
