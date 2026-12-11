"use strict";

const path = require("node:path");
const { maskCodeStringsAndComments } = require("../lexer");

const RULES_BY_EXT = {
  ".py": ["QED005", "QED014"],
  ".go": ["QED005"],
  ".rs": ["QED015"],
};

function lineAt(source, offset) {
  return source.slice(0, offset).split(/\r?\n/).length;
}

function addFinding(linter, suppressions, filePath, source, ruleId, name, message, fix, offset) {
  const line = lineAt(source, offset);
  if (suppressions?.isIgnored(ruleId, line) || linter.isRelaxedInContext(ruleId, filePath)) return;
  const rawLine = source.split(/\r?\n/)[line - 1] || "";
  linter.addViolation(`${ruleId}/${name}`, message, filePath, line, rawLine, fix);
}

function pythonChecks(linter, filePath, source, suppressions) {
  const masked = maskCodeStringsAndComments(source, ".py");
  // bare except catches process-control exceptions as well as application errors.
  const bareExcept = /(^|\n)[\t ]*except[\t ]*(?:as[\t ]+[A-Za-z_]\w*)?[\t ]*:/g;
  let match;
  while ((match = bareExcept.exec(masked))) {
    const offset = match.index + (match[1] ? 1 : 0);
    addFinding(linter, suppressions, filePath, source, "QED014", "BARE_EXCEPT",
      "Bare except catches all exceptions, including process-control exceptions.",
      "Catch the narrow exception types the code can recover from.", offset);
  }

  // requests-style network calls without an explicit timeout may hang indefinitely.
  const requestsCall = /\b(?:requests|httpx)\.(?:get|post|put|patch|delete|head|request)\s*\(/g;
  while ((match = requestsCall.exec(masked))) {
    const open = masked.indexOf("(", match.index);
    const close = findClosingParen(masked, open);
    if (close < 0) continue;
    const args = masked.slice(open + 1, close);
    if (!hasTimeoutArgument(args)) {
      addFinding(linter, suppressions, filePath, source, "QED005", "MISSING_TIMEOUT",
        "HTTP request without an explicit timeout can hang indefinitely.",
        "Pass a bounded timeout (for example, timeout=5).", match.index);
    }
    requestsCall.lastIndex = close + 1;
  }
}

function hasTimeoutArgument(args) {
  let depth = 0;
  let start = 0;
  for (let i = 0; i <= args.length; i++) {
    const char = args[i];
    if (i === args.length || (char === "," && depth === 0)) {
      if (/^\s*timeout\s*=/.test(args.slice(start, i))) return true;
      start = i + 1;
    } else if (char === "(" || char === "[" || char === "{") depth++;
    else if (char === ")" || char === "]" || char === "}") depth--;
  }
  return false;
}

function findClosingParen(text, open) {
  let depth = 0;
  for (let i = open; i < text.length; i++) {
    if (text[i] === "(") depth++;
    else if (text[i] === ")" && --depth === 0) return i;
  }
  return -1;
}

function goChecks(linter, filePath, source, suppressions) {
  const masked = maskCodeStringsAndComments(source, ".go");
  const calls = /\bhttp\.(?:Get|Post|PostForm|Head)\s*\(/g;
  let match;
  while ((match = calls.exec(masked))) {
    addFinding(linter, suppressions, filePath, source, "QED005", "MISSING_TIMEOUT",
      "http.DefaultClient helpers do not impose a request deadline.",
      "Use an http.Client with a finite Timeout or create the request with a deadline-bound context.", match.index);
  }
}

function rustTestRanges(masked) {
  const ranges = [];
  const module = /#\s*\[\s*cfg\s*\(\s*test\s*\)\s*\]\s*(?:pub\s+)?mod\s+[A-Za-z_]\w*\s*\{/g;
  let match;
  while ((match = module.exec(masked))) {
    const open = masked.indexOf("{", match.index + match[0].length - 1);
    let depth = 1;
    let end = open + 1;
    for (; end < masked.length && depth; end++) {
      if (masked[end] === "{") depth++;
      else if (masked[end] === "}") depth--;
    }
    ranges.push([match.index, end]);
  }
  // Also recognize test-only items/functions carrying cfg(test) directly.
  const attribute = /#\s*\[\s*cfg\s*\(\s*test\s*\)\s*\]/g;
  while ((match = attribute.exec(masked))) {
    const next = masked.indexOf("{", attribute.lastIndex);
    const semicolon = masked.indexOf(";", attribute.lastIndex);
    if (next >= 0 && (semicolon < 0 || next < semicolon)) {
      let depth = 1;
      let end = next + 1;
      for (; end < masked.length && depth; end++) {
        if (masked[end] === "{") depth++;
        else if (masked[end] === "}") depth--;
      }
      ranges.push([match.index, end]);
    }
  }
  return ranges;
}

function rustChecks(linter, filePath, source, suppressions) {
  const masked = maskCodeStringsAndComments(source, ".rs");
  const tests = rustTestRanges(masked);
  const unwrap = /\.unwrap\s*\(\s*\)/g;
  let match;
  while ((match = unwrap.exec(masked))) {
    if (tests.some(([start, end]) => match.index >= start && match.index < end)) continue;
    addFinding(linter, suppressions, filePath, source, "QED015", "RUST_UNWRAP",
      "unwrap() can panic on an ordinary error path.",
      "Propagate or handle the error with ?, map_err, or an explicit match.", match.index);
  }
}

/** Scan Python, Go, and Rust checks without changing the central linter dispatcher.
 * Integration contract: scanPolyglot(linter, absoluteFilePath, sourceText, suppressions).
 */
function scanPolyglot(linter, filePath, source, suppressions) {
  const ext = path.extname(filePath).toLowerCase();
  if (!RULES_BY_EXT[ext] || typeof source !== "string") return;
  if (ext === ".py") pythonChecks(linter, filePath, source, suppressions);
  else if (ext === ".go") goChecks(linter, filePath, source, suppressions);
  else if (!/(?:^|\/)tests\//i.test(path.relative(linter.targetDir, filePath).replace(/\\/g, "/")) && !/_test\.rs$/i.test(filePath)) {
    rustChecks(linter, filePath, source, suppressions);
  }
}

module.exports = { scanPolyglot, rustTestRanges };
