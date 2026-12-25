const mongoose = require('mongoose');

/** Cache of pincode -> city/state/coordinates, so each pincode is looked up on the free APIs only once. */
const schema = new mongoose.Schema({
  pincode: { type: String, required: true, unique: true },
  city: String,
  district: String,
  state: String,
  lat: Number,
  lng: Number,
  fetchedAt: { type: Date, default: Date.now },
});

module.exports = mongoose.model('PincodeCache', schema);
