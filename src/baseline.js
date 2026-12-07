"use strict";

const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");

function normalizePath(file) {
  return file ? file.replace(/[\\\\]+/g, "/") : "";
}

function fingerprintViolations(violations) {
  const occurrences = new Map();
  return violations.map((violation) => {
    const file = normalizePath(violation.file);
    const content = String(violation.snippet || violation.message || "").trim();
    const identity = `${violation.ruleId}\0${file}\0${content}`;
    const occurrence = occurrences.get(identity) || 0;
    occurrences.set(identity, occurrence + 1);
    const hash = crypto.createHash("sha256").update(identity).digest("hex");
    return { ...violation, fingerprint: hash, occurrence };
  });
}

function readBaseline(file) {
  const data = JSON.parse(fs.readFileSync(file, "utf8"));
  if (!data || data.version !== 1 || !Array.isArray(data.violations)) {
    throw new Error(`Invalid baseline format: ${file}`);
  }
  return data.violations;
}

function writeBaseline(file, violations) {
  const target = path.resolve(file);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, `${JSON.stringify({ version: 1, violations: fingerprintViolations(violations).map(({ ruleId, file: source, fingerprint, occurrence }) => ({ ruleId, file: normalizePath(source), fingerprint, occurrence })) }, null, 2)}\n`);
}

function compareBaseline(violations, baselineEntries) {
  const current = fingerprintViolations(violations);
  const known = new Set(baselineEntries.map((entry) => `${entry.fingerprint}:${entry.occurrence}`));
  return {
    violations: current.filter((entry) => !known.has(`${entry.fingerprint}:${entry.occurrence}`)),
    fingerprinted: current,
  };
}

module.exports = { fingerprintViolations, readBaseline, writeBaseline, compareBaseline, normalizePath };
