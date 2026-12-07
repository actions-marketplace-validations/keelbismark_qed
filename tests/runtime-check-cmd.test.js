"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawnSync } = require("node:child_process");

function fixture(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "qed cmd & hook-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const hook = path.join(dir, "runtime-check.cjs");
  fs.copyFileSync(path.join(__dirname, "../core/hooks/runtime-check.cjs"), hook);
  return { dir, hook };
}

const event = (file) => JSON.stringify({ hook_event_name: "PostToolUse", tool_input: { file_path: file } });

test("Windows PATH cmd candidate receives arguments via protected environment variables", (t) => {
  const { dir, hook } = fixture(t);
  const file = "space & %PATH% !.js";
  fs.writeFileSync(path.join(dir, file), "");
  const runner = path.join(dir, "qed.cmd");
  fs.writeFileSync(runner, "fixture");
  const preload = path.join(dir, "simulate.cjs");
  fs.writeFileSync(preload, `
Object.defineProperty(process, 'platform', { value: 'win32' });
delete process.env.PATH;
process.env.Path = ${JSON.stringify(dir)};
require('node:child_process').spawnSync = (command, args, options) => {
  if (command === 'qed') return { status: null };
  if (args[0] !== '/d' || options.env.QED_HOOK_ARG_0 !== ${JSON.stringify(runner)}) return { status: null };
  if (options.env.QED_HOOK_ARG_1 === '--version') return { status: 0 };
  process.stdout.write(JSON.stringify({ args, options }));
  return { status: 0 };
};
`);
  const result = spawnSync(process.execPath, ["--require", preload, hook, event(file)], { cwd: dir, encoding: "utf8" });
  assert.equal(result.status, 0, result.stderr);
  const invocation = JSON.parse(result.stdout);
  assert.deepEqual(invocation.args.slice(0, 4), ["/d", "/v:off", "/s", "/c"]);
  assert.equal(invocation.args[4], '""%QED_HOOK_ARG_0%" "%QED_HOOK_ARG_1%" "%QED_HOOK_ARG_2%" "%QED_HOOK_ARG_3%""');
  assert.equal(invocation.options.windowsVerbatimArguments, true);
  assert.equal(invocation.options.env.PATH, dir);
  assert.equal(Object.keys(invocation.options.env).filter((key) => key.toLowerCase() === "path").length, 1);
  assert.equal(invocation.options.env.QED_HOOK_ARG_3, path.resolve(dir, file));
  assert.ok(!invocation.args[4].includes(file));
});

test("native Windows runs a PATH npm-style cmd shim with special characters intact", { skip: process.platform !== "win32" }, (t) => {
  const { dir, hook } = fixture(t);
  const bin = path.join(dir, "shim & bin");
  fs.mkdirSync(bin);
  fs.writeFileSync(path.join(bin, "qed.cmd"), '@"' + process.execPath + '" "%~dp0runner.js" %*\r\n');
  fs.writeFileSync(path.join(bin, "runner.js"), `if (process.argv[2] !== '--version') console.log(JSON.stringify(process.argv.slice(2)));`);
  const file = "space & %PATH% !.js";
  fs.writeFileSync(path.join(dir, file), "");
  const env = { ...process.env };
  for (const key of Object.keys(env)) if (key.toLowerCase() === "path") delete env[key];
  env.PATH = [bin, path.dirname(process.execPath), path.join(process.env.SystemRoot || "C:\\Windows", "System32")].join(path.delimiter);
  const result = spawnSync(process.execPath, [hook, event(file)], {
    cwd: dir, encoding: "utf8", env,
  });
  const diagnostic = `status=${result.status}\nstdout=${result.stdout}\nstderr=${result.stderr}\nerror=${result.error || "none"}`;
  assert.strictEqual(result.status, 0, diagnostic);
  assert.ok(result.stdout.trim(), diagnostic);
  assert.deepEqual(JSON.parse(result.stdout), ["check", "--compact", path.resolve(dir, file)]);
});
