"use strict";

const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { colors, print, printErr, readTextSafe, parseJsonSafe } = require("../output");
const { loadConfig } = require("../config");
const { detectProjectStack } = require("../init/analyzer");

const JS_UNIT_RUNNER_MAP = {
  Vitest: { label: "vitest run", cmd: "npx", args: ["--no-install", "vitest", "run"], shell: process.platform === "win32" },
  Jest: { label: "jest", cmd: "npx", args: ["--no-install", "jest"], shell: process.platform === "win32" },
  Mocha: { label: "mocha", cmd: "npx", args: ["--no-install", "mocha"], shell: process.platform === "win32" },
  "Node Test Runner": { label: "node --test", cmd: process.execPath, args: ["--test"], shell: false },
};

const JS_E2E_RUNNER_MAP = {
  Playwright: { label: "playwright test", cmd: "npx", args: ["--no-install", "playwright", "test"], shell: process.platform === "win32" },
  Cypress: { label: "cypress run", cmd: "npx", args: ["--no-install", "cypress", "run"], shell: process.platform === "win32" },
};

function findBashInterpreter() {
  if (process.platform !== "win32") return spawnSync("bash", ["--version"], { stdio: "ignore" }).status === 0 ? "bash" : null;

  const envBash = process.env.GIT_BASH || process.env.BASH_PATH || process.env.SHELL;
  if (envBash && fs.existsSync(envBash) && !/powershell|cmd\.exe/i.test(envBash)) {
    return envBash;
  }

  const gitProbe = spawnSync("where", ["git"], { encoding: "utf8" });
  if (gitProbe.status === 0 && gitProbe.stdout) {
    const gitExe = gitProbe.stdout.trim().split(/\r?\n/)[0].trim();
    if (gitExe) {
      const gitRoot = path.resolve(path.dirname(gitExe), "..");
      const cand1 = path.join(gitRoot, "bin", "bash.exe");
      const cand2 = path.join(gitRoot, "usr", "bin", "bash.exe");
      if (fs.existsSync(cand1)) return cand1;
      if (fs.existsSync(cand2)) return cand2;
    }
  }

  const systemDrive = process.env.SystemDrive || "C:";
  const searchRoots = [
    process.env.ProgramFiles,
    process.env["ProgramFiles(x86)"],
    process.env.LOCALAPPDATA ? path.join(process.env.LOCALAPPDATA, "Programs") : null,
    path.join(systemDrive, "Git"),
  ].filter(Boolean);

  for (const root of searchRoots) {
    const cand1 = path.join(root, "Git", "bin", "bash.exe");
    const cand2 = path.join(root, "Git", "usr", "bin", "bash.exe");
    const cand3 = path.join(root, "bin", "bash.exe");
    if (fs.existsSync(cand1)) return cand1;
    if (fs.existsSync(cand2)) return cand2;
    if (fs.existsSync(cand3)) return cand3;
  }

  const probe = spawnSync("where", ["bash"], { encoding: "utf8" });
  if (probe.status === 0 && probe.stdout) {
    const paths = probe.stdout.trim().split(/\r?\n/).map((p) => p.trim()).filter(Boolean);
    const safeBash = paths.find((p) => !/System32|WindowsApps/i.test(p) && fs.existsSync(p));
    if (safeBash) return safeBash;
  }

  return null;
}

function isQedSelfRepo(targetDir) {
  const pkgPath = path.join(targetDir, "package.json");
  if (
    !fs.existsSync(pkgPath) ||
    !fs.existsSync(path.join(targetDir, "tests", "verify-linter.sh")) ||
    !fs.existsSync(path.join(targetDir, "bin", "qed-engine.js")) ||
    !fs.existsSync(path.join(targetDir, "core", "CONSTITUTION.md"))
  ) {
    return false;
  }

  const rawPkg = readTextSafe(pkgPath);
  const parsed = rawPkg ? parseJsonSafe(rawPkg) : { ok: false };
  return Boolean(parsed.ok && parsed.data && parsed.data.name === "qed-standard");
}

function buildExplicitTestJob(testCommand) {
  if (Array.isArray(testCommand)) {
    return {
      label: testCommand.join(" "),
      cmd: testCommand[0],
      args: testCommand.slice(1),
      shell: false,
    };
  }
  return {
    label: testCommand,
    cmd: testCommand,
    args: [],
    shell: true,
  };
}

function resolveProjectTestCommands(targetDir, options = {}) {
  const stack = detectProjectStack(targetDir);
  const config = loadConfig(targetDir, options.config);
  if (config.testCommand) {
    return { stack, commands: [buildExplicitTestJob(config.testCommand)] };
  }

  const commands = [];
  const hasPkgJson = fs.existsSync(path.join(targetDir, "package.json"));
  let hasScriptsTest = false;
  let scriptAlreadyRunsE2e = false;

  if (hasPkgJson) {
    const rawPkg = readTextSafe(path.join(targetDir, "package.json"));
    const parsed = rawPkg ? parseJsonSafe(rawPkg) : { ok: false };
    const testScript = parsed.ok && parsed.data && parsed.data.scripts ? parsed.data.scripts.test : null;

    if (typeof testScript === "string" && testScript.trim() && !/no test specified/i.test(testScript)) {
      const pm = stack.jsPackageManager || "npm";
      commands.push({ label: `${pm} test`, cmd: pm, args: ["test"], shell: process.platform === "win32" });
      hasScriptsTest = true;
      scriptAlreadyRunsE2e = /\b(?:playwright|cypress)\b/i.test(testScript);
    } else {
      for (const runner of stack.testRunners) {
        if (JS_UNIT_RUNNER_MAP[runner]) {
          commands.push(JS_UNIT_RUNNER_MAP[runner]);
          break;
        }
      }
    }
  }

  if (stack.testRunners.includes("go test")) {
    commands.push({ label: "go test ./...", cmd: "go", args: ["test", "./..."], shell: false });
  }
  if (stack.testRunners.includes("cargo test")) {
    commands.push({ label: "cargo test", cmd: "cargo", args: ["test"], shell: false });
  }
  if (stack.testRunners.includes("pytest")) {
    commands.push({ label: "pytest", cmd: "pytest", args: [], shell: process.platform === "win32" });
  }

  // Defer browser E2E suites unless explicitly requested (--e2e) or they are the sole detected runner
  const shouldIncludeE2e = commands.length === 0 || (Boolean(options.e2e) && !scriptAlreadyRunsE2e);
  if (shouldIncludeE2e) {
    for (const runner of stack.testRunners) {
      if (JS_E2E_RUNNER_MAP[runner]) {
        commands.push(JS_E2E_RUNNER_MAP[runner]);
        break;
      }
    }
  }

  return { stack, commands };
}

function classifySuiteAvailability(platform, suite, available, allPlatforms) {
  if (available) return "run";
  const native = platform === "win32" ? "powershell" : "bash";
  return allPlatforms || suite === native ? "fail" : "skip";
}

function runQedSelfSuites(targetDir, options = {}) {
  const testsDir = path.join(targetDir, "tests");
  const isWindows = process.platform === "win32";
  const bashPath = findBashInterpreter();
  const entries = fs.readdirSync(testsDir);
  const nodeTests = entries.filter((f) => f.endsWith(".test.js")).map((f) => path.join(testsDir, f));
  const ps1Tests = entries.filter((f) => f.endsWith(".ps1") && f.startsWith("verify-"));
  const shTests = entries.filter((f) => f.endsWith(".sh") && f.startsWith("verify-"));

  let failed = false;
  let skipped = false;

  print(colors.cyan("=========================================================="));
  print(colors.cyan(" Q.E.D. Multi-Platform Test Runner & Verification Gate"));
  print(colors.gray(" Evidence Before Assertions"));
  print(colors.cyan("=========================================================="));
  print(colors.gray(`OS: ${process.platform} | Bash: ${bashPath || "None"}\n`));

  print(colors.bold("▶ Checking generated adapter catalog"));
  const generated = spawnSync(process.execPath, [path.join(targetDir, "scripts", "build-adapters.js"), "--check"], {
    cwd: targetDir, stdio: "inherit",
  });
  if (generated.status !== 0) failed = true;

  if (nodeTests.length > 0) {
    print(colors.bold(`▶ Running Native Node Unit Tests (${nodeTests.length} file(s))`));
    const res = spawnSync(process.execPath, ["--test", ...nodeTests], {
      cwd: targetDir,
      stdio: "inherit",
    });
    if (res.status !== 0) {
      failed = true;
      print(colors.red("✗ Native Node Unit Tests Failed"));
    }
  }

  const psExe = ["pwsh", ...(isWindows ? ["powershell"] : [])].find((exe) =>
    spawnSync(exe, ["-NoProfile", "-Command", "exit 0"], { stdio: "ignore" }).status === 0
  );
  const psAvailability = classifySuiteAvailability(process.platform, "powershell", Boolean(psExe), options.allPlatforms);
  if (psAvailability === "run") {
    for (const testFile of ps1Tests) {
      const fullPath = path.join(testsDir, testFile);
      print(colors.bold(`\n▶ Running Windows Suite: ${testFile}`));
      const res = spawnSync(psExe, ["-ExecutionPolicy", "Bypass", "-File", fullPath], {
        stdio: "inherit",
      });
      if (res.status !== 0) {
        failed = true;
        printErr(colors.red(`✗ Windows Test Failed: ${testFile}${res.error ? ` (${res.error.message})` : res.signal ? ` (signal ${res.signal})` : ` (exit ${res.status})`}`));
      }
    }
  } else if (ps1Tests.length > 0) {
    if (psAvailability === "fail") failed = true;
    else skipped = true;
    print(colors.yellow("PowerShell suites: SKIPPED (not installed)"));
  }

  const bashAvailability = classifySuiteAvailability(process.platform, "bash", Boolean(bashPath), options.allPlatforms);
  if (bashAvailability === "run") {
    for (const testFile of shTests) {
      const fullPath = path.join(testsDir, testFile).replace(/\\/g, "/");
      print(colors.bold(`\n▶ Running POSIX Suite via Bash: ${testFile}`));
      const res = spawnSync(bashPath, [fullPath], {
        stdio: "inherit",
        cwd: targetDir,
      });
      if (res.status !== 0) {
        failed = true;
        printErr(colors.red(`✗ POSIX Test Failed: ${testFile}${res.error ? ` (${res.error.message})` : res.signal ? ` (signal ${res.signal})` : ` (exit ${res.status})`}`));
      }
    }
  } else {
    if (bashAvailability === "fail") failed = true;
    else skipped = true;
    print(colors.yellow("Bash suites: SKIPPED (not installed)"));
  }

  print("\n----------------------------------------------------------");
  if (failed) {
    print(colors.red("✗ Q.E.D. Multi-Platform Test Suite FAILED: Some tests did not pass."));
    return 1;
  }
  print(colors.green(skipped ? "✓ Available Q.E.D. test suites passed; optional platform suites were skipped." : "✓ Q.E.D. Multi-Platform Test Suite: 100% PASSED."));
  return 0;
}

function runAllTests(targetDir, options = {}) {
  const absTarget = path.resolve(targetDir);
  if (isQedSelfRepo(absTarget)) {
    return runQedSelfSuites(absTarget, options);
  }

  const { stack, commands } = resolveProjectTestCommands(absTarget, options);
  print(colors.cyan("=========================================================="));
  print(colors.cyan(" Q.E.D. Project Test Runner"));
  print(colors.gray(" Evidence Before Assertions"));
  print(colors.cyan("=========================================================="));
  print(colors.gray(`Target: ${absTarget}`));
  print(colors.gray(`Detected Stack: ${stack.languages.join(", ") || "Generic"}\n`));

  if (commands.length === 0) {
    printErr(colors.red("✗ No automated test runner or test suite detected in target project."));
    printErr(colors.gray("  Supported: .qedrc.json 'testCommand', package.json scripts.test, Vitest, Jest, Mocha, node --test, go test, cargo test, pytest (and Playwright/Cypress via --e2e or sole runner)."));
    return 1;
  }

  let failed = false;
  for (const job of commands) {
    print(colors.bold(`▶ Running ${job.label}...`));
    const res = spawnSync(job.cmd, job.args, {
      cwd: absTarget,
      stdio: "inherit",
      shell: job.shell,
    });
    if (res.status !== 0) {
      failed = true;
      printErr(colors.red(`✗ Test runner failed: ${job.label} (exit ${res.status ?? 1})`));
    }
  }

  print("\n----------------------------------------------------------");
  if (failed) {
    printErr(colors.red("✗ Q.E.D. Test Gate FAILED."));
    return 1;
  }
  print(colors.green("✓ Q.E.D. Test Gate PASSED."));
  return 0;
}

module.exports = {
  findBashInterpreter,
  classifySuiteAvailability,
  isQedSelfRepo,
  resolveProjectTestCommands,
  runAllTests,
};
