"use strict";
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { print, printErr } = require("../output");
const { treeHash } = require("./tree-hash");
const { detectProjectStack } = require("../init/analyzer");

function typecheckJob(root) {
  const pkgPath = path.join(root, "package.json");
  if (fs.existsSync(pkgPath)) {
    const pkg = JSON.parse(fs.readFileSync(pkgPath, "utf8"));
    if (typeof pkg.scripts?.typecheck === "string" && pkg.scripts.typecheck.trim()) {
      const manager = detectProjectStack(root).jsPackageManager || "npm";
      return { command: manager, args: ["run", "typecheck"], shell: process.platform === "win32" };
    }
  }
  if (!fs.existsSync(path.join(root, "tsconfig.json"))) return null;
  const local = path.join(root, "node_modules", ".bin", process.platform === "win32" ? "tsc.cmd" : "tsc");
  if (fs.existsSync(local)) return { command: process.platform === "win32" ? `"${local}"` : local, args: ["--noEmit"], shell: process.platform === "win32" };
  const probe = spawnSync("tsc", ["--version"], { cwd: root, stdio: "ignore", shell: process.platform === "win32" });
  if (probe.status === 0) return { command: "npx", args: ["--no-install", "tsc", "--noEmit"], shell: process.platform === "win32" };
  return null;
}

function writeReceipt(file, data) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const temporary = `${file}.tmp-${process.pid}-${require("node:crypto").randomBytes(8).toString("hex")}`;
  try {
    fs.writeFileSync(temporary, `${JSON.stringify(data, null, 2)}\n`, { flag: "wx", mode: 0o600 });
    fs.renameSync(temporary, file);
  } finally {
    fs.rmSync(temporary, { force: true });
  }
}

function runVerify(targetDir, options = {}) {
  const root = path.resolve(targetDir);
  const receiptPath = path.join(root, ".qed", "receipt.json");
  const commands = [];
  const scopeFlags = [options.changed && "--changed", options.staged && "--staged", options.base && "--base", options.base].filter(Boolean);
  const checkFlags = [...scopeFlags, options.strict && "--strict", options.json && "--json", options.compact && "--compact"].filter(Boolean);
  const testFlags = [options.e2e && "--e2e"].filter(Boolean);
  const engine = path.join(__dirname, "../../bin/qed-engine.js");
  const run = (name, command, args, shell = false) => {
    const started = Date.now();
    const result = spawnSync(command, args, { cwd: root, encoding: "utf8", shell, maxBuffer: 64 * 1024 * 1024 });
    const step = { name, command: [command, ...args].join(" "), status: result.status == null ? 1 : result.status, durationMs: Date.now() - started };
    commands.push(step);
    if (!options.json) {
      if (!options.compact) print(`\n> ${step.command}`);
      if (result.stdout) process.stdout.write(result.stdout);
      if (result.stderr || result.error) process.stderr.write(result.stderr || result.error.message);
    }
    return step.status === 0;
  };
  let passed = false;
  let receipt = null;
  let failureReason = "verification interrupted";
  try {
    try {
      writeReceipt(receiptPath, { version: 1, status: "failed", timestamp: new Date().toISOString(), reason: failureReason, step: null, treeHash: null });
    } catch (error) {
      try { fs.rmSync(receiptPath, { force: true }); } catch (cleanup) { throw new Error(`Unable to invalidate previous receipt: ${cleanup.message}; ${error.message}`); }
      throw error;
    }
    const initialHash = treeHash(root);
    if (run("check", process.execPath, [engine, "check", root, ...checkFlags])) {
      const typecheck = typecheckJob(root);
      if (!typecheck || run("typecheck", typecheck.command, typecheck.args, typecheck.shell)) {
        passed = run("test", process.execPath, [engine, "test", root, ...testFlags]);
      }
    }
    if (passed) {
      if (treeHash(root) !== initialHash) throw new Error("Tree changed during verification; run qed verify again.");
      receipt = { version: 1, status: "passed", timestamp: new Date().toISOString(), treeHash: initialHash, commands, strict: Boolean(options.strict), scope: { changed: Boolean(options.changed), staged: Boolean(options.staged), base: options.base || null, e2e: Boolean(options.e2e) } };
      writeReceipt(receiptPath, receipt);
    }
  } catch (error) {
    passed = false;
    receipt = null;
    failureReason = error.message;
    if (!options.json) printErr(`Verification failed: ${error.message}`);
    else commands.push({ name: "verify", status: 1, stderr: error.message });
  }
  if (!passed) {
    const failedStep = commands.find((step) => step.status !== 0);
    if (failedStep && failureReason === "verification interrupted") failureReason = `${failedStep.name} failed`;
    let currentHash = null;
    try { currentHash = treeHash(root); } catch (error) { failureReason += `; unable to hash tree: ${error.message}`; }
    try {
      receipt = { version: 1, status: "failed", timestamp: new Date().toISOString(), reason: failureReason, step: failedStep?.name || null, treeHash: currentHash, commands };
      writeReceipt(receiptPath, receipt);
    } catch (error) {
      receipt = null;
      printErr(`Unable to record verification failure: ${error.message}`);
    }
  }
  if (options.json) print(JSON.stringify({ passed, commands, receipt }));
  else if (passed && !options.compact) print(`Receipt: ${receiptPath}`);
  return { status: passed ? 0 : 1, receipt };
}
module.exports = { runVerify };
