"use strict";

const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const { spawnSync } = require("node:child_process");

const RECEIPT = ".qed/receipt.json";

function isReceiptFile(name) {
  return name === RECEIPT || name.startsWith(`${RECEIPT}.tmp-`);
}

function add(hash, label, content) {
  const data = Buffer.isBuffer(content) ? content : Buffer.from(content);
  hash.update(`${label}\0${data.length}\0`);
  hash.update(data);
}

function projectFiles(root) {
  const files = [];
  function walk(dir, prefix) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const relative = prefix ? `${prefix}/${entry.name}` : entry.name;
      if (isReceiptFile(relative) || entry.name === ".git" || entry.name === "node_modules") continue;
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
  const head = git(["rev-parse", "--verify", "--quiet", "HEAD^{commit}"]);
  if (head.status !== 0 && head.status !== 1) throw new Error(`Unable to determine HEAD: ${(head.stderr || "").toString().trim()}`);
  add(hash, "head-commit", head.status === 0 ? head.stdout : "unborn");
  if (head.status === 0) {
    const tree = git(["rev-parse", "--verify", "HEAD^{tree}"]);
    if (tree.status !== 0) throw new Error(`Unable to determine HEAD tree: ${(tree.stderr || "").toString().trim()}`);
    add(hash, "head-tree", tree.stdout);
  }
  const ref = git(["symbolic-ref", "--quiet", "HEAD"]);
  if (ref.status !== 0 && ref.status !== 1) throw new Error(`Unable to determine HEAD ref: ${(ref.stderr || "").toString().trim()}`);
  add(hash, "head-ref", ref.status === 0 ? ref.stdout : "detached");
  const receiptPath = path.relative(probeRoot(root), path.join(root, RECEIPT)).replace(/\\/g, "/");
  const pathspec = ["--", ".", `:(exclude,top,literal)${receiptPath}`, `:(exclude,top,glob)${receiptPath}.tmp-*`];
  const index = git(["ls-files", "--stage", "-z", ...pathspec]);
  if (index.status !== 0) throw new Error(`git ls-files failed: ${(index.stderr || "").toString().trim()}`);
  add(hash, "index", index.stdout);
  for (const args of [["diff"], ["diff", "--cached"]]) {
    const result = git([...args, "--no-ext-diff", "--no-color", "--binary", ...pathspec]);
    if (result.status !== 0) throw new Error(`git ${args.join(" ")} failed: ${(result.stderr || "").toString().trim()}`);
    add(hash, args.join(" "), result.stdout);
  }
  const untracked = git(["ls-files", "--others", "--exclude-standard", "-z", "--", "."]);
  if (untracked.status !== 0) throw new Error(`git ls-files failed: ${(untracked.stderr || "").toString().trim()}`);
  const names = untracked.stdout.toString("utf8").split("\0").filter(Boolean).map((name) => name.replace(/\\/g, "/")).filter((name) => !isReceiptFile(name)).sort();
  for (const name of names) addFile(hash, root, name);
  return hash.digest("hex");
}

function probeRoot(root) {
  const result = spawnSync("git", ["rev-parse", "--show-toplevel"], { cwd: root, encoding: "utf8" });
  if (result.status !== 0) throw new Error("Unable to determine git root");
  return result.stdout.trim();
}

module.exports = { treeHash };
