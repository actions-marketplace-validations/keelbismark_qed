"use strict";

const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { treeHash } = require("./tree-hash");
const { print, printErr } = require("../output");
const { readBaseline } = require("../baseline");

const ENGINE = path.resolve(__dirname, "../../bin/qed-engine.js");
const MAX_OUTPUT = 3999; // Includes the newline written by print; token estimate is ceil(chars / 4).

function command(program, args, cwd) {
  return spawnSync(program, args, { cwd, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
}

function gitSummary(root) {
  const git = (...args) => command("git", ["-c", "core.quotepath=false", ...args], root);
  const branch = git("rev-parse", "--abbrev-ref", "HEAD");
  const status = git("status", "--short");
  if (status.status !== 0) return { branch: "n/a", status: [], diff: "n/a" };
  const diff = git("diff", "--stat", "HEAD");
  const staged = diff.status === 0 ? diff : git("diff", "--stat", "--cached");
  return {
    branch: branch.status === 0 ? branch.stdout.trim() : "unborn",
    status: status.stdout.trimEnd().split("\n").filter(Boolean),
    diff: staged.status === 0 ? staged.stdout.trim() || "none" : "n/a",
  };
}

function receiptSummary(root) {
  let receipt;
  try {
    receipt = JSON.parse(fs.readFileSync(path.join(root, ".qed", "receipt.json"), "utf8"));
  } catch (error) {
    return { status: error.code === "ENOENT" ? "missing" : "stale", timestamp: null };
  }
  let fresh = false;
  try {
    fresh = receipt && typeof receipt.treeHash === "string" && receipt.treeHash === treeHash(root);
  } catch (error) {
    return { status: "stale", timestamp: typeof receipt?.timestamp === "string" ? receipt.timestamp : null, reason: `hash unavailable: ${error.message}` };
  }
  return { status: fresh ? "fresh" : "stale", timestamp: typeof receipt?.timestamp === "string" ? receipt.timestamp : null };
}

function atlasSummary(root) {
  try {
    const atlas = JSON.parse(fs.readFileSync(path.join(root, ".qed", "atlas.json"), "utf8"));
    if (!Array.isArray(atlas.files)) return ["invalid atlas"];
    return atlas.files.filter((entry) => entry && typeof entry.file === "string" && Array.isArray(entry.symbols))
      .map((entry) => `${entry.file}: ${entry.symbols.filter((symbol) => typeof symbol === "string").join(", ")}`);
  } catch (error) {
    return error.code === "ENOENT" ? [] : [`atlas unavailable: ${error.message}`];
  }
}

function checkSummary(root, options) {
  const args = [ENGINE, "check", root, "--compact"];
  if (options.noBaseline) args.push("--no-baseline");
  if (options.config) args.push("--config", path.resolve(options.config));
  if (options.baseline) args.push("--baseline", options.baseline);
  const result = command(process.execPath, args, root);
  if (result.error || result.status === null) return [`check unavailable: ${result.error ? result.error.message : "terminated"}`];
  const lines = (result.stdout + result.stderr).trim().split("\n").filter(Boolean);
  return lines.length ? lines : [`check exited ${result.status} without output`];
}

function render(brief, json, compact) {
  if (json) return JSON.stringify(brief);
  const gap = compact ? "" : "\n";
  return [
    `Git: ${brief.git.branch}`,
    ...brief.git.status.map((item) => `  ${item}`),
    `Diff: ${brief.git.diff}`,
    gap + `Receipt: ${brief.receipt.status}${brief.receipt.timestamp ? ` (${brief.receipt.timestamp})` : ""}${brief.receipt.reason ? ` — ${brief.receipt.reason}` : ""}`,
    gap + "Atlas:", ...brief.atlas.map((item) => `  ${item}`),
    gap + "Check:", ...brief.check.map((item) => `  ${item}`),
  ].join("\n");
}

function bounded(brief, json, compact) {
  const groups = [brief.git.status, brief.atlas, brief.check];
  // Individual records can be arbitrarily long, including branch names and JSON escapes.
  const shorten = (value, limit) => {
    if (JSON.stringify(value).length <= limit) return value;
    let end = Math.min(value.length, limit - 3);
    while (end > 0 && JSON.stringify(`${value.slice(0, end)}…`).length > limit) end--;
    return `${value.slice(0, end)}…`;
  };
  brief.git.branch = shorten(brief.git.branch, 160);
  brief.git.diff = shorten(brief.git.diff, 400);
  if (brief.receipt.timestamp) brief.receipt.timestamp = shorten(brief.receipt.timestamp, 100);
  if (brief.receipt.reason) brief.receipt.reason = shorten(brief.receipt.reason, 200);
  for (const group of groups) {
    for (let i = 0; i < group.length; i++) group[i] = shorten(group[i], 400);
  }
  const omitted = [0, 0, 0];
  const original = groups.map((group) => group.slice());
  const retained = groups.map(() => []);
  for (let index = 0; index < groups.length; index++) groups[index].length = 0;
  // Round-robin ensures that a large Git section cannot starve Atlas or findings.
  let remaining = true;
  while (remaining) {
    remaining = false;
    for (let i = 0; i < groups.length; i++) {
      if (retained[i].length >= original[i].length) continue;
      remaining = true;
      retained[i].push(original[i][retained[i].length]);
      for (let j = 0; j < groups.length; j++) {
        omitted[j] = original[j].length - retained[j].length;
        groups[j].splice(0, groups[j].length, ...retained[j], ...(omitted[j] ? [`… ${omitted[j]} omitted`] : []));
      }
      if (render(brief, json, compact).length > MAX_OUTPUT) {
        retained[i].pop();
        for (let j = 0; j < groups.length; j++) {
          omitted[j] = original[j].length - retained[j].length;
          groups[j].splice(0, groups[j].length, ...retained[j], ...(omitted[j] ? [`… ${omitted[j]} omitted`] : []));
        }
        return brief;
      }
    }
  }
  return brief;
}

function runHandoff(targetDir, options = {}) {
  const root = path.resolve(targetDir);
  if (options.noBaseline && options.baseline) {
    printErr("Cannot combine --no-baseline with --baseline.");
    return 1;
  }
  if (options.baseline) {
    const baseline = path.resolve(root, options.baseline);
    try { readBaseline(baseline); }
    catch (error) {
      printErr(`Unable to read baseline ${baseline}: ${error.message}`);
      return 1;
    }
  }
  const brief = { git: gitSummary(root), receipt: receiptSummary(root), atlas: atlasSummary(root), check: checkSummary(root, options) };
  print(render(bounded(brief, options.json, options.compact), options.json, options.compact));
  return 0;
}

module.exports = { runHandoff };
