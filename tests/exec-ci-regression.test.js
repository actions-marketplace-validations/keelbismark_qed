"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const engine = path.resolve(__dirname, "../bin/qed-engine.js");

test("exec preserves arguments and doesn't execute shell metacharacters", (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "qed-exec-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const script = path.join(dir, "capture.js");
  const output = path.join(dir, "args.json");
  fs.writeFileSync(script, "require('fs').writeFileSync(process.argv[2], JSON.stringify(process.argv.slice(3)));\n");
  const args = ["a b", "&&", "echo injected", "$(echo injected)"];
  const result = spawnSync(process.execPath, [engine, "exec", process.execPath, script, output, ...args], { cwd: dir, encoding: "utf8" });
  assert.equal(result.status, 0, result.stderr + result.stdout);
  assert.deepEqual(JSON.parse(fs.readFileSync(output, "utf8")), args);
});

test("ci watch propagates failure and requests exit status", { skip: process.platform === "win32" }, (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "qed-ci-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const log = path.join(dir, "args");
  fs.writeFileSync(path.join(dir, "gh"), "#!/bin/sh\nif [ \"$1\" = --version ]; then exit 0; fi\nprintf '%s\\n' \"$@\" > \"$QED_TEST_LOG\"\nexit 7\n", { mode: 0o755 });
  const result = spawnSync(process.execPath, [engine, "ci", "12345"], { cwd: dir, encoding: "utf8", env: { ...process.env, PATH: dir + path.delimiter + process.env.PATH, QED_TEST_LOG: log } });
  assert.equal(result.status, 7, result.stderr + result.stdout);
  assert.match(fs.readFileSync(log, "utf8"), /--exit-status/);
});

test("exec preserves failure lines mentioning passing", () => {
  const result = spawnSync(process.execPath, [engine, "exec", process.execPath, "-e", "console.error('Error: passing invalid input'); process.exit(3)"], { encoding: "utf8" });
  assert.equal(result.status, 3);
  assert.match(result.stdout + result.stderr, /Error: passing invalid input/);
});
