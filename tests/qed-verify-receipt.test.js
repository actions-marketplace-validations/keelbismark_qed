"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { parseCliArgs } = require("../src/cli");

const engine = path.resolve(__dirname, "../bin/qed-engine.js");
function fixture(t, scripts = { test: "node -e \"process.exit(0)\"" }) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "qed-receipt-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  fs.writeFileSync(path.join(dir, "package.json"), JSON.stringify({ name: "receipt-fixture", scripts }));
  fs.writeFileSync(path.join(dir, "sample.js"), "const value = 1;\n");
  return dir;
}
function qed(dir, command, ...args) {
  return spawnSync(process.execPath, [engine, command, dir, ...args], { encoding: "utf8" });
}
function receiptPath(dir) { return path.join(dir, ".qed", "receipt.json"); }

test("shared runtime hook wires post-edit and stop to one canonical script", () => {
  const hookConfig = JSON.parse(fs.readFileSync(path.join(__dirname, "../core/hooks/hooks.json"), "utf8"));
  const events = hookConfig.hooks;
  assert.ok(events.PostToolUse, "PostToolUse hook is configured");
  assert.ok(events.Stop, "Stop hook is configured");

  const commandFor = (event) => events[event].flatMap((entry) => entry.hooks).map((hook) => hook.command);
  const postEditCommands = commandFor("PostToolUse");
  const stopCommands = commandFor("Stop");
  assert.deepEqual(postEditCommands, stopCommands, "post-edit and stop share the same command");
  assert.equal(postEditCommands.length, 1);
  assert.match(postEditCommands[0], /run-hook\.cmd.*runtime-check/);
  assert.match(events.PostToolUse[0].matcher, /Edit/);
  assert.ok(fs.existsSync(path.join(__dirname, "../core/hooks/runtime-check")), "canonical runtime-check script exists");
});

test("runtime hook checks edited code and gates stale receipts", (t) => {
  const dir = fixture(t);
  const hook = path.join(__dirname, "../core/hooks/runtime-check.cjs");
  const invoke = (event) => spawnSync(process.execPath, [hook], { cwd: dir, input: JSON.stringify(event), encoding: "utf8" });
  const file = path.join(dir, "sample.js");
  assert.equal(invoke({ hook_event_name: "PostToolUse", tool_input: { file_path: file } }).status, 0);
  fs.writeFileSync(file, "console.log('bad');\n");
  const bad = invoke({ hook_event_name: "PostToolUse", tool_input: { file_path: file } });
  assert.notEqual(bad.status, 0);
  assert.match(bad.stdout + bad.stderr, /QED002|console/i);
  fs.writeFileSync(file, "const value = 1;\n");
  assert.equal(invoke({ hook_event_name: "Stop" }).status, 2);
  assert.equal(qed(dir, "verify").status, 0);
  assert.equal(invoke({ hook_event_name: "Stop" }).status, 0);
  fs.appendFileSync(file, "// changed\n");
  const stale = invoke({ hook_event_name: "Stop" });
  assert.notEqual(stale.status, 0);
  assert.match(stale.stdout + stale.stderr, /qed verify/i);
});

test("all hook wrapper copies use LF line endings", () => {
  const root = path.resolve(__dirname, "..");
  const manifest = JSON.parse(fs.readFileSync(path.join(root, "harnesses.json"), "utf8"));
  const hooks = manifest.canonical.hooks;
  const wrappers = new Set([hooks.source, ...hooks.targets].map((dir) => path.join(dir, "run-hook.cmd")));
  function findWrappers(dir) {
    for (const entry of fs.readdirSync(path.join(root, dir), { withFileTypes: true })) {
      const rel = path.join(dir, entry.name);
      if (entry.isDirectory()) findWrappers(rel);
      else if (entry.name === "run-hook.cmd") wrappers.add(rel);
    }
  }
  for (const dir of ["core/hooks", "adapters", "plugins"]) findWrappers(dir);
  for (const rel of wrappers) {
    assert.equal(fs.readFileSync(path.join(root, rel)).includes(0x0d), false, `${rel} contains CR`);
  }
});

test("cross-platform hook wrapper runs on Unix", { skip: process.platform === "win32" }, (t) => {
  const dir = fixture(t);
  const wrapper = path.join(__dirname, "../core/hooks/run-hook.cmd");
  const result = spawnSync("bash", [wrapper, "runtime-check"], {
    cwd: dir, input: JSON.stringify({ hook_event_name: "Stop" }), encoding: "utf8",
  });
  assert.equal(result.status, 2, result.stderr);
});

test("post-edit skips missing paths and non-code files without invoking a runner", (t) => {
  const dir = fixture(t);
  const hook = path.join(__dirname, "../core/hooks/runtime-check.cjs");
  fs.writeFileSync(path.join(dir, "notes.txt"), "not code\n");
  for (const event of [
    { hook_event_name: "PostToolUse", tool_input: {} },
    { hook_event_name: "PostToolUse", tool_input: { file_path: "absent.js" } },
    { hook_event_name: "PostToolUse", tool_input: { file_path: "notes.txt" } },
  ]) {
    const result = spawnSync(process.execPath, [hook, JSON.stringify(event)], { cwd: dir, encoding: "utf8" });
    assert.equal(result.status, 0);
    assert.equal(result.stdout + result.stderr, "");
  }
});

test("post-edit degrades gracefully when no runner is available", (t) => {
  const dir = fixture(t);
  const script = path.join(dir, "hook.cjs");
  fs.copyFileSync(path.join(__dirname, "../core/hooks/runtime-check.cjs"), script);
  const result = spawnSync(process.execPath, [script, JSON.stringify({ hook_event_name: "PostToolUse", tool_input: { file_path: "sample.js" } })], {
    cwd: dir, env: { ...process.env, PATH: "" }, encoding: "utf8",
  });
  assert.equal(result.status, 0);
  assert.match(result.stderr, /runner unavailable/i);
});

test("installed runtime resolves a PATH runner and forwards the edited file", { skip: process.platform === "win32" }, (t) => {
  const dir = fixture(t);
  const runnerDir = path.join(dir, "runner-bin");
  fs.mkdirSync(runnerDir);
  const runner = path.join(runnerDir, "qed");
  fs.writeFileSync(runner, "#!/bin/sh\nif [ \"$1\" = \"--version\" ]; then exit 0; fi\nprintf '%s\\n' \"$@\" > runner-args\nprintf 'QED002 violation\\n' >&2\nexit 1\n");
  fs.chmodSync(runner, 0o755);
  const hook = path.join(dir, "runtime-check.cjs");
  fs.copyFileSync(path.join(__dirname, "../core/hooks/runtime-check.cjs"), hook);
  const result = spawnSync(process.execPath, [hook, JSON.stringify({ hook_event_name: "PostToolUse", tool_input: { file_path: "sample.js" } })], {
    cwd: dir, env: { ...process.env, PATH: `${runnerDir}${path.delimiter}${process.env.PATH || ""}` }, encoding: "utf8",
  });
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /QED002/);
  assert.deepEqual(fs.readFileSync(path.join(dir, "runner-args"), "utf8").trim().split("\n"), ["check", "--compact", path.join(dir, "sample.js")]);
});

test("OpenCode V2 plugin exports a definition and registers post-edit", async () => {
  const source = fs.readFileSync(path.join(__dirname, "../adapters/opencode/.opencode/plugins/qed.js"), "utf8");
  const plugin = (await import(`data:text/javascript;base64,${Buffer.from(source).toString("base64")}`)).default;
  assert.equal(typeof plugin.id, "string");
  assert.equal(plugin.id, "qed");
  assert.equal(typeof plugin.setup, "function");
  const hooks = new Map();
  await plugin.setup({ tool: { hook: async (name, handler) => hooks.set(name, handler) } });
  assert.equal(typeof hooks.get("execute.after"), "function");
  await plugin.setup({});
});

test("adapter build check accepts canonical runtime hook assets", () => {
  const result = spawnSync(process.execPath, [path.join(__dirname, "../scripts/build-adapters.js"), "--check"], {
    cwd: path.resolve(__dirname, ".."), encoding: "utf8",
  });
  assert.equal(result.status, 0, result.stderr + result.stdout);
});

test("verify writes a versioned receipt for the current tree", (t) => {
  const dir = fixture(t);
  const result = qed(dir, "verify");
  assert.equal(result.status, 0, result.stderr + result.stdout);
  const receipt = JSON.parse(fs.readFileSync(receiptPath(dir), "utf8"));
  assert.equal(receipt.version, 1);
  assert.equal(typeof receipt.timestamp, "string");
  assert.match(receipt.treeHash, /^[a-f0-9]{64}$/);
  assert.ok(Array.isArray(receipt.commands));
  assert.equal(receipt.strict, false);
});

test("receipt is valid until a tracked or untracked file changes", (t) => {
  const dir = fixture(t);
  assert.equal(qed(dir, "verify").status, 0);
  assert.equal(qed(dir, "receipt", "--quiet").status, 0);
  fs.appendFileSync(path.join(dir, "sample.js"), "// changed\n");
  assert.equal(qed(dir, "receipt", "--json").status, 1);
  assert.match(qed(dir, "receipt").stdout, /stale tree/i);
  assert.equal(qed(dir, "verify").status, 0);
  fs.writeFileSync(path.join(dir, "new-file.js"), "module.exports = 2;\n");
  assert.equal(qed(dir, "receipt").status, 1);
});

test("verify rejects a tree modified by a successful test", (t) => {
  const dir = fixture(t, { test: "node -e \"require('fs').appendFileSync('sample.js', '// changed during test\\n')\"" });
  fs.mkdirSync(path.dirname(receiptPath(dir)), { recursive: true });
  fs.writeFileSync(receiptPath(dir), "old receipt");
  const result = qed(dir, "verify", "--json");
  assert.equal(result.status, 1, result.stdout + result.stderr);
  assert.match(result.stdout, /changed during verification/i);
  assert.equal(JSON.parse(fs.readFileSync(receiptPath(dir), "utf8")).status, "failed");
  assert.equal(qed(dir, "receipt").status, 1);
});

test("stop fails closed when a receipt exists but the runner is unavailable", (t) => {
  const dir = fixture(t);
  const script = path.join(dir, "hook.cjs");
  fs.copyFileSync(path.join(__dirname, "../core/hooks/runtime-check.cjs"), script);
  fs.mkdirSync(path.dirname(receiptPath(dir)), { recursive: true });
  fs.writeFileSync(receiptPath(dir), "{}");
  const result = spawnSync(process.execPath, [script, JSON.stringify({ hook_event_name: "Stop" })], {
    cwd: dir, env: { ...process.env, PATH: "" }, encoding: "utf8",
  });
  assert.equal(result.status, 2);
  assert.match(result.stderr, /runner unavailable/i);
});

test("stop allows a clean Git tree without a receipt, but blocks code changes and failed markers", (t) => {
  const dir = fixture(t);
  const hook = path.join(dir, "runtime-check.cjs");
  fs.copyFileSync(path.join(__dirname, "../core/hooks/runtime-check.cjs"), hook);
  const git = (...args) => {
    const result = spawnSync("git", args, { cwd: dir, encoding: "utf8" });
    assert.equal(result.status, 0, result.stderr);
  };
  const stop = () => spawnSync(process.execPath, [hook, JSON.stringify({ hook_event_name: "Stop" })], { cwd: dir, encoding: "utf8" });
  git("init", "-q");
  git("add", "package.json", "sample.js", "runtime-check.cjs");
  git("-c", "user.name=Test", "-c", "user.email=test@example.invalid", "commit", "-qm", "fixture");
  assert.equal(stop().status, 0);
  if (process.platform !== "win32") {
    const bin = path.join(dir, "node_modules", "git-only");
    fs.mkdirSync(bin, { recursive: true });
    const gitPath = spawnSync("which", ["git"], { encoding: "utf8" }).stdout.trim();
    fs.symlinkSync(gitPath, path.join(bin, "git"));
    const clean = spawnSync(process.execPath, [hook, JSON.stringify({ hook_event_name: "Stop" })], { cwd: dir, env: { ...process.env, PATH: bin }, encoding: "utf8" });
    assert.equal(clean.status, 0, clean.stderr);
  }
  fs.writeFileSync(path.join(dir, "notes.txt"), "documentation\n");
  assert.equal(stop().status, 0);
  fs.appendFileSync(path.join(dir, "sample.js"), "// modified\n");
  assert.equal(stop().status, 2);
  git("add", "sample.js");
  assert.equal(stop().status, 2);
  git("reset", "--hard", "-q", "HEAD");
  fs.writeFileSync(path.join(dir, "new.js"), "module.exports = 1;\n");
  assert.equal(stop().status, 2);
  fs.rmSync(path.join(dir, "new.js"));
  fs.mkdirSync(path.dirname(receiptPath(dir)), { recursive: true });
  fs.writeFileSync(receiptPath(dir), JSON.stringify({ status: "passed", treeHash: "stale" }));
  assert.equal(stop().status, 0);
  fs.writeFileSync(receiptPath(dir), JSON.stringify({ status: "failed" }));
  assert.equal(stop().status, 2);
});

test("receipt rejects malformed, failed, and partial verification records", (t) => {
  const dir = fixture(t);
  assert.equal(qed(dir, "verify").status, 0);
  const original = JSON.parse(fs.readFileSync(receiptPath(dir), "utf8"));
  assert.equal(original.status, "passed");
  assert.ok(original.commands.every((step) => !("stdout" in step) && !("stderr" in step) && Number.isSafeInteger(step.durationMs)));
  for (const change of [
    { status: "failed" }, { version: 2 }, { commands: [] },
    { commands: [{ name: "check", command: "x", status: 1 }, { name: "test", command: "x", status: 0 }] },
    { scope: { ...original.scope, changed: true } }, { scope: { ...original.scope, staged: true } },
    { scope: { ...original.scope, base: "main" } }, { strict: "yes" },
  ]) {
    fs.writeFileSync(receiptPath(dir), JSON.stringify({ ...original, ...change }));
    assert.equal(qed(dir, "receipt", "--quiet").status, 1, JSON.stringify(change));
  }
  fs.writeFileSync(receiptPath(dir), JSON.stringify(original));
  assert.equal(qed(dir, "receipt", "--quiet").status, 0);
});

test("failed verification replaces any earlier receipt with a failed marker", (t) => {
  const dir = fixture(t, { test: "node -e \"process.exit(1)\"" });
  fs.mkdirSync(path.dirname(receiptPath(dir)), { recursive: true });
  fs.writeFileSync(receiptPath(dir), JSON.stringify({ version: 1, treeHash: "old" }));
  const result = qed(dir, "verify");
  assert.equal(result.status, 1);
  assert.equal(JSON.parse(fs.readFileSync(receiptPath(dir), "utf8")).status, "failed");
  assert.equal(qed(dir, "receipt").status, 1);
});

test("failed lint replaces any earlier receipt with a failed marker", (t) => {
  const dir = fixture(t);
  fs.mkdirSync(path.dirname(receiptPath(dir)), { recursive: true });
  fs.writeFileSync(receiptPath(dir), JSON.stringify({ version: 1, treeHash: "old" }));
  fs.writeFileSync(path.join(dir, "debug_bad.js"), "module.exports = 1;\n");
  const result = qed(dir, "verify", "--strict");
  assert.equal(result.status, 1);
  assert.equal(JSON.parse(fs.readFileSync(receiptPath(dir), "utf8")).status, "failed");
  assert.equal(qed(dir, "receipt").status, 1);
});

test("verify runs package typecheck script and tsconfig fallback", (t) => {
  const scriptDir = fixture(t, { test: "node -e \"process.exit(0)\"", typecheck: "node -e \"require('fs').writeFileSync('node_modules/typecheck-ran', 'yes')\"" });
  fs.mkdirSync(path.join(scriptDir, "node_modules"));
  assert.equal(qed(scriptDir, "verify").status, 0);
  assert.equal(fs.readFileSync(path.join(scriptDir, "node_modules/typecheck-ran"), "utf8"), "yes");

  const parentDir = fixture(t);
  const configDir = path.join(parentDir, "project with spaces");
  fs.mkdirSync(configDir);
  fs.writeFileSync(path.join(configDir, "package.json"), JSON.stringify({ name: "receipt-fixture", scripts: { test: "node -e \"process.exit(0)\"" } }));
  fs.writeFileSync(path.join(configDir, "tsconfig.json"), JSON.stringify({ compilerOptions: { noEmit: true }, include: [] }));
  fs.mkdirSync(path.join(configDir, "node_modules", ".bin"), { recursive: true });
  const windows = process.platform === "win32";
  const tsc = path.join(configDir, "node_modules", ".bin", windows ? "tsc.cmd" : "tsc");
  fs.writeFileSync(tsc, windows ? "@echo off\r\necho typecheck-fallback-ran>node_modules\\fallback-ran\r\nexit /b 0\r\n" : "#!/bin/sh\nprintf 'typecheck-fallback-ran\\n' > node_modules/fallback-ran\nexit 0\n");
  if (!windows) fs.chmodSync(tsc, 0o755);
  const result = qed(configDir, "verify");
  assert.equal(result.status, 0, result.stderr + result.stdout);
  assert.equal(fs.readFileSync(path.join(configDir, "node_modules", "fallback-ran"), "utf8").trim(), "typecheck-fallback-ran");
});

test("receipt tracks staged, unstaged and untracked Git changes", (t) => {
  const dir = fixture(t);
  const git = (...args) => {
    const result = spawnSync("git", args, { cwd: dir, encoding: "utf8" });
    assert.equal(result.status, 0, result.stderr);
  };
  git("init", "-q");
  git("add", "package.json", "sample.js");
  git("-c", "user.name=Test", "-c", "user.email=test@example.invalid", "commit", "-qm", "fixture");
  assert.equal(qed(dir, "verify").status, 0);
  assert.equal(qed(dir, "receipt").status, 0);
  fs.appendFileSync(path.join(dir, "sample.js"), "// changed\n");
  assert.equal(qed(dir, "receipt").status, 1);
  git("add", "sample.js");
  assert.equal(qed(dir, "verify").status, 0);
  assert.equal(qed(dir, "receipt").status, 0);
  fs.writeFileSync(path.join(dir, "new.js"), "module.exports = 1;\n");
  assert.equal(qed(dir, "receipt").status, 1);
});

test("verify parses documented flags and receipt supports flags", () => {
  const parsed = parseCliArgs(["node", "qed", "verify", "--strict", "--changed", "--staged", "--base", "main", "--e2e", "--json", "--compact"]);
  assert.equal(parsed.command, "verify");
  assert.equal(parsed.strict, true);
  assert.equal(parsed.args.includes("--changed"), true);
  assert.equal(parsed.args.includes("--staged"), true);
  assert.equal(parsed.args.includes("--base"), true);
  assert.equal(parsed.e2e, true);
  assert.equal(parsed.jsonMode, true);
  assert.equal(parsed.compactMode, true);
});
