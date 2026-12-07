"use strict";

const { colors, print, getPackageVersion } = require("./output");
const { runCheck } = require("./commands/check");
const { runInit, runClean } = require("./commands/init");
const { runHookCommand } = require("./commands/hooks");
const { runUpdate } = require("./commands/update");
const { runDoctor } = require("./commands/doctor");
const { runAllTests } = require("./commands/test");
const { watchCI } = require("./commands/ci");
const { auditTokens } = require("./commands/tokens");
const { runCompactExec } = require("./commands/exec");
const { runVerify } = require("./commands/verify");
const { runReceipt } = require("./commands/receipt");
const { runHandoff } = require("./commands/handoff");

function readFlagValue(args, names) {
  for (const flag of names) {
    const idx = args.indexOf(flag);
    if (idx !== -1 && idx + 1 < args.length) {
      return args[idx + 1];
    }
  }
  return null;
}

function parseCliArgs(argv) {
  const args = argv.slice(2);
  if (args.includes("--version") || args.includes("-v")) {
    return { command: "__version__", args, targetDir: process.cwd() };
  }
  if (args.includes("--help") || args.includes("-h")) {
    return { command: "__help__", args, targetDir: process.cwd() };
  }

  const command = args[0] || "check";
  const flagsWithValue = new Set(["--config", "-c", "--harness", "--target", "-t", "--branch", "--baseline", "--base", "--receipt"]);
  const skipIndices = new Set([0]);

  for (let i = 0; i < args.length; i++) {
    if (flagsWithValue.has(args[i]) && i + 1 < args.length) {
      skipIndices.add(i + 1);
    }
  }

  const explicitTarget = readFlagValue(args, ["--target", "-t"]);
  const positionalTarget = args.find((a, idx) => !skipIndices.has(idx) && !a.startsWith("-"));
  const targetDir = explicitTarget || positionalTarget || process.cwd();

  return {
    command,
    args,
    targetDir,
    strict: args.includes("--strict"),
    jsonMode: args.includes("--json"),
    compactMode: args.includes("--compact") || args.includes("--ai"),
    explicitConfig: readFlagValue(args, ["--config", "-c"]),
    baseline: readFlagValue(args, ["--baseline"]),
    receipt: readFlagValue(args, ["--receipt"]),
    noBaseline: args.includes("--no-baseline"),
    updateBaseline: args.includes("--update-baseline"),
    explicitHarness: readFlagValue(args, ["--harness"]),
    lite: args.includes("--lite"),
    force: args.includes("-f") || args.includes("--force"),
    explore: args.includes("--explore"),
    dryRun: args.includes("--dry-run"),
    badge: args.includes("--badge"),
    atlasOnly: args.includes("--atlas-only"),
    global: args.includes("--global") || args.includes("-g"),
    e2e: args.includes("--e2e"),
    allPlatforms: args.includes("--all-platforms"),
  };
}

function runCli(argv = process.argv) {
  const parsed = parseCliArgs(argv);
  const { command, args, targetDir } = parsed;

  if (command === "__version__") {
    print(`qed-standard v${getPackageVersion()}`);
    return 0;
  }

  if (command === "__help__") {
    print("Usage: qed [command] [target_dir] [options] (default command: check)");
    print("Commands: check, verify, receipt, handoff, test, doctor, init, explore, hook");
    print("  update (aliases: upgrade, sync), clean (alias: prune), tokens (alias: context)");
    print("  ci | ci-watch [run_id] [--branch <name>] (uses current directory)");
    print("  exec <command...> (runs in current directory)");
    print("Options by command:");
    print("  check: --strict, --compact | --ai, --json, --config | -c <path>, --baseline <path>, --update-baseline, --no-baseline, --changed, --staged, --base <ref>");
    print("  verify: --strict, --compact | --ai, --json, --changed, --staged, --base <ref>, --e2e");
    print("  receipt: --json, --quiet");
    print("  handoff: --compact | --ai, --json, --config | -c <path>, --baseline <path>, --no-baseline");
    print("  test: --config | -c <path>, --changed, --staged, --base <ref>, --e2e, --all-platforms");
    print("  init: --harness <name|all>, --lite, --explore, --dry-run, --badge, --atlas-only, --force | -f, --global | -g");
    print("  explore: --harness <name|all>; update: --global | -g; tokens: --json");
    print("Rules: QED001-QED012 cover hygiene, debug, errors, types, network, cache, secrets, env, UI and DDL.");
    print("  QED013 checks Atlas helpers; QED005 covers selected Python/Go timeouts;");
    print("  QED014 checks Python bare except; QED015 checks Rust unwrap; QED016 checks tier complexity.");
    print("Config: .qedrc.json supports tier, stack, rules and customRules (see schema/qedrc.schema.json).");
    print("  --target | -t <dir> selects target_dir for commands other than ci and exec");
    print("  --help | -h, --version | -v (recognized anywhere, including exec arguments)");
    return 0;
  }

  if (command === "verify") {
    return runVerify(targetDir, {
      strict: parsed.strict, json: parsed.jsonMode, compact: parsed.compactMode,
      changed: args.includes("--changed"), staged: args.includes("--staged"),
      base: readFlagValue(args, ["--base"]), e2e: parsed.e2e,
    }).status;
  }
  if (command === "receipt") return runReceipt(targetDir, { json: parsed.jsonMode, quiet: args.includes("--quiet") });
  if (command === "handoff") return runHandoff(targetDir, { json: parsed.jsonMode, compact: parsed.compactMode, noBaseline: parsed.noBaseline, baseline: parsed.baseline, config: parsed.explicitConfig });

  if (command === "check") {
    return runCheck(targetDir, {
      strict: parsed.strict,
      json: parsed.jsonMode,
      compact: parsed.compactMode,
      config: parsed.explicitConfig,
      baseline: parsed.baseline,
      noBaseline: parsed.noBaseline,
      updateBaseline: parsed.updateBaseline,
      changed: args.includes("--changed"),
      staged: args.includes("--staged"),
      base: readFlagValue(args, ["--base"]),
    });
  }

  if (command === "init") {
    return runInit(targetDir, {
      global: parsed.global,
      lite: parsed.lite,
      force: parsed.force,
      explore: parsed.explore,
      dryRun: parsed.dryRun,
      badge: parsed.badge,
      atlasOnly: parsed.atlasOnly,
      harness: parsed.explicitHarness,
    }) || 0;
  }

  if (command === "explore") {
    runInit(targetDir, {
      explore: true,
      dryRun: true,
      harness: parsed.explicitHarness,
    });
    return 0;
  }

  if (command === "hook") return runHookCommand(targetDir);
  if (command === "update" || command === "upgrade" || command === "sync") {
    return runUpdate(targetDir, { global: parsed.global });
  }
  if (command === "clean" || command === "prune") {
    runClean(targetDir);
    return 0;
  }
  if (command === "doctor") return runDoctor(targetDir);
  if (command === "test") {
    return runAllTests(targetDir, { e2e: parsed.e2e, allPlatforms: parsed.allPlatforms, config: parsed.explicitConfig, changed: args.includes("--changed"), staged: args.includes("--staged"), base: readFlagValue(args, ["--base"]) });
  }
  if (command === "ci" || command === "ci-watch") return watchCI(process.cwd(), args.slice(1));
  if (command === "tokens" || command === "context") return auditTokens(targetDir, parsed.jsonMode);
  if (command === "exec") return runCompactExec(args.slice(1));

  print(colors.red(`Unknown command: ${command}`));
  print("Run qed --help for usage.");
  return 1;
}

module.exports = {
  parseCliArgs,
  runCli,
};
