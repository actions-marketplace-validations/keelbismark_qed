"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const engine = path.resolve(__dirname, "../bin/qed-engine.js");
const { getInstallFiles } = require("../src/init/catalog");

function git(cwd, ...args) {
  const result = spawnSync("git", args, { cwd, encoding: "utf8" });
  assert.equal(result.status, 0, result.stderr);
  return result.stdout.trim();
}
function cli(cwd, ...args) {
  return spawnSync(process.execPath, [engine, ...args, "--target", cwd], { encoding: "utf8", env: { ...process.env, QED_OFFLINE: "1" } });
}

test("hook, update and doctor use Git's shared worktree and configured hook paths", () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "qed-worktree-"));
  try {
    const repo = path.join(root, "repo");
    const worktree = path.join(root, "worktree");
    fs.mkdirSync(repo);
    git(repo, "init", "-q");
    git(repo, "-c", "user.name=Test", "-c", "user.email=test@example.com", "commit", "--allow-empty", "-qm", "initial");
    git(repo, "worktree", "add", "-qb", "other", worktree);
    const hook = cli(worktree, "hook");
    assert.equal(hook.status, 0, hook.stderr);
    const hooks = path.resolve(worktree, git(worktree, "rev-parse", "--git-path", "hooks"));
    assert.ok(fs.existsSync(path.join(hooks, "pre-commit")));
    const exclude = path.resolve(worktree, git(worktree, "rev-parse", "--git-path", "info/exclude"));
    assert.match(fs.readFileSync(exclude, "utf8"), /\.qed\/receipt\.json/);
    assert.match(cli(worktree, "doctor").stdout, /Both pre-commit & pre-push installed/);
    git(repo, "config", "core.hooksPath", "custom-hooks");
    const file = getInstallFiles("claude")[0];
    const dest = path.join(worktree, file.dest);
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.copyFileSync(path.resolve(__dirname, "..", file.src), dest);
    const update = cli(worktree, "update");
    assert.equal(update.status, 0, update.stdout + update.stderr);
    assert.ok(fs.existsSync(path.join(worktree, "custom-hooks", "pre-commit")));
    assert.match(cli(worktree, "doctor").stdout, /Both pre-commit & pre-push installed/);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test("update returns failure when copying an adapter fails", () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "qed-update-copy-"));
  const copy = fs.copyFileSync;
  const oldOffline = process.env.QED_OFFLINE;
  try {
    const file = getInstallFiles("claude")[0];
    const dest = path.join(root, file.dest);
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    copy(path.resolve(__dirname, "..", file.src), dest);
    fs.copyFileSync = () => { throw new Error("simulated copy failure"); };
    process.env.QED_OFFLINE = "1";
    assert.equal(require("../src/commands/update").runUpdate(root), 1);
  } finally {
    fs.copyFileSync = copy;
    if (oldOffline === undefined) delete process.env.QED_OFFLINE;
    else process.env.QED_OFFLINE = oldOffline;
    fs.rmSync(root, { recursive: true, force: true });
  }
});
