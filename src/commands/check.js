"use strict";

const path = require("node:path");
const { execFileSync } = require("node:child_process");
const { QedLinter } = require("../linter");
const { colors, print, printErr } = require("../output");
const fs = require("node:fs");
const { readBaseline, writeBaseline, compareBaseline } = require("../baseline");
const { canonicalPath } = require("../paths");

function parseGitPaths(output) {
  return output.toString("utf8").split("\0").filter(Boolean);
}

function getChangedFiles(targetDir, { staged = false, base = null } = {}) {
  if (base !== null && String(base).startsWith("-")) throw new Error("Base ref must not start with '-'");
  const invoke = (cwd, args) => execFileSync("git", ["-c", "core.quotepath=false", ...args], {
    cwd, encoding: "buffer", stdio: ["ignore", "pipe", "ignore"],
  });
  const root = canonicalPath(invoke(targetDir, ["rev-parse", "--show-toplevel"]).toString("utf8").trimEnd());
  const git = (args) => parseGitPaths(invoke(root, args));
  let names;
  if (staged && !base) {
    names = git(["diff", "--cached", "--name-only", "--diff-filter=ACMR", "-z", "--"]);
  } else {
    names = [];
    if (base) {
      const commit = invoke(root, ["rev-parse", "--verify", "--end-of-options", `${base}^{commit}`]).toString("utf8").trim();
      names.push(...git(["diff", "--name-only", "--diff-filter=ACMR", "-z", `${commit}...HEAD`, "--"]));
    }
    // Comparing index and worktree separately also works in an unborn repository.
    names.push(...git(["diff", "--cached", "--name-only", "--diff-filter=ACMR", "-z", "--"]));
    names.push(...git(["diff", "--name-only", "--diff-filter=ACMR", "-z", "--"]));
    names.push(...git(["ls-files", "--others", "--exclude-standard", "-z"]));
  }
  const target = canonicalPath(targetDir);
  return [...new Set(names)].map((name) => path.resolve(root, name)).filter((file) => {
    const relative = path.relative(target, file);
    return relative && relative !== ".." && !relative.startsWith(`..${path.sep}`) && !path.isAbsolute(relative) && fs.existsSync(file);
  });
}

function runCheck(targetDir, options = {}) {
  const absoluteTarget = canonicalPath(targetDir);
  targetDir = absoluteTarget;
  const isFile = fs.existsSync(absoluteTarget) && fs.statSync(absoluteTarget).isFile();
  const fileTarget = isFile ? absoluteTarget : null;
  if (fileTarget) {
    const cwd = canonicalPath(process.cwd());
    const relative = path.relative(cwd, fileTarget);
    targetDir = relative && !relative.startsWith(`..${path.sep}`) && relative !== ".." && !path.isAbsolute(relative)
      ? cwd : path.dirname(fileTarget);
  }
  const { strict = false, json = false, compact = false, config = null, baseline: baselineOption = null, noBaseline = false, updateBaseline = false, changed = false, staged = false, base = null } = options;
  const baseline = baselineOption ? path.resolve(targetDir, baselineOption) : path.join(path.resolve(targetDir), ".qed", "baseline.json");
  if (noBaseline && (baselineOption || updateBaseline)) {
    printErr("Cannot combine --no-baseline with --baseline or --update-baseline.");
    return 1;
  }
  let baselineEntries = null;
  if (!noBaseline && !updateBaseline && (baselineOption || fs.existsSync(baseline))) {
    try { baselineEntries = readBaseline(baseline); }
    catch (error) {
      printErr(`Unable to read baseline ${baseline}: ${error.message}`);
      return 1;
    }
  }

  if (!json && !compact) {
    print(colors.cyan("=========================================================="));
    print(colors.cyan(" Q.E.D. High-Assurance Mechanical Verification Engine"));
    print(colors.gray(" Evidence Before Assertions"));
    print(colors.cyan("=========================================================="));
    print(colors.gray("Target: " + path.resolve(targetDir) + "\n"));
  }

  let selectedFiles = null;
  if (changed || staged || base) {
    try {
      selectedFiles = getChangedFiles(targetDir, { staged, base });
    } catch (err) {
      printErr(colors.red(`Unable to select changed files: ${err.message}`));
      return 1;
    }
  }
  const linter = new QedLinter(targetDir, { strict, json, config, selectedFiles });
  if (selectedFiles && selectedFiles.length === 0) {
    if (json) print(JSON.stringify({ violations: [], errors: [], warnings: [], total: 0, errorCount: 0, warningCount: 0, passed: true, message: "No changed files to check." }, null, 2));
    else print("No changed files to check.");
    return 0;
  }
  let violations;
  if (fileTarget) {
    if ((!selectedFiles || linter.selectedFiles.has(fileTarget)) && !linter.isExcludedPath(fileTarget)) {
      linter.scanSourceFile(fileTarget);
    }
    violations = linter.violations;
  } else {
    violations = linter.run();
  }
  let suppressedByBaseline = 0;
  if (updateBaseline) {
    writeBaseline(baseline, violations);
    print(`Baseline written: ${baseline}`);
    return 0;
  }
  if (baselineEntries) {
    const originalCount = violations.length;
    const comparison = compareBaseline(violations, baselineEntries);
    violations = comparison.violations;
    suppressedByBaseline = originalCount - violations.length;
  }

  const errors = violations.filter((v) => v.severity === "error");
  const warnings = violations.filter((v) => v.severity === "warn");
  const isPassing = strict ? violations.length === 0 : errors.length === 0;

  if (json) {
    print(
      JSON.stringify(
        {
          violations,
          errors,
          warnings,
          total: violations.length,
          errorCount: errors.length,
          warningCount: warnings.length,
          suppressedByBaseline,
          passed: isPassing,
        },
        null,
        2
      )
    );
    return isPassing ? 0 : 1;
  }

  if (compact) {
    if (isPassing) {
      print(`OK (${violations.length} violations${warnings.length > 0 ? `, ${warnings.length} warning(s)` : ""}${suppressedByBaseline ? `, ${suppressedByBaseline} suppressed by baseline` : ""})`);
      return 0;
    }
    for (const v of violations) {
      const tag = v.severity === "error" ? "ERR " : "WARN";
      const loc = v.file ? `${v.file}${v.line ? `:${v.line}` : ""}` : "root";
      const fix = v.fix ? ` -> ${v.fix}` : "";
      print(`${tag} ${v.ruleId.split("/")[0]} ${loc}: ${v.message}${fix}`);
    }
    return 1;
  }

  if (violations.length === 0) {
    print(colors.green(`✓ Q.E.D. Verification Gate: 100% CLEAN. Zero new violations found.${suppressedByBaseline ? ` ${suppressedByBaseline} suppressed by baseline.` : ""}`));
    print(colors.gray("  All 16 mechanical rules and invariants satisfied."));
    return 0;
  }

  if (isPassing && warnings.length > 0) {
    print(colors.yellow(`✓ Q.E.D. Verification Gate: PASSED with ${warnings.length} warning(s):\n`));
    for (const v of warnings) {
      const loc = v.file ? `${v.file}${v.line ? `:${v.line}` : ""}` : "Repository Root";
      print(`  ${colors.yellow("[WARN]")} ${colors.bold(v.ruleId)} in ${colors.yellow(loc)}`);
      print(`         ${v.message}`);
      if (v.snippet) print(colors.gray(`         > ${v.snippet}`));
      if (v.fix) print(colors.cyan(`         Suggested Fix: ${v.fix}`));
      print("");
    }
    return 0;
  }

  print(
    colors.red(
      `✗ Q.E.D. Verification Gate: FAILED (${errors.length} error(s), ${warnings.length} warning(s) detected):\n`
    )
  );
  for (const v of violations) {
    const isErr = v.severity === "error";
    const badge = isErr ? colors.red("[!]") : colors.yellow("[WARN]");
    const loc = v.file ? `${v.file}${v.line ? `:${v.line}` : ""}` : "Repository Root";
    print(`  ${badge} ${colors.bold(v.ruleId)} in ${colors.yellow(loc)}`);
    print(`      ${v.message}`);
    if (v.snippet) print(colors.gray(`      > ${v.snippet}`));
    if (v.fix) print(colors.cyan(`      Suggested Fix: ${v.fix}`));
    print("");
  }
  return 1;
}

module.exports = { runCheck, parseGitPaths };
