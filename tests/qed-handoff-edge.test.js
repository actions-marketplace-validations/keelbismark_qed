"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawnSync } = require("node:child_process");

const engine = path.resolve(__dirname, "../bin/qed-engine.js");
test("hostile Atlas strings and invalid receipts remain bounded JSON", (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "qed-handoff-edge-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  fs.mkdirSync(path.join(dir, ".qed"));
  fs.writeFileSync(path.join(dir, ".qed", "receipt.json"), "not json");
  fs.writeFileSync(path.join(dir, ".qed", "atlas.json"), JSON.stringify({ files: Array.from({ length: 60 }, () => ({ file: "\u0001".repeat(800), symbols: ["\\".repeat(2000)] })) }));
  const result = spawnSync(process.execPath, [engine, "handoff", dir, "--json"], { encoding: "utf8" });
  assert.equal(result.status, 0, result.stderr);
  assert.ok(Math.ceil(result.stdout.length / 4) <= 1000);
  assert.equal(JSON.parse(result.stdout).receipt.status, "stale");
});
