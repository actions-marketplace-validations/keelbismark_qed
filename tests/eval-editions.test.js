"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");

const root = path.resolve(__dirname, "..");
const script = path.join(root, "evals", "measure-editions.js");
const artifact = path.join(root, "evals", "benchmark-results.json");

test("edition measurements run CLI gates on isolated fixtures without writing the benchmark artifact", () => {
  const before = fs.readFileSync(artifact);
  const result = spawnSync(process.execPath, [script], { cwd: root, encoding: "utf8", timeout: 120000 });
  assert.equal(result.status, 0, result.stderr);
  const report = JSON.parse(result.stdout);
  assert.deepEqual(fs.readFileSync(artifact), before);
  assert.equal(report.noQed.gate, null);
  assert.ok(report.editions.full.tokens > report.editions.lite.tokens);
  for (const edition of Object.values(report.editions)) {
    assert.equal(edition.results.length, 6);
    for (const scenario of edition.results) {
      for (const label of ["vanilla", "qed"]) {
        const sample = scenario[label];
        for (const name of ["check", "verify", "receipt"]) {
          assert.equal(typeof sample[name].passed, "boolean");
          assert.equal(sample[name].passed, sample[name].exitCode === 0);
        }
        for (const name of ["check", "handoff"]) {
          assert.ok(sample[name].output.stdout.chars > 0);
          assert.equal(sample[name].output.stdout.estimatedTokens, Math.ceil(sample[name].output.stdout.chars / 4));
          assert.equal(sample[name].output.stderr.estimatedTokens, Math.ceil(sample[name].output.stderr.chars / 4));
        }
        assert.equal(sample.handoff.exitCode, 0);
      }
      assert.equal(scenario.vanilla.check.passed, false);
      assert.equal(scenario.vanilla.verify.passed, false);
      assert.equal(scenario.vanilla.receipt.passed, false);
      assert.equal(scenario.qed.check.passed, true);
      assert.equal(scenario.qed.verify.passed, true);
      assert.equal(scenario.qed.receipt.passed, true);
    }
  }
});
