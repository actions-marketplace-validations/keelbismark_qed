"use strict";

const fs = require("node:fs");
const path = require("node:path");
const { UI_EXTENSIONS } = require("../config");
const { readTextSafe } = require("../output");
const { normalizePath } = require("../baseline");
const { stripCommentsPreservingStrings, FileSuppressionMap, maskCodeStringsAndComments } = require("../lexer");

const FETCH_CHECK_EXTS = new Set([".ts", ".tsx", ".js", ".jsx", ".mjs", ".cjs", ".vue", ".svelte"]);
const JS_TS_EXTS = new Set([".ts", ".tsx", ".js", ".jsx", ".mjs", ".cjs", ".vue", ".svelte"]);
const DEFAULT_SCRATCH_PATTERNS = [
  /^temp_/i,
  /^scratch/i,
  /\.tmp$/i,
  /\.log$/i,
  /^test_dump/i,
  /^debug_/i,
];

function compileSafeRegex(pattern, flags = "") {
  if (pattern instanceof RegExp) return pattern;
  if (typeof pattern !== "string") return null;
  try {
    return new RegExp(pattern, flags);
  } catch (err) {
    return err instanceof SyntaxError ? null : null;
  }
}

function checkPristineRoot(linter) {
  if (linter.getRuleSeverity("QED001") === "off") return;
  if (!fs.existsSync(linter.targetDir)) return;

  const customPatterns = (linter.config.scratchPatterns || [])
    .map((p) => compileSafeRegex(p, "i"))
    .filter(Boolean);
  const suspiciousPatterns = [...DEFAULT_SCRATCH_PATTERNS, ...customPatterns];

  let entries;
  try {
    entries = fs.readdirSync(linter.targetDir, { withFileTypes: true });
  } catch (err) {
    if (err && (err.code === "ENOENT" || err.code === "EACCES")) return;
    throw err;
  }

  for (const entry of entries) {
    if (!entry.isFile()) continue;
    if (linter.selectedFiles && !linter.selectedFiles.has(path.resolve(linter.targetDir, entry.name))) continue;
    for (const pattern of suspiciousPatterns) {
      if (pattern.test(entry.name)) {
        linter.addViolation(
          "QED001/PRISTINE_ROOT",
          `Temporary scratch file discovered in repository root: "${entry.name}"`,
          path.join(linter.targetDir, entry.name),
          null,
          null,
          "Move scratch files to a local ignored directory or delete before committing."
        );
        break;
      }
    }
  }
}

/**
 * Splits a fetch(...) invocation at top-level argument boundaries from masked source
 * so nested calls like fetch(buildUrl(a, b)) or multi-line option objects parse accurately.
 */
function findFetchCallsWithoutSignal(maskedContent, rawContent = maskedContent) {
  const findings = [];
  const fetchRx = /(?:^|[^\w$.])(?:(?:window|globalThis|self)\.)?fetch\s*\(/g;
  let match;

  while ((match = fetchRx.exec(maskedContent)) !== null) {
    // Skip function declarations: `function fetch(...)` or `async function fetch(...)`
    const prefix = maskedContent.slice(Math.max(0, match.index - 20), match.index + match[0].length);
    if (/\bfunction\s+(?:window\.|globalThis\.|self\.)?fetch\s*\($/.test(prefix)) continue;

    const openParenIdx = match.index + match[0].length - 1;
    let depthParen = 1;
    let depthBrace = 0;
    let depthBracket = 0;
    const args = [];
    let argStart = openParenIdx + 1;
    let closeParenIdx = -1;

    for (let i = openParenIdx + 1; i < maskedContent.length; i++) {
      const ch = maskedContent[i];
      if (ch === "(") depthParen++;
      else if (ch === ")") {
        depthParen--;
        if (depthParen === 0) {
          const tail = maskedContent.slice(argStart, i).trim();
          const hasUnmaskedArg =
            tail.length > 0 || stripCommentsPreservingStrings(rawContent.slice(argStart, i), ".ts").trim().length > 0;
          if (hasUnmaskedArg || args.length > 0) args.push(tail);
          closeParenIdx = i;
          break;
        }
      } else if (ch === "{") depthBrace++;
      else if (ch === "}") depthBrace = Math.max(0, depthBrace - 1);
      else if (ch === "[") depthBracket++;
      else if (ch === "]") depthBracket = Math.max(0, depthBracket - 1);
      else if (ch === "," && depthParen === 1 && depthBrace === 0 && depthBracket === 0) {
        args.push(maskedContent.slice(argStart, i).trim());
        argStart = i + 1;
      }
    }

    if (closeParenIdx === -1 || args.length === 0) continue;

    let isMissingSignal = false;
    if (args.length === 1) {
      isMissingSignal = true;
    } else {
      const secondArg = args[1];
      if (secondArg.startsWith("{") && secondArg.endsWith("}")) {
        const hasSignalProp = /\bsignal\b/.test(secondArg) || /\bAbortSignal\b/.test(secondArg);
        const hasSpread = /\.\.\./.test(secondArg);
        if (!hasSignalProp && !hasSpread) {
          isMissingSignal = true;
        }
      }
    }

    if (isMissingSignal) {
      const snippet = maskedContent.slice(match.index, Math.min(closeParenIdx + 1, match.index + 120)).trim();
      const lineNum = maskedContent.slice(0, openParenIdx).split("\n").length;
      findings.push({ lineNum, snippet });
    }
  }

  return findings;
}

function checkDebugStatements(linter, filePath, ext, lineNum, rawLine, maskedLine) {
  if (JS_TS_EXTS.has(ext)) {
    if (/(?:^|[^\w$])console\.(log|debug|dir|trace)\s*\(/.test(maskedLine)) {
      linter.addViolation(
        "QED002/ZERO_DEBUG",
        "Leftover console debug print statement found in production source.",
        filePath,
        lineNum,
        rawLine,
        "Use a structured logger (logger.info/debug) or remove before commit."
      );
    }
    if (/(?:^|[^\w$.])debugger(?:\s*;|\s*$)/.test(maskedLine)) {
      linter.addViolation(
        "QED002/ZERO_DEBUG",
        "Leftover debugger breakpoint found.",
        filePath,
        lineNum,
        rawLine,
        "Remove debugger statement."
      );
    }
  }

  if (ext === ".py" && /(?:^|[^\w$.])print\s*\(/.test(maskedLine)) {
    linter.addViolation(
      "QED002/ZERO_DEBUG",
      "Leftover print() call found in Python source.",
      filePath,
      lineNum,
      rawLine,
      "Use logging module instead of raw print()."
    );
  }

  if (ext === ".go" && /\bfmt\.Println\s*\(/.test(maskedLine)) {
    linter.addViolation(
      "QED002/ZERO_DEBUG",
      "Leftover fmt.Println() call found in Go source.",
      filePath,
      lineNum,
      rawLine,
      "Use a structured logger (slog/zap) or remove debug output."
    );
  }

  if (ext === ".rs" && /\bdbg!\s*\(/.test(maskedLine)) {
    linter.addViolation(
      "QED002/ZERO_DEBUG",
      "Leftover dbg!() macro found in Rust source.",
      filePath,
      lineNum,
      rawLine,
      "Use tracing/log macros or remove dbg!() before commit."
    );
  }
}

function checkUiLineRules(linter, filePath, lineNum, rawLine, maskedLine, suppressions) {
  // QED009: Semantic Links vs <div onClick>
  if (!suppressions.isIgnored("QED009", lineNum) && !linter.isRelaxedInContext("QED009", filePath)) {
    const hasContainerTag = /<(div|span|section)\b[^>]*onClick\s*=/i.test(maskedLine);
    const hasNavigationalHandler =
      /<(div|span|section)\s+[^>]*onClick\s*=\s*(?:["'][^"']*(?:navigate|router\.(?:push|replace)|window\.location|history\.(?:push|replace))|\{[^}]*(?:navigate|router\.(?:push|replace)|window\.location|history\.(?:push|replace)))/i.test(
        rawLine
      );
    if (hasContainerTag && hasNavigationalHandler) {
      linter.addViolation(
        "QED009/DIV_ONCLICK",
        "Navigational click handler on non-link container element (<div onClick>).",
        filePath,
        lineNum,
        rawLine,
        'Use semantic <a href="..."> or <Link href="..."> to support middle-click and bookmarks.'
      );
    }
  }

  // QED010: Blocked Paste (User-Hostile)
  if (!suppressions.isIgnored("QED010", lineNum)) {
    const hasPasteAttr = /\bonpaste\s*=/i.test(maskedLine);
    const blocksPaste =
      /onPaste\s*=\s*\{\s*(?:\([^)]*\)\s*=>\s*)?[a-zA-Z0-9_]*\.preventDefault\(\)/i.test(rawLine) ||
      /onpaste\s*=\s*["']return\s+false["']/i.test(rawLine);
    if (hasPasteAttr && blocksPaste) {
      linter.addViolation(
        "QED010/BLOCKED_PASTE",
        "Clipboard paste is blocked by onPaste.preventDefault().",
        filePath,
        lineNum,
        rawLine,
        "Remove onPaste block to support password managers and 2FA tokens."
      );
    }
  }
}

function checkLineRules(linter, filePath, ext, content, rawLines, maskedLines, suppressions, astHandledRules) {
  const isUi = UI_EXTENSIONS.has(ext);
  const isTsSfc = (ext === ".vue" || ext === ".svelte") && /<script\b[^>]*lang=["']ts["']/i.test(content);

  for (let i = 0; i < rawLines.length; i++) {
    const lineNum = i + 1;
    const line = rawLines[i];
    const maskedLine = maskedLines[i];

    if (/^\s*(\/\/|#|\/\*|\*|<!--|--)/.test(line)) continue;

    // QED002: Zero-Debug Print Invariant
    if (!suppressions.isIgnored("QED002", lineNum) && !linter.isRelaxedInContext("QED002", filePath)) {
      checkDebugStatements(linter, filePath, ext, lineNum, line, maskedLine);
    }

    // QED004: Anti-`as any` Cast (skipped if AST already verified)
    if (!astHandledRules.has("QED004") && !suppressions.isIgnored("QED004", lineNum) && !linter.isRelaxedInContext("QED004", filePath)) {
      if ((ext === ".ts" || ext === ".tsx" || isTsSfc) && /\bas\s+any\b/.test(maskedLine)) {
        linter.addViolation(
          "QED004/UNSAFE_CAST",
          "Loose 'as any' cast bypasses compile-time type safety.",
          filePath,
          lineNum,
          line,
          "Use typed interfaces, unknown with type-guards, or Zod schema validation."
        );
      }
    }

    // QED006: Unbounded Module-Level Cache
    if (!suppressions.isIgnored("QED006", lineNum)) {
      if (/(?:export\s+(?:const|let|var)\s+([a-zA-Z0-9_]*cache[a-zA-Z0-9_]*)\s*=\s*new\s+Map\s*\(\s*\))/i.test(maskedLine)) {
        linter.addViolation(
          "QED006/UNBOUNDED_CACHE",
          "Exported module-level unbounded Map causes memory leaks in long-running processes.",
          filePath,
          lineNum,
          line,
          "Use a bounded cache with maxSize and TTL (e.g. LRU cache)."
        );
      }
    }

    // QED007: Secret Leak Radar (evaluated against rawLine since secrets live in string literals)
    if (!suppressions.isIgnored("QED007", lineNum)) {
      let secretMatch = line.match(/(?:sk-(?:proj-)?[a-zA-Z0-9-_]{20,}|ghp_[a-zA-Z0-9]{30,}|AIza[0-9A-Za-z-_]{35})/);
      if (!secretMatch && linter.config.secretPatterns && linter.config.secretPatterns.length > 0) {
        for (const pattern of linter.config.secretPatterns) {
          const rx = compileSafeRegex(pattern);
          if (!rx) continue;
          const m = line.match(rx);
          if (m) {
            secretMatch = m;
            break;
          }
        }
      }
      if (secretMatch) {
        linter.addViolation(
          "QED007/SECRET_LEAK",
          "High-entropy API secret or private access token hardcoded in source.",
          filePath,
          lineNum,
          line.replace(secretMatch[0], "[REDACTED_SECRET]"),
          "Store secrets in environment variables (.env) and add to .env.example."
        );
      }
    }

    if (isUi) {
      checkUiLineRules(linter, filePath, lineNum, line, maskedLine, suppressions);
    }

    // QED012: SQL / DDL Specific Checks
    if (ext === ".sql" && !suppressions.isIgnored("QED012", lineNum)) {
      if (/CREATE\s+INDEX\s+(?!CONCURRENTLY\b)[a-zA-Z0-9_]+\s+ON/i.test(maskedLine)) {
        linter.addViolation(
          "QED012/DDL_UNSAFE",
          "CREATE INDEX without CONCURRENTLY locks the table against writes.",
          filePath,
          lineNum,
          line,
          "Use CREATE INDEX CONCURRENTLY to build indexes without table-locking."
        );
      }
    }
  }
}

function checkMultiLinePatterns(linter, filePath, ext, maskedContent, suppressions, astHandledRules, rawContent = maskedContent) {
  // QED003: Empty Catch Blocks
  if (!astHandledRules.has("QED003")) {
    const emptyCatchRegex = /catch\s*(?:\([^)]*\))?\s*\{\s*\}/g;
    let match;
    while ((match = emptyCatchRegex.exec(maskedContent)) !== null) {
      const lineNum = maskedContent.slice(0, match.index).split("\n").length;
      if (suppressions.isIgnored("QED003", lineNum) || linter.isRelaxedInContext("QED003", filePath)) continue;
      linter.addViolation(
        "QED003/EMPTY_CATCH",
        "Empty catch block silently swallows exceptions, hiding defects.",
        filePath,
        lineNum,
        match[0],
        "Handle with fallback, re-throw with cause (new Error('...', { cause })), or log at boundary."
      );
    }
  }

  // Python empty except
  if (ext === ".py") {
    const emptyExceptRegex = /except[ \t]+[a-zA-Z_][a-zA-Z0-9_.]*[ \t]*:[ \t]*(?:\n[ \t]*)?pass\b/g;
    let match;
    while ((match = emptyExceptRegex.exec(maskedContent)) !== null) {
      const lineNum = maskedContent.slice(0, match.index).split("\n").length;
      if (suppressions.isIgnored("QED003", lineNum) || linter.isRelaxedInContext("QED003", filePath)) continue;
      linter.addViolation(
        "QED003/EMPTY_CATCH",
        "Silent except: pass swallows errors without recovery.",
        filePath,
        lineNum,
        match[0],
        "Implement recovery logic, log structured error, or re-raise."
      );
    }
  }

  // QED005: Missing Fetch Deadline / Signal
  if (!astHandledRules.has("QED005") && FETCH_CHECK_EXTS.has(ext)) {
    for (const hit of findFetchCallsWithoutSignal(maskedContent, rawContent)) {
      if (suppressions.isIgnored("QED005", hit.lineNum) || linter.isRelaxedInContext("QED005", filePath)) continue;
      linter.addViolation(
        "QED005/MISSING_TIMEOUT",
        "fetch() without AbortSignal timeout/signal causes hanging connections.",
        filePath,
        hit.lineNum,
        hit.snippet,
        "Pass AbortSignal.timeout(ms) in options: fetch(url, { signal: AbortSignal.timeout(5000) })."
      );
    }
  }

  // QED011: Emoji Salad in UI buttons (checked once here for both single-line and multi-line)
  if (UI_EXTENSIONS.has(ext)) {
    const buttonEmojiRegex = /<button\b[^>]*>([\s\S]*?)<\/button>/gi;
    let bMatch;
    while ((bMatch = buttonEmojiRegex.exec(maskedContent)) !== null) {
      const emojiMatch = bMatch[1].match(/[\u{1F300}-\u{1F9FF}\u{2600}-\u{26FF}\u{2700}-\u{27BF}]/u);
      if (!emojiMatch) continue;
      const lineNum = maskedContent.slice(0, bMatch.index).split("\n").length;
      if (suppressions.isIgnored("QED011", lineNum)) continue;
      linter.addViolation(
        "QED011/UI_EMOJI_SLOP",
        "Gratuitous emoji used inside UI button chrome.",
        filePath,
        lineNum,
        bMatch[0].split("\n").slice(0, 3).join("\n"),
        "Replace emoji with calibrated SVG vector icons (Lucide, Heroicons) with aria-hidden."
      );
    }
  }
}

function checkDuplicateHelpers(linter, files) {
  if (linter.getRuleSeverity("QED013") === "off") return;
  let atlas;
  try { atlas = JSON.parse(fs.readFileSync(path.join(linter.targetDir, ".qed", "atlas.json"), "utf8")); } catch { return; }
  if (!atlas || !Array.isArray(atlas.files)) return;
  const normalize = (name) => name.replace(/([a-z0-9])([A-Z])/g, "$1_$2").toLowerCase().replace(/[^a-z0-9]/g, "");
  const trivial = new Set(["get", "set", "init", "main", "run", "default", "handler", "index", "create", "update", "delete", "remove", "find", "map", "filter", "reduce", "parse", "format", "tostring", "constructor"]);
  const indexed = new Map();
  for (const entry of atlas.files) {
    if (!entry || typeof entry.file !== "string" || !Array.isArray(entry.symbols)) continue;
    const file = normalizePath(entry.file);
    for (const symbol of entry.symbols) {
      if (typeof symbol !== "string") continue;
      const normalized = normalize(symbol);
      if (normalized.length < 4 || trivial.has(normalized)) continue;
      const matches = indexed.get(normalized) || [];
      matches.push({ file, symbol });
      indexed.set(normalized, matches);
    }
  }
  const declaration = /\bexport\s+(?:default\s+)?(?:async\s+)?(?:function\s+([A-Za-z_$][\w$]*)|class\s+([A-Za-z_$][\w$]*))/g;
  for (const filePath of files) {
    const content = readTextSafe(filePath);
    if (!content) continue;
    const rel = normalizePath(path.relative(linter.targetDir, filePath));
    const suppressions = new FileSuppressionMap(content);
    const masked = maskCodeStringsAndComments(content, path.extname(filePath).toLowerCase());
    declaration.lastIndex = 0;
    let match;
    while ((match = declaration.exec(masked)) !== null) {
      const symbol = match[1] || match[2];
      const normalized = normalize(symbol);
      if (normalized.length < 4 || trivial.has(normalized)) continue;
      const existing = (indexed.get(normalized) || []).find((item) => item.file !== rel);
      const line = content.slice(0, match.index).split(/\r?\n/).length;
      if (!existing || suppressions.isIgnored("QED013/DUPLICATE_HELPER", line)) continue;
      linter.addViolation("QED013/DUPLICATE_HELPER", `Exported ${symbol} may duplicate ${existing.symbol} in ${existing.file}; verify whether shared helper logic should be reused.`, filePath, line, symbol, `Review ${existing.file} (${existing.symbol}) and reuse it when behavior is equivalent.`);
    }
  }
}

function checkEnvSync(linter, files) {
  if (linter.getRuleSeverity("QED008") === "off") return;

  const envExamplePath = path.join(linter.targetDir, ".env.example");
  const envContent = readTextSafe(envExamplePath);
  if (envContent === null) return;

  const referencedVars = new Set();
  const envVarRegex = /(?:process\.env\.([A-Z0-9_]+)|os\.(?:environ\["|Getenv\(")([A-Z0-9_]+))/g;

  for (const filePath of files) {
    const raw = readTextSafe(filePath);
    if (!raw) continue;
    const ext = path.extname(filePath).toLowerCase();
    const commentFree = stripCommentsPreservingStrings(raw, ext);

    let m;
    envVarRegex.lastIndex = 0;
    while ((m = envVarRegex.exec(commentFree)) !== null) {
      const varName = m[1] || m[2];
      if (varName && !["NODE_ENV", "PORT", "PATH"].includes(varName)) {
        referencedVars.add(varName);
      }
    }
  }

  for (const varName of referencedVars) {
    const regex = new RegExp(`\\b${varName}\\b`);
    if (!regex.test(envContent)) {
      linter.addViolation(
        "QED008/ENV_SYNC",
        `Environment variable "${varName}" is referenced in code but missing from .env.example`,
        envExamplePath,
        null,
        null,
        `Add ${varName}=placeholder to .env.example with an explanatory comment.`
      );
    }
  }
}

module.exports = {
  checkPristineRoot,
  checkLineRules,
  checkMultiLinePatterns,
  checkEnvSync,
  checkDuplicateHelpers,
  findFetchCallsWithoutSignal,
};
