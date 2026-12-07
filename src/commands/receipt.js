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
  const scope = receipt && receipt.scope;
  const commands = receipt && receipt.commands;
  if (!receipt || Array.isArray(receipt) || receipt.version !== 1 || receipt.status !== "passed" || typeof receipt.timestamp !== "string" || !Number.isFinite(Date.parse(receipt.timestamp)) ||
      typeof receipt.treeHash !== "string" || !/^[a-f0-9]{64}$/.test(receipt.treeHash) || typeof receipt.strict !== "boolean" ||
      !scope || typeof scope !== "object" || Array.isArray(scope) || typeof scope.changed !== "boolean" || typeof scope.staged !== "boolean" ||
      (scope.base !== null && typeof scope.base !== "string") || typeof scope.e2e !== "boolean" ||
      !Array.isArray(commands) || commands.some((step) => !step || typeof step.name !== "string" || typeof step.command !== "string" || step.status !== 0 || !Number.isSafeInteger(step.durationMs) || step.durationMs < 0) ||
      commands.filter((step) => step.name === "check").length !== 1 || commands.filter((step) => step.name === "test").length !== 1 ||
      commands.some((step) => !["check", "test", "typecheck"].includes(step.name)) || commands.filter((step) => step.name === "typecheck").length > 1) {
    reason = "invalid receipt";
  } else if (scope.changed || scope.staged || scope.base !== null) {
    reason = "partial verification scope";
  } else {
    try {
      if (receipt.treeHash !== treeHash(targetDir)) reason = "stale tree";
    } catch (error) {
      reason = `unable to hash tree: ${error.message}`;
    }
  }
  if (options.json) print(JSON.stringify({ valid: !reason, reason, receipt }));
  else if (!options.quiet) print(reason || "valid receipt");
  return reason ? 1 : 0;
}

module.exports = { runReceipt };
