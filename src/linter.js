"use strict";

const fs = require("node:fs");
const path = require("node:path");
const {
  DEFAULT_EXCLUDES,
  CODE_EXTENSIONS,
  matchesGlob,
  isTestOrFixturePath,
  loadConfig,
} = require("./config");
const { readTextSafe } = require("./output");
const { normalizePath } = require("./baseline");
const { maskCodeStringsAndComments, FileSuppressionMap } = require("./lexer");
const { getTsCompiler, scanSourceFileWithTsAst } = require("./rules/ts-ast");
const { checkCustomAndComplexity } = require("./rules/custom");
const { scanPolyglot } = require("./rules/polyglot");
const {
  checkPristineRoot,
  checkLineRules,
  checkMultiLinePatterns,
  checkEnvSync,
  checkDuplicateHelpers,
} = require("./rules/patterns");

const AST_EXTENSIONS = new Set([".ts", ".tsx", ".js", ".jsx", ".mjs", ".cjs"]);

class QedLinter {
  constructor(targetDir = process.cwd(), options = {}) {
    this.targetDir = path.resolve(targetDir);
    this.strict = Boolean(options.strict);
    this.jsonOutput = Boolean(options.json);
    this.config = loadConfig(this.targetDir, options.config);
    this.selectedFiles = options.selectedFiles ? new Set(options.selectedFiles.map((p) => path.resolve(this.targetDir, p))) : null;
    this.violations = [];
    this._ts = undefined;
  }

  getTsCompiler() {
    if (this._ts !== undefined) return this._ts;
    this._ts = getTsCompiler(this.targetDir);
    return this._ts;
  }

  getRuleSeverity(ruleId) {
    const parts = ruleId.toUpperCase().split("/");
    const numId = parts[0];
    const nameId = parts[1] || "";

    if (this.config.rules[numId]) return this.config.rules[numId];
    if (nameId && this.config.rules[nameId]) return this.config.rules[nameId];
    if (this.config.rules[ruleId.toUpperCase()]) return this.config.rules[ruleId.toUpperCase()];

    const customRule = (this.config.customRules || []).find((rule) => rule.id.toUpperCase() === numId);
    if (customRule) return customRule.severity || "warn";
    if (numId === "QED015" || numId === "QED016") return "warn";
    return "error";
  }

  isRelaxedInContext(ruleId, filePath) {
    if (this.strict || !filePath) return false;
    if (!isTestOrFixturePath(filePath)) return false;

    const relaxedRules = new Set([
      "QED002",
      "ZERO_DEBUG",
      "QED004",
      "UNSAFE_CAST",
      "QED005",
      "MISSING_TIMEOUT",
      "QED009",
      "DIV_ONCLICK",
    ]);
    const parts = ruleId.toUpperCase().split("/");
    return relaxedRules.has(parts[0]) || (Boolean(parts[1]) && relaxedRules.has(parts[1]));
  }

  addViolation(ruleId, message, filePath, lineNum = null, snippet = null, fix = null) {
    const severity = this.getRuleSeverity(ruleId);
    if (severity === "off") return;

    const relPath = filePath ? normalizePath(path.relative(this.targetDir, filePath)) : null;
    this.violations.push({
      ruleId,
      severity,
      message,
      file: relPath,
      line: lineNum,
      snippet: snippet ? snippet.trim() : null,
      fix,
    });
  }

  isExcludedPath(filePath) {
    const relative = path.relative(this.targetDir, filePath);
    const parts = relative.split(path.sep);
    const activeExcludes = new Set([...DEFAULT_EXCLUDES, ...(this.config.excludeDirs || [])]);
    return parts.some((name, index) => {
      if (name.startsWith(".") && name !== ".env.example" && name !== ".github") return true;
      if (activeExcludes.has(name)) return true;
      const partialPath = parts.slice(0, index + 1).join(path.sep);
      return this.config.ignorePatterns.some((pattern) => matchesGlob(partialPath, pattern));
    });
  }

  collectSourceFiles(dir = this.targetDir) {
    let entries;
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch (err) {
      if (err && (err.code === "ENOENT" || err.code === "EACCES" || err.code === "ENOTDIR")) {
        return [];
      }
      throw err;
    }

    const activeExcludes = new Set([...DEFAULT_EXCLUDES, ...(this.config.excludeDirs || [])]);
    const activeExtensions = new Set([...CODE_EXTENSIONS, ...(this.config.extensions || [])]);
    let results = [];

    for (const entry of entries) {
      if (entry.name.startsWith(".") && entry.name !== ".env.example" && entry.name !== ".github") {
        continue;
      }
      if (activeExcludes.has(entry.name)) continue;

      const fullPath = path.join(dir, entry.name);
      const relPath = path.relative(this.targetDir, fullPath);

      if (this.config.ignorePatterns.some((pattern) => matchesGlob(relPath, pattern))) {
        continue;
      }

      if (entry.isDirectory()) {
        results = results.concat(this.collectSourceFiles(fullPath));
      } else if (entry.isFile()) {
        const ext = path.extname(entry.name).toLowerCase();
        if (activeExtensions.has(ext) && (!this.selectedFiles || this.selectedFiles.has(path.resolve(fullPath)))) {
          results.push(fullPath);
        }
      }
    }
    return results;
  }

  scanSourceFile(filePath) {
    const content = readTextSafe(filePath);
    if (content === null) return;

    const suppressions = new FileSuppressionMap(content);
    if (suppressions.isFileDisabled) return;

    const ext = path.extname(filePath).toLowerCase();
    const ts = this.getTsCompiler();
    let astHandledRules = new Set();

    if (ts && AST_EXTENSIONS.has(ext)) {
      astHandledRules = scanSourceFileWithTsAst(this, filePath, content, suppressions, ts);
    }

    const maskedContent = maskCodeStringsAndComments(content, ext);
    const maskedLines = maskedContent.split(/\r?\n/);
    const rawLines = content.split(/\r?\n/);

    checkMultiLinePatterns(this, filePath, ext, maskedContent, suppressions, astHandledRules, content);
    checkLineRules(this, filePath, ext, content, rawLines, maskedLines, suppressions, astHandledRules);
    checkCustomAndComplexity(this, filePath, ext, rawLines, maskedLines, suppressions);
    scanPolyglot(this, filePath, content, suppressions);
  }

  run() {
    checkPristineRoot(this);
    const sourceFiles = this.collectSourceFiles();
    for (const file of sourceFiles) {
      this.scanSourceFile(file);
    }
    checkEnvSync(this, sourceFiles);
    checkDuplicateHelpers(this, sourceFiles);
    return this.violations;
  }
}

module.exports = { QedLinter };
