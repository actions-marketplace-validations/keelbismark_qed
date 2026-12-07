#!/usr/bin/env node
"use strict";

// Single generator for every derived adapter artifact. harnesses.json is the only
// hand-edited mapping; core/skills and core/hooks are the only hand-edited skill/hook
// sources; package.json is the only version source. `--check` verifies all of them.

const fs = require("node:fs");
const path = require("node:path");
const { normalizeEol, contentSha256 } = require("../src/init/hash");

const root = path.resolve(__dirname, "..");
const SCOPES = ["local", "global"];
const EDITIONS = ["full", "lite"];
const DOCS_START = "<!-- GENERATED:START -->";
const DOCS_END = "<!-- GENERATED:END -->";
const SHELL_START = "# >>> QED-GENERATED-MANIFEST (edit harnesses.json, then run: node scripts/build-adapters.js) >>>";
const SHELL_END = "# <<< QED-GENERATED-MANIFEST <<<";

function abs(rel) {
  return path.join(root, rel);
}
function readText(rel) {
  return fs.readFileSync(abs(rel), "utf8");
}
function readJson(rel) {
  return JSON.parse(readText(rel));
}
function usesCrlf(text) {
  return /\r\n/.test(text);
}
function withEol(text, crlf) {
  const lf = normalizeEol(text);
  return crlf ? lf.replace(/\n/g, "\r\n") : lf;
}

// ---------------------------------------------------------------------------
// Sanity checks: hard errors (not "stale"), the mapping itself is wrong.
// ---------------------------------------------------------------------------
function validateManifest(manifest) {
  const errors = [];
  const ids = new Set();
  const globalOwners = { full: new Map(), lite: new Map() };

  for (const h of manifest.harnesses) {
    if (ids.has(h.id)) errors.push(`Duplicate harness id: ${h.id}`);
    ids.add(h.id);
    for (const scope of SCOPES) {
      for (const edition of EDITIONS) {
        const list = h[scope] && h[scope][edition];
        if (!Array.isArray(list) || list.length === 0) {
          errors.push(`${h.id}.${scope}.${edition} must be a non-empty list of {src, dest}`);
          continue;
        }
        const seen = new Set();
        for (const file of list) {
          const where = `${h.id}.${scope}.${edition}: ${file.src} -> ${file.dest}`;
          if (!file.src || !file.dest) errors.push(`${where} (missing src or dest)`);
          if (path.posix.isAbsolute(file.dest) || file.dest.split("/").includes("..") || file.dest.includes("\\")) {
            errors.push(`${where} (dest must be a relative POSIX path without '..')`);
          }
          if (file.src && !fs.existsSync(abs(file.src))) errors.push(`${where} (source file missing)`);
          if (seen.has(file.dest)) errors.push(`${where} (duplicate dest within one list)`);
          seen.add(file.dest);
          if (scope === "global") {
            const owner = globalOwners[edition].get(file.dest);
            if (owner && owner.src !== file.src) {
              errors.push(`Global ${edition} collision on ~/${file.dest}: ${owner.harness} (${owner.src}) vs ${h.id} (${file.src})`);
            } else if (!owner) {
              globalOwners[edition].set(file.dest, { harness: h.id, src: file.src });
            }
          }
        }
      }
    }
  }
  for (const adapter of manifest.runtimeAdapters || []) {
    if (!adapter.source || !adapter.target || !fs.existsSync(abs(adapter.source))) errors.push(`Runtime adapter source missing: ${adapter.source}`);
    if (path.isAbsolute(adapter.target || "") || (adapter.target || "").split("/").includes("..")) errors.push(`Invalid runtime adapter target: ${adapter.target}`);
  }
  for (const [alias, target] of Object.entries(manifest.aliases || {})) {
    if (!ids.has(target)) errors.push(`Alias ${alias} points to unknown harness ${target}`);
  }
  for (const kind of ["skills", "hooks"]) {
    const spec = manifest.canonical && manifest.canonical[kind];
    if (!spec) {
      errors.push(`canonical.${kind} is required`);
      continue;
    }
    for (const name of spec.names) {
      const rel = kind === "skills" ? `${spec.source}/${name}/SKILL.md` : `${spec.source}/${name}`;
      if (!fs.existsSync(abs(rel))) errors.push(`Canonical ${kind} source missing: ${rel}`);
    }
  }
  return errors;
}

// ---------------------------------------------------------------------------
// Derived artifacts. Each returns Map<relPath, expectedContent>.
// ---------------------------------------------------------------------------
function canonicalMirrors(manifest) {
  const out = new Map();
  for (const kind of ["skills", "hooks"]) {
    const spec = manifest.canonical[kind];
    for (const name of spec.names) {
      const tail = kind === "skills" ? `${name}/SKILL.md` : name;
      const content = readText(`${spec.source}/${tail}`);
      for (const target of spec.targets) out.set(`${target}/${tail}`, content);
    }
  }
  return out;
}

function stampVersion(rel, content, version) {
  const isYaml = rel.endsWith(".yaml") || rel.endsWith(".yml");
  const pattern = isYaml ? /^(version:[ \t]*)[^\r\n]*()/m : /("version"\s*:\s*")[^"]*(")/;
  if (!pattern.test(content)) throw new Error(`Versioned manifest has no version field: ${rel}`);
  return content.replace(pattern, (match, head, tail) => `${head}${version}${tail}`);
}

function versionedManifests(manifest, version) {
  const out = new Map();
  for (const rel of manifest.versionedManifests) out.set(rel, stampVersion(rel, readText(rel), version));
  return out;
}

function buildCatalog(manifest, version, overlay) {
  const sourceContent = (rel) => (overlay.has(rel) ? overlay.get(rel) : fs.readFileSync(abs(rel)));
  const withHashes = (list) => list.map((f) => ({ src: f.src, dest: f.dest, sha256: contentSha256(sourceContent(f.src)) }));
  return {
    schemaVersion: manifest.schemaVersion,
    packageVersion: version,
    aliases: manifest.aliases,
    harnesses: manifest.harnesses.map((h) => ({
      id: h.id,
      name: h.name,
      tier: h.tier,
      integration: h.integration,
      local: { full: withHashes(h.local.full), lite: withHashes(h.local.lite) },
      global: { full: withHashes(h.global.full), lite: withHashes(h.global.lite) },
    })),
  };
}

function renderDocsTable(manifest) {
  const code = (list) => list.map((f) => `\`${f.dest}\``).join(", ");
  const rows = [
    "| Harness | Tier | Local (project) files | Global (`~/`) files | Lite local files |",
    "| --- | ---: | --- | --- | --- |",
  ];
  for (const h of manifest.harnesses) {
    rows.push(`| ${h.name} (\`${h.id}\`) | ${h.tier} | ${code(h.local.full)} | ${code(h.global.full)} | ${code(h.local.lite)} |`);
  }
  return `${DOCS_START}\n${rows.join("\n")}\n${DOCS_END}`;
}

function replaceBetween(content, start, end, generated, rel) {
  const from = content.indexOf(start);
  const to = content.indexOf(end);
  if (from < 0 || to < from) throw new Error(`${rel} must contain generated markers`);
  return `${content.slice(0, from)}${generated}${content.slice(to + end.length)}`;
}

function manifestRows(manifest) {
  const rows = [];
  for (const h of manifest.harnesses) {
    for (const scope of SCOPES) {
      for (const edition of EDITIONS) {
        for (const f of h[scope][edition]) rows.push([h.id, scope, edition, f.src, f.dest].join("|"));
      }
    }
  }
  return rows;
}

function renderBashBlock(manifest, version) {
  const ids = manifest.harnesses.map((h) => h.id);
  const aliasCases = Object.entries(manifest.aliases).map(([a, t]) => `        ${a}) echo "${t}" ;;`);
  return [
    SHELL_START,
    `QED_VERSION="${version}"`,
    `QED_HARNESSES="${ids.join(" ")}"`,
    "qed_resolve_harness() {",
    '    case "$1" in',
    ...aliasCases,
    '        *) echo "$1" ;;',
    "    esac",
    "}",
    "qed_manifest() {",
    ...manifestRows(manifest).reduce((lines, row, index) => {
      const quoted = `'${row.replace(/'/g, "'\\''")}'`;
      if (index % 4 === 0) lines.push(`    printf '%s\\n' ${quoted}`);
      else lines[lines.length - 1] += ` ${quoted}`;
      return lines;
    }, []),
    "}",
    SHELL_END,
  ].join("\n");
}

function renderPowerShellBlock(manifest, version) {
  const ids = manifest.harnesses.map((h) => `"${h.id}"`);
  const aliases = Object.entries(manifest.aliases).map(([a, t]) => `    "${a}" = "${t}"`);
  return [
    SHELL_START,
    `$QedVersion = "${version}"`,
    `$QedHarnesses = @(${ids.join(", ")})`,
    "$QedAliases = @{",
    ...aliases,
    "}",
    "$QedManifest = @(",
    ...manifestRows(manifest).reduce((lines, row, index) => {
      const quoted = `'${row.replace(/'/g, "''")}'`;
      if (index % 4 === 0) lines.push(`    ${quoted}`);
      else lines[lines.length - 1] += `, ${quoted}`;
      if (index % 4 === 3 && index !== manifestRows(manifest).length - 1) lines[lines.length - 1] += ",";
      return lines;
    }, []),
    ") -join \"`n\"",
    SHELL_END,
  ].join("\n");
}

function packageJsonOutput() {
  const pkg = readJson("package.json");
  for (const entry of ["harnesses.json", "src/init/catalog.generated.json"]) {
    if (!pkg.files.includes(entry)) pkg.files.push(entry);
  }
  return `${JSON.stringify(pkg, null, 2)}\n`;
}

// ---------------------------------------------------------------------------
function collectOutputs() {
  const manifest = readJson("harnesses.json");
  const version = readJson("package.json").version;
  const errors = validateManifest(manifest);
  if (errors.length) throw new Error(`harnesses.json sanity check failed:\n  - ${errors.join("\n  - ")}`);

  const outputs = new Map([...canonicalMirrors(manifest), ...versionedManifests(manifest, version)]);
  for (const adapter of manifest.runtimeAdapters || []) outputs.set(adapter.target, readText(adapter.source));
  const extensions = [...require("../src/config").CODE_EXTENSIONS];
  const runtime = readText("core/hooks/runtime-check.cjs").replace(/const CODE_EXTENSIONS = new Set\(\[[^\n]*\]\);/, `const CODE_EXTENSIONS = new Set(${JSON.stringify(extensions)});`);
  outputs.set("core/hooks/runtime-check.cjs", runtime);
  for (const target of manifest.canonical.hooks.targets) outputs.set(`${target}/runtime-check.cjs`, runtime);
  const catalog = buildCatalog(manifest, version, outputs);
  const { harnesses, ...catalogHeader } = catalog;
  const headerLines = JSON.stringify(catalogHeader, null, 2).split("\n");
  headerLines.pop();
  headerLines[headerLines.length - 1] += ",";
  outputs.set("src/init/catalog.generated.json", `${headerLines.join("\n")}\n  "harnesses": [\n${harnesses.map((h) => `    ${JSON.stringify(h)}`).join(",\n")}\n  ]\n}\n`);
  outputs.set("package.json", packageJsonOutput());
  outputs.set("docs/harnesses.md", replaceBetween(readText("docs/harnesses.md"), DOCS_START, DOCS_END, renderDocsTable(manifest), "docs/harnesses.md"));
  outputs.set("install.sh", replaceBetween(readText("install.sh"), SHELL_START, SHELL_END, renderBashBlock(manifest, version), "install.sh"));
  outputs.set("install.ps1", replaceBetween(readText("install.ps1"), SHELL_START, SHELL_END, renderPowerShellBlock(manifest, version), "install.ps1"));
  return outputs;
}

function main() {
  const check = process.argv.includes("--check");
  const outputs = collectOutputs();
  let stale = 0;
  for (const [rel, expected] of outputs) {
    const target = abs(rel);
    const current = fs.existsSync(target) ? fs.readFileSync(target, "utf8") : null;
    const hookWrapper = path.posix.basename(rel) === "run-hook.cmd";
    if (current !== null && (hookWrapper ? current === normalizeEol(expected) : normalizeEol(current) === normalizeEol(expected))) continue;
    stale++;
    if (check) {
      console.error(`Generated artifact is stale: ${rel}`);
      continue;
    }
    // The Batch/POSIX-sh wrapper must always use LF; preserve other artifacts' EOLs.
    const crlf = !hookWrapper && current !== null && usesCrlf(current);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, withEol(expected, crlf), "utf8");
    if (hookWrapper) fs.chmodSync(target, 0o755);
    process.stdout.write(`Generated ${rel}\n`);
  }
  if (check && stale) {
    console.error(`${stale} generated artifact(s) out of date. Run: node scripts/build-adapters.js`);
    process.exitCode = 1;
  } else if (check) {
    process.stdout.write(`All ${outputs.size} generated adapter artifacts are up to date (skills, hooks, manifest versions, catalog, docs, installers).\n`);
  }
}

try {
  main();
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
