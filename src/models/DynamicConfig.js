const mongoose = require("mongoose");

const dynamicConfigSchema = new mongoose.Schema({
  key: { type: String, required: true, unique: true },
  values: { type: [String], default: [] },
  lastUpdated: Date,
});

module.exports =
  mongoose.models.DynamicConfig ||
  mongoose.model("DynamicConfig", dynamicConfigSchema);
