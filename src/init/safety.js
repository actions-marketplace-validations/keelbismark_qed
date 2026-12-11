"use strict";

const fs = require("node:fs");
const path = require("node:path");
const { fileSha256 } = require("./hash");

// Never follow a symlink while inspecting or modifying an adapter destination.
function safeFile(baseDir, relative) {
  let current = path.resolve(baseDir);
  for (const part of relative.split(/[\\/]+/)) {
    current = path.join(current, part);
    try {
      if (fs.lstatSync(current).isSymbolicLink()) return false;
    } catch (err) {
      if (err.code === "ENOENT") return true;
      throw err;
    }
  }
  return true;
}

function matchesCatalog(file, candidates) {
  try {
    return fs.lstatSync(file).isFile() && candidates.some((candidate) => candidate.sha256 === fileSha256(file));
  } catch (err) {
    if (err.code === "ENOENT") return false;
    throw err;
  }
}

module.exports = { safeFile, matchesCatalog };
