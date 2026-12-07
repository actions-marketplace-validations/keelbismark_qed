"use strict";
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { print, printErr } = require("../output");
const { treeHash } = require("./tree-hash");

function typecheckJob(root) {
  const pkgPath = path.join(root, "package.json");
  if (fs.existsSync(pkgPath)) {
    const pkg = JSON.parse(fs.readFileSync(pkgPath, "utf8"));
    if (typeof pkg.scripts?.typecheck === "string" && pkg.scripts.typecheck.trim()) {
      return { command: "npm", args: ["run", "typecheck"], shell: process.platform === "win32" };
    }
  }
  if (!fs.existsSync(path.join(root, "tsconfig.json"))) return null;
  const local = path.join(root, "node_modules", ".bin", process.platform === "win32" ? "tsc.cmd" : "tsc");
  if (fs.existsSync(local)) return { command: process.platform === "win32" ? `"${local}"` : local, args: ["--noEmit"], shell: process.platform === "win32" };
  const probe = spawnSync("tsc", ["--version"], { cwd: root, stdio: "ignore", shell: process.platform === "win32" });
  if (probe.status === 0) return { command: "npx", args: ["--no-install", "tsc", "--noEmit"], shell: process.platform === "win32" };
  return null;
}

function runVerify(targetDir, options = {}) {
  const root = path.resolve(targetDir);
  const receiptPath = path.join(root, ".qed", "receipt.json");
  const commands = [];
  const flags = [options.strict && "--strict", options.changed && "--changed", options.staged && "--staged", options.base && "--base", options.base, options.e2e && "--e2e", options.json && "--json", options.compact && "--compact"].filter(Boolean);
  const engine = path.join(__dirname, "../../bin/qed-engine.js");
  const run = (name, command, args, shell = false) => {
    const result = spawnSync(command, args, { cwd: root, encoding: "utf8", shell, maxBuffer: 64 * 1024 * 1024 });
    const step = { name, command: [command, ...args].join(" "), status: result.status == null ? 1 : result.status, stdout: result.stdout || "", stderr: result.stderr || (result.error ? result.error.message : "") };
    commands.push(step);
    if (!options.json) {
      if (!options.compact) print(`\n> ${step.command}`);
      if (step.stdout) process.stdout.write(step.stdout);
      if (step.stderr) process.stderr.write(step.stderr);
    }
    return step.status === 0;
  };
  let passed = false;
  let receipt = null;
  try {
    fs.rmSync(receiptPath, { force: true });
    if (run("check", process.execPath, [engine, "check", root, ...flags])) {
      const typecheck = typecheckJob(root);
      if (!typecheck || run("typecheck", typecheck.command, typecheck.args, typecheck.shell)) {
        passed = run("test", process.execPath, [engine, "test", root, ...flags]);
      }
    }
    if (passed) {
      receipt = { version: 1, timestamp: new Date().toISOString(), treeHash: treeHash(root), commands, strict: Boolean(options.strict), scope: { changed: Boolean(options.changed), staged: Boolean(options.staged), base: options.base || null, e2e: Boolean(options.e2e) } };
      fs.mkdirSync(path.dirname(receiptPath), { recursive: true });
      fs.writeFileSync(receiptPath, `${JSON.stringify(receipt, null, 2)}\n`);
    }
  } catch (error) {
    passed = false;
    try { fs.rmSync(receiptPath, { force: true }); } catch (cleanupError) { printErr(`Unable to remove receipt: ${cleanupError.message}`); }
    if (!options.json) printErr(`Verification failed: ${error.message}`);
    else commands.push({ name: "verify", status: 1, stderr: error.message });
  }
  if (options.json) print(JSON.stringify({ passed, commands, receipt }));
  else if (passed && !options.compact) print(`Receipt: ${receiptPath}`);
  return { status: passed ? 0 : 1, receipt };
}
module.exports = { runVerify };
