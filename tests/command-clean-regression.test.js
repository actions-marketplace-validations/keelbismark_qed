"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { getInstallFiles } = require("../src/init/catalog");
const root = path.resolve(__dirname, "..");
const engine = path.join(root, "bin/qed-engine.js");

function run(dir, ...args) {
  const result = spawnSync(process.execPath, [engine, ...args, "--target", dir], {
    encoding: "utf8", env: { ...process.env, QED_OFFLINE: "1" },
  });
  assert.equal(result.status, 0, result.stdout + result.stderr);
  return result.stdout;
}
function put(dir, name, value) {
  const file = path.join(dir, name);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, value);
}
function project(fn) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "qed-clean-"));
  try { fn(dir); } finally { fs.rmSync(dir, { recursive: true, force: true }); }
}

test("clean prunes emptied adapter ancestors but preserves unrelated empty directories and neighbors", () => project((dir) => {
  const files = getInstallFiles("claude").filter((f) => f.dest.includes("/"));
  const file = files.find((f) => f.dest.includes("skills/"));
  assert.ok(file);
  const dest = path.join(dir, file.dest);
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.copyFileSync(path.join(root, file.src), dest);
  const unrelated = path.join(dir, ".claude", "unrelated-empty");
  fs.mkdirSync(unrelated, { recursive: true });
  const leaf = path.dirname(dest);
  run(dir, "clean", "--dry-run");
  assert.ok(fs.existsSync(dest));
  assert.ok(fs.existsSync(leaf));
  run(dir, "clean");
  assert.ok(!fs.existsSync(dest));
  assert.ok(!fs.existsSync(leaf));
  assert.ok(fs.existsSync(unrelated));
  assert.ok(fs.existsSync(path.join(dir, ".claude")));
}));

test("init and clean preserve user instructions, configuration, hooks and modified adapters", () => project((dir) => {
  const gitInit = spawnSync("git", ["init", "-q"], { cwd: dir, encoding: "utf8" });
  assert.equal(gitInit.status, 0, gitInit.stderr);
  const userFiles = {
    "AGENTS.md": "my agent instructions\n",
    "CLAUDE.md": "my claude instructions\n",
    ".cursor/rules/custom.mdc": "my cursor rule\n",
    ".claude/settings.json": "{\"user\":true}\n",
    ".qed/BRIEF.md": "my brief\n",
    ".qed/atlas.json": "my atlas\n",
    ".qedrc.json": "{}\n",
    ".git/hooks/pre-commit": "my commit hook\n",
    ".git/hooks/pre-push": "my push hook\n",
  };
  for (const [file, contents] of Object.entries(userFiles)) put(dir, file, contents);
  run(dir, "init", "--harness", "claude");
  run(dir, "hook");
  run(dir, "clean", "--dry-run");
  run(dir, "clean");
  for (const [file, contents] of Object.entries(userFiles)) {
    assert.equal(fs.readFileSync(path.join(dir, file), "utf8"), contents, file);
  }
}));
