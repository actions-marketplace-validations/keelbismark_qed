"use strict";

const fs = require("node:fs");
const path = require("node:path");
const os = require("node:os");
const { readTextSafe, parseJsonSafe } = require("../output");

function detectProjectStack(targetDir) {
  const stack = {
    languages: [],
    packageManager: null,
    jsPackageManager: null,
    pythonPackageManager: null,
    frameworks: [],
    testRunners: [],
    entrypoints: [],
    ignorePatterns: ["dist/**", "build/**", "coverage/**", "vendor/**"],
  };

  const has = (f) => fs.existsSync(path.join(targetDir, f));

  if (has("package.json")) {
    const hasTs = has("tsconfig.json") || has("tsconfig.base.json");
    stack.languages.push(hasTs ? "TypeScript" : "JavaScript");
    stack.ignorePatterns.push("node_modules/**", ".next/**", ".nuxt/**", ".turbo/**");

    if (has("pnpm-lock.yaml")) stack.jsPackageManager = "pnpm";
    else if (has("yarn.lock")) stack.jsPackageManager = "yarn";
    else if (has("bun.lock") || has("bun.lockb")) stack.jsPackageManager = "bun";
    else if (has("package-lock.json")) stack.jsPackageManager = "npm";

    const rawPkg = readTextSafe(path.join(targetDir, "package.json"));
    const parsed = rawPkg ? parseJsonSafe(rawPkg) : { ok: false };
    if (parsed.ok && parsed.data) {
      const pkg = parsed.data;
      const deps = { ...pkg.dependencies, ...pkg.devDependencies };
      if (deps["next"]) stack.frameworks.push("Next.js");
      if (deps["vite"]) stack.frameworks.push("Vite");
      if (deps["react"]) stack.frameworks.push("React");
      if (deps["vue"]) stack.frameworks.push("Vue");
      if (deps["svelte"]) stack.frameworks.push("Svelte");
      if (deps["@angular/core"]) stack.frameworks.push("Angular");
      if (deps["express"]) stack.frameworks.push("Express");
      if (deps["nestjs"] || deps["@nestjs/core"]) stack.frameworks.push("NestJS");
      if (deps["fastify"]) stack.frameworks.push("Fastify");
      if (deps["hono"]) stack.frameworks.push("Hono");

      if (deps["vitest"]) stack.testRunners.push("Vitest");
      if (deps["jest"]) stack.testRunners.push("Jest");
      if (deps["@playwright/test"]) stack.testRunners.push("Playwright");
      if (deps["cypress"]) stack.testRunners.push("Cypress");
      if (deps["mocha"]) stack.testRunners.push("Mocha");

      if (pkg.scripts && pkg.scripts.test && pkg.scripts.test.includes("node --test")) {
        if (!stack.testRunners.includes("Node Test Runner")) {
          stack.testRunners.push("Node Test Runner");
        }
      }

      if (pkg.main) stack.entrypoints.push(pkg.main);
      if (pkg.bin) {
        if (typeof pkg.bin === "string") stack.entrypoints.push(pkg.bin);
        else Object.values(pkg.bin).forEach((b) => stack.entrypoints.push(b));
      }
    }
  }

  if (has("go.mod")) {
    stack.languages.push("Go");
    stack.testRunners.push("go test");
    if (has("main.go")) stack.entrypoints.push("main.go");
  }

  if (has("Cargo.toml")) {
    stack.languages.push("Rust");
    stack.ignorePatterns.push("target/**");
    stack.testRunners.push("cargo test");
    if (has("src/main.rs")) stack.entrypoints.push("src/main.rs");
    if (has("src/lib.rs")) stack.entrypoints.push("src/lib.rs");
  }

  if (has("pyproject.toml") || has("requirements.txt") || has("Pipfile") || has("setup.py")) {
    stack.languages.push("Python");
    stack.ignorePatterns.push(".venv/**", "venv/**", "__pycache__/**", "*.pyc", ".pytest_cache/**");
    if (has("uv.lock")) stack.pythonPackageManager = "uv";
    else if (has("poetry.lock")) stack.pythonPackageManager = "poetry";
    else if (has("Pipfile.lock")) stack.pythonPackageManager = "pipenv";
    else if (has("requirements.txt")) stack.pythonPackageManager = "pip";

    if (has("pytest.ini") || has(".pytest_cache") || has("tests")) stack.testRunners.push("pytest");
    if (has("main.py")) stack.entrypoints.push("main.py");
    if (has("app.py")) stack.entrypoints.push("app.py");
    if (has("app/main.py")) stack.entrypoints.push("app/main.py");
  }

  if (stack.entrypoints.length === 0) {
    const candidates = [
      "src/index.ts", "src/index.js", "src/main.ts", "src/main.js", "src/App.tsx",
      "index.ts", "index.js", "main.py", "app.py", "main.go",
    ];
    for (const c of candidates) {
      if (has(c)) {
        stack.entrypoints.push(c);
        break;
      }
    }
  }

  // Preserve the legacy single-manager field while keeping ecosystem decisions independent.
  stack.packageManager = has("package.json") ? (stack.jsPackageManager || "npm") : stack.pythonPackageManager;
  stack.entrypoints = [...new Set(stack.entrypoints)];
  return stack;
}

function detectProjectHarnesses(targetDir) {
  const localHarnesses = [];
  const hasGeminiExt = fs.existsSync(path.join(targetDir, "gemini-extension.json"));
  const checks = [
    { harness: hasGeminiExt ? "gemini" : "antigravity", file: "GEMINI.md" },
    { harness: "cursor", file: ".cursorrules" },
    { harness: "cursor", file: ".cursor/rules/00-constitution.mdc" },
    { harness: "claude", file: "CLAUDE.md" },
    { harness: "cline", file: ".clinerules" },
    { harness: "roo", file: ".roomodes" },
    { harness: "windsurf", file: ".windsurfrules" },
    { harness: "copilot", file: ".github/copilot-instructions.md" },
    { harness: "codex", file: "CODEX.md" },
    { harness: "codex", file: "AGENTS.md" },
    { harness: "deepseek", file: ".deepseekrules" },
    { harness: "deepseek", file: "DEEPSEEK.md" },
    { harness: "opencode", file: "opencode.json" },
    { harness: "aider", file: ".aider.conf.yml" },
    { harness: "kimi", file: "KIMI.md" },
    { harness: "pi", file: "PI.md" },
    { harness: "hermes", file: "HERMES.md" },
    { harness: "muse", file: "MUSE.md" },
    { harness: "devin", file: "DEVIN.md" },
    { harness: "droid", file: "DROID.md" },
    { harness: "grok", file: "GROK.md" },
    { harness: "qwen", file: "QWEN.md" },
  ];

  for (const c of checks) {
    if (fs.existsSync(path.join(targetDir, c.file)) && !localHarnesses.includes(c.harness)) {
      localHarnesses.push(c.harness);
    }
  }

  const globalHarnesses = [];
  const home = os.homedir();
  if (fs.existsSync(path.join(home, ".gemini", "GEMINI.md"))) globalHarnesses.push("antigravity");
  if (fs.existsSync(path.join(home, ".cursorrules")) || fs.existsSync(path.join(home, ".cursor"))) globalHarnesses.push("cursor");
  if (fs.existsSync(path.join(home, ".claude", "CLAUDE.md")) || fs.existsSync(path.join(home, ".claude.json"))) globalHarnesses.push("claude");
  if (fs.existsSync(path.join(home, ".codex"))) globalHarnesses.push("codex");

  return { localHarnesses, globalHarnesses };
}

function extractHelperSymbols(filePath, ext) {
  const content = readTextSafe(filePath);
  if (!content) return [];

  const symbols = [];
  for (const line of content.split("\n")) {
    const trimmed = line.trim();
    if (ext === ".ts" || ext === ".js" || ext === ".tsx" || ext === ".jsx") {
      const fnMatch = trimmed.match(/^export\s+(?:async\s+)?function\s+([A-Za-z0-9_]+)/);
      if (fnMatch) symbols.push(fnMatch[1]);
      const constMatch = trimmed.match(/^export\s+const\s+([A-Za-z0-9_]+)\s*=\s*(?:async\s*)?\(/);
      if (constMatch) symbols.push(constMatch[1]);
      const classMatch = trimmed.match(/^export\s+class\s+([A-Za-z0-9_]+)/);
      if (classMatch) symbols.push(classMatch[1]);
    } else if (ext === ".py") {
      const pyMatch = trimmed.match(/^def\s+([A-Za-z0-9_]+)\s*\(/);
      if (pyMatch && !pyMatch[1].startsWith("_")) symbols.push(pyMatch[1]);
    } else if (ext === ".go") {
      const goMatch = trimmed.match(/^func\s+([A-Z][A-Za-z0-9_]+)\s*\(/);
      if (goMatch) symbols.push(goMatch[1]);
    } else if (ext === ".rs") {
      const rsMatch = trimmed.match(/^pub\s+(?:async\s+)?fn\s+([A-Za-z0-9_]+)/);
      if (rsMatch) symbols.push(rsMatch[1]);
    }
    if (symbols.length >= 10) break;
  }
  return symbols;
}

function discoverExistingHelpers(targetDir) {
  const HELPER_DIR_NAMES = new Set(["utils", "util", "helpers", "helper", "lib", "common", "shared", "pkg", "tools"]);
  const CODE_EXTS = new Set([".ts", ".js", ".tsx", ".jsx", ".go", ".py", ".rs"]);
  const SKIP_DIRS = new Set(["node_modules", "dist", "build", "target", "vendor", ".git", ".venv"]);
  const helpers = [];

  function readDirEntries(dir) {
    try {
      return fs.readdirSync(dir, { withFileTypes: true });
    } catch (err) {
      if (err && (err.code === "ENOENT" || err.code === "EACCES" || err.code === "ENOTDIR")) return [];
      throw err;
    }
  }

  function collectHelperFiles(dir, depth = 0) {
    if (depth > 8 || helpers.length >= 25) return;
    for (const ent of readDirEntries(dir)) {
      if (helpers.length >= 25) break;
      const fullPath = path.join(dir, ent.name);
      if (ent.isDirectory()) {
        const name = ent.name.toLowerCase();
        if (!ent.name.startsWith(".") && !SKIP_DIRS.has(name)) collectHelperFiles(fullPath, depth + 1);
        continue;
      }
      if (!ent.isFile()) continue;
      const ext = path.extname(ent.name);
      if (!CODE_EXTS.has(ext) || ent.name.includes(".test.") || ent.name.includes(".spec.")) continue;
      const relPath = path.relative(targetDir, fullPath).replace(/\\/g, "/");
      const symbols = extractHelperSymbols(fullPath, ext);
      if (symbols.length > 0) helpers.push({ file: relPath, symbols });
    }
  }

  function scan(currentDir, depth) {
    if (depth > 4 || helpers.length >= 25) return;
    for (const ent of readDirEntries(currentDir)) {
      if (!ent.isDirectory()) continue;
      const dName = ent.name.toLowerCase();
      if (dName.startsWith(".") || SKIP_DIRS.has(dName)) continue;

      if (HELPER_DIR_NAMES.has(dName)) {
        collectHelperFiles(path.join(currentDir, ent.name));
      } else {
        scan(path.join(currentDir, ent.name), depth + 1);
      }
    }
  }

  scan(targetDir, 0);
  return helpers;
}

function discoverAtlasEntries(targetDir) {
  const CODE_EXTS = new Set([".ts", ".tsx", ".js", ".jsx", ".mjs", ".cjs", ".py", ".go", ".rs"]);
  const SKIP_DIRS = new Set([".git", ".qed", "node_modules", "dist", "build", "target", "vendor", "coverage", ".next", ".venv", "venv"]);
  const entries = [];
  let visitedFiles = 0;
  const MAX_FILES = 5000;
  function walk(dir) {
    if (visitedFiles >= MAX_FILES) return;
    let children;
    try { children = fs.readdirSync(dir, { withFileTypes: true }); } catch (err) {
      if (err && ["ENOENT", "EACCES", "ENOTDIR"].includes(err.code)) return;
      throw err;
    }
    for (const ent of children) {
      if (visitedFiles >= MAX_FILES) break;
      const full = path.join(dir, ent.name);
      if (ent.isDirectory()) {
        if (!SKIP_DIRS.has(ent.name.toLowerCase()) && !ent.name.startsWith(".")) walk(full);
      } else if (ent.isFile()) {
        visitedFiles++;
        if (!CODE_EXTS.has(path.extname(ent.name).toLowerCase()) || /\.(?:test|spec)\./i.test(ent.name)) continue;
        const rel = path.relative(targetDir, full).split(path.sep).join("/");
        const symbols = extractHelperSymbols(full, path.extname(ent.name).toLowerCase());
        if (symbols.length) entries.push({ file: rel, symbols });
      }
    }
  }
  walk(targetDir);
  return entries.sort((a, b) => a.file.localeCompare(b.file));
}

function analyzeComplexityAndDebt(targetDir) {
  const CODE_EXTS = new Set([".ts", ".js", ".tsx", ".jsx", ".go", ".py", ".rs", ".c", ".cpp", ".h", ".java"]);
  const IGNORE_DIRS = new Set([
    "node_modules", "dist", "build", "target", "vendor", ".git", ".venv", "venv", "__pycache__",
    "coverage", ".next", ".nuxt", ".turbo", ".cache",
  ]);
  const ENTERPRISE_LAYERS = new Set(["repositories", "usecases", "domain", "factories", "controllers", "entities"]);

  let totalFiles = 0;
  let totalSloc = 0;
  let maxDepth = 0;
  let testFilesCount = 0;
  let largestFile = { relPath: "", lines: 0 };
  const enterpriseDirs = [];

  function scan(currentDir, currentDepth) {
    if (currentDepth > maxDepth) maxDepth = currentDepth;
    let entries;
    try {
      entries = fs.readdirSync(currentDir, { withFileTypes: true });
    } catch (err) {
      if (err && (err.code === "ENOENT" || err.code === "EACCES" || err.code === "ENOTDIR")) return;
      throw err;
    }

    for (const ent of entries) {
      if (ent.isDirectory()) {
        const dName = ent.name.toLowerCase();
        if (IGNORE_DIRS.has(dName) || dName.startsWith(".")) continue;
        if (ENTERPRISE_LAYERS.has(dName)) enterpriseDirs.push(dName);
        scan(path.join(currentDir, ent.name), currentDepth + 1);
      } else if (ent.isFile()) {
        const ext = path.extname(ent.name);
        const isTest = ent.name.includes(".test.") || ent.name.includes(".spec.") || ent.name.startsWith("test_") || ent.name.endsWith("_test.go");
        if (isTest) testFilesCount++;

        if (CODE_EXTS.has(ext)) {
          totalFiles++;
          const fullPath = path.join(currentDir, ent.name);
          const content = readTextSafe(fullPath);
          if (content === null) continue;
          const lines = content.split("\n").filter((l) => l.trim().length > 0).length;
          totalSloc += lines;
          if (lines > largestFile.lines) {
            largestFile = { relPath: path.relative(targetDir, fullPath).replace(/\\/g, "/"), lines };
          }
        }
      }
    }
  }

  scan(targetDir, 0);

  let tier = "tier1-utility";
  let tierName = "Tier 1 (Utility / CLI / Script)";
  let tierMaxLines = 600;

  if (totalSloc > 20000) {
    tier = "tier3-platform";
    tierName = "Tier 3 (Core Platform / Multi-tenant)";
    tierMaxLines = 1500;
  } else if (totalSloc > 1500) {
    tier = "tier2-service";
    tierName = "Tier 2 (Service / Application / Modular Library)";
    tierMaxLines = 1000;
  }

  const findings = [];
  const avgSloc = totalFiles > 0 ? Math.round(totalSloc / totalFiles) : 0;

  if (tier === "tier1-utility" && (maxDepth >= 4 || enterpriseDirs.length > 0)) {
    findings.push({
      type: "bloat",
      severity: "warn",
      title: "Unearned Enterprise Bloat",
      detail: `Small codebase (${totalSloc} SLOC across ${totalFiles} files) contains premature layers (${enterpriseDirs.join(", ") || "depth " + maxDepth}). Violates Invariant 2 (Earned Complexity). Suggestion: flatten into simple functions before creating abstract hierarchies.`,
    });
  }

  if (largestFile.lines > 1000) {
    findings.push({
      type: "god-file",
      severity: "warn",
      title: "Oversized Monolith Module",
      detail: `'${largestFile.relPath}' contains ${largestFile.lines} lines. Violates 3 AM test readability. Suggestion: decouple into focused leaf modules or subcomponents.`,
    });
  } else if (largestFile.lines > 500 && totalSloc > 0 && largestFile.lines / totalSloc > 0.4) {
    findings.push({
      type: "god-file",
      severity: "warn",
      title: "God-File Concentration",
      detail: `'${largestFile.relPath}' holds ${Math.round((largestFile.lines / totalSloc) * 100)}% of the entire codebase logic (${largestFile.lines} lines). Decouple core logic from routes/wrappers.`,
    });
  }

  if (totalSloc > 300 && testFilesCount === 0) {
    findings.push({
      type: "test-gap",
      severity: "warn",
      title: "Zero Test Verification Net",
      detail: `No automated test files detected for ${totalSloc} SLOC. Violates Invariant 5 (Verification Gate). Suggestion: add failing reproduction tests before editing business contracts.`,
    });
  }

  return {
    tier,
    tierName,
    tierMaxLines,
    totalFiles,
    totalSloc,
    avgSloc,
    maxDepth,
    largestFile,
    testFilesCount,
    findings,
  };
}

module.exports = {
  detectProjectStack,
  detectProjectHarnesses,
  discoverExistingHelpers,
  discoverAtlasEntries,
  analyzeComplexityAndDebt,
};
