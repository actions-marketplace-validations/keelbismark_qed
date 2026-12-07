"use strict";

const fs = require("node:fs");
const path = require("node:path");
const { printErr, readTextSafe, parseJsonSafe } = require("./output");

const DEFAULT_EXCLUDES = new Set([
  ".git",
  "node_modules",
  "dist",
  "build",
  "vendor",
  ".next",
  ".cache",
  "coverage",
  "adapters", // Platform templates contain illustrative placeholders
]);

const CODE_EXTENSIONS = new Set([
  ".ts",
  ".tsx",
  ".js",
  ".jsx",
  ".mjs",
  ".cjs",
  ".py",
  ".go",
  ".rs",
  ".sql",
  ".html",
  ".vue",
  ".svelte",
]);

const UI_EXTENSIONS = new Set([".tsx", ".jsx", ".html", ".vue", ".svelte"]);

function matchesGlob(relPath, pattern) {
  const normPath = relPath.replace(/\\/g, "/");
  const normPattern = pattern.replace(/\\/g, "/").replace(/^\.\//, "");
  if (normPattern.includes("*") || normPattern.includes("?")) {
    const escaped = normPattern
      .replace(/[.+^${}()|[\]\\]/g, "\\$&")
      .replace(/\*\*/g, ".*")
      .replace(/(?<!\.)\*/g, "[^/]*")
      .replace(/\?/g, ".");
    const rx = new RegExp(`(^|/)${escaped}($|/)`);
    return rx.test(normPath);
  }
  return (
    normPath === normPattern ||
    normPath.startsWith(normPattern + "/") ||
    normPath.includes("/" + normPattern + "/")
  );
}

function isTestOrFixturePath(filePath) {
  const norm = filePath.replace(/\\/g, "/");
  return (
    /(?:^|\/)(?:tests?|__tests__|fixtures?|samples?|scripts?|evals?|benchmarks?)\//i.test(norm) ||
    /\.(?:test|spec)\.[a-z0-9]+$/i.test(norm) ||
    /_test\.go$/i.test(norm) ||
    /(?:^|\/)test_[^/]+\.py$/i.test(norm)
  );
}

function normalizeTestCommand(rawTestCommand) {
  if (typeof rawTestCommand === "string") {
    const trimmed = rawTestCommand.trim();
    return trimmed.length > 0 ? trimmed : null;
  }
  if (Array.isArray(rawTestCommand)) {
    const parts = rawTestCommand.map((item) => String(item).trim()).filter(Boolean);
    return parts.length > 0 ? parts : null;
  }
  return null;
}

class ConfigValidationError extends Error {
  constructor(message, sourcePath, issues = []) {
    super(`${sourcePath}: ${message}`);
    this.name = "ConfigValidationError";
    this.code = "QED_CONFIG_INVALID";
    this.sourcePath = sourcePath;
    this.issues = issues;
  }
}

function validateConfig(rawConfig, sourcePath = ".qedrc.json") {
  const issues = [];
  if (!rawConfig || typeof rawConfig !== "object" || Array.isArray(rawConfig)) {
    issues.push("configuration root must be an object");
    throw new ConfigValidationError(issues[0], sourcePath, issues);
  }
  const tiers = ["tier1-utility", "tier2-service", "tier3-platform"];
  if (rawConfig.tier !== undefined && !tiers.includes(rawConfig.tier)) issues.push(`tier must be one of: ${tiers.join(", ")}`);
  if (rawConfig.stack !== undefined && (!rawConfig.stack || typeof rawConfig.stack !== "object" || Array.isArray(rawConfig.stack))) issues.push("stack must be an object");
  if (rawConfig.stack && typeof rawConfig.stack === "object" && !Array.isArray(rawConfig.stack)) {
    for (const field of ["languages", "frameworks"]) {
      const value = rawConfig.stack[field];
      if (value !== undefined && (!Array.isArray(value) || value.some((item) => typeof item !== "string"))) issues.push(`stack.${field} must be an array of strings`);
    }
    const manager = rawConfig.stack.packageManager;
    if (manager !== undefined && manager !== null && typeof manager !== "string") issues.push("stack.packageManager must be a string or null");
  }
  if (rawConfig.customRules !== undefined && !Array.isArray(rawConfig.customRules)) issues.push("customRules must be an array");
  if (rawConfig.stack?.customRules !== undefined && !Array.isArray(rawConfig.stack.customRules)) issues.push("stack.customRules must be an array");
  const rulesets = [rawConfig.customRules, rawConfig.stack?.customRules].filter(Array.isArray);
  for (const [setIndex, rules] of rulesets.entries()) {
    for (const [index, rule] of rules.entries()) {
      const at = setIndex === 0 ? `customRules[${index}]` : `stack.customRules[${index}]`;
      if (!rule || typeof rule !== "object" || Array.isArray(rule)) {
        issues.push(`${at} must be an object`);
        continue;
      }
      if (typeof rule.id !== "string" || !/^[A-Z][A-Z0-9_-]*$/.test(rule.id)) issues.push(`${at}.id must be uppercase identifier (for example CUSTOM_RULE)`);
      if (typeof rule.pattern !== "string" || !rule.pattern) issues.push(`${at}.pattern must be a non-empty regular expression`);
      else {
        try { new RegExp(rule.pattern, typeof rule.flags === "string" ? rule.flags : ""); }
        catch (error) { issues.push(`${at}.pattern/flags is invalid: ${error.message}`); }
      }
      if (typeof rule.message !== "string" || !rule.message.trim()) issues.push(`${at}.message must be a non-empty string`);
      if (rule.flags !== undefined && typeof rule.flags !== "string") issues.push(`${at}.flags must be a string`);
      if (rule.severity !== undefined && !["error", "warn", "off"].includes(rule.severity)) issues.push(`${at}.severity must be error, warn, or off`);
      if (rule.extensions !== undefined && (!Array.isArray(rule.extensions) || rule.extensions.some((ext) => typeof ext !== "string" || !/^\.?[A-Za-z0-9_-]+$/.test(ext)))) issues.push(`${at}.extensions must be an array of file extensions`);
      if (rule.matchRaw !== undefined && typeof rule.matchRaw !== "boolean") issues.push(`${at}.matchRaw must be a boolean`);
    }
  }
  if (issues.length) throw new ConfigValidationError(`invalid configuration: ${issues.join("; ")}`, sourcePath, issues);
  return true;
}

function normalizeCustomRules(rules = []) {
  return rules.map((rule) => ({
    ...rule,
    pattern: rule.pattern,
    flags: rule.flags || "",
    severity: rule.severity || "warn",
    extensions: rule.extensions?.map((ext) => {
      const normalized = ext.trim().toLowerCase();
      return normalized.startsWith(".") ? normalized : `.${normalized}`;
    }),
    matchRaw: rule.matchRaw === true,
  }));
}

function normalizeConfig(rawConfig, sourcePath) {
  validateConfig(rawConfig, sourcePath);
  const config = {
    source: sourcePath,
    tier: rawConfig.tier,
    stack: rawConfig.stack ? { ...rawConfig.stack, customRules: normalizeCustomRules(rawConfig.stack.customRules) } : undefined,
    customRules: normalizeCustomRules(rawConfig.customRules),
    ignorePatterns: Array.isArray(rawConfig.ignorePatterns) ? rawConfig.ignorePatterns : [],
    excludeDirs: Array.isArray(rawConfig.excludeDirs) ? rawConfig.excludeDirs : [],
    extensions: Array.isArray(rawConfig.extensions)
      ? rawConfig.extensions.map((e) => {
          if (typeof e !== "string") throw new ConfigValidationError("extensions entries must be strings", sourcePath);
          const normalized = e.trim().toLowerCase();
          return normalized.startsWith(".") ? normalized : `.${normalized}`;
        })
      : [],
    scratchPatterns: Array.isArray(rawConfig.scratchPatterns) ? rawConfig.scratchPatterns : [],
    secretPatterns: Array.isArray(rawConfig.secretPatterns) ? rawConfig.secretPatterns : [],
    testCommand: normalizeTestCommand(rawConfig.testCommand),
    rules: { QED013: "warn" },
  };

  if (rawConfig.rules && typeof rawConfig.rules === "object") {
    for (const [key, val] of Object.entries(rawConfig.rules)) {
      const severity = String(val).toLowerCase();
      if (["off", "warn", "error"].includes(severity)) {
        config.rules[key.toUpperCase()] = severity;
      }
    }
  }
  return config;
}

function loadConfig(targetDir, explicitConfigPath) {
  const configCandidates = explicitConfigPath
    ? [path.resolve(explicitConfigPath)]
    : [
        path.join(targetDir, ".qedrc.json"),
        path.join(targetDir, ".qedrc"),
        path.join(targetDir, "package.json"),
      ];

  for (const confPath of configCandidates) {
    if (!fs.existsSync(confPath)) continue;
    const raw = readTextSafe(confPath);
    if (raw === null) continue;

    const parsed = parseJsonSafe(raw);
    if (!parsed.ok || !parsed.data || typeof parsed.data !== "object") {
      if (!confPath.endsWith("package.json") || explicitConfigPath) {
        printErr(`[WARN] Ignoring malformed Q.E.D. config at ${confPath}: ${parsed.error?.message || "Invalid JSON"}`);
      }
      continue;
    }

    if (confPath.endsWith("package.json")) {
      if (parsed.data.qed && typeof parsed.data.qed === "object") {
        return normalizeConfig(parsed.data.qed, confPath);
      }
      continue;
    }
    return normalizeConfig(parsed.data, confPath);
  }

  return {
    ignorePatterns: [],
    excludeDirs: [],
    extensions: [],
    scratchPatterns: [],
    secretPatterns: [],
    testCommand: null,
    rules: { QED013: "warn" },
  };
}

module.exports = {
  DEFAULT_EXCLUDES,
  CODE_EXTENSIONS,
  UI_EXTENSIONS,
  matchesGlob,
  isTestOrFixturePath,
  normalizeConfig,
  loadConfig,
  validateConfig,
  ConfigValidationError,
};
