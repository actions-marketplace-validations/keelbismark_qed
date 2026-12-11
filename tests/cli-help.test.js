"use strict";

const { it } = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const { spawnSync } = require("node:child_process");

const engine = path.join(__dirname, "..", "bin", "qed-engine.js");

it("documents implemented commands, aliases and options without advertising unused flags", () => {
  for (const flag of ["--help", "-h"]) {
    const result = spawnSync(process.execPath, [engine, flag], { encoding: "utf8" });
    assert.equal(result.status, 0, result.stderr);
    for (const item of ["upgrade", "sync", "prune", "ci-watch", "context", "--target", "--ai", "--atlas-only", "--quiet", "--branch", "--help", "-h", "-v", "-c", "-t", "-f", "-g"]) {
      assert.ok(result.stdout.includes(item), `Missing ${item}`);
    }
    for (const item of ["QED001", "QED016", "QED013", "QED014", "QED015", "QED005", "Python", "Go", "Rust", "customRules", "tier", "stack", "verify", "receipt", "handoff"]) {
      assert.ok(result.stdout.includes(item), `Missing ${item}`);
    }
    assert.match(result.stdout, /--baseline <path>/);
    assert.doesNotMatch(result.stdout, /--receipt\b/);
    assert.match(result.stdout, /exec <command\.\.\.>/);
    assert.match(result.stdout, /ci(?:-watch)?.*--branch/);
  }
});

it("points unknown commands to the current help", () => {
  const result = spawnSync(process.execPath, [engine, "unknown-command"], { encoding: "utf8" });
  assert.equal(result.status, 1);
  assert.match(result.stdout, /qed --help/);
});
