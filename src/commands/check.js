"use strict";

const path = require("node:path");
const { execFileSync } = require("node:child_process");
const { QedLinter } = require("../linter");
const { colors, print, printErr } = require("../output");
const fs = require("node:fs");
const { readBaseline, writeBaseline, compareBaseline } = require("../baseline");

function parseGitPaths(output) {
  return output.toString("utf8").split("\0").filter(Boolean);
}

function getChangedFiles(targetDir, { staged = false, base = null } = {}) {
  const git = (args) => parseGitPaths(execFileSync("git", ["-c", "core.quotepath=false", ...args], {
    cwd: targetDir, encoding: "buffer", stdio: ["ignore", "pipe", "ignore"],
  }));
  let names;
  if (base) {
    names = git(["diff", "--name-only", "-z", String(base) + "...HEAD"]);
  } else if (staged) {
    names = git(["diff", "--cached", "--name-only", "--diff-filter=ACMR", "-z"]);
  } else {
    try {
      names = git(["diff", "--name-only", "-z", "HEAD"]);
    } catch (err) {
      // An unborn repository has no HEAD; compare the index and worktree separately.
      names = [...git(["diff", "--cached", "--name-only", "-z"]), ...git(["diff", "--name-only", "-z"])];
    }
    names.push(...git(["ls-files", "--others", "--exclude-standard", "-z"]));
  }
  return [...new Set(names)].filter((name) => fs.existsSync(path.resolve(targetDir, name)));
}

function runCheck(targetDir, options = {}) {
  const absoluteTarget = path.resolve(targetDir);
  const isFile = fs.existsSync(absoluteTarget) && fs.statSync(absoluteTarget).isFile();
  const fileTarget = isFile ? absoluteTarget : null;
  if (fileTarget) {
    const relative = path.relative(process.cwd(), fileTarget);
    targetDir = relative && !relative.startsWith(`..${path.sep}`) && relative !== ".." && !path.isAbsolute(relative)
      ? process.cwd() : path.dirname(fileTarget);
  }
  const { strict = false, json = false, compact = false, config = null, baseline: baselineOption = null, noBaseline = false, updateBaseline = false, changed = false, staged = false, base = null } = options;
  const baseline = baselineOption ? path.resolve(targetDir, baselineOption) : path.join(path.resolve(targetDir), ".qed", "baseline.json");
  const useBaseline = !noBaseline && (updateBaseline || baselineOption || fs.existsSync(baseline));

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
    linter.scanSourceFile(fileTarget);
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
  if (useBaseline && fs.existsSync(baseline)) {
    const originalCount = violations.length;
    const comparison = compareBaseline(violations, readBaseline(baseline));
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
    print(colors.gray("  All 12 mechanical rules and invariants satisfied."));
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
