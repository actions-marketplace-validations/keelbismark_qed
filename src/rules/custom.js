"use strict";

const path = require("node:path");
const { CODE_EXTENSIONS } = require("../config");
const { stripCommentsPreservingStrings } = require("../lexer");

const CEILINGS = { "tier1-utility": 600, "tier2-service": 1000, "tier3-platform": 1500 };
const ENTERPRISE_DIRS = new Set(["repositories", "usecases", "domain", "factories", "controllers", "entities"]);

function checkCustomAndComplexity(linter, filePath, ext, rawLines, maskedLines, suppressions) {
  const ceiling = CEILINGS[linter.config.tier];
  if (ceiling) {
    const sloc = stripCommentsPreservingStrings(rawLines.join("\n"), ext).split("\n").filter((line) => line.trim()).length;
    if (sloc > ceiling && !suppressions.isIgnored("QED016", 1)) {
      linter.addViolation("QED016/COMPLEXITY_CEILING", `File has ${sloc} SLOC; ${linter.config.tier} ceiling is ${ceiling}.`, filePath, 1);
    }
    const dirs = path.relative(linter.targetDir, path.dirname(filePath)).split(path.sep);
    const enterprise = linter.config.tier === "tier1-utility" && dirs.find((dir) => ENTERPRISE_DIRS.has(dir.toLowerCase()));
    if (enterprise && !suppressions.isIgnored("QED016", 1)) {
      linter.addViolation("QED016/COMPLEXITY_CEILING", `Directory '${enterprise}' may be premature for tier1-utility.`, filePath, 1);
    }
  }
  for (const rule of linter.config.customRules || []) {
    if (rule.extensions ? !rule.extensions.includes(ext) : !CODE_EXTENSIONS.has(ext)) continue;
    const regex = new RegExp(rule.pattern, rule.flags || "");
    const lines = rule.matchRaw ? rawLines : maskedLines;
    for (let i = 0; i < lines.length; i++) {
      regex.lastIndex = 0;
      if (regex.test(lines[i]) && !suppressions.isIgnored(rule.id, i + 1)) {
        linter.addViolation(rule.id, rule.message, filePath, i + 1, rawLines[i]);
      }
    }
  }
}

module.exports = { checkCustomAndComplexity };
