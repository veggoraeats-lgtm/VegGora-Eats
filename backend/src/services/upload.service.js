const { getCloudinary } = require('../config/cloudinary');
const env = require('../config/env');
const logger = require('../utils/logger');

function uploadBuffer(buffer, folder = 'misc') {
  const cloudinary = getCloudinary();
  return new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      { folder: `${env.CLOUDINARY_FOLDER}/${folder}`, resource_type: 'image' },
      (err, result) => (err ? reject(err) : resolve({ url: result.secure_url, public_id: result.public_id })),
    );
    stream.end(buffer);
  });
}

/** Best-effort removal of images that are no longer referenced. Never throws. */
async function destroyImages(images = []) {
  const ids = images.filter(Boolean).map((i) => i.public_id).filter(Boolean);
  if (!ids.length || !env.cloudinaryEnabled) return;
  try {
    const cloudinary = getCloudinary();
    await Promise.all(ids.map((id) => cloudinary.uploader.destroy(id)));
  } catch (err) {
    logger.warn('cloudinary cleanup failed:', err.message);
  }
}

/** Images present in `before` but not in `after` (compared by public_id). */
function removedImages(before = [], after = []) {
  const keep = new Set(after.map((i) => i.public_id));
  return before.filter((i) => i.public_id && !keep.has(i.public_id));
}

module.exports = { uploadBuffer, destroyImages, removedImages };
