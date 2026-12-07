"use strict";

const fs = require("node:fs");
const path = require("node:path");
const os = require("node:os");
const { performance } = require("node:perf_hooks");
const { colors, print } = require("../output");
const { ADAPTER_CATALOG, getInstallFiles, resolveHarnessName } = require("../init/catalog");
const {
  detectProjectStack,
  detectProjectHarnesses,
  discoverExistingHelpers,
  discoverAtlasEntries,
  analyzeComplexityAndDebt,
} = require("../init/analyzer");
const {
  generateProjectBrief,
  printBriefForConsole,
  injectReadmeBadge,
  writeQedrc,
  installMatchingAdapters,
} = require("../init/brief");
const { installGitHooks } = require("./hooks");

function runClean(targetDir) {
  const absTarget = path.resolve(targetDir);
  print(`\n==========================================================`);
  print(` Q.E.D. Root Hygiene & Adapter Pruning Engine`);
  print(` Evidence Before Assertions`);
  print(`==========================================================`);
  print(`Target: ${absTarget}\n`);

  const STRAY_DIRS = [
    ".antigravity-plugin", ".claude-plugin", ".cursor-plugin", ".codex-plugin",
    ".hermes-plugin", ".muse-plugin", ".devin-plugin", ".grok-plugin",
    ".cursor", ".claude", ".gemini", ".droid", ".kimi", ".pi", ".windsurf", ".opencode",
  ];
  const STRAY_FILES = [
    ".cursorrules", "AGENTS.md", "CLAUDE.md", "CODEX.md", "GEMINI.md",
    "DEEPSEEK.md", ".deepseekrules", ".clinerules", ".roomodes", ".windsurfrules",
    "KIMI.md", ".kimirules", "PI.md", "HERMES.md", "MUSE.md", "DEVIN.md",
    "DROID.md", "GROK.md", "QWEN.md", "opencode.json", ".aider.conf.yml", ".aider.conventions.md",
  ];

  let prunedCount = 0;
  for (const d of STRAY_DIRS) {
    const fullPath = path.join(absTarget, d);
    if (!fs.existsSync(fullPath)) continue;
    try {
      fs.rmSync(fullPath, { recursive: true, force: true });
      print(colors.yellow(`  [-] Pruned directory: ${d}/`));
      prunedCount++;
    } catch (err) {
      print(colors.red(`  [!] Failed to prune ${d}/: ${err.message}`));
    }
  }

  for (const f of STRAY_FILES) {
    const fullPath = path.join(absTarget, f);
    if (!fs.existsSync(fullPath)) continue;
    try {
      fs.unlinkSync(fullPath);
      print(colors.yellow(`  [-] Pruned file: ${f}`));
      prunedCount++;
    } catch (err) {
      print(colors.red(`  [!] Failed to prune ${f}: ${err.message}`));
    }
  }

  if (prunedCount === 0) {
    print(colors.green("✓ Root is already pristine. Zero stray adapter clutter found."));
  } else {
    print(colors.green(`\n✓ Successfully pruned ${prunedCount} stray adapter artifact(s).`));
    print(colors.gray("  Kept intact: .qed/BRIEF.md, .qedrc.json, and git hooks."));
  }
}

function resolveSelectedHarnesses(options, harnessProbe) {
  if (options.harness) {
    const resolved = resolveHarnessName(options.harness);
    if (resolved === "all") return Object.keys(ADAPTER_CATALOG);
    if (ADAPTER_CATALOG[resolved]) return [resolved];
  }
  if (options.explore) {
    return harnessProbe.localHarnesses.length > 0
      ? harnessProbe.localHarnesses
      : harnessProbe.globalHarnesses;
  }
  return harnessProbe.localHarnesses;
}

function ensureReceiptIgnored(targetDir) {
  const ignorePath = path.join(targetDir, ".gitignore");
  let content = "";
  try {
    content = fs.readFileSync(ignorePath, "utf8");
  } catch (err) {
    if (err.code !== "ENOENT") throw err;
  }
  const rule = "/.qed/receipt.json";
  if (content.split(/\r?\n/).some((line) => line.trim() === rule || line.trim() === ".qed/receipt.json")) return;
  const separator = content.length > 0 && !content.endsWith("\n") ? "\n" : "";
  fs.writeFileSync(ignorePath, `${content}${separator}${rule}\n`, "utf8");
}

function updateAtlasBrief(targetDir, helpers) {
  const briefPath = path.join(targetDir, ".qed", "BRIEF.md");
  let brief;
  try { brief = fs.readFileSync(briefPath, "utf8"); } catch (err) {
    if (err && err.code === "ENOENT") return false;
    throw err;
  }
  const heading = "## 4. Anti-Duplication Atlas (Existing Helpers & Utilities)";
  const section = [heading, "> [!IMPORTANT]", "> **SEARCH BEFORE YOU CREATE**: Check this inventory before creating any new helper, utility function, or wrapper. Never duplicate existing abstractions.", "", ...(helpers.length ? helpers.flatMap((h) => [`### \`${h.file}\``, `- Symbols: \`${h.symbols.join("`, `")}\``]) : ["*No centralized utility modules detected. Keep new helpers strictly flat and idiomatic.*"]), ""].join("\n");
  const start = brief.indexOf(heading);
  if (start < 0) return false;
  const next = brief.indexOf("\n## ", start + heading.length);
  const updated = next < 0 ? brief.slice(0, start) + section : brief.slice(0, start) + section + brief.slice(next + 1);
  fs.writeFileSync(briefPath, updated, "utf8");
  return true;
}

function runInit(targetDir, options = {}) {
  if (options.atlasOnly) {
    const absTarget = path.resolve(targetDir);
    const helpers = discoverAtlasEntries(absTarget);
    if (options.dryRun) {
      print(`Atlas discovery dry run: ${helpers.length} reusable module(s) in ${absTarget}`);
      return 0;
    }
    const atlasDir = path.join(absTarget, ".qed");
    fs.mkdirSync(atlasDir, { recursive: true });
    const atlas = { version: 1, generatedAt: new Date().toISOString(), files: helpers };
    fs.writeFileSync(path.join(atlasDir, "atlas.json"), JSON.stringify(atlas, null, 2) + "\n", "utf8");
    updateAtlasBrief(absTarget, discoverExistingHelpers(absTarget));
    print(colors.green(`Generated .qed/atlas.json (${helpers.length} module(s)).`));
    return 0;
  }
  if (options.global && !options.explore) {
    const name = resolveHarnessName(options.harness);
    if (!name || (name !== "all" && !ADAPTER_CATALOG[name])) {
      print(colors.red("Global initialization requires a valid --harness <name|all>."));
      return 1;
    }
    const harnesses = name === "all" ? Object.keys(ADAPTER_CATALOG) : [name];
    const home = os.homedir();
    // harnesses.json declares explicit, collision-free global paths (verified by
    // scripts/build-adapters.js); this runtime check is a defensive second line.
    const destinations = new Map();
    const existing = [];
    for (const harness of harnesses) {
      for (const file of getInstallFiles(harness, { global: true, lite: options.lite })) {
        const owner = destinations.get(file.dest);
        if (owner && owner.src !== file.src) {
          print(colors.red(`Conflicting global destination ~/${file.dest} (${owner.harness} vs ${harness}); no files installed.`));
          return 1;
        }
        destinations.set(file.dest, { harness, src: file.src });
        if (fs.existsSync(path.join(home, file.dest))) existing.push(file.dest);
      }
    }
    if (existing.length > 0 && !options.force) {
      print(colors.red(`Global destination(s) already exist: ${existing.map((d) => `~/${d}`).join(", ")}`));
      print(colors.gray("  Re-run with --force to overwrite, or use 'qed update --global' to refresh installed files."));
      return 1;
    }
    if (options.dryRun) {
      print(`Global installation dry run: ${harnesses.join(", ")} in ${home}`);
      return 0;
    }
    const installed = installMatchingAdapters(home, harnesses, options);
    print(`Installed ${installed.length} global adapter file(s) in ${home}.`);
    return installed.length ? 0 : 1;
  }
  const t0 = performance.now();
  const absTarget = path.resolve(targetDir);

  const stack = detectProjectStack(absTarget);
  const complexity = analyzeComplexityAndDebt(absTarget);
  const helpers = discoverExistingHelpers(absTarget);
  const harnessProbe = detectProjectHarnesses(absTarget);
  const selectedHarnesses = resolveSelectedHarnesses(options, harnessProbe);

  if (options.explore) {
    printBriefForConsole(absTarget, stack, complexity, helpers, selectedHarnesses);
    print(colors.gray("  [READ-ONLY RECONNAISSANCE] No disk files or git state were modified."));
    print(colors.gray("  Run 'qed init' to apply configuration, install matching adapters, and enable hooks.\n"));
    return;
  }

  print(colors.cyan("=========================================================="));
  print(colors.cyan(" Q.E.D. Project Authorization & Onboarding Engine"));
  print(colors.gray(" Quod Erat Demonstrandum: Evidence Before Assertions"));
  print(colors.cyan("=========================================================="));
  print(colors.gray(`Target: ${absTarget}\n`));

  print(colors.bold("[1/6] Stack Telemetry"));
  print(`  Languages: ${stack.languages.join(", ") || "Generic / Polyglot"}`);
  if (stack.packageManager) print(`  Package Manager: ${stack.packageManager}`);
  if (stack.frameworks.length > 0) print(`  Frameworks: ${stack.frameworks.join(", ")}`);
  if (stack.entrypoints.length > 0) print(`  Discovered Entrypoint: ${stack.entrypoints.join(", ")}`);

  print(`\n${colors.bold("[2/6] Earned Complexity Profile")}`);
  print(`  Classified Tier: ${colors.cyan(complexity.tierName)}`);
  print(`  Code Volume: ${complexity.totalSloc.toLocaleString()} SLOC across ${complexity.totalFiles} files`);
  print(`  Code Density: ~${complexity.avgSloc} SLOC/file (Max Nesting Depth: ${complexity.maxDepth})`);
  print(`  Recommended Churn Ceiling: <= ${complexity.tierMaxLines} lines`);

  print(`\n${colors.bold("[3/6] Pre-Q.E.D. Architectural Findings")}`);
  if (complexity.findings.length === 0) {
    print(colors.green("  ✓ Clean Baseline: No god-files or premature layer bloat detected."));
  } else {
    for (const f of complexity.findings) {
      print(`  ${colors.yellow("[!WARN]")} ${colors.bold(f.title)}: ${f.detail}`);
    }
  }

  print(`\n${colors.bold("[4/6] Anti-Duplication Atlas")}`);
  if (helpers.length === 0) {
    print(colors.gray("  No centralized utility modules detected. New helpers must be kept flat."));
  } else {
    print(`  Discovered ${helpers.length} utility module(s) with reusable helpers:`);
    for (const h of helpers.slice(0, 5)) {
      const symList = h.symbols.slice(0, 3).join(", ") + (h.symbols.length > 3 ? `... (+${h.symbols.length - 3})` : "");
      print(`    - ${colors.cyan(h.file)}: ${symList}`);
    }
  }

  print(`\n${colors.bold("[5/6] Reconnaissance Brief & Configuration")}`);
  if (options.dryRun) {
    print(colors.yellow("  [DRY RUN] Skipping file writes."));
  } else {
    const qedDir = path.join(absTarget, ".qed");
    fs.mkdirSync(qedDir, { recursive: true });
    ensureReceiptIgnored(absTarget);
    const atlas = { version: 1, generatedAt: new Date().toISOString(), files: discoverAtlasEntries(absTarget) };
    fs.writeFileSync(path.join(qedDir, "atlas.json"), JSON.stringify(atlas, null, 2) + "\n", "utf8");
    const briefContent = generateProjectBrief(absTarget, stack, complexity, helpers, selectedHarnesses);
    fs.writeFileSync(path.join(qedDir, "BRIEF.md"), briefContent, "utf8");
    print(colors.green("  [+] Generated: .qed/BRIEF.md (Situational awareness armed for AI agents at Turn 0)"));

    const qedrcRes = writeQedrc(absTarget, stack, complexity, options);
    if (qedrcRes.created) {
      print(colors.green(`  [+] Created: .qedrc.json (Configured for ${complexity.tier})`));
    } else {
      print(colors.yellow("  [!] Preserved existing: .qedrc.json (use --force to overwrite)"));
    }

    if (selectedHarnesses.length === 0) {
      print(colors.gray("  No local AI harness files detected in project."));
      print(colors.gray("  (Global user profile adapters are active; pass --harness <name> for project-level overrides)"));
    } else {
      installMatchingAdapters(absTarget, selectedHarnesses, options);
      for (const h of selectedHarnesses) {
        const cat = ADAPTER_CATALOG[h];
        if (cat) print(colors.green(`  [+] Installed Adapter: ${cat.name}`));
      }
    }

    if (options.badge && injectReadmeBadge(absTarget)) {
      print(colors.green("  [+] Updated: README.md with Q.E.D. Standard verification badge"));
    }
  }

  print(`\n${colors.bold("[6/6] Git Verification Gate")}`);
  const gitDir = path.join(absTarget, ".git");
  if (fs.existsSync(gitDir)) {
    if (!options.dryRun) {
      installGitHooks(path.join(gitDir, "hooks"));
      print(colors.green("  [+] Installed: .git/hooks/pre-commit (qed check)"));
      print(colors.green("  [+] Installed: .git/hooks/pre-push (qed test)"));
    } else {
      print(colors.yellow("  [DRY RUN] Git hooks installation skipped."));
    }
  } else {
    print(colors.gray("  Git repository not detected; git hooks skipped (run 'git init && qed hook' later)"));
  }

  const duration = (performance.now() - t0).toFixed(1);
  print("\n----------------------------------------------------------");
  print(colors.green(`✓ Q.E.D. Initialized successfully in ${duration}ms.`));
  print(colors.gray("  Run 'qed check' or 'qed doctor' to verify repository health."));
  if (!options.badge) {
    print(colors.gray("  Tip: Pass --badge to display the Q.E.D. verification shield in README.md."));
  }
}

module.exports = {
  runInit,
  runClean,
};
