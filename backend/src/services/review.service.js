const Review = require('../models/Review');
const Product = require('../models/Product');
const mongoose = require('mongoose');

/** Recomputes the cached average rating of a product from published reviews. */
async function refreshProductRating(productId) {
  const [stats] = await Review.aggregate([
    { $match: { product: new mongoose.Types.ObjectId(String(productId)), status: 'published' } },
    { $group: { _id: '$product', avg: { $avg: '$rating' }, count: { $sum: 1 } } },
  ]);
  await Product.updateOne(
    { _id: productId },
    { $set: { ratingAvg: stats ? Math.round(stats.avg * 10) / 10 : 0, ratingCount: stats ? stats.count : 0 } },
  );
}

module.exports = { refreshProductRating };
