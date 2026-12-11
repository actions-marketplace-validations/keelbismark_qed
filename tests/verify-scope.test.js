"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawnSync } = require("node:child_process");

const engine = path.resolve(__dirname, "../bin/qed-engine.js");
test("verify --changed cannot produce a full valid receipt", (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "qed-verify-scope-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const git = (...args) => {
    const result = spawnSync("git", args, { cwd: dir, encoding: "utf8" });
    assert.equal(result.status, 0, result.stderr);
  };
  const qed = (...args) => spawnSync(process.execPath, [engine, ...args, dir], { cwd: dir, encoding: "utf8" });
  fs.writeFileSync(path.join(dir, "package.json"), JSON.stringify({ scripts: { test: "node -e \"process.exit(0)\"" } }));
  fs.writeFileSync(path.join(dir, "sample.js"), "module.exports = 1;\n");
  git("init", "-q");
  git("add", ".");
  git("-c", "user.name=Test", "-c", "user.email=test@example.invalid", "commit", "-qm", "initial");
  fs.appendFileSync(path.join(dir, "sample.js"), "// changed\n");
  const verify = qed("verify", "--changed");
  assert.equal(verify.status, 0, verify.stdout + verify.stderr);
  const receipt = qed("receipt", "--json");
  assert.equal(receipt.status, 1, receipt.stdout + receipt.stderr);
  assert.equal(JSON.parse(receipt.stdout).valid, false);
});
