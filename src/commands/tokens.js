"use strict";

const fs = require("node:fs");
const path = require("node:path");
const { colors, print, readTextSafe } = require("../output");
const { ADAPTER_CATALOG } = require("../init/catalog");

function collectTokenEntries(targetDir) {
  const results = [];
  let totalChars = 0;
  let totalTokens = 0;
  const seen = new Set();

  function scanCandidate(rel) {
    const full = path.join(targetDir, rel);
    if (!fs.existsSync(full)) return;
    let stat;
    try {
      stat = fs.statSync(full);
    } catch (err) {
      if (err && (err.code === "ENOENT" || err.code === "EACCES")) return;
      throw err;
    }

    if (stat.isDirectory()) {
      for (const entry of fs.readdirSync(full)) {
        scanCandidate(path.join(rel, entry));
      }
      return;
    }

    if (stat.isFile() && (/\.(md|mdc|prompt)$/i.test(rel) || /^\.[^/\\]*(rules|roomodes)$/i.test(rel))) {
      const key = path.resolve(full);
      if (seen.has(key)) return;
      seen.add(key);
      const content = readTextSafe(full);
      if (content === null) return;
      const chars = content.length;
      const estTokens = Math.ceil(chars / 4);
      totalChars += chars;
      totalTokens += estTokens;
      results.push({
        file: rel.replace(/\\/g, "/"),
        bytes: stat.size,
        chars,
        tokens: estTokens,
      });
    }
  }

  scanCandidate("QED.lite.md");
  for (const entry of Object.values(ADAPTER_CATALOG)) {
    for (const file of [...entry.local.full, ...entry.local.lite]) {
      scanCandidate(file.dest);
    }
  }

  return { results, totalChars, totalTokens };
}

function auditTokens(targetDir, jsonMode = false) {
  const { results, totalChars, totalTokens } = collectTokenEntries(targetDir);
  const turns20 = totalTokens * 20;

  let rating = "EXCELLENT";
  let statusColor = "green";
  if (totalTokens > 1500) {
    rating = "HEAVY";
    statusColor = "red";
  } else if (totalTokens > 500) {
    rating = "MODERATE";
    statusColor = "yellow";
  }

  if (jsonMode) {
    print(JSON.stringify({ files: results, totalTokens, totalChars, turns20, rating }, null, 2));
    return 0;
  }

  print(colors.cyan("=========================================================="));
  print(colors.cyan(" Q.E.D. Token Footprint & Context Budget Auditor"));
  print(colors.gray(" Evidence Before Assertions"));
  print(colors.cyan("=========================================================="));
  print(colors.gray(`Target: ${path.resolve(targetDir)}\n`));

  if (results.length === 0) {
    print(colors.yellow("No agent rule or instruction files detected in target directory.\n"));
    print(colors.gray("Install Q.E.D. via: npx qed-standard init --harness <name> or bash install.sh [harness]"));
    return 0;
  }

  print(colors.bold("Discovered Instruction Files:"));
  for (const r of results) {
    print(
      `  - ${colors.yellow(r.file.padEnd(38))} ${colors.cyan(r.tokens.toString().padStart(6) + " tokens")} ${colors.gray(`(${r.chars} chars)`)}`
    );
  }

  print("\n----------------------------------------------------------");
  print(`Per-Turn Rule Tax:      ${colors.bold(totalTokens.toLocaleString() + " tokens")}`);
  print(`20-Turn Session Tax:    ${colors.bold(turns20.toLocaleString() + " tokens")}`);
  print(`Context Efficiency:     ${colors[statusColor](colors.bold(rating))}`);
  print("----------------------------------------------------------\n");

  if (rating === "HEAVY") {
    print(colors.yellow("Recommendations:"));
    print("  [!] Heavy prompt tax detected. Install Q.E.D. Lite edition (<=500 tokens):");
    print(colors.cyan("      bash install.sh --lite <harness>"));
    print("  [!] Use modular rules with file globs (e.g. .cursor/rules/*.mdc) to load rules on-demand.\n");
  } else if (rating === "MODERATE") {
    print(colors.cyan("Standard tier active. For token-constrained sessions, consider Lite edition:"));
    print(colors.gray("      bash install.sh --lite <harness>\n"));
  } else {
    print(colors.green("✓ Optimal token efficiency. Context footprint is minimal (<=500 tokens).\n"));
  }
  return 0;
}

module.exports = {
  collectTokenEntries,
  auditTokens,
};
