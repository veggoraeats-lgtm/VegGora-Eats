const cloudinary = require('cloudinary').v2;
const env = require('./env');

let configured = false;

function getCloudinary() {
  if (!env.cloudinaryEnabled) {
    const ApiError = require('../utils/ApiError');
    throw new ApiError(503, 'Image upload is not configured', 'UPLOAD_DISABLED');
  }
  if (!configured) {
    cloudinary.config({
      cloud_name: env.CLOUDINARY_CLOUD_NAME,
      api_key: env.CLOUDINARY_API_KEY,
      api_secret: env.CLOUDINARY_API_SECRET,
    });
    configured = true;
  }
  return cloudinary;
}

module.exports = { getCloudinary };
