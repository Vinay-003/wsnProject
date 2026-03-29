const mongoose = require('mongoose');

const readingSchema = new mongoose.Schema({
  stationId: { type: String, required: true, ref: 'Station' },
  aqi: { type: Number, required: true },
  co2: { type: Number, required: true },
  co: { type: Number, default: 0 },
  no2: { type: Number, default: 0 },
  temperature: { type: Number, required: true },
  humidity: { type: Number, required: true },
  timestamp: { type: Date, default: Date.now },
});

readingSchema.index({ stationId: 1, timestamp: -1 });

module.exports = mongoose.model('Reading', readingSchema);
