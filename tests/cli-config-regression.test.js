"use strict";

const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { loadConfig, normalizeConfig } = require("../src/config");
const { parseCliArgs } = require("../src/cli");

const engine = path.resolve(__dirname, "../bin/qed-engine.js");
const parse = (...args) => parseCliArgs([process.execPath, engine, ...args]);

test("default command parses options and rejects missing or unsupported flags", () => {
  assert.equal(parse("--strict").command, "check");
  assert.equal(parse("--target", "project").targetDir, "project");
  assert.equal(parse("check", "--config", "--strict").command, "__error__");
  assert.equal(parse("check", "--receipt", "x").command, "__error__");
  assert.equal(parse("verify", "--config", "x").command, "__error__");
  for (const flag of ["--changed", "--staged", "--base"]) assert.equal(parse("test", flag, "main").command, "__error__");
  assert.equal(parse("./dir").command, "check");
  assert.equal(parse("./dir").targetDir, "./dir");
  assert.equal(parse("check", "--target=somewhere").targetDir, "somewhere");
  assert.equal(parse("check", "--config=").command, "__error__");
  assert.equal(parse("check", "--strict=true").command, "__error__");
  assert.deepEqual(parse("exec", "--", "--version").args, ["exec", "--version"]);
  assert.deepEqual(parse("exec", "node", "--help").args, ["exec", "node", "--help"]);
});

test("equals options reach real commands and exec forwards arguments", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "qed-cli-equals-"));
  try {
    const config = path.join(dir, "rules.json");
    fs.writeFileSync(config, JSON.stringify({ customRules: [{ id: "CUSTOM", pattern: "forbidden", message: "blocked", severity: "error" }] }));
    fs.writeFileSync(path.join(dir, "source.js"), "const forbidden = 1;\n");
    const result = spawnSync(process.execPath, [engine, "check", `--target=${dir}`, `--config=${config}`, "--json"], { encoding: "utf8" });
    assert.equal(result.status, 1);
    assert.match(result.stdout, /CUSTOM/);
    const forwarded = spawnSync(process.execPath, [engine, "exec", "--", "--version"], { encoding: "utf8" });
    assert.equal(forwarded.status, 1);
    assert.doesNotMatch(forwarded.stdout, /qed-standard v/);
    const node = spawnSync(process.execPath, [engine, "exec", "--", process.execPath, "--version"], { encoding: "utf8" });
    assert.equal(node.status, 0);
    assert.match(node.stdout, /PASS/);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test("malformed, missing and invalid configs fail closed", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "qed-config-"));
  try {
    assert.throws(() => loadConfig(dir, path.join(dir, "missing")), /file not found/);
    fs.writeFileSync(path.join(dir, ".qedrc.json"), "{");
    assert.throws(() => loadConfig(dir), /invalid JSON/);
    assert.throws(() => normalizeConfig({ rules: { QED002: "eror" } }, "test"), /rules/);
    assert.throws(() => normalizeConfig({ ignorePatterns: "src" }, "test"), /ignorePatterns/);
    assert.throws(() => normalizeConfig({ stack: { customRules: [{}] } }, "test"), /stack.customRules\[0\]/);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test("stack custom rules run and unknown harness fails", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "qed-cli-"));
  try {
    fs.writeFileSync(path.join(dir, ".qedrc.json"), JSON.stringify({ stack: { customRules: [{ id: "CUSTOM", pattern: "forbidden", message: "not allowed", severity: "error" }] } }));
    fs.writeFileSync(path.join(dir, "source.js"), "const forbidden = 1;\n");
    const check = spawnSync(process.execPath, [engine, "check", dir, "--json"], { encoding: "utf8" });
    assert.equal(check.status, 1);
    assert.match(check.stdout, /CUSTOM/);
    const init = spawnSync(process.execPath, [engine, "init", dir, "--harness", "nonexistent"], { encoding: "utf8" });
    assert.equal(init.status, 1);
    assert.equal(fs.existsSync(path.join(dir, ".qed")), false);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});
