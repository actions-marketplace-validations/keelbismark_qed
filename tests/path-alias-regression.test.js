"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { treeHash } = require("../src/commands/tree-hash");

const engine = path.resolve(__dirname, "../bin/qed-engine.js");

function gitAt(dir, ...args) {
  const result = spawnSync("git", args, { cwd: dir, encoding: "utf8" });
  assert.equal(result.status, 0, result.stderr);
  return result.stdout.trim();
}

function makeGitRepo(t, prefix) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  gitAt(dir, "init", "-q");
  gitAt(dir, "config", "user.name", "Test");
  gitAt(dir, "config", "user.email", "test@example.invalid");
  return dir;
}

function runCheck(dir, target, flag) {
  return spawnSync(process.execPath, [engine, "check", target, flag, "--json", "--no-baseline"], {
    cwd: dir,
    encoding: "utf8",
  });
}

test("check --changed and --staged select files through a directory symlink alias", (t) => {
  const dir = makeGitRepo(t, "qed-path-alias-");
  const realDir = path.join(dir, "real", "sub");
  fs.mkdirSync(realDir, { recursive: true });
  fs.writeFileSync(path.join(realDir, "base.js"), "const ok = true;\n");
  gitAt(dir, "add", ".");
  gitAt(dir, "commit", "-qm", "initial");

  const alias = path.join(dir, "alias");
  try {
    fs.symlinkSync(path.join("real", "sub"), alias, "dir");
  } catch (error) {
    if (["EPERM", "EACCES", "ENOTSUP"].includes(error.code)) {
      t.skip(`directory symlinks are unavailable: ${error.message}`);
      return;
    }
    throw error;
  }

  fs.writeFileSync(path.join(realDir, "staged.js"), "console.log('staged');\n");
  gitAt(dir, "add", "real/sub/staged.js");
  fs.writeFileSync(path.join(realDir, "worktree.js"), "console.log('worktree');\n");

  assert.equal(treeHash(alias), treeHash(realDir));
  const beforeReceipt = treeHash(alias);
  fs.mkdirSync(path.join(realDir, ".qed"));
  fs.writeFileSync(path.join(realDir, ".qed", "receipt.json"), "receipt");
  fs.writeFileSync(path.join(realDir, ".qed", "receipt.json.tmp-123"), "temporary");
  gitAt(dir, "add", "-f", "real/sub/.qed/receipt.json.tmp-123");
  assert.equal(treeHash(alias), beforeReceipt);
  assert.equal(treeHash(alias), treeHash(realDir));

  const changed = runCheck(dir, alias, "--changed");
  assert.equal(changed.status, 1, changed.stderr);
  const changedNames = JSON.parse(changed.stdout).violations.map((v) => path.basename(v.file)).sort();
  assert.deepEqual(changedNames, ["staged.js", "worktree.js"]);

  const staged = runCheck(dir, alias, "--staged");
  assert.equal(staged.status, 1, staged.stderr);
  const stagedNames = JSON.parse(staged.stdout).violations.map((v) => path.basename(v.file));
  assert.deepEqual(stagedNames, ["staged.js"]);
});

test("treeHash includes symbolic-link targets in Git and non-Git trees", (t) => {
  for (const useGit of [false, true]) {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "qed-hash-link-"));
    t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
    if (useGit) {
      gitAt(dir, "init", "-q");
      gitAt(dir, "config", "user.name", "Test");
      gitAt(dir, "config", "user.email", "test@example.invalid");
    }
    fs.writeFileSync(path.join(dir, "one.txt"), "one\n");
    fs.writeFileSync(path.join(dir, "two.txt"), "two\n");
    try {
      fs.symlinkSync("one.txt", path.join(dir, "current"));
    } catch (error) {
      if (["EPERM", "EACCES", "ENOTSUP"].includes(error.code)) {
        t.skip(`symbolic links are unavailable: ${error.message}`);
        return;
      }
      throw error;
    }
    if (useGit) {
      gitAt(dir, "add", "one.txt", "two.txt", "current");
      gitAt(dir, "commit", "-qm", "initial");
    }
    const first = treeHash(dir);
    fs.unlinkSync(path.join(dir, "current"));
    fs.symlinkSync("two.txt", path.join(dir, "current"));
    assert.notEqual(treeHash(dir), first);
  }
});

test("treeHash tracks exact worktree bytes with core.autocrlf=true", (t) => {
  const dir = makeGitRepo(t, "qed-hash-autocrlf-");
  gitAt(dir, "config", "core.autocrlf", "true");
  fs.writeFileSync(path.join(dir, ".gitattributes"), "*.txt text\n");
  const file = path.join(dir, "text.txt");
  fs.writeFileSync(file, "first line\r\nsecond line\r\n");
  gitAt(dir, "add", ".gitattributes", "text.txt");
  gitAt(dir, "commit", "-qm", "text file");

  assert.equal(gitAt(dir, "status", "--porcelain"), "");
  const committedHash = treeHash(dir);
  gitAt(dir, "checkout", "--", "text.txt");
  assert.equal(gitAt(dir, "status", "--porcelain"), "");
  assert.equal(treeHash(dir), committedHash);

  fs.writeFileSync(file, "first line\nsecond line\n");
  assert.notEqual(treeHash(dir), committedHash, "exact worktree bytes must affect the hash even when Git normalizes line endings");
  fs.writeFileSync(file, "changed line\r\nsecond line\r\n");
  assert.notEqual(treeHash(dir), committedHash);
});
