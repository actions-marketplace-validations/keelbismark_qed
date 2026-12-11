"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawnSync } = require("node:child_process");

test("Windows runtime finds a local npm package without executing a cmd shim", (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "qed-windows-hook-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  fs.writeFileSync(path.join(dir, "package.json"), JSON.stringify({ name: "fixture" }));
  fs.writeFileSync(path.join(dir, "sample.js"), "const value = 1;\n");
  const packageDir = path.join(dir, "node_modules", "qed-standard", "bin");
  fs.mkdirSync(packageDir, { recursive: true });
  fs.writeFileSync(path.join(packageDir, "qed-engine.js"), "if (process.argv[2] !== '--version') { console.error('local runner invoked'); process.exitCode = 1; }\n");
  const hook = path.join(dir, "runtime-check.cjs");
  fs.copyFileSync(path.join(__dirname, "../core/hooks/runtime-check.cjs"), hook);
  const preload = path.join(dir, "simulate-windows.cjs");
  fs.writeFileSync(preload, `
Object.defineProperty(process, 'platform', { value: 'win32' });
const child = require('node:child_process');
const original = child.spawnSync;
child.spawnSync = (command, args, options) => {
  if (command !== process.execPath) return { status: null, error: new Error('Windows cannot directly spawn this command') };
  return original(command, args, options);
};
`);
  const event = { hook_event_name: "PostToolUse", tool_input: { file_path: "sample.js" } };
  const result = spawnSync(process.execPath, ["--require", preload, hook, JSON.stringify(event)], { cwd: dir, encoding: "utf8" });
  assert.equal(result.status, 2, result.stderr);
  assert.match(result.stderr, /local runner invoked/);
});
