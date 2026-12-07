"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const engine = path.resolve(__dirname, "../bin/qed-engine.js");
const { getInstallFiles } = require("../src/init/catalog");

function project(fn) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "qed-safety-"));
  try { fn(dir); } finally { fs.rmSync(dir, { recursive: true, force: true }); }
}
function run(dir, ...args) {
  const result = spawnSync(process.execPath, [engine, ...args, "--target", dir], { encoding: "utf8", env: { ...process.env, QED_OFFLINE: "1" } });
  assert.equal(result.status, 0, result.stdout + result.stderr);
  return result.stdout;
}
test("clean only removes verified catalog files and dry-run changes nothing", () => project((dir) => {
  const file = getInstallFiles("claude")[0];
  const dest = path.join(dir, file.dest);
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.copyFileSync(path.resolve(__dirname, "..", file.src), dest);
  fs.writeFileSync(path.join(dir, "AGENTS.md"), "user data");
  assert.match(run(dir, "clean", "--dry-run"), /Would remove/);
  assert.ok(fs.existsSync(dest));
  run(dir, "clean");
  assert.ok(!fs.existsSync(dest));
  assert.equal(fs.readFileSync(path.join(dir, "AGENTS.md"), "utf8"), "user data");
}));
test("init and hook preserve user files; update preserves modified adapters", () => project((dir) => {
  const git = spawnSync("git", ["init", "-q"], { cwd: dir, encoding: "utf8" });
  assert.equal(git.status, 0, git.stderr);
  const hook = path.join(dir, ".git", "hooks", "pre-commit");
  fs.writeFileSync(hook, "custom hook");
  const file = getInstallFiles("claude")[0];
  const dest = path.join(dir, file.dest);
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.writeFileSync(dest, "custom adapter");
  run(dir, "init", "--harness", "claude");
  assert.equal(fs.readFileSync(dest, "utf8"), "custom adapter");
  assert.equal(fs.readFileSync(hook, "utf8"), "custom hook");
  run(dir, "hook");
  assert.equal(fs.readFileSync(hook, "utf8"), "custom hook");
  run(dir, "update");
  assert.equal(fs.readFileSync(dest, "utf8"), "custom adapter");
  assert.equal(fs.readFileSync(hook, "utf8"), "custom hook");
  run(dir, "hook", "--force");
  assert.match(fs.readFileSync(hook, "utf8"), /Q\.E\.D\./);
}));
