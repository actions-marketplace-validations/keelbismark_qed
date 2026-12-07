"use strict";

const fs = require("node:fs");
const path = require("node:path");
const generated = require("./catalog.generated.json");
const { safeFile } = require("./safety");

const ADAPTER_CATALOG = Object.fromEntries(generated.harnesses.map(({ id, ...entry }) => [id, entry]));
const HARNESS_ALIASES = generated.aliases;
const PROJECT_OWNED_FILES = new Set(["package.json", "index.js"]);

function resolveHarnessName(name) {
  const n = (name || "").toLowerCase().trim();
  return HARNESS_ALIASES[n] || n;
}

// Exact {src, dest, sha256} list for one harness in one scope/edition, as declared in harnesses.json.
function getInstallFiles(harness, options = {}) {
  const entry = ADAPTER_CATALOG[harness];
  if (!entry) return [];
  const scope = options.global ? "global" : "local";
  const edition = options.lite ? "lite" : "full";
  return entry[scope][edition];
}

// Every distinct source that may legitimately occupy `dest` in the given scope, with the
// full-edition source first. Used by update (refresh) and doctor (drift detection).
function getInstalledAdapters(targetDir, options = {}) {
  const scope = options.global ? "global" : "local";
  const found = new Map();
  for (const [harness, entry] of Object.entries(ADAPTER_CATALOG)) {
    for (const edition of ["full", "lite"]) {
      for (const file of entry[scope][edition]) {
        const relPath = file.dest;
        if (scope === "local" && PROJECT_OWNED_FILES.has(relPath)) continue;
        const fullTarget = path.join(targetDir, relPath);
        if (!found.has(relPath)) {
          if (!safeFile(targetDir, relPath) || !fs.existsSync(fullTarget) || !fs.statSync(fullTarget).isFile()) continue;
          found.set(relPath, { name: path.basename(relPath), relPath, fullTarget, harness, candidates: [] });
        }
        const item = found.get(relPath);
        if (!item.candidates.some((c) => c.src === file.src)) {
          item.candidates.push({ harness, edition, src: file.src, sha256: file.sha256 });
        }
      }
    }
  }
  return [...found.values()];
}

module.exports = {
  ADAPTER_CATALOG,
  HARNESS_ALIASES,
  PROJECT_OWNED_FILES,
  resolveHarnessName,
  getInstallFiles,
  getInstalledAdapters,
};
