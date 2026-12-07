"use strict";

const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { QedLinter } = require("../linter");
const { colors, print, parseJsonSafe, getPackageVersion } = require("../output");
const { getInstalledAdapters } = require("../init/catalog");
const { fileSha256 } = require("../init/hash");
const { findBashInterpreter } = require("./test");
const { resolveGitPaths } = require("./hooks");

function runDoctor(targetDir) {
  const absTarget = path.resolve(targetDir);
  print(colors.cyan("=========================================================="));
  print(colors.cyan(" Q.E.D. Repository & Runtime Health Doctor"));
  print(colors.gray(" Evidence Before Assertions"));
  print(colors.cyan("=========================================================="));
  print(colors.gray(`Target: ${absTarget}\n`));

  let passed = 0;
  let failed = 0;
  let warnings = 0;

  function report(status, title, details) {
    if (status === "pass") {
      print(`  ${colors.green("✓")} ${colors.bold(title)}${details ? colors.gray(" - " + details) : ""}`);
      passed++;
    } else if (status === "warn") {
      print(`  ${colors.yellow("!")} ${colors.bold(title)}${details ? colors.yellow(" - " + details) : ""}`);
      warnings++;
    } else {
      print(`  ${colors.red("✗")} ${colors.bold(title)}${details ? colors.red(" - " + details) : ""}`);
      failed++;
    }
  }

  const gitPaths = resolveGitPaths(absTarget);
  if (!gitPaths) {
    report("fail", "Git Repository", "Not a git repository");
  } else {
    report("pass", "Git Repository", "Root initialized");

    const statusRes = spawnSync("git", ["status", "--porcelain"], { cwd: absTarget, encoding: "utf8" });
    if (statusRes.status === 0) {
      const dirty = statusRes.stdout.trim();
      if (!dirty) {
        report("pass", "Working Tree Cleanliness", "Zero unstaged or uncommitted changes");
      } else {
        report("warn", "Working Tree Cleanliness", `${dirty.split("\n").length} uncommitted change(s) present`);
      }
    }

    const preCommitHook = path.join(gitPaths.hooksDir, "pre-commit");
    const prePushHook = path.join(gitPaths.hooksDir, "pre-push");
    if (fs.existsSync(preCommitHook) && fs.existsSync(prePushHook)) {
      report("pass", "Mechanical Git Hooks", "Both pre-commit & pre-push installed and active");
    } else if (fs.existsSync(preCommitHook)) {
      report("warn", "Mechanical Git Hooks", "pre-commit installed, but pre-push missing");
    } else {
      report("fail", "Mechanical Git Hooks", "No git hooks installed (run 'qed hook')");
    }
  }

  const linter = new QedLinter(absTarget, { strict: false });
  const violations = linter.run();
  const errors = violations.filter((v) => v.severity === "error");
  if (errors.length === 0) {
    report("pass", "Q.E.D. Verification Gate", `100% Clean (0 errors, ${violations.length} warnings)`);
  } else {
    report("fail", "Q.E.D. Verification Gate", `${errors.length} fatal error(s) detected`);
  }

  const bash = findBashInterpreter();
  if (bash) {
    report("pass", "Cross-Platform Bash", `Resolved: ${bash}`);
  } else {
    report("warn", "Cross-Platform Bash", "No Bash interpreter found on Windows; POSIX tests cannot run locally");
  }

  const tsCompiler = linter.getTsCompiler();
  if (tsCompiler) {
    report("pass", "AST Analysis Engine", `Active via project TypeScript (${tsCompiler.version || "compiler"})`);
  } else {
    report("pass", "AST Analysis Engine", "Active via native zero-dependency lexical masking engine");
  }

  const ghProbe = spawnSync("gh", ["--version"], { encoding: "utf8" });
  if (ghProbe.status === 0) {
    const ciRes = spawnSync(
      "gh",
      ["run", "list", "--workflow", "ci.yml", "--limit", "1", "--json", "conclusion,status,databaseId,headBranch"],
      { cwd: absTarget, encoding: "utf8" }
    );
    if (ciRes.status === 0 && ciRes.stdout) {
      const parsedRuns = parseJsonSafe(ciRes.stdout);
      if (parsedRuns.ok && Array.isArray(parsedRuns.data) && parsedRuns.data.length > 0) {
        const latest = parsedRuns.data[0];
        if (latest.conclusion === "success") {
          report("pass", "Remote CI Pipeline", `Run #${latest.databaseId} on [${latest.headBranch}] is 100% GREEN (success)`);
        } else if (latest.status === "in_progress" || latest.status === "queued") {
          report("warn", "Remote CI Pipeline", `Run #${latest.databaseId} is currently ${latest.status}`);
        } else {
          report("fail", "Remote CI Pipeline", `Run #${latest.databaseId} FAILED (${latest.conclusion})`);
        }
      }
    }
  } else {
    report("warn", "GitHub CLI (gh)", "gh CLI not installed; remote CI status probe skipped");
  }

  const reaProbe = spawnSync("rea", ["--version"], { shell: true, encoding: "utf8" });
  if (reaProbe.status === 0 && reaProbe.stdout && reaProbe.stdout.trim()) {
    report("pass", "Reverse Engineering Engine (REA)", `Active (rea-agents v${reaProbe.stdout.trim()})`);
  } else {
    report("warn", "Reverse Engineering Engine (REA)", "rea CLI not found ('npm i -g rea-agents' for empirical contract extraction)");
  }

  const hasLocalPlaywright =
    fs.existsSync(path.join(absTarget, "node_modules", "@playwright", "test")) ||
    fs.existsSync(path.join(absTarget, "node_modules", "playwright")) ||
    fs.existsSync(path.join(absTarget, "node_modules", "puppeteer"));

  if (hasLocalPlaywright) {
    report("pass", "Computer-Use & Visual Gate (CUA)", "Browser automation test engine detected in project dependencies");
  } else {
    const chromePaths = [
      process.env.CHROME_PATH,
      "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
      "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe",
      "/usr/bin/google-chrome",
      "/usr/bin/chromium",
      "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    ].filter(Boolean);
    if (chromePaths.some((p) => fs.existsSync(p))) {
      report("pass", "Computer-Use & Visual Gate (CUA)", "Chromium browser engine available for headless UI verification");
    } else {
      report("warn", "Computer-Use & Visual Gate (CUA)", "No browser engine detected; UI tasks require Playwright/Puppeteer/Chrome for visual verification");
    }
  }

  const qedRoot = path.resolve(__dirname, "..", "..");
  const adaptersDir = path.join(qedRoot, "adapters");
  if (fs.existsSync(adaptersDir)) {
    const currentVer = getPackageVersion(qedRoot);
    const installed = getInstalledAdapters(absTarget);

    if (installed.length === 0) {
      const isQedRepo = fs.existsSync(path.join(absTarget, "core", "CONSTITUTION.md"));
      if (!isQedRepo) {
        report("warn", "Q.E.D. Adapters Status", "No AI agent adapters installed in target repo (run 'qed update' or installer)");
      }
    } else {
      const drifted = [];
      for (const item of installed) {
        const targetHash = fileSha256(item.fullTarget);
        const isExactMatch = targetHash && item.candidates.some((file) => targetHash === file.sha256);

        if (!isExactMatch) {
          drifted.push(item.relPath);
        }
      }

      if (drifted.length === 0) {
        report("pass", "Q.E.D. Adapters Integrity", `All ${installed.length} installed adapter(s) synchronized with v${currentVer}`);
      } else {
        report("warn", "Q.E.D. Adapters Drift", `${drifted.length} adapter file(s) differ from v${currentVer} (${drifted.join(", ")}). Run 'qed update'`);
      }
    }
  }

  print("\n----------------------------------------------------------");
  if (failed === 0) {
    print(colors.green(`✓ Doctor: System Healthy (${passed} checks passed, ${warnings} warning(s)).`));
    return 0;
  }
  print(colors.red(`✗ Doctor: Issues Detected (${failed} failure(s), ${passed} passed, ${warnings} warning(s)).`));
  return 1;
}

module.exports = { runDoctor };
