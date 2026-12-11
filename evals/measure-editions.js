#!/usr/bin/env node
"use strict";

// Fixed samples measure CLI behavior, not LLM performance under either edition.
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { ADAPTER_CATALOG } = require("../src/init/catalog");
const { collectTokenEntries } = require("../src/commands/tokens");

const root = path.resolve(__dirname, "..");
const engine = path.join(root, "bin", "qed-engine.js");
const scenarios = JSON.parse(fs.readFileSync(path.join(__dirname, "scenarios.json"), "utf8"));
const temp = fs.mkdtempSync(path.join(os.tmpdir(), "qed-editions-"));

function outputSize(text) {
  return { bytes: Buffer.byteLength(text, "utf8"), chars: text.length, estimatedTokens: Math.ceil(text.length / 4) };
}

function runCommand(dir, command, flags, measureOutput = false) {
  const result = spawnSync(process.execPath, [engine, command, dir, ...flags], {
    cwd: dir, encoding: "utf8", maxBuffer: 8 * 1024 * 1024,
  });
  if (result.error || result.status === null) {
    throw new Error(`${command} could not run: ${result.error ? result.error.message : result.signal}`);
  }
  const step = { exitCode: result.status, passed: result.status === 0 };
  if (measureOutput) step.output = { stdout: outputSize(result.stdout), stderr: outputSize(result.stderr) };
  return step;
}

try {
  const editions = {};
  for (const edition of ["lite", "full"]) {
    const editionDir = path.join(temp, edition);
    const instructionsDir = path.join(editionDir, "instructions");
    for (const file of ADAPTER_CATALOG.cline.local[edition]) {
      const target = path.join(instructionsDir, file.dest);
      fs.mkdirSync(path.dirname(target), { recursive: true });
      fs.copyFileSync(path.join(root, file.src), target);
    }
    const tokens = collectTokenEntries(instructionsDir);
    const results = [];
    for (const [index, scenario] of scenarios.entries()) {
      const result = { id: scenario.id };
      for (const [label, sample] of [["vanilla", scenario.vanillaSample], ["qed", scenario.qedSample]]) {
        const dir = path.join(editionDir, String(index), label);
        fs.mkdirSync(dir, { recursive: true });
        const ext = scenario.domain.startsWith("database") ? ".sql" : ".tsx";
        fs.writeFileSync(path.join(dir, `service${ext}`), sample);
        // A minimal infrastructure smoke test, not a semantic test of the sample.
        fs.writeFileSync(path.join(dir, "package.json"), JSON.stringify({
          name: "measurement-fixture", scripts: { test: `node -e "require('node:fs').accessSync('service${ext}')"` },
        }));
        result[label] = {
          check: runCommand(dir, "check", ["--strict", "--compact"], true),
          verify: runCommand(dir, "verify", ["--strict"]),
          receipt: runCommand(dir, "receipt", ["--quiet"]),
          handoff: runCommand(dir, "handoff", ["--compact"], true),
        };
      }
      results.push(result);
    }
    editions[edition] = { chars: tokens.totalChars, tokens: tokens.totalTokens, files: tokens.results, results };
  }
  process.stdout.write(JSON.stringify({
    harness: "cline",
    tokenMethod: "ceil(UTF-16 code units / 4); estimate only",
    methodology: "Fixed samples; instructions measured separately, not supplied to a model or the gate. Fixture test only checks sample file exists. Verify short-circuits on failed check.",
    noQed: { gate: null, reason: "No mechanical gate invoked; pass is not measured." },
    editions,
  }, null, 2) + "\n");
} finally {
  fs.rmSync(temp, { recursive: true, force: true });
}
