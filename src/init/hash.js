"use strict";

const fs = require("node:fs");
const { createHash } = require("node:crypto");

// Line endings depend on the checkout (core.autocrlf on Windows vs LF on POSIX CI),
// so catalog hashes are computed over LF-normalized content to stay checkout-independent.
function normalizeEol(content) {
  return Buffer.isBuffer(content) ? content.toString("utf8").replace(/\r\n/g, "\n") : String(content).replace(/\r\n/g, "\n");
}

function contentSha256(content) {
  return createHash("sha256").update(normalizeEol(content), "utf8").digest("hex");
}

function fileSha256(file) {
  try {
    return contentSha256(fs.readFileSync(file));
  } catch (err) {
    if (err && (err.code === "ENOENT" || err.code === "EACCES" || err.code === "EISDIR")) return null;
    throw err;
  }
}

module.exports = { normalizeEol, contentSha256, fileSha256 };
