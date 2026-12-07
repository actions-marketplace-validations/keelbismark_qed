"use strict";

const fs = require("node:fs");
const path = require("node:path");
const os = require("node:os");
const { spawnSync } = require("node:child_process");
const { colors, print, readTextSafe, getPackageVersion } = require("../output");
const { getInstalledAdapters } = require("../init/catalog");
const { fileSha256 } = require("../init/hash");
const { installGitHooks, resolveGitPaths } = require("./hooks");
const { safeFile, matchesCatalog } = require("../init/safety");

function isNewerVersion(remote, current) {
  const rParts = remote.split(".").map((n) => parseInt(n, 10) || 0);
  const cParts = current.split(".").map((n) => parseInt(n, 10) || 0);
  for (let i = 0; i < 3; i++) {
    if ((rParts[i] || 0) > (cParts[i] || 0)) return true;
    if ((rParts[i] || 0) < (cParts[i] || 0)) return false;
  }
  return false;
}

function checkNpmUpdate(currentVer) {
  if (process.env.QED_OFFLINE === "1" || process.env.NO_UPDATE_NOTIFIER === "1") return;

  const npmCli = path.join(path.dirname(process.execPath), "node_modules", "npm", "bin", "npm-cli.js");
  const spawnOpts = {
    cwd: os.tmpdir(),
    stdio: ["ignore", "pipe", "ignore"],
    encoding: "utf8",
    timeout: 2500,
    windowsHide: true,
  };

  const res = fs.existsSync(npmCli)
    ? spawnSync(process.execPath, [npmCli, "view", "qed-standard", "version"], spawnOpts)
    : spawnSync("npm", ["view", "qed-standard", "version"], {
        ...spawnOpts,
        shell: process.platform === "win32",
      });
  if (res.status !== 0 || !res.stdout) return;

  const latestVer = res.stdout.trim();
  if (latestVer && !latestVer.includes("\n") && !latestVer.includes(" ") && isNewerVersion(latestVer, currentVer)) {
    print(colors.cyan(`\nℹ Newer package available on npm: v${latestVer} (installed: v${currentVer})`));
    print(colors.gray("  Run 'npm install -g qed-standard' to update your global CLI."));
  }
}

function firstLine(text) {
  return (text.split(/\r?\n/).find((line) => line.trim() !== "") || "").trim();
}

// Choose which catalog source refreshes an installed file: an exact (unchanged) match wins,
// then the edition implied by the Lite marker, then the source sharing the same title line.
function pickSource(item, qedRoot) {
  const existing = readTextSafe(item.fullTarget) || "";
  const existingHash = fileSha256(item.fullTarget);
  const exact = item.candidates.find((c) => c.sha256 === existingHash);
  if (exact) return exact;

  const isLite = /Q\.E\.D\. Lite|Token-Optimized/.test(existing);
  const sameEdition = item.candidates.filter((c) => c.edition === (isLite ? "lite" : "full"));
  const pool = sameEdition.length > 0 ? sameEdition : item.candidates;
  const title = firstLine(existing);
  const titled = pool.find((c) => firstLine(readTextSafe(path.join(qedRoot, c.src)) || "") === title);
  return titled || pool[0];
}

function refreshInstalled(baseDir, options, qedRoot) {
  const installed = getInstalledAdapters(baseDir, options);
  let updatedCount = 0;
  let failedCount = 0;
  for (const item of installed) {
    if (!safeFile(baseDir, item.relPath) || (!options.force && !matchesCatalog(item.fullTarget, item.candidates))) {
      print(colors.yellow(`  [!] Preserved modified or unsafe adapter: ${item.relPath} (use --force for modified files)`));
      continue;
    }
    const source = pickSource(item, qedRoot);
    const fullSrc = path.join(qedRoot, source.src);
    try {
      fs.copyFileSync(fullSrc, item.fullTarget);
      print(`  ${colors.green("[+]")} Synchronized ${colors.bold(item.relPath)} ${colors.gray(`(${source.harness}, ${source.edition})`)}`);
      updatedCount++;
    } catch (err) {
      print(`  ${colors.red("✗")} Failed to copy ${item.relPath}: ${err.message}`);
      failedCount++;
    }
  }
  return { installed, updatedCount, failedCount };
}

function runUpdate(targetDir, options = {}) {
  const isGlobal = options.global === true;
  const qedRoot = path.resolve(__dirname, "..", "..");
  const currentVer = getPackageVersion(qedRoot);

  print(colors.cyan("=========================================================="));
  print(colors.cyan(" Q.E.D. Adapter & Rule Synchronizer"));
  print(colors.gray(" Evidence Before Assertions"));
  print(colors.cyan("=========================================================="));

  const baseDir = isGlobal ? os.homedir() : path.resolve(targetDir);
  print(colors.gray(isGlobal ? `Target: Global User Environments (${baseDir})\n` : `Target: ${baseDir}\n`));

  const { installed, updatedCount, failedCount } = refreshInstalled(baseDir, { global: isGlobal, force: options.force }, qedRoot);
  if (installed.length === 0) {
    if (isGlobal) {
      print(colors.yellow("! No Q.E.D. adapters detected in the global user profile."));
      print(colors.gray("  To install globally, run 'qed init --global --harness <name|all>'."));
    } else {
      print(colors.yellow("! No existing Q.E.D. adapters detected in this directory."));
      print(colors.gray("  To initialize Q.E.D. in this project, run 'qed init' or the installation script."));
      print(colors.gray("  To update global user configurations, run 'qed update --global'."));
    }
    return 0;
  }

  if (!isGlobal) {
    const gitPaths = resolveGitPaths(baseDir);
    if (gitPaths) {
      installGitHooks(gitPaths.hooksDir, { ...options, excludePath: gitPaths.excludePath });
    }
  }

  const scopeLabel = isGlobal ? "global adapter file(s)" : "adapter file(s)";
  if (failedCount) {
    print(colors.red(`\n✗ Synchronized ${updatedCount} ${scopeLabel}; ${failedCount} copy operation(s) failed.`));
  } else {
    print(colors.green(`\n✓ Synchronized ${updatedCount} ${scopeLabel} to Q.E.D. v${currentVer}.`));
  }
  checkNpmUpdate(currentVer);
  return failedCount ? 1 : 0;
}

module.exports = {
  isNewerVersion,
  runUpdate,
};
