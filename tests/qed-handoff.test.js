"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawnSync } = require("node:child_process");

const engine = path.resolve(__dirname, "../bin/qed-engine.js");
function fixture(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "qed-handoff-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  fs.writeFileSync(path.join(dir, "package.json"), JSON.stringify({ name: "handoff", scripts: { test: "node -e \"process.exit(0)\"" } }));
  fs.writeFileSync(path.join(dir, "sample.js"), "module.exports = 1;\n");
  return dir;
}
function qed(dir, ...args) {
  return spawnSync(process.execPath, [engine, ...args, dir], { encoding: "utf8", maxBuffer: 8 * 1024 * 1024 });
}
function git(dir, ...args) {
  const result = spawnSync("git", args, { cwd: dir, encoding: "utf8" });
  assert.equal(result.status, 0, result.stderr);
}
function brief(dir, ...args) {
  const result = qed(dir, "handoff", "--json", ...args);
  assert.equal(result.status, 0, result.stderr + result.stdout);
  return JSON.parse(result.stdout);
}

test("receipt states track verification and subsequent changes outside Git", (t) => {
  const dir = fixture(t);
  assert.equal(brief(dir).receipt.status, "missing");
  assert.equal(qed(dir, "verify").status, 0);
  const fresh = brief(dir);
  assert.equal(fresh.receipt.status, "fresh");
  assert.ok(fresh.receipt.timestamp);
  assert.equal(fresh.git.branch, "n/a");
  fs.appendFileSync(path.join(dir, "sample.js"), "// changed\n");
  assert.equal(brief(dir).receipt.status, "stale");
});

test("includes Git changes, Atlas symbols, check findings and baseline suppression", (t) => {
  const dir = fixture(t);
  git(dir, "init", "-q");
  git(dir, "add", ".");
  git(dir, "-c", "user.name=Test", "-c", "user.email=test@example.invalid", "commit", "-qm", "fixture");
  fs.writeFileSync(path.join(dir, "sample.js"), "console.log('problem');\n");
  fs.mkdirSync(path.join(dir, ".qed"));
  fs.writeFileSync(path.join(dir, ".qed", "atlas.json"), JSON.stringify({ files: [{ file: "lib/util.js", symbols: ["usefulHelper"] }] }));
  const result = brief(dir);
  assert.match(JSON.stringify(result.git), /sample\.js/);
  assert.match(JSON.stringify(result.atlas), /usefulHelper/);
  assert.match(JSON.stringify(result.check), /QED002/);
  assert.equal(qed(dir, "check", "--update-baseline").status, 0);
  assert.doesNotMatch(JSON.stringify(brief(dir).check), /QED002/);
  assert.match(JSON.stringify(brief(dir, "--no-baseline").check), /QED002/);
});

test("all output modes respect the 1000 estimated token budget", (t) => {
  const dir = fixture(t);
  git(dir, "init", "-q");
  fs.mkdirSync(path.join(dir, ".qed"));
  const files = [];
  for (let i = 0; i < 250; i++) {
    fs.writeFileSync(path.join(dir, `file-${i}.js`), "console.log('problem');\n");
    files.push({ file: `module-${i}.js`, symbols: Array.from({ length: 20 }, (_, j) => `helper${i}_${j}`) });
  }
  fs.writeFileSync(path.join(dir, ".qed", "atlas.json"), JSON.stringify({ files }));
  for (const flags of [[], ["--compact"], ["--json"], ["--compact", "--json"]]) {
    const result = qed(dir, "handoff", ...flags);
    assert.equal(result.status, 0, result.stderr + result.stdout);
    assert.ok(Math.ceil(result.stdout.length / 4) <= 1000, `output length ${result.stdout.length}`);
    assert.match(result.stdout, /omitted/i);
    if (flags.includes("--json")) JSON.parse(result.stdout);
  }
});
