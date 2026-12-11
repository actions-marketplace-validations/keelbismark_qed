"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { treeHash } = require("../src/commands/tree-hash");

function fixture(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "qed-tree-hash-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const git = (...args) => {
    const result = spawnSync("git", args, { cwd: dir, encoding: "utf8" });
    assert.equal(result.status, 0, result.stderr);
    return result.stdout.trim();
  };
  git("init", "-q");
  git("config", "user.name", "Test");
  git("config", "user.email", "test@example.invalid");
  return { dir, git };
}

test("hash distinguishes commits and branches even when their trees are identical", (t) => {
  const { dir, git } = fixture(t);
  fs.writeFileSync(path.join(dir, "file"), "content\n");
  git("add", "file");
  git("commit", "-qm", "first");
  const firstCommit = git("rev-parse", "HEAD");
  const tree = git("rev-parse", "HEAD^{tree}");
  const first = treeHash(dir);
  assert.equal(treeHash(dir), first);
  git("commit", "--allow-empty", "-qm", "second");
  assert.equal(git("rev-parse", "HEAD^{tree}"), tree);
  const second = treeHash(dir);
  assert.notEqual(second, first);
  git("switch", "-qc", "other-branch");
  const branch = treeHash(dir);
  assert.notEqual(branch, second);
  git("checkout", "-q", "--detach", firstCommit);
  assert.notEqual(treeHash(dir), first);
  git("checkout", "-q", "other-branch");
  assert.equal(treeHash(dir), branch);
  fs.writeFileSync(path.join(dir, "file"), "different content\n");
  git("add", "file");
  git("commit", "-qm", "change tree");
  assert.notEqual(git("rev-parse", "HEAD^{tree}"), tree);
  assert.notEqual(treeHash(dir), branch);
});

test("unborn repositories and receipt exclusion remain stable", (t) => {
  const { dir, git } = fixture(t);
  fs.writeFileSync(path.join(dir, "file"), "content\n");
  const initial = treeHash(dir);
  fs.mkdirSync(path.join(dir, ".qed"));
  fs.writeFileSync(path.join(dir, ".qed", "receipt.json"), "receipt");
  fs.writeFileSync(path.join(dir, ".qed", "receipt.json.tmp-123"), "temporary receipt");
  assert.equal(treeHash(dir), initial);
  git("add", "-f", ".qed/receipt.json.tmp-123");
  assert.equal(treeHash(dir), initial);
  git("add", "file");
  assert.notEqual(treeHash(dir), initial);
  const staged = treeHash(dir);
  fs.appendFileSync(path.join(dir, "file"), "changed\n");
  assert.notEqual(treeHash(dir), staged);
});
