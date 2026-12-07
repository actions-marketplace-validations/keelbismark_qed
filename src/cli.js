"use strict";

const fs = require("node:fs");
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
  const input = argv.slice(2);
  const commands = new Set(["check", "verify", "receipt", "handoff", "test", "init", "explore", "hook", "update", "upgrade", "sync", "clean", "prune", "doctor", "tokens", "context", "ci", "ci-watch", "exec"]);
  const first = input[0];
  const looksLikePath = first && (first === "." || first === ".." || /[\\/]/.test(first) || fs.existsSync(first));
  const command = commands.has(first) ? first : !first || first.startsWith("-") || looksLikePath ? "check" : first;
  const commandIndex = commands.has(first) || command !== "check" ? 0 : -1;
  if (command === "exec") {
    const forwarded = input.slice(1);
    if (forwarded[0] === "--") forwarded.shift();
    return { command, args: ["exec", ...forwarded], targetDir: process.cwd() };
  }
  const flagsWithValue = new Set(["--config", "-c", "--harness", "--target", "-t", "--branch", "--baseline", "--base"]);
  const args = [];
  for (const arg of input) {
    const equals = arg.indexOf("=");
    if (arg.startsWith("--") && equals !== -1 && flagsWithValue.has(arg.slice(0, equals))) {
      args.push(arg.slice(0, equals), arg.slice(equals + 1));
    } else args.push(arg);
  }
  const common = ["--target", "-t"];
  const config = ["--config", "-c"];
  const scope = ["--changed", "--staged", "--base"];
  const output = ["--strict", "--compact", "--ai", "--json"];
  const allowed = {
    check: [...common, ...config, ...scope, ...output, "--baseline", "--update-baseline", "--no-baseline"],
    verify: [...common, ...scope, ...output, "--e2e"],
    receipt: [...common, "--json", "--quiet"],
    handoff: [...common, ...config, "--compact", "--ai", "--json", "--baseline", "--no-baseline"],
    test: [...common, ...config, "--e2e", "--all-platforms"],
    init: [...common, "--harness", "--lite", "--explore", "--dry-run", "--badge", "--atlas-only", "--force", "-f", "--global", "-g"],
    explore: [...common, "--harness"], hook: [...common, "--force", "-f"],
    update: [...common, "--global", "-g", "--force", "-f"],
    clean: [...common, "--dry-run"], doctor: common, tokens: [...common, "--json"],
    ci: ["--branch"],
  };
  const alias = { upgrade: "update", sync: "update", prune: "clean", context: "tokens", "ci-watch": "ci" };
  const permitted = allowed[alias[command] || command];
  let positionalTarget = null;
  const optionArgs = [];
  if (permitted) {
    let positionalCount = 0;
    let endOptions = false;
    for (let i = commandIndex + 1; i < args.length; i++) {
      const arg = args[i];
      if (!endOptions && arg === "--") { endOptions = true; continue; }
      if (!endOptions && (arg === "--help" || arg === "-h")) return { command: "__help__", args, targetDir: process.cwd() };
      if (!endOptions && (arg === "--version" || arg === "-v")) return { command: "__version__", args, targetDir: process.cwd() };
      if (endOptions || !arg.startsWith("-")) {
        if (++positionalCount > 1) return { command: "__error__", error: `Unexpected argument: ${arg}` };
        positionalTarget = arg;
        continue;
      }
      if (!permitted.includes(arg)) return { command: "__error__", error: `Unknown or unsupported option for ${command}: ${arg}` };
      optionArgs.push(arg);
      if (flagsWithValue.has(arg)) {
        if (!args[i + 1] || args[i + 1].startsWith("-")) return { command: "__error__", error: `Option ${arg} requires a value` };
        optionArgs.push(args[++i]);
      }
    }
  }

  const explicitTarget = readFlagValue(optionArgs, ["--target", "-t"]);
  const targetDir = explicitTarget || positionalTarget || process.cwd();

  return {
    command,
    args: command === "ci" || command === "ci-watch" ? args : optionArgs,
    targetDir,
    strict: optionArgs.includes("--strict"),
    jsonMode: optionArgs.includes("--json"),
    compactMode: optionArgs.includes("--compact") || optionArgs.includes("--ai"),
    explicitConfig: readFlagValue(optionArgs, ["--config", "-c"]),
    baseline: readFlagValue(optionArgs, ["--baseline"]),
    noBaseline: optionArgs.includes("--no-baseline"),
    updateBaseline: optionArgs.includes("--update-baseline"),
    explicitHarness: readFlagValue(optionArgs, ["--harness"]),
    lite: optionArgs.includes("--lite"),
    force: optionArgs.includes("-f") || optionArgs.includes("--force"),
    explore: optionArgs.includes("--explore"),
    dryRun: optionArgs.includes("--dry-run"),
    badge: optionArgs.includes("--badge"),
    atlasOnly: optionArgs.includes("--atlas-only"),
    global: optionArgs.includes("--global") || optionArgs.includes("-g"),
    e2e: optionArgs.includes("--e2e"),
    allPlatforms: optionArgs.includes("--all-platforms"),
  };
}

function runCli(argv = process.argv) {
  const parsed = parseCliArgs(argv);
  const { command, args, targetDir } = parsed;

  if (command === "__error__") {
    print(colors.red(parsed.error));
    return 1;
  }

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
    print("  test: --config | -c <path>, --e2e, --all-platforms");
    print("  init: --harness <name|all>, --lite, --explore, --dry-run, --badge, --atlas-only, --force | -f, --global | -g");
    print("  explore: --harness <name|all>; update: --global | -g, --force | -f; hook: --force | -f; clean: --dry-run; tokens: --json");
    print("Rules: QED001-QED012 cover hygiene, debug, errors, types, network, cache, secrets, env, UI and DDL.");
    print("  QED013 checks Atlas helpers; QED005 covers selected Python/Go timeouts;");
    print("  QED014 checks Python bare except; QED015 checks Rust unwrap; QED016 checks tier complexity.");
    print("Config: .qedrc.json supports tier, stack, rules and customRules (see schema/qedrc.schema.json).");
    print("  --target | -t <dir> selects target_dir for commands other than ci and exec");
    print("  --help | -h, --version | -v (exec forwards its arguments unchanged; optional -- separates them)");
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
    return runInit(targetDir, {
      explore: true,
      dryRun: true,
      harness: parsed.explicitHarness,
    }) || 0;
  }

  if (command === "hook") return runHookCommand(targetDir, { force: parsed.force });
  if (command === "update" || command === "upgrade" || command === "sync") {
    return runUpdate(targetDir, { global: parsed.global, force: parsed.force });
  }
  if (command === "clean" || command === "prune") {
    return runClean(targetDir, { dryRun: parsed.dryRun });
  }
  if (command === "doctor") return runDoctor(targetDir);
  if (command === "test") {
    return runAllTests(targetDir, { e2e: parsed.e2e, allPlatforms: parsed.allPlatforms, config: parsed.explicitConfig });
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
