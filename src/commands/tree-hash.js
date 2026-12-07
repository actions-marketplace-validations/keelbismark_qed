"use strict";

const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const { spawnSync } = require("node:child_process");

const RECEIPT = ".qed/receipt.json";

function normalizedBytes(data) {
  const bytes = Buffer.isBuffer(data) ? data : Buffer.from(data);
  const result = [];
  for (let i = 0; i < bytes.length; i++) {
    if (bytes[i] === 13 && bytes[i + 1] === 10) continue;
    result.push(bytes[i]);
  }
  return Buffer.from(result);
}

function add(hash, label, content) {
  const data = normalizedBytes(content);
  hash.update(`${label}\0${data.length}\0`);
  hash.update(data);
}

function projectFiles(root) {
  const files = [];
  function walk(dir, prefix) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const relative = prefix ? `${prefix}/${entry.name}` : entry.name;
      if (relative === RECEIPT || entry.name === ".git" || entry.name === "node_modules") continue;
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full, relative);
      else if (entry.isFile() || entry.isSymbolicLink()) files.push(relative);
    }
  }
  walk(root, "");
  return files.sort();
}

function addFile(hash, root, name) {
  const full = path.join(root, ...name.split("/"));
  const stat = fs.lstatSync(full);
  const content = stat.isSymbolicLink() ? Buffer.from(fs.readlinkSync(full)) : fs.readFileSync(full);
  add(hash, `file:${name}:${stat.isSymbolicLink() ? "link" : "regular"}`, content);
}

function treeHash(targetDir) {
  const root = path.resolve(targetDir);
  const hash = crypto.createHash("sha256");
  const git = (args) => spawnSync("git", args, { cwd: root, encoding: "buffer", maxBuffer: 256 * 1024 * 1024 });
  const probe = git(["rev-parse", "--is-inside-work-tree"]);
  if (probe.status !== 0 || probe.stdout.toString().trim() !== "true") {
    for (const name of projectFiles(root)) addFile(hash, root, name);
    return hash.digest("hex");
  }
  const pathspec = ["--", ".", `:(exclude,top)${path.relative(probeRoot(root), path.join(root, RECEIPT)).replace(/\\/g, "/")}`];
  for (const args of [["diff"], ["diff", "--cached"]]) {
    const result = git([...args, "--no-ext-diff", "--no-color", "--binary", ...pathspec]);
    if (result.status !== 0) throw new Error(`git ${args.join(" ")} failed: ${(result.stderr || "").toString().trim()}`);
    add(hash, args.join(" "), result.stdout);
  }
  const untracked = git(["ls-files", "--others", "--exclude-standard", "-z", "--", "."]);
  if (untracked.status !== 0) throw new Error(`git ls-files failed: ${(untracked.stderr || "").toString().trim()}`);
  const names = untracked.stdout.toString("utf8").split("\0").filter(Boolean).map((name) => name.replace(/\\/g, "/")).filter((name) => name !== RECEIPT).sort();
  for (const name of names) addFile(hash, root, name);
  return hash.digest("hex");
}

function probeRoot(root) {
  const result = spawnSync("git", ["rev-parse", "--show-toplevel"], { cwd: root, encoding: "utf8" });
  if (result.status !== 0) throw new Error("Unable to determine git root");
  return result.stdout.trim();
}

module.exports = { treeHash };
