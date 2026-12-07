"use strict";

const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawnSync } = require("node:child_process");

const REPO_ROOT = path.resolve(__dirname, "..");
const ENGINE_PATH = path.join(REPO_ROOT, "bin", "qed-engine.js");
const { QedLinter } = require(ENGINE_PATH);
const { detectProjectStack } = require("../src/init/analyzer");

function withTempProject(files, fn) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "qed-polyglot-rules-"));
  try {
    for (const [relPath, content] of Object.entries(files)) {
      const fullPath = path.join(dir, relPath);
      fs.mkdirSync(path.dirname(fullPath), { recursive: true });
      fs.writeFileSync(fullPath, content, "utf8");
    }
    return fn(dir);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

function runCli(args) {
  return spawnSync(process.execPath, [ENGINE_PATH, ...args], { encoding: "utf8" });
}

function config(customRules, tier) {
  return JSON.stringify({ ...(tier ? { tier } : {}), customRules });
}

describe("polyglot rules, tiers, custom rules, and integration", () => {
  it("detects a mixed-language repository", () => {
    withTempProject({
      "package.json": JSON.stringify({ name: "mixed" }),
      "go.mod": "module example.com/mixed\n",
      "pyproject.toml": "[project]\nname = 'mixed'\n",
      "app.ts": "export const value = 1;\n",
      "worker.py": "value = 1\n",
      "main.go": "package main\nfunc main() {}\n",
    }, (dir) => {
      const languages = detectProjectStack(dir).languages.map((name) => name.toLowerCase());
      assert.ok(languages.length >= 3, `expected multiple detected languages; got ${languages}`);
      for (const language of ["javascript", "python", "go"]) {
        assert.ok(languages.some((name) => name.includes(language)), `${language} missing from ${languages}`);
      }
    });
  });

  it("applies the configured tier-specific QED016 ceiling", () => {
    for (const [tier, count, expected] of [
      ["tier1-utility", 601, true], ["tier2-service", 601, false],
      ["tier2-service", 1001, true], ["tier3-platform", 1001, false], ["tier3-platform", 1501, true],
    ]) {
      withTempProject({ ".qedrc.json": JSON.stringify({ tier }), "src/large.py": Array.from({ length: count }, (_, i) => `value_${i} = ${i}`).join("\n") }, (dir) => {
        const linter = new QedLinter(dir);
        assert.equal(linter.config.tier, tier);
        const findings = linter.run().filter((item) => item.ruleId.startsWith("QED016"));
        assert.equal(findings.length > 0, expected, `${tier} with ${count} lines`);
      });
    }
  });

  it("runs QED005, QED014, and QED015 on Python, and QED015 only in Rust production code", () => {
    withTempProject({
      "src/net.py": "import requests\nrequests.get(url)\ntry:\n    work()\nexcept:\n    pass\n",
      "src/lib.rs": "pub fn load() { let value = result.unwrap(); }\n#[cfg(test)]\nmod tests { fn test_ok() { result.unwrap(); } }\n",
      "tests/test_only.rs": "fn sample() { result.unwrap(); }\n",
    }, (dir) => {
      const findings = new QedLinter(dir).run();
      assert.ok(findings.some((item) => item.ruleId.startsWith("QED005") && item.file === "src/net.py"));
      assert.ok(findings.some((item) => item.ruleId.startsWith("QED014") && item.file === "src/net.py"));
      assert.equal(findings.filter((item) => item.ruleId.startsWith("QED015")).length, 1);
      assert.equal(findings.filter((item) => item.ruleId.startsWith("QED015"))[0].file, "src/lib.rs");
    });
  });

  it("supports custom regex flags, severity, extension filters, raw matching, and suppression", () => {
    const rules = [
      { id: "ORG001", pattern: "secret", message: "case-insensitive secret", flags: "i", severity: "error", extensions: ["py"], matchRaw: true },
      { id: "ORG002", pattern: "dangerCall", message: "dangerous call", extensions: ["ts"] },
    ];
    withTempProject({
      ".qedrc.json": config(rules),
      "src/worker.py": "# SECRET comment\n# qed-ignore-next-line ORG001\nsecret = True\n",
      "src/app.ts": "// dangerCall()\nconst value = dangerCall();\n",
      "src/other.js": "dangerCall();\n",
    }, (dir) => {
      const findings = new QedLinter(dir).run().filter((item) => item.ruleId.startsWith("ORG"));
      const actual = findings.map(({ ruleId, file, line, severity }) => ({ ruleId, file, line, severity })).sort((a, b) => a.ruleId.localeCompare(b.ruleId));
      assert.deepEqual(actual, [
        { ruleId: "ORG001", file: "src/worker.py", line: 1, severity: "error" },
        { ruleId: "ORG002", file: "src/app.ts", line: 2, severity: "warn" },
      ]);
    });
  });

  it("custom rules participate in baseline filtering and preserve new violations", () => {
    withTempProject({
      ".qedrc.json": config([{ id: "ORG003", pattern: "CUSTOM_BAD", message: "custom finding", severity: "error" }]),
      "src/app.py": "CUSTOM_BAD = True\n",
    }, (dir) => {
      const update = runCli(["check", dir, "--update-baseline"]);
      assert.equal(update.status, 0, update.stderr);
      assert.ok(fs.existsSync(path.join(dir, ".qed", "baseline.json")));
      const filtered = JSON.parse(runCli(["check", dir, "--json"]).stdout);
      assert.equal(filtered.total, 0);
      assert.ok(filtered.suppressedByBaseline > 0);
      fs.appendFileSync(path.join(dir, "src/app.py"), "CUSTOM_BAD = False\n");
      const fresh = runCli(["check", dir, "--json"]);
      assert.equal(fresh.status, 1);
      assert.ok(JSON.parse(fresh.stdout).violations.some((item) => item.ruleId === "ORG003"));
    });
  });

  it("rejects invalid custom regex patterns without crashing CLI JSON output", () => {
    withTempProject({
      ".qedrc.json": config([{ id: "ORG004", pattern: "[", message: "invalid regex", description: "Invalid pattern regression" }]),
      "src/app.js": "const value = 1;\n",
    }, (dir) => {
      const result = runCli(["check", dir, "--json"]);
      assert.notEqual(result.status, 0);
      assert.match(result.stderr, /invalid|regex|custom/i);
      assert.equal(result.stdout, "");
    });
  });

  it("reports custom-rule violations in CLI JSON and honors strict mode", () => {
    withTempProject({
      ".qedrc.json": config([{ id: "ORG005", pattern: "CUSTOM_BAD", message: "organization finding", description: "Detect organization marker", severity: "warn" }]),
      "src/app.py": "CUSTOM_BAD = True\n",
    }, (dir) => {
      const normal = runCli(["check", dir, "--json", "--no-baseline"]);
      assert.equal(normal.status, 0);
      const report = JSON.parse(normal.stdout);
      assert.ok(report.violations.some((item) => item.ruleId === "ORG005" && item.message === "organization finding"));
      const strict = runCli(["check", dir, "--json", "--strict", "--no-baseline"]);
      assert.equal(strict.status, 1);
      assert.ok(JSON.parse(strict.stdout).violations.some((item) => item.ruleId === "ORG005"));
    });
  });
});
