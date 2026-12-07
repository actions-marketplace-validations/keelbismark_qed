"use strict";

const KNOWN_RULES = new Set([
  "*",
  "ALL",
  "QED001", "PRISTINE_ROOT",
  "QED002", "ZERO_DEBUG",
  "QED003", "EMPTY_CATCH",
  "QED004", "UNSAFE_CAST",
  "QED005", "MISSING_TIMEOUT",
  "QED006", "UNBOUNDED_CACHE",
  "QED007", "SECRET_LEAK",
  "QED008", "ENV_SYNC",
  "QED009", "DIV_ONCLICK",
  "QED010", "BLOCKED_PASTE",
  "QED011", "UI_EMOJI_SLOP",
  "QED012", "DDL_UNSAFE",
  "QED013", "DUPLICATE_HELPER",
  "QED014", "BARE_EXCEPT",
  "QED015", "RUST_UNWRAP",
  "QED016", "COMPLEXITY_CEILING",
]);

const DIRECTIVE_MARKER = /qed-(?:ignore|disable|enable)/i;
const SLASH_COMMENT_EXTS = new Set([".ts", ".js", ".tsx", ".jsx", ".mjs", ".cjs", ".go", ".rs"]);
const BLOCK_COMMENT_EXTS = new Set([".ts", ".js", ".tsx", ".jsx", ".mjs", ".cjs", ".go", ".rs", ".sql"]);
const HASH_COMMENT_EXTS = new Set([".py", ".sh", ".yaml", ".yml"]);
const HTML_MARKUP_EXTS = new Set([".html", ".vue", ".svelte"]);

function parseDirectiveRules(rawText) {
  if (!rawText || !rawText.trim()) return ["*"];
  const clean = rawText.trim().split(/(?:^|\s+)-\s+|[:(]/)[0].trim();
  if (!clean) return ["*"];
  const tokens = clean.split(/[,\s]+/).map((t) => t.toUpperCase().trim()).filter(Boolean);
  return tokens.filter((t) => /^[A-Z][A-Z0-9_-]*$/.test(t));
}

function ruleMatchesSet(ruleSet, targetRule) {
  if (!ruleSet || ruleSet.size === 0) return false;
  if (ruleSet.has("*") || ruleSet.has("ALL")) return true;
  const parts = targetRule.toUpperCase().split("/");
  const numId = parts[0];
  const nameId = parts[1] || "";
  for (const item of ruleSet) {
    const norm = item.toUpperCase().trim();
    if (norm === numId || (nameId && norm === nameId) || norm === targetRule.toUpperCase()) {
      return true;
    }
  }
  return false;
}

function blankSpan(chars, start, end) {
  for (let idx = start; idx < end; idx++) {
    if (chars[idx] !== "\n" && chars[idx] !== "\r") {
      chars[idx] = " ";
    }
  }
}

function maskCodeSegment(source, chars, startIdx, endIdx, ext) {
  let inSingleQuote = false;
  let inDoubleQuote = false;
  let inBacktick = false;
  let inSingleLineComment = false;
  let inMultiLineComment = false;
  let isEscaped = false;

  for (let i = startIdx; i < endIdx; i++) {
    const c = chars[i];
    const next = i + 1 < endIdx ? chars[i + 1] : "";

    if (inSingleLineComment) {
      if (c === "\n" || c === "\r") {
        inSingleLineComment = false;
      } else {
        chars[i] = " ";
      }
      continue;
    }

    if (inMultiLineComment) {
      if (c === "*" && next === "/") {
        chars[i] = " ";
        chars[i + 1] = " ";
        i++;
        inMultiLineComment = false;
      } else if (c !== "\n" && c !== "\r") {
        chars[i] = " ";
      }
      continue;
    }

    if (inSingleQuote || inDoubleQuote || inBacktick) {
      const closingChar = inSingleQuote ? "'" : inDoubleQuote ? '"' : "`";
      if (isEscaped) {
        isEscaped = false;
        if (c !== "\n" && c !== "\r") chars[i] = " ";
      } else if (c === "\\") {
        isEscaped = true;
        chars[i] = " ";
      } else if (c === closingChar) {
        inSingleQuote = false;
        inDoubleQuote = false;
        inBacktick = false;
        chars[i] = " ";
      } else if (c !== "\n" && c !== "\r") {
        chars[i] = " ";
      }
      continue;
    }

    // JSX comment {/* ... */}
    if ((ext === ".tsx" || ext === ".jsx") && c === "{" && next === "/" && chars[i + 2] === "*") {
      const closeIdx = source.indexOf("*/}", i + 3);
      const commentEnd = closeIdx !== -1 && closeIdx + 3 <= endIdx ? closeIdx + 3 : endIdx;
      const block = source.slice(i, commentEnd);
      if (!DIRECTIVE_MARKER.test(block)) {
        blankSpan(chars, i, commentEnd);
      }
      i = commentEnd - 1;
      continue;
    }

    if (c === "/" && next === "/" && SLASH_COMMENT_EXTS.has(ext)) {
      const lineEndIdx = source.indexOf("\n", i);
      const endOfLine = lineEndIdx !== -1 && lineEndIdx < endIdx ? lineEndIdx : endIdx;
      const firstLine = source.slice(i, endOfLine);
      if (DIRECTIVE_MARKER.test(firstLine)) {
        i = endOfLine - 1;
        continue;
      }
      inSingleLineComment = true;
      chars[i] = " ";
      chars[i + 1] = " ";
      i++;
      continue;
    }

    if (c === "/" && next === "*" && BLOCK_COMMENT_EXTS.has(ext)) {
      const closeIdx = source.indexOf("*/", i + 2);
      const commentEnd = closeIdx !== -1 && closeIdx + 2 <= endIdx ? closeIdx + 2 : endIdx;
      const block = source.slice(i, commentEnd);
      if (DIRECTIVE_MARKER.test(block)) {
        i = commentEnd - 1;
        continue;
      }
      inMultiLineComment = true;
      chars[i] = " ";
      chars[i + 1] = " ";
      i++;
      continue;
    }

    if (c === "#" && HASH_COMMENT_EXTS.has(ext)) {
      const lineEndIdx = source.indexOf("\n", i);
      const endOfLine = lineEndIdx !== -1 && lineEndIdx < endIdx ? lineEndIdx : endIdx;
      const firstLine = source.slice(i, endOfLine);
      if (DIRECTIVE_MARKER.test(firstLine)) {
        i = endOfLine - 1;
        continue;
      }
      inSingleLineComment = true;
      chars[i] = " ";
      continue;
    }

    if (c === "-" && next === "-" && ext === ".sql") {
      const lineEndIdx = source.indexOf("\n", i);
      const endOfLine = lineEndIdx !== -1 && lineEndIdx < endIdx ? lineEndIdx : endIdx;
      const firstLine = source.slice(i, endOfLine);
      if (DIRECTIVE_MARKER.test(firstLine)) {
        i = endOfLine - 1;
        continue;
      }
      inSingleLineComment = true;
      chars[i] = " ";
      chars[i + 1] = " ";
      i++;
      continue;
    }

    if (c === "'") {
      inSingleQuote = true;
      chars[i] = " ";
    } else if (c === '"') {
      inDoubleQuote = true;
      chars[i] = " ";
    } else if (c === "`") {
      inBacktick = true;
      chars[i] = " ";
    }
  }
}

/**
 * Replaces string literals and non-directive comments with spaces while preserving
 * exact newlines and character offsets.
 */
function maskCodeStringsAndComments(source, ext = ".ts") {
  const chars = source.split("");

  if (HTML_MARKUP_EXTS.has(ext)) {
    // Mask HTML comments first (preserving directives and newlines)
    const htmlCommentRx = /<!--[\s\S]*?-->/g;
    let cm;
    while ((cm = htmlCommentRx.exec(source)) !== null) {
      if (!DIRECTIVE_MARKER.test(cm[0])) {
        blankSpan(chars, cm.index, cm.index + cm[0].length);
      }
    }

    // Mask strings/comments only inside <script> blocks so HTML prose apostrophes don't break masking
    const scriptRx = /<script\b[^>]*>([\s\S]*?)<\/script>/gi;
    let sm;
    while ((sm = scriptRx.exec(source)) !== null) {
      const tagOpenEnd = sm.index + sm[0].indexOf(">") + 1;
      const bodyEnd = tagOpenEnd + sm[1].length;
      maskCodeSegment(source, chars, tagOpenEnd, bodyEnd, ".ts");
    }
    return chars.join("");
  }

  maskCodeSegment(source, chars, 0, chars.length, ext);
  return chars.join("");
}

/**
 * Strips comments while preserving string literals (needed for Python/Go env checks).
 */
function stripCommentsPreservingStrings(source, ext = ".ts") {
  const chars = source.split("");
  let inSingle = false;
  let inDouble = false;
  let inBacktick = false;
  let isEscaped = false;

  for (let i = 0; i < chars.length; i++) {
    const c = chars[i];
    const next = i + 1 < chars.length ? chars[i + 1] : "";

    if (inSingle || inDouble || inBacktick) {
      const closing = inSingle ? "'" : inDouble ? '"' : "`";
      if (isEscaped) {
        isEscaped = false;
      } else if (c === "\\") {
        isEscaped = true;
      } else if (c === closing) {
        inSingle = false;
        inDouble = false;
        inBacktick = false;
      }
      continue;
    }

    if (c === "/" && next === "/" && SLASH_COMMENT_EXTS.has(ext)) {
      const lineEnd = source.indexOf("\n", i);
      const end = lineEnd === -1 ? chars.length : lineEnd;
      blankSpan(chars, i, end);
      i = end - 1;
      continue;
    }

    if (c === "/" && next === "*" && BLOCK_COMMENT_EXTS.has(ext)) {
      const closeIdx = source.indexOf("*/", i + 2);
      const end = closeIdx === -1 ? chars.length : closeIdx + 2;
      blankSpan(chars, i, end);
      i = end - 1;
      continue;
    }

    if (c === "#" && HASH_COMMENT_EXTS.has(ext)) {
      const lineEnd = source.indexOf("\n", i);
      const end = lineEnd === -1 ? chars.length : lineEnd;
      blankSpan(chars, i, end);
      i = end - 1;
      continue;
    }

    if (c === "'") inSingle = true;
    else if (c === '"') inDouble = true;
    else if (c === "`") inBacktick = true;
  }

  return chars.join("");
}

class FileSuppressionMap {
  constructor(content) {
    this.isFileDisabled = false;
    this.lineSuppressions = new Map();
    this.blockDisables = new Map();
    this.parse(content);
  }

  parse(content) {
    const lines = content.split(/\r?\n/);

    // Only treat standalone comment directive lines as file-disable (avoids prose/JSDoc false positives)
    for (const line of lines) {
      if (/^\s*(?:\/\/|#|\/\*|<!--)\s*qed-disable-file\b/i.test(line)) {
        this.isFileDisabled = true;
        return;
      }
    }

    const activeBlock = new Set();
    let pendingNextLineRules = null;

    for (let i = 0; i < lines.length; i++) {
      const lineNum = i + 1;
      const line = lines[i];

      const disableMatch = line.match(/(?:^|\s)(?:\/\/|#|\/\*|<!--)\s*qed-disable(?:\s+(.*?))?(?:\*\/|-->)?$/i);
      if (disableMatch && !/\bqed-disable-file\b/i.test(line)) {
        for (const r of parseDirectiveRules(disableMatch[1])) {
          activeBlock.add(r);
        }
      }

      const enableMatch = line.match(/(?:^|\s)(?:\/\/|#|\/\*|<!--)\s*qed-enable(?:\s+(.*?))?(?:\*\/|-->)?$/i);
      if (enableMatch) {
        const rules = parseDirectiveRules(enableMatch[1]);
        if (rules.includes("*")) {
          activeBlock.clear();
        } else {
          for (const r of rules) activeBlock.delete(r);
        }
      }

      if (activeBlock.size > 0) {
        this.blockDisables.set(lineNum, new Set(activeBlock));
      }

      if (pendingNextLineRules) {
        const existing = this.lineSuppressions.get(lineNum) || new Set();
        for (const r of pendingNextLineRules) existing.add(r);
        this.lineSuppressions.set(lineNum, existing);
        pendingNextLineRules = null;
      }

      const nextLineMatch = line.match(/(?:^|\s)(?:\/\/|#|\/\*|<!--)\s*qed-ignore-next-line(?:\s+(.*?))?(?:\*\/|-->)?$/i);
      if (nextLineMatch) {
        pendingNextLineRules = new Set(parseDirectiveRules(nextLineMatch[1]));
      }

      const inlineMatch = line.match(/(?:^|\s)(?:\/\/|#|\/\*|<!--)\s*qed-ignore(?:\s+(.*?))?(?:\*\/|-->)?$/i);
      if (inlineMatch && !/\bqed-ignore-next-line\b/i.test(line)) {
        const existing = this.lineSuppressions.get(lineNum) || new Set();
        for (const r of parseDirectiveRules(inlineMatch[1])) existing.add(r);
        this.lineSuppressions.set(lineNum, existing);
      }
    }
  }

  isIgnored(ruleId, lineNum) {
    if (this.isFileDisabled) return true;
    if (lineNum === null || lineNum === undefined) return false;

    const lineRules = this.lineSuppressions.get(lineNum);
    if (lineRules && ruleMatchesSet(lineRules, ruleId)) return true;

    const blockRules = this.blockDisables.get(lineNum);
    if (blockRules && ruleMatchesSet(blockRules, ruleId)) return true;

    return false;
  }
}

module.exports = {
  KNOWN_RULES,
  parseDirectiveRules,
  ruleMatchesSet,
  maskCodeStringsAndComments,
  stripCommentsPreservingStrings,
  FileSuppressionMap,
};
