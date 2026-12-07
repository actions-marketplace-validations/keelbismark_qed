"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { execFileSync, spawnSync } = require("node:child_process");
const { fingerprintViolations, writeBaseline, readBaseline, compareBaseline, normalizePath } = require("../src/baseline");

test("baseline fingerprints are line-content stable and use POSIX paths", () => {
  const first = [{ ruleId: "QED002", file: "src\\app.js", line: 4, snippet: " console.log(x); " }];
  const moved = [{ ruleId: "QED002", file: "src/app.js", line: 99, snippet: "console.log(x);" }];
  assert.equal(fingerprintViolations(first)[0].fingerprint, fingerprintViolations(moved)[0].fingerprint);
  assert.equal(normalizePath("src\\app.js"), "src/app.js");
});

test("baseline distinguishes repeated identical occurrences and reports only new findings", () => {
  const violations = [1, 2].map((line) => ({ ruleId: "QED002", file: "src/a.js", line, snippet: "console.log(x)" }));
  const fingerprints = fingerprintViolations(violations);
  assert.deepEqual(fingerprints.map((entry) => entry.occurrence), [0, 1]);
  assert.equal(compareBaseline(violations, fingerprints).violations.length, 0);
  assert.equal(compareBaseline([...violations, { ...violations[0], line: 3 }], fingerprints).violations.length, 1);
});

test("CLI defaults to .qed/baseline.json, supports disable and update without a path", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "qed-baseline-cli-"));
  const cli = path.resolve(__dirname, "../bin/qed-engine.js");
  try {
    fs.writeFileSync(path.join(dir, "sample.js"), "console.log('x');\\n");
    execFileSync(process.execPath, [cli, "check", dir, "--update-baseline"], { stdio: "ignore" });
    const baseline = path.join(dir, ".qed", "baseline.json");
    assert.equal(fs.existsSync(baseline), true);
    const filtered = JSON.parse(execFileSync(process.execPath, [cli, "check", dir, "--json"], { encoding: "utf8" }));
    assert.equal(filtered.total, 0);
    assert.equal(filtered.suppressedByBaseline, 1);
    const unfilteredRun = spawnSync(process.execPath, [cli, "check", dir, "--json", "--no-baseline"], { encoding: "utf8" });
    const unfiltered = JSON.parse(unfilteredRun.stdout);
    assert.equal(unfilteredRun.status, 1);
    assert.ok(unfiltered.total > 0);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("baseline persists versioned fingerprint entries", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "qed-baseline-"));
  try {
    const file = path.join(dir, "baseline.json");
    writeBaseline(file, [{ ruleId: "QED003", file: "lib\\x.js", snippet: "throw err" }]);
    const entries = readBaseline(file);
    assert.equal(entries.length, 1);
    assert.equal(entries[0].file, "lib/x.js");
    assert.match(entries[0].fingerprint, /^[a-f0-9]{64}$/);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
