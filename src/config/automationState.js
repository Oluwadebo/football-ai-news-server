// src/config/automationState.js
const DynamicConfig = require("../models/DynamicConfig");

const AUTOMATION_KEY = "AUTOMATION_ENABLED";

async function getAutomation() {
  const setting = await DynamicConfig.findOne({ key: AUTOMATION_KEY });
  const value = setting?.values?.[0];

  if (value === undefined) return true;
  if (value === "true") return true;
  if (value === "false") return false;

  throw new Error("Persisted automation setting is invalid");
}

async function setAutomation(enabled) {
  if (typeof enabled !== "boolean") {
    throw new TypeError("Automation state must be a boolean");
  }

  await DynamicConfig.findOneAndUpdate(
    { key: AUTOMATION_KEY },
    { values: [String(enabled)], lastUpdated: new Date() },
    { upsert: true, new: true, runValidators: true },
  );

  console.log(
    `[AutomationState] Automation set to: ${enabled ? "ENABLED" : "DISABLED"}`,
  );
}

module.exports = {
  getAutomation,
  setAutomation,
};
