"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { execFileSync, spawnSync } = require("node:child_process");
const engine = path.resolve(__dirname, "../bin/qed-engine.js");

test("changed selection resolves repository paths, base commits and local changes safely", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "qed-changes-"));
  const git = (...args) => execFileSync("git", args, { cwd: dir, stdio: "pipe" }).toString().trim();
  const put = (name, value) => {
    const file = path.join(dir, name);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, value);
  };
  const check = (target, ...args) => spawnSync(process.execPath, [engine, "check", target, "--json", "--no-baseline", ...args], { cwd: dir, encoding: "utf8" });
  try {
    git("init");
    git("config", "user.name", "Test");
    git("config", "user.email", "test@example.com");
    put("sub/committed.js", "const value = 1;\n");
    put("outside.js", "const value = 1;\n");
    git("add", ".");
    git("commit", "-m", "initial");
    const base = git("rev-parse", "HEAD");
    put("sub/committed.js", "console.log('committed');\n");
    git("add", ".");
    git("commit", "-m", "change");
    put("sub/staged.js", "console.log('staged');\n");
    git("add", "sub/staged.js");
    put("sub/local.js", "console.log('local');\n");
    put("outside.js", "console.log('outside');\n");
    const result = check("sub", "--base", base);
    assert.equal(result.status, 1, result.stderr);
    const files = JSON.parse(result.stdout).violations.map((v) => v.file).sort();
    assert.deepEqual(files, ["committed.js", "local.js", "staged.js"]);
    const changed = check("sub", "--changed");
    assert.equal(changed.status, 1, changed.stderr);
    assert.deepEqual(JSON.parse(changed.stdout).violations.map((v) => v.file).sort(), ["local.js", "staged.js"]);
    const staged = check("sub", "--staged");
    assert.deepEqual(JSON.parse(staged.stdout).violations.map((v) => v.file), ["staged.js"]);
    const bad = check("sub", "--base", "missing-branch");
    assert.equal(bad.status, 1);
    assert.match(bad.stderr, /Unable to select changed files/);
    const direct = spawnSync(process.execPath, ["-e", "process.exit(require(process.argv[1]).runCheck(process.argv[2], { base: '--help', json: true }))", path.resolve(__dirname, "../src/commands/check.js"), dir], { encoding: "utf8" });
    assert.equal(direct.status, 1);
    assert.match(direct.stderr, /Base ref must not start/);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("project adapters are scanned unless explicitly excluded", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "qed-adapters-"));
  try {
    fs.mkdirSync(path.join(dir, "adapters"));
    fs.writeFileSync(path.join(dir, "adapters", "app.js"), "console.log('debug');\n");
    const run = () => spawnSync(process.execPath, [engine, "check", dir, "--json", "--no-baseline"], { encoding: "utf8" });
    assert.ok(JSON.parse(run().stdout).violations.some((v) => v.file === "adapters/app.js"));
    fs.writeFileSync(path.join(dir, ".qedrc.json"), JSON.stringify({ ignorePatterns: ["adapters/**"] }));
    assert.equal(JSON.parse(run().stdout).total, 0);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
