"use strict";

const fs = require("node:fs");
const path = require("node:path");

// Resolve aliases such as symlinks and Windows 8.3 paths when the path exists.
function canonicalPath(value) {
  const absolute = path.resolve(value);
  try {
    if (fs.realpathSync.native) {
      try { return fs.realpathSync.native(absolute); }
      catch (error) {
        if (error.code !== "ENOSYS" && error.code !== "ENOTSUP") throw error;
      }
    }
    return fs.realpathSync(absolute);
  } catch (error) {
    if (error.code === "ENOENT" || error.code === "ENOTDIR") return absolute;
    throw error;
  }
}

module.exports = { canonicalPath };
