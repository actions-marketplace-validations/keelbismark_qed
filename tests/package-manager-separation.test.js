"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { detectProjectStack } = require("../src/init/analyzer");
const { resolveProjectTestCommands } = require("../src/commands/test");

function project(t, files) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "qed-managers-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  for (const [name, contents] of Object.entries(files)) fs.writeFileSync(path.join(dir, name), contents);
  return dir;
}

const pkg = JSON.stringify({ scripts: { test: "node --test", typecheck: "tsc --noEmit" } });

test("mixed projects keep JavaScript and Python package managers independent", (t) => {
  for (const [lock, python] of [["requirements.txt", "pip"], ["poetry.lock", "poetry"], ["Pipfile.lock", "pipenv"], ["uv.lock", "uv"]]) {
    const dir = project(t, { "package.json": pkg, "pnpm-lock.yaml": "", "pyproject.toml": "", [lock]: "" });
    const stack = detectProjectStack(dir);
    assert.equal(stack.jsPackageManager, "pnpm");
    assert.equal(stack.pythonPackageManager, python);
    assert.equal(stack.packageManager, "pnpm");
    assert.equal(resolveProjectTestCommands(dir).commands[0].cmd, "pnpm");
  }
});

test("JavaScript lockfiles select their own manager alongside Python", (t) => {
  for (const [lock, manager] of [["package-lock.json", "npm"], ["yarn.lock", "yarn"], ["bun.lock", "bun"], ["bun.lockb", "bun"]]) {
    const dir = project(t, { "package.json": pkg, [lock]: "", "requirements.txt": "" });
    assert.equal(detectProjectStack(dir).jsPackageManager, manager);
    assert.equal(resolveProjectTestCommands(dir).commands[0].cmd, manager);
  }
});

test("JavaScript without a lock defaults to npm even alongside Python", (t) => {
  const dir = project(t, { "package.json": pkg, "requirements.txt": "" });
  const stack = detectProjectStack(dir);
  assert.equal(stack.jsPackageManager, null);
  assert.equal(stack.pythonPackageManager, "pip");
  assert.equal(stack.packageManager, "npm");
  assert.equal(resolveProjectTestCommands(dir).commands[0].cmd, "npm");
});

test("Python-only projects retain their legacy package manager", (t) => {
  const dir = project(t, { "requirements.txt": "" });
  const stack = detectProjectStack(dir);
  assert.equal(stack.jsPackageManager, null);
  assert.equal(stack.pythonPackageManager, "pip");
  assert.equal(stack.packageManager, "pip");
});

test("verify uses the JavaScript manager for typecheck in a mixed project", { skip: process.platform === "win32" }, (t) => {
  const dir = project(t, { "package.json": pkg, "pnpm-lock.yaml": "", "requirements.txt": "" });
  const bin = path.join(dir, "bin");
  fs.mkdirSync(bin);
  fs.writeFileSync(path.join(bin, "pnpm"), "#!/bin/sh\nexit 13\n", { mode: 0o755 });
  const result = spawnSync(process.execPath, [path.resolve(__dirname, "../bin/qed-engine.js"), "verify", dir, "--json"], {
    encoding: "utf8", env: { ...process.env, PATH: `${bin}${path.delimiter}${process.env.PATH || ""}` },
  });
  assert.equal(result.status, 1, result.stderr);
  const receipt = JSON.parse(fs.readFileSync(path.join(dir, ".qed", "receipt.json"), "utf8"));
  const step = receipt.commands.find((command) => command.name === "typecheck");
  assert.equal(step.command, "pnpm run typecheck");
  assert.equal(step.status, 13);
});
