"use strict";

const fs = require("node:fs");
const path = require("node:path");
const { treeHash } = require("./tree-hash");
const { print, printErr } = require("../output");

function runReceipt(targetDir, options = {}) {
  const file = path.join(path.resolve(targetDir), ".qed", "receipt.json");
  let receipt;
  try {
    receipt = JSON.parse(fs.readFileSync(file, "utf8"));
  } catch (error) {
    const reason = error.code === "ENOENT" ? "missing receipt" : `invalid receipt: ${error.message}`;
    if (options.json) print(JSON.stringify({ valid: false, reason }));
    else if (!options.quiet) printErr(reason);
    return 1;
  }
  let reason = null;
  try {
    if (!receipt || typeof receipt.treeHash !== "string" || receipt.treeHash !== treeHash(targetDir)) reason = "stale tree";
  } catch (error) {
    reason = `unable to hash tree: ${error.message}`;
  }
  if (options.json) print(JSON.stringify({ valid: !reason, reason, receipt }));
  else if (!options.quiet) print(reason || "valid receipt");
  return reason ? 1 : 0;
}

module.exports = { runReceipt };
