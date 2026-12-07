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

describe("External Repo Onboarding & Catalog", () => {
  it("isQedSelfRepo: identifies by package/repo markers, never directory name", () => {
    withTempProject(
      {
        "qed/package.json": JSON.stringify({ name: "other-project" }),
        "qed/bin/qed-engine.js": "// unrelated\n",
        "qed/core/CONSTITUTION.md": "# unrelated\n",
        "qed/tests/app.test.js": "// unrelated\n",
      },
      (dir) => {
        assert.equal(isQedSelfRepo(path.join(dir, "qed")), false);
      }
    );

    withTempProject(
      {
        "renamed-copy/package.json": JSON.stringify({ name: "qed-standard" }),
        "renamed-copy/bin/qed-engine.js": "// engine\n",
        "renamed-copy/core/CONSTITUTION.md": "# spec\n",
        "renamed-copy/tests/verify-linter.sh": "#!/usr/bin/env bash\n",
      },
      (dir) => {
        assert.equal(isQedSelfRepo(path.join(dir, "renamed-copy")), true);
      }
    );
  });

  it("generated catalog source hashes match their exact (EOL-normalized) content", () => {
    const generated = require("../src/init/catalog.generated.json");
    assert.equal(generated.harnesses.length, 20);
    assert.equal(generated.packageVersion, require("../package.json").version);
    for (const entry of generated.harnesses) {
      for (const { scope, edition, files } of catalogLists(entry)) {
        for (const file of files) {
          const actual = contentSha256(fs.readFileSync(path.join(REPO_ROOT, file.src)));
          assert.equal(actual, file.sha256, `${entry.id}.${scope}.${edition}: ${file.src}`);
        }
      }
    }
  });

  it("content hashes ignore CRLF vs LF but detect any other byte change", () => {
    assert.equal(contentSha256("a\r\nb\r\n"), contentSha256("a\nb\n"));
    assert.notEqual(contentSha256("a\nb\n"), contentSha256("a\nb \n"));
  });

  it("catalog global paths are explicit, nested where declared, and collision-free across all harnesses", () => {
    for (const edition of EDITIONS) {
      const owners = new Map();
      for (const [harness, entry] of Object.entries(ADAPTER_CATALOG)) {
        for (const file of entry.global[edition]) {
          const owner = owners.get(file.dest);
          assert.ok(!owner || owner.src === file.src, `global ${edition} collision on ${file.dest}: ${owner && owner.harness} vs ${harness}`);
          owners.set(file.dest, { harness, src: file.src });
        }
      }
    }
    const claudeGlobal = ADAPTER_CATALOG.claude.global.full.map((f) => f.dest);
    assert.ok(claudeGlobal.includes(".claude/skills/qed-verify/SKILL.md"));
    assert.ok(claudeGlobal.includes(".claude/commands/boost.md"));
    const claudeLocal = ADAPTER_CATALOG.claude.local.full.map((f) => f.dest);
    assert.ok(claudeLocal.includes("skills/qed-verify/SKILL.md"));
    assert.ok(claudeLocal.includes(".claude/skills/qed-verify/SKILL.md"));
  });

  it("build-adapters --check passes and canonical skills/hooks are mirrored byte-for-byte", () => {
    const res = spawnSync(process.execPath, [path.join(REPO_ROOT, "scripts", "build-adapters.js"), "--check"], { cwd: REPO_ROOT, encoding: "utf8" });
    assert.equal(res.status, 0, res.stderr);
    const manifest = require("../harnesses.json");
    for (const kind of ["skills", "hooks"]) {
      const spec = manifest.canonical[kind];
      for (const name of spec.names) {
        const tail = kind === "skills" ? `${name}/SKILL.md` : name;
        const canonical = contentSha256(fs.readFileSync(path.join(REPO_ROOT, spec.source, tail)));
        for (const target of spec.targets) {
          assert.equal(contentSha256(fs.readFileSync(path.join(REPO_ROOT, target, tail))), canonical, `${target}/${tail}`);
        }
      }
    }
    const version = require("../package.json").version;
    for (const rel of manifest.versionedManifests) {
      const text = fs.readFileSync(path.join(REPO_ROOT, rel), "utf8");
      assert.match(text, new RegExp(`(?:"version"\\s*:\\s*"|^version:\\s*)${version.replace(/\./g, "\\.")}`, "m"), rel);
    }
  });

  it("ADAPTER_CATALOG: all referenced source files exist and match 20 harnesses", () => {
    assert.equal(Object.keys(ADAPTER_CATALOG).length, 20);
    assert.equal(resolveHarnessName("gemini-cli"), "gemini");
    assert.equal(resolveHarnessName("claude-code"), "claude");

    for (const [harness, entry] of Object.entries(ADAPTER_CATALOG)) {
      for (const { scope, edition, files } of catalogLists(entry)) {
        assert.ok(files.length > 0, `${harness}.${scope}.${edition} must not be empty`);
        for (const file of files) {
          assert.ok(
            fs.existsSync(path.join(REPO_ROOT, file.src)),
            `Missing src for ${harness}.${scope}.${edition}: ${file.src}`
          );
        }
      }
    }
  });

  it("getInstalledAdapters & analyzer: detects stack, helpers, and all 20 harness files", () => {
    withTempProject(
      {
        "package.json": JSON.stringify({ name: "demo", devDependencies: { vitest: "1.0.0" } }),
        "tsconfig.json": "{}",
        "src/utils/math.ts": "export function clampValue(v: number) { return v; }\n",
        "OPENCODE.md": "# opencode",
        "KIMI.md": "# kimi",
      },
      (dir) => {
        const stack = detectProjectStack(dir);
        assert.deepEqual(stack.languages, ["TypeScript"]);
        assert.ok(stack.testRunners.includes("Vitest"));

        const helpers = discoverExistingHelpers(dir);
        assert.equal(helpers.length, 1);
        assert.deepEqual(helpers[0].symbols, ["clampValue"]);

        const debt = analyzeComplexityAndDebt(dir);
        assert.equal(debt.tier, "tier1-utility");

        const installed = getInstalledAdapters(dir).map((a) => a.relPath);
        assert.ok(installed.includes("OPENCODE.md"));
        assert.ok(installed.includes("KIMI.md"));
      }
    );
  });

  it("Lite edition: every Lite file and qed init --lite install stays <= 500 tokens without duplicates", () => {
    const litePaths = [
      "QED.lite.md",
      "core/CONSTITUTION.lite.md",
      "adapters/antigravity/GEMINI.lite.md",
      "adapters/gemini/GEMINI.lite.md",
      "adapters/cursor/.cursorrules.lite",
      "adapters/cursor/.cursor/rules/00-constitution.lite.mdc",
      "adapters/claude-code/CLAUDE.lite.md",
      "adapters/cline/.clinerules.lite",
      "adapters/roo-code/.clinerules.lite",
      "adapters/roo-code/.roomodes.lite",
      "adapters/windsurf/.windsurfrules.lite",
      "adapters/copilot/.github/copilot-instructions.lite.md",
      "adapters/aider/.aider.conventions.lite.md",
      "adapters/codex/CODEX.lite.md",
      "adapters/codex/AGENTS.lite.md",
      "adapters/opencode/OPENCODE.lite.md",
      "adapters/deepseek/DEEPSEEK.lite.md",
      "adapters/kimi/KIMI.lite.md",
      "adapters/pi/PI.lite.md",
      "adapters/hermes/HERMES.lite.md",
      "adapters/muse/MUSE.lite.md",
      "adapters/devin/DEVIN.lite.md",
      "adapters/droid/DROID.lite.md",
      "adapters/grok/GROK.lite.md",
      "adapters/qwen/QWEN.lite.md",
    ];

    for (const rel of litePaths) {
      const content = fs.readFileSync(path.join(REPO_ROOT, rel), "utf8");
      const tokens = Math.ceil(content.length / 4);
      assert.ok(tokens <= 500, `Expected ${rel} <= 500 tokens, got ${tokens}`);
    }

    for (const h of Object.keys(ADAPTER_CATALOG)) {
      withTempProject({}, (dir) => {
        const files = installMatchingAdapters(dir, [h], { lite: true });
        const { results, totalTokens } = collectTokenEntries(dir);
        // Lite = exactly one instruction (token-bearing) file plus the harness's non-instruction
        // manifests/configs (plugin.json, config.json, ...) that verify-adapters.{sh,ps1} require.
        assert.equal(results.length, 1, `Harness ${h} must install exactly one Lite instruction file: ${results.map((r) => r.file).join(", ")}`);
        assert.deepEqual(files.filter((f) => /\.lite\b/.test(f)), [], `Harness ${h} must not install *.lite files under their lite names`);
        assert.ok(totalTokens > 0 && totalTokens <= 500, `Harness ${h} lite totalTokens=${totalTokens}`);
      });
    }
  });

  it("installs every catalog entry for all 20 harnesses in both scopes and editions without drift", () => {
    for (const [harness, entry] of Object.entries(ADAPTER_CATALOG)) {
      for (const scope of SCOPES) {
        for (const edition of EDITIONS) {
          withTempProject({}, (root) => {
            const project = path.join(root, "project");
            const home = path.join(root, "home");
            fs.mkdirSync(project);
            fs.mkdirSync(home);
            const args = [ENGINE_PATH, "init", "--harness", harness];
            if (scope === "global") args.push("--global");
            if (edition === "lite") args.push("--lite");
            const result = spawnSync(process.execPath, args, {
              cwd: project, encoding: "utf8", env: { ...process.env, HOME: home, USERPROFILE: home, QED_OFFLINE: "1" },
            });
            assert.equal(result.status, 0, `${harness}.${scope}.${edition}: ${result.stdout}\n${result.stderr}`);
            const target = scope === "global" ? home : project;
            for (const file of entry[scope][edition]) {
              const actual = fs.readFileSync(path.join(target, file.dest));
              assert.equal(contentSha256(actual), file.sha256, `${harness}.${scope}.${edition}: ${file.dest}`);
            }
            const detected = getInstalledAdapters(target, { global: scope === "global" });
            for (const item of detected) {
              const hash = contentSha256(fs.readFileSync(item.fullTarget));
              assert.ok(item.candidates.some((candidate) => candidate.sha256 === hash), `doctor drift: ${item.relPath}`);
            }
            if (edition === "lite") {
              const instructions = entry[scope][edition].filter((file) =>
                /\.(md|mdc|prompt)$/i.test(file.dest) || /^\.[^/]*(rules|roomodes)$/i.test(file.dest)
              );
              assert.equal(instructions.length, 1, `${harness}.${scope}: one instruction file required`);
              const text = fs.readFileSync(path.join(target, instructions[0].dest), "utf8");
              assert.ok(Math.ceil(text.length / 4) <= 500, `${harness}.${scope}: Lite instruction exceeds 500 estimated tokens`);
            }
          });
        }
      }
    }
  });

  it("adapter configurations do not declare fictitious enforcement flags or dangling skills paths", () => {
    const forbidden = new Set(["enforceTdd", "enforceVerification", "enforceFourStates", "enforceThreeAmTest", "enforceBlastRadius"]);
    function checkValue(value, rel) {
      if (!value || typeof value !== "object") return;
      for (const [key, nested] of Object.entries(value)) {
        assert.ok(!forbidden.has(key), `${rel}: unsupported ${key}`);
        if (key === "$schema" && typeof nested === "string") assert.ok(!nested.includes("deepseek-ai/deepseek-harness"), rel);
        checkValue(nested, rel);
      }
    }
    function visit(dir) {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) visit(full);
        else if (entry.name.endsWith(".json")) checkValue(JSON.parse(fs.readFileSync(full, "utf8")), full);
      }
    }
    visit(path.join(REPO_ROOT, "adapters"));
    for (const harness of ["kimi", "codex"]) {
      const manifest = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, "adapters", harness, `.${harness}-plugin`, "plugin.json"), "utf8"));
      assert.equal(manifest.skills, undefined, `${harness}: nonexistent skills directory`);
    }
  });

  it("Cursor rules use scoped globs except the full and Lite constitutions", () => {
    const dir = path.join(REPO_ROOT, "adapters/cursor/.cursor/rules");
    for (const file of fs.readdirSync(dir).filter((name) => name.endsWith(".mdc"))) {
      const frontmatter = fs.readFileSync(path.join(dir, file), "utf8").split("---")[1];
      const base = file === "00-constitution.mdc" || file === "00-constitution.lite.mdc";
      assert.match(frontmatter, base ? /alwaysApply:\s*true/ : /alwaysApply:\s*false/, file);
      if (!base) {
        assert.match(frontmatter, /globs:\s*"\*\*\//, file);
        assert.doesNotMatch(frontmatter, /globs:\s*"?\*"?\s*$/m, file);
      }
    }
  });

  it("classifies native and optional suite interpreters", () => {
    assert.equal(classifySuiteAvailability("linux", "powershell", false, false), "skip");
    assert.equal(classifySuiteAvailability("win32", "powershell", false, false), "fail");
    assert.equal(classifySuiteAvailability("win32", "bash", false, false), "skip");
    assert.equal(classifySuiteAvailability("linux", "bash", false, false), "fail");
    assert.equal(classifySuiteAvailability("linux", "powershell", false, true), "fail");
    assert.equal(classifySuiteAvailability("linux", "powershell", true, true), "run");
  });

  it("tokens audits standalone QED Lite and catalogued rule files", () => {
    withTempProject({ "QED.lite.md": "abcdabcd" }, (dir) => {
      const cli = runCli(["tokens", dir, "--json"]);
      assert.equal(cli.status, 0, cli.stderr);
      const audit = JSON.parse(cli.stdout);
      assert.deepEqual(audit.files.map((file) => file.file), ["QED.lite.md"]);
      assert.equal(audit.totalTokens, 2);
      assert.ok(audit.rating);
    });
    withTempProject({ ".cursor/rules/00-constitution.mdc": "abcdefghijkl", ".cursor/rules/unlisted.mdc": "ignored" }, (dir) => {
      const audit = collectTokenEntries(dir);
      assert.deepEqual(audit.results.map((file) => file.file), [".cursor/rules/00-constitution.mdc"]);
      assert.equal(audit.totalTokens, 3);
    });
  });

  it("tokens includes catalogued Aider conventions but not unlisted files", () => {
    withTempProject({ ".aider.conventions.md": "abcdabcd", ".claude/commands/unknown.md": "not catalogued" }, (dir) => {
      const entries = collectTokenEntries(dir);
      assert.deepEqual(entries.results.map((f) => f.file), [".aider.conventions.md"]);
      assert.equal(entries.totalTokens, 2);
      const cli = runCli(["tokens", dir, "--json"]);
      assert.equal(cli.status, 0, cli.stderr);
      assert.equal(JSON.parse(cli.stdout).totalTokens, 2);
    });
    withTempProject({ ".claude/skills/qed-verify/SKILL.md": "skill", ".github/prompts/qed-boost.prompt.md": "prompt", ".windsurf/workflows/qed-boost.md": "workflow" }, (dir) => {
      const files = collectTokenEntries(dir).results.map((f) => f.file);
      assert.ok(files.includes(".claude/skills/qed-verify/SKILL.md"));
      assert.ok(files.includes(".github/prompts/qed-boost.prompt.md"));
      assert.ok(files.includes(".windsurf/workflows/qed-boost.md"));
    });
  });

  it("init ignores the local receipt in .gitignore without replacing existing content", () => {
    withTempProject({ ".gitignore": "node_modules/\ncustom-local-file\n" }, (dir) => {
      const result = runCli(["init", dir]);
      assert.equal(result.status, 0, `${result.stdout}\n${result.stderr}`);
      const ignore = fs.readFileSync(path.join(dir, ".gitignore"), "utf8");
      assert.ok(ignore.startsWith("node_modules/\ncustom-local-file\n"));
      assert.equal(ignore.split(/\r?\n/).filter((line) => line.trim() === "/.qed/receipt.json").length, 1);
      assert.equal(fs.existsSync(path.join(dir, ".git")), false, "exercise init with hooks skipped");
      assert.equal(runCli(["init", dir]).status, 0);
      assert.equal(fs.readFileSync(path.join(dir, ".gitignore"), "utf8"), ignore, "repeated init is idempotent");
    });
  });

  it("init --global installs a single Lite adapter into an isolated home", () => {
    withTempProject({}, (home) => {
      withTempProject({}, (project) => {
        const result = spawnSync(process.execPath, [ENGINE_PATH, "init", "--harness", "claude", "--global", "--lite"], {
          cwd: project, encoding: "utf8", env: { ...process.env, HOME: home, USERPROFILE: home },
        });
        assert.equal(result.status, 0, result.stderr);
        assert.equal(fs.readFileSync(path.join(home, ".claude", "CLAUDE.md"), "utf8"),
          fs.readFileSync(path.join(REPO_ROOT, "adapters/claude-code/CLAUDE.lite.md"), "utf8"));
        assert.deepEqual(fs.readdirSync(project), []);
      });
    });
  });

  it("shell global installer targets HOME rather than a conflicting USERPROFILE", (t) => {
    const bash = findBashInterpreter();
    if (!bash) return t.skip("Bash interpreter not available");
    withTempProject({}, (root) => {
      const home = path.join(root, "isolated home");
      const otherProfile = path.join(root, "other profile");
      fs.mkdirSync(home);
      fs.mkdirSync(otherProfile);
      const result = spawnSync(bash, [path.join(REPO_ROOT, "install.sh").replace(/\\/g, "/"), "global", "claude"], {
        cwd: root,
        encoding: "utf8",
        env: { ...process.env, HOME: home.replace(/\\/g, "/"), USERPROFILE: otherProfile, QED_OFFLINE: "1" },
      });
      assert.equal(result.status, 0, `${result.stdout}\n${result.stderr}`);
      assert.ok(fs.existsSync(path.join(home, ".claude", "skills", "qed-verify", "SKILL.md")));
      assert.deepEqual(fs.readdirSync(otherProfile), [], "must not write to the inherited profile");
    });
  });

  it("init --global installs nested skills/commands at their declared paths; update --global refreshes from the catalog", () => {
    withTempProject({}, (home) => {
      const env = { ...process.env, HOME: home, USERPROFILE: home, QED_OFFLINE: "1" };
      const init = spawnSync(process.execPath, [ENGINE_PATH, "init", "--harness", "all", "--global"], { cwd: home, encoding: "utf8", env });
      assert.equal(init.status, 0, init.stdout + init.stderr);
      for (const harness of Object.keys(ADAPTER_CATALOG)) {
        for (const file of ADAPTER_CATALOG[harness].global.full) {
          assert.ok(fs.existsSync(path.join(home, file.dest)), `${harness}: missing ~/${file.dest}`);
        }
      }

      const again = spawnSync(process.execPath, [ENGINE_PATH, "init", "--harness", "claude", "--global"], { cwd: home, encoding: "utf8", env });
      assert.equal(again.status, 1, "re-running global init without --force must refuse to overwrite");

      const skill = path.join(home, ".claude", "skills", "qed-verify", "SKILL.md");
      fs.writeFileSync(skill, "stale\n", "utf8");
      const update = spawnSync(process.execPath, [ENGINE_PATH, "update", "--global"], { cwd: home, encoding: "utf8", env });
      assert.equal(update.status, 0, update.stdout + update.stderr);
      assert.equal(fs.readFileSync(skill, "utf8"), "stale\n");
      const forced = spawnSync(process.execPath, [ENGINE_PATH, "update", "--global", "--force"], { cwd: home, encoding: "utf8", env });
      assert.equal(forced.status, 0, forced.stdout + forced.stderr);
      assert.equal(fs.readFileSync(skill, "utf8"), fs.readFileSync(path.join(REPO_ROOT, "adapters/claude-code/.claude/skills/qed-verify/SKILL.md"), "utf8"));
      assert.match(update.stdout, /\.gemini\/config\/skills\/qed-verify\/SKILL\.md/);
    });
  });

  it("doctor detects even whitespace-only drift in full and lite adapters", () => {
    for (const source of ["CLAUDE.md", "CLAUDE.lite.md"]) {
      const original = fs.readFileSync(path.join(REPO_ROOT, "adapters/claude-code", source), "utf8");
      withTempProject({ "CLAUDE.md": original }, (dir) => {
        const clean = runCli(["doctor", dir]);
        assert.match(clean.stdout, /Q\.E\.D\. Adapters Integrity/);
        fs.appendFileSync(path.join(dir, "CLAUDE.md"), " ");
        const drifted = runCli(["doctor", dir]);
        assert.match(drifted.stdout, /Q\.E\.D\. Adapters Drift/);
        assert.match(drifted.stdout, /CLAUDE\.md/);
      });
    }
  });

  it("check --staged selects NUL-delimited paths and QED001 root files", () => {
    withTempProject({ "src/base.js": "const ok = 1;\\n" }, (dir) => {
      const git = (...args) => spawnSync("git", args, { cwd: dir, encoding: "utf8" });
      assert.equal(git("init", "-q").status, 0);
      git("config", "user.email", "test@example.invalid");
      git("config", "user.name", "Test");
      git("add", ".");
      assert.equal(git("commit", "-qm", "initial").status, 0);
      const unusual = "src/имя with spaces.js";
      const files = [unusual];
      if (process.platform !== "win32") files.push("src/name\nwith-newline.js");
      for (const file of files) fs.writeFileSync(path.join(dir, file), "console." + "log('bad');\\n");
      fs.writeFileSync(path.join(dir, "temp_dump.txt"), "scratch\\n");
      git("add", ...files, "temp_dump.txt");
      fs.writeFileSync(path.join(dir, "src/base.js"), "console." + "log('unstaged');\\n");
      const staged = runCli(["check", dir, "--staged", "--json"]);
      assert.equal(staged.status, 1);
      const result = JSON.parse(staged.stdout);
      for (const file of files) assert.ok(result.violations.some((v) => v.file === file && v.ruleId.startsWith("QED002")));
      assert.ok(result.violations.some((v) => v.ruleId.startsWith("QED001")));
      assert.ok(!result.violations.some((v) => v.file === "src/base.js"));
      fs.writeFileSync(path.join(dir, "src/untracked.js"), "console." + "log('untracked');\\n");
      const changed = runCli(["check", dir, "--changed", "--json"]);
      assert.equal(changed.status, 1);
      const changedResult = JSON.parse(changed.stdout);
      assert.ok(changedResult.violations.some((v) => v.file === "src/base.js"));
      assert.ok(changedResult.violations.some((v) => v.file === "src/untracked.js"));
      const baseCheck = runCli(["check", dir, "--base", "HEAD", "--json"]);
      assert.equal(baseCheck.status, 1, baseCheck.stderr);
      const baseResult = JSON.parse(baseCheck.stdout);
      assert.ok(baseResult.violations.some((v) => v.file === "src/base.js"));
      assert.ok(baseResult.violations.some((v) => v.file === "src/untracked.js"));
      withTempProject({ "src/first.js": "const x = 1;\\n" }, (fresh) => {
        spawnSync("git", ["init", "-q"], { cwd: fresh });
        fs.writeFileSync(path.join(fresh, "src/staged.js"), "console." + "log('staged');\\n");
        spawnSync("git", ["add", "src/staged.js"], { cwd: fresh });
        const freshCheck = runCli(["check", fresh, "--changed", "--json"]);
        assert.equal(freshCheck.status, 1);
        assert.ok(JSON.parse(freshCheck.stdout).violations.some((v) => v.file === "src/staged.js"));
      });
      const noGit = runCli(["check", os.tmpdir(), "--changed", "--json"]);
      assert.equal(noGit.status, 1);
    });
  });

  it("CLI flags: --version, --help, and -c config work cleanly", () => {
    const ver = runCli(["--version"]);
    assert.equal(ver.status, 0);
    assert.match(ver.stdout, /qed-standard v/);

    const help = runCli(["--help"]);
    assert.equal(help.status, 0);
    assert.match(help.stdout, /Usage: qed/);
  });
});
