"use strict";

const fs = require("node:fs");
const path = require("node:path");

const useColor = !process.env.NO_COLOR && process.stdout.isTTY;

const colors = {
  cyan: (s) => (useColor ? `\x1b[36m${s}\x1b[0m` : s),
  green: (s) => (useColor ? `\x1b[32m${s}\x1b[0m` : s),
  yellow: (s) => (useColor ? `\x1b[33m${s}\x1b[0m` : s),
  red: (s) => (useColor ? `\x1b[31m${s}\x1b[0m` : s),
  gray: (s) => (useColor ? `\x1b[90m${s}\x1b[0m` : s),
  bold: (s) => (useColor ? `\x1b[1m${s}\x1b[0m` : s),
};

function print(text = "") {
  process.stdout.write(`${text}\n`);
}

function printErr(text = "") {
  process.stderr.write(`${text}\n`);
}

function readTextSafe(filePath) {
  if (!fs.existsSync(filePath)) return null;
  try {
    return fs.readFileSync(filePath, "utf8");
  } catch (err) {
    if (err && (err.code === "ENOENT" || err.code === "EISDIR" || err.code === "EACCES" || err.code === "EPERM")) {
      return null;
    }
    throw err;
  }
}

function parseJsonSafe(rawText) {
  if (typeof rawText !== "string") {
    return { ok: false, data: null, error: new TypeError("JSON input must be a string") };
  }
  try {
    return { ok: true, data: JSON.parse(rawText), error: null };
  } catch (err) {
    return { ok: false, data: null, error: err };
  }
}

// package.json is the single version source; never fall back to a hardcoded release.
function getPackageVersion(rootDir = path.resolve(__dirname, "..")) {
  const raw = readTextSafe(path.join(rootDir, "package.json"));
  const parsed = raw ? parseJsonSafe(raw) : { ok: false };
  if (parsed.ok && parsed.data && typeof parsed.data.version === "string") {
    return parsed.data.version;
  }
  return "unknown";
}

module.exports = {
  colors,
  print,
  printErr,
  readTextSafe,
  parseJsonSafe,
  getPackageVersion,
};
