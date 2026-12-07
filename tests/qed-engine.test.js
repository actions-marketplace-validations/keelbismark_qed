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
const { maskCodeStringsAndComments, FileSuppressionMap } = require("../src/lexer");
const { DEFAULT_EXCLUDES, CODE_EXTENSIONS, matchesGlob } = require("../src/config");
const { ADAPTER_CATALOG, getInstalledAdapters, resolveHarnessName } = require("../src/init/catalog");
const { detectProjectStack, discoverExistingHelpers, analyzeComplexityAndDebt } = require("../src/init/analyzer");
const { installMatchingAdapters } = require("../src/init/brief");
const { resolveProjectTestCommands, isQedSelfRepo, findBashInterpreter, classifySuiteAvailability } = require("../src/commands/test");
const { collectTokenEntries } = require("../src/commands/tokens");
const { contentSha256 } = require("../src/init/hash");

const SCOPES = ["local", "global"];
const EDITIONS = ["full", "lite"];
function catalogLists(entry) {
  return SCOPES.flatMap((scope) => EDITIONS.map((edition) => ({ scope, edition, files: entry[scope][edition] })));
}

function withTempProject(files, fn) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "qed-unit-"));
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

function runCli(args, cwd = REPO_ROOT) {
  return spawnSync(process.execPath, [ENGINE_PATH, ...args], {
    cwd,
    encoding: "utf8",
  });
}

describe("Stage 0 Linter Rules & Lexer Guarantees", () => {
  it("QED013 compares normalized exported helper names against persisted atlas only", () => {
    withTempProject({
      ".qed/atlas.json": JSON.stringify({ version: 1, files: [{ file: "src/first.js", symbols: ["parseAccount", "CacheManager"] }] }),
      "src/first.js": "export function parseAccount() {}\nexport class CacheManager {}",
      "src/second.js": "export function parse_account() {}\nexport class CacheManager {}\nexport function get() {}",
    }, (dir) => {
      const violations = new QedLinter(dir).run().filter((v) => v.ruleId.startsWith("QED013"));
      assert.equal(violations.length, 2);
      assert.ok(violations.every((v) => v.file === "src/second.js" && v.message.includes("src/first.js")));
    });
    withTempProject({ "src/first.js": "export function parseAccount() {}", "src/second.js": "export function parseAccount() {}" }, (dir) => {
      assert.equal(new QedLinter(dir).run().filter((v) => v.ruleId.startsWith("QED013")).length, 0);
    });
  });

  it("QED002: catches console.log even when logger. appears on the same line", () => {
    withTempProject(
      {
        "src/app.ts": [
          "const logger = { info: (_m: string) => {} };",
          "console.log(logger.info('bypass'));",
          "console.log('debug'); // logger.info",
          "logger.info('clean');",
        ].join("\n"),
      },
      (dir) => {
        const violations = new QedLinter(dir).run();
        const qed002 = violations.filter((v) => v.ruleId.startsWith("QED002"));
        assert.equal(qed002.length, 2);
      }
    );
  });

  it("QED002: catches fmt.Println in Go and dbg!() in Rust, allows logger.print in Python", () => {
    withTempProject(
      {
        "main.go": 'package main\nimport "fmt"\nfunc main() {\n  fmt.Println("debug")\n}\n',
        "src/lib.rs": 'pub fn calc(x: i32) -> i32 {\n  dbg!(x);\n  x + 1\n}\n',
        "app.py": 'print("raw") # logger.info\nlogger.print("ok")\n',
      },
      (dir) => {
        const violations = new QedLinter(dir).run();
        const qed002 = violations.filter((v) => v.ruleId.startsWith("QED002"));
        assert.equal(qed002.length, 3);
        assert.ok(qed002.some((v) => v.file.endsWith("main.go")));
        assert.ok(qed002.some((v) => v.file.endsWith("lib.rs")));
        assert.ok(qed002.some((v) => v.file.endsWith("app.py") && v.line === 1));
      }
    );
  });

  it("QED005: flags fetch() with 2nd argument object literal missing signal", () => {
    withTempProject(
      {
        "src/api.ts": [
          "export async function bad1() { return fetch('https://api.com'); }",
          "export async function bad2(url: string) { return fetch(url); }",
          "export async function bad3(url: string) { return fetch(url, { method: 'POST', body: '{}' }); }",
          "export async function bad4(url: string) { return window.fetch(url, {}); }",
          "export async function good1(url: string) { return fetch(url, { signal: AbortSignal.timeout(5000) }); }",
          "export async function good2(url: string, opts: RequestInit) { return fetch(url, opts); }",
          "export async function good3(url: string, opts: RequestInit) { return fetch(url, { ...opts, method: 'POST' }); }",
          "export async function good4(url: string, signal: AbortSignal) { return fetch(url, { signal }); }",
          "export function fetch(customUrl: string) { return customUrl; }",
        ].join("\n"),
      },
      (dir) => {
        const violations = new QedLinter(dir).run();
        const qed005 = violations.filter((v) => v.ruleId.startsWith("QED005"));
        assert.deepEqual(
          qed005.map((v) => v.line),
          [1, 2, 3, 4]
        );
      }
    );
  });

  it("QED007: detects hardcoded secrets and custom secretPatterns with redaction", () => {
    const fakeSecret = "sk-proj-" + "a1b2c3d4e5f6g7h8i9j0k1l2m3n4";
    withTempProject(
      {
        ".qedrc.json": JSON.stringify({ secretPatterns: ["CUSTOM_TOKEN_[A-Z0-9]{10}"] }),
        "src/secrets.ts": `export const a = "${fakeSecret}";\nexport const b = "CUSTOM_TOKEN_1234567890";\n`,
      },
      (dir) => {
        const violations = new QedLinter(dir).run();
        const qed007 = violations.filter((v) => v.ruleId.startsWith("QED007"));
        assert.equal(qed007.length, 2);
        assert.ok(qed007[0].snippet.includes("[REDACTED_SECRET]"));
        assert.ok(!qed007[0].snippet.includes(fakeSecret));
      }
    );
  });

  it("QED008: validates .env.example sync for JS/Python/Go and ignores comments", () => {
    withTempProject(
      {
        ".env.example": "KNOWN_VAR=ok\n",
        "src/env.ts": "// process.env.COMMENTED_ONLY\nexport const a = process.env.KNOWN_VAR;\nexport const b = process.env.MISSING_JS;\n",
        "worker.py": 'import os\nval = os.environ["MISSING_PY"]\n',
        "main.go": 'package main\nimport "os"\nfunc f() { _ = os.Getenv("MISSING_GO") }\n',
      },
      (dir) => {
        const violations = new QedLinter(dir).run();
        const qed008 = violations.filter((v) => v.ruleId.startsWith("QED008"));
        const msgs = qed008.map((v) => v.message).join("\n");
        assert.equal(qed008.length, 3);
        assert.ok(msgs.includes("MISSING_JS"));
        assert.ok(msgs.includes("MISSING_PY"));
        assert.ok(msgs.includes("MISSING_GO"));
        assert.ok(!msgs.includes("COMMENTED_ONLY"));
      }
    );
  });

  it("QED009-011: scans .html, .vue, and .svelte natively and handles HTML apostrophes", () => {
    assert.ok(CODE_EXTENSIONS.has(".html"));
    assert.ok(CODE_EXTENSIONS.has(".vue"));
    assert.ok(CODE_EXTENSIONS.has(".svelte"));

    withTempProject(
      {
        "index.html": '<html><body><p>Don\'t panic</p><!-- <input onpaste="return false"> --><input onpaste="return false"></body></html>',
        "src/Nav.vue": '<template><div onClick="router.push(\'/home\')">Go</div></template>',
        "src/Btn.svelte": "<button>🔥 Launch</button>",
      },
      (dir) => {
        const violations = new QedLinter(dir).run();
        assert.equal(violations.filter((v) => v.ruleId.startsWith("QED010")).length, 1);
        assert.equal(violations.filter((v) => v.ruleId.startsWith("QED009")).length, 1);
        assert.equal(violations.filter((v) => v.ruleId.startsWith("QED011")).length, 1);
      }
    );
  });

  it("QED011: reports single-line <button> emoji violation exactly once (no duplicate)", () => {
    withTempProject(
      {
        "src/Button.tsx": 'export function Btn() { return <button type="button">🚀 Launch</button>; }\n',
      },
      (dir) => {
        const violations = new QedLinter(dir).run();
        const qed011 = violations.filter((v) => v.ruleId.startsWith("QED011"));
        assert.equal(qed011.length, 1);
      }
    );
  });

  it("Lexer & FileSuppressionMap: JSDoc mention of qed-disable-file does not disable file, JSX comments masked", () => {
    const maskedJsx = maskCodeStringsAndComments("{/* <div onClick={() => navigate('/x')}> */}", ".tsx");
    assert.equal(maskedJsx.trim(), "");

    withTempProject(
      {
        "src/doc.ts": [
          "/**",
          " * Example: // qed-disable-file",
          " */",
          "export const broken = 1 as any;",
        ].join("\n"),
        "src/disabled.ts": "// qed-disable-file\nexport const ok = 1 as any;\n",
      },
      (dir) => {
        const violations = new QedLinter(dir).run();
        assert.equal(violations.length, 1);
        assert.ok(violations[0].file.endsWith("doc.ts"));
      }
    );

    const sup = new FileSuppressionMap("// qed-ignore-next-line QED004\nconst x = 1 as any;");
    assert.equal(sup.isIgnored("QED004", 2), true);
    assert.equal(sup.isIgnored("QED002", 2), false);
  });

  it("Boundary cases: empty repo and hostile Unicode 👨‍👩‍👧‍👦 do not crash", () => {
    withTempProject({}, (emptyDir) => {
      assert.deepEqual(new QedLinter(emptyDir).run(), []);
    });

    withTempProject(
      {
        "src/unicode.ts": 'export const family = "👨‍👩‍👧‍👦 مرحبا";\n',
      },
      (dir) => {
        assert.deepEqual(new QedLinter(dir).run(), []);
      }
    );
  });

  it("Self-dogfooding: bin/ and src/ are NOT in DEFAULT_EXCLUDES", () => {
    assert.equal(DEFAULT_EXCLUDES.has("bin"), false);
    assert.equal(DEFAULT_EXCLUDES.has("src"), false);
    assert.equal(matchesGlob("src/legacy/old.ts", "src/legacy/**"), true);

    withTempProject(
      {
        "bin/cli.js": "console.log('leftover');\n",
        "src/core.ts": "const x = 1 as any;\n",
      },
      (dir) => {
        const violations = new QedLinter(dir).run();
        assert.equal(violations.length, 2);
      }
    );
  });
});

describe("External Repo Hooks, Test Runner & Onboarding", () => {
  it("installGitHooks: uses resolution chain and fails closed instead of silent exit 0", () => {
    withTempProject({}, (dir) => {
      const gitInit = spawnSync("git", ["init", "-q"], { cwd: dir, encoding: "utf8" });
      assert.equal(gitInit.status, 0, gitInit.stderr);
      const res = runCli(["hook", dir]);
      assert.equal(res.status, 0);
      const preCommit = fs.readFileSync(path.join(dir, ".git", "hooks", "pre-commit"), "utf8");
      const prePush = fs.readFileSync(path.join(dir, ".git", "hooks", "pre-push"), "utf8");
      const excludePath = path.join(dir, ".git", "info", "exclude");
      const excludeBefore = fs.readFileSync(excludePath, "utf8");
      assert.match(excludeBefore, /(?:^|\n)\.qed\/receipt\.json\n/);
      fs.writeFileSync(excludePath, `${excludeBefore}custom-local-pattern\\n`, "utf8");
      assert.equal(runCli(["hook", dir]).status, 0);
      const excludeAfter = fs.readFileSync(excludePath, "utf8");
      assert.equal(excludeAfter, `${excludeBefore}custom-local-pattern\\n`);
      assert.match(preCommit, /command -v qed/);
      assert.match(preCommit, /node_modules\/\.bin\/qed/);
      assert.match(preCommit, /npx --no-install qed-standard --version/);
      assert.doesNotMatch(preCommit, /Skipping gate[\s\S]*exit 0/);
      assert.match(prePush, /command -v qed/);
      assert.match(prePush, /npx --no-install qed-standard --version/);
      assert.match(prePush, /ERROR: Q\.E\.D\. runner not found/);
    });
  });

  it("resolveProjectTestCommands & qed test: detects and runs external runners", () => {
    assert.equal(isQedSelfRepo(REPO_ROOT), true);

    withTempProject(
      {
        "package.json": JSON.stringify({
          name: "external-fail",
          scripts: { test: 'node -e "process.exit(1)"' },
        }),
      },
      (dir) => {
        const res = runCli(["test", dir]);
        assert.notEqual(res.status, 0);
      }
    );

    withTempProject(
      {
        "package.json": JSON.stringify({
          name: "external-pass",
          scripts: { test: 'node -e "process.exit(0)"' },
        }),
      },
      (dir) => {
        const res = runCli(["test", dir]);
        assert.equal(res.status, 0);
      }
    );

    withTempProject(
      {
        "go.mod": "module example.com/app\n",
        "Cargo.toml": '[package]\nname = "app"\nversion = "0.1.0"\n',
        "pyproject.toml": '[project]\nname = "app"\n',
        "tests/test_app.py": "def test_ok(): assert True\n",
      },
      (dir) => {
        const { commands } = resolveProjectTestCommands(dir);
        const labels = commands.map((c) => c.label);
        assert.ok(labels.includes("go test ./..."));
        assert.ok(labels.includes("cargo test"));
        assert.ok(labels.includes("pytest"));
      }
    );
  });

  it("resolveProjectTestCommands: prioritizes .qedrc.json testCommand, deduplicates scripts.test, defers E2E unless sole or --e2e", () => {
    // 1. Explicit testCommand in .qedrc.json overrides scripts.test and stack
    withTempProject(
      {
        ".qedrc.json": JSON.stringify({ testCommand: 'node -e "process.exit(0)"' }),
        "package.json": JSON.stringify({
          name: "override-app",
          scripts: { test: 'node -e "process.exit(1)"' },
          devDependencies: { vitest: "^1.0.0", "@playwright/test": "^1.0.0" },
        }),
      },
      (dir) => {
        const { commands } = resolveProjectTestCommands(dir);
        assert.equal(commands.length, 1);
        assert.equal(commands[0].label, 'node -e "process.exit(0)"');
        const res = runCli(["test", dir]);
        assert.equal(res.status, 0);
      }
    );

    // 2. scripts.test already invokes vitest + @playwright/test present: only npm test on pre-push, E2E only with --e2e
    withTempProject(
      {
        "package.json": JSON.stringify({
          name: "app-with-e2e",
          scripts: { test: "vitest run" },
          devDependencies: { vitest: "^1.0.0", "@playwright/test": "^1.0.0" },
        }),
      },
      (dir) => {
        const defaultRun = resolveProjectTestCommands(dir);
        assert.deepEqual(
          defaultRun.commands.map((c) => c.label),
          ["npm test"]
        );

        const e2eRun = resolveProjectTestCommands(dir, { e2e: true });
        assert.deepEqual(
          e2eRun.commands.map((c) => c.label),
          ["npm test", "playwright test"]
        );
      }
    );

    // 3. npm default placeholder + vitest + jest + playwright + cypress: picks one unit runner, skips E2E by default
    withTempProject(
      {
        "package.json": JSON.stringify({
          name: "placeholder-app",
          scripts: { test: 'echo "Error: no test specified" && exit 1' },
          devDependencies: {
            vitest: "^1.0.0",
            jest: "^29.0.0",
            "@playwright/test": "^1.0.0",
            cypress: "^13.0.0",
          },
        }),
      },
      (dir) => {
        const defaultRun = resolveProjectTestCommands(dir);
        assert.deepEqual(
          defaultRun.commands.map((c) => c.label),
          ["vitest run"]
        );

        const e2eRun = resolveProjectTestCommands(dir, { e2e: true });
        assert.deepEqual(
          e2eRun.commands.map((c) => c.label),
          ["vitest run", "playwright test"]
        );
      }
    );

    // 4. Playwright is the ONLY test runner in the project: runs even without --e2e
    withTempProject(
      {
        "package.json": JSON.stringify({
          name: "e2e-only-app",
          devDependencies: { "@playwright/test": "^1.0.0", cypress: "^13.0.0" },
        }),
      },
      (dir) => {
        const { commands } = resolveProjectTestCommands(dir);
        assert.deepEqual(
          commands.map((c) => c.label),
          ["playwright test"]
        );
      }
    );

    // 5. Polyglot (go.mod + @playwright/test): defers Playwright unless --e2e is passed
    withTempProject(
      {
        "go.mod": "module example.com/poly\n",
        "package.json": JSON.stringify({
          name: "poly-app",
          devDependencies: { "@playwright/test": "^1.0.0" },
        }),
      },
      (dir) => {
        assert.deepEqual(
          resolveProjectTestCommands(dir).commands.map((c) => c.label),
          ["go test ./..."]
        );
        assert.deepEqual(
          resolveProjectTestCommands(dir, { e2e: true }).commands.map((c) => c.label),
          ["go test ./...", "playwright test"]
        );
      }
    );

    // 6. Array testCommand in explicit -c config via CLI + scripts.test already invoking playwright with --e2e
    withTempProject(
      {
        "custom.qedrc.json": JSON.stringify({ testCommand: ["node", "-e", "process.exit(0)"] }),
        "package.json": JSON.stringify({
          name: "pw-script-app",
          scripts: { test: "playwright test" },
          devDependencies: { "@playwright/test": "^1.0.0" },
        }),
      },
      (dir) => {
        const withCustomCfg = resolveProjectTestCommands(dir, {
          config: path.join(dir, "custom.qedrc.json"),
        });
        assert.deepEqual(
          withCustomCfg.commands.map((c) => c.label),
          ["node -e process.exit(0)"]
        );
        const cliRes = runCli(["test", dir, "-c", path.join(dir, "custom.qedrc.json")]);
        assert.equal(cliRes.status, 0);

        const pwWithFlag = resolveProjectTestCommands(dir, { e2e: true });
        assert.deepEqual(
          pwWithFlag.commands.map((c) => c.label),
          ["npm test"]
        );
      }
    );
  });
});
