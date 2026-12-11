"use strict";
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");

// GENERATED CODE EXTENSIONS: scripts/build-adapters.js synchronizes this list.
const CODE_EXTENSIONS = new Set([".ts",".tsx",".js",".jsx",".mjs",".cjs",".py",".go",".rs",".sql",".html",".vue",".svelte"]);

function probe(command, args, cwd) {
  const env = { ...process.env, npm_config_offline: "true", npm_config_yes: "false" };
  if (process.platform === "win32") {
    const pathKey = Object.keys(env).find((key) => key.toLowerCase() === "path");
    const pathValue = env.PATH ?? (pathKey && env[pathKey]);
    for (const key of Object.keys(env)) if (key.toLowerCase() === "path") delete env[key];
    if (pathValue !== undefined) env.PATH = pathValue;
  }
  const options = { cwd, encoding: "utf8", env, windowsHide: true };
  if (process.platform === "win32" && /\.cmd$/i.test(command)) {
    // Expand values only after cmd has parsed the command line. This keeps %, !,
    // and shell metacharacters in paths from becoming shell syntax. Windows file
    // names cannot contain quotes or newlines; reject them rather than guessing.
    const values = [command, ...args];
    if (values.some((value) => /["\r\n]/.test(value))) return { status: null };
    const tokens = values.map((value, index) => {
      const name = `QED_HOOK_ARG_${index}`;
      env[name] = value;
      return `"%${name}%"`;
    });
    return spawnSync(process.env.ComSpec || process.env.COMSPEC || "cmd.exe", ["/d", "/v:off", "/s", "/c", `"${tokens.join(" ")}"`], { ...options, windowsVerbatimArguments: true });
  }
  return spawnSync(command, args, options);
}

function windowsPathCandidates(name) {
  const key = Object.keys(process.env).find((entry) => entry.toLowerCase() === "path");
  const value = process.env.PATH ?? (key && process.env[key]) ?? "";
  return value.split(";").filter(Boolean).map((dir) => path.join(dir.replace(/^"|"$/g, ""), name)).filter((file) => {
    try { return fs.statSync(file).isFile(); } catch (error) {
      if (error.code === "ENOENT" || error.code === "ENOTDIR") return false;
      throw error;
    }
  }).map((file) => [file, []]);
}

function resolveRunner(cwd) {
  const candidates = [
    ["qed", []],
    ...(process.platform === "win32" ? windowsPathCandidates("qed.cmd") : []),
    [path.join(cwd, "node_modules", ".bin", process.platform === "win32" ? "qed.cmd" : "qed"), []],
    [process.platform === "win32" ? "npx.cmd" : "npx", ["--no-install", "qed-standard"]],
  ];
  try {
    candidates.splice(2, 0, [process.execPath, [require.resolve("qed-standard/bin/qed-engine.js", { paths: [cwd] })]]);
  } catch (error) {
    if (error.code !== "MODULE_NOT_FOUND") throw error;
  }
  const localEngine = path.resolve(__dirname, "../../bin/qed-engine.js");
  if (path.basename(__dirname) === "hooks" && path.basename(path.dirname(__dirname)) === "core" && fs.existsSync(localEngine)) {
    candidates.push([process.execPath, [localEngine]]);
  }
  const cwdPackage = path.join(cwd, "package.json");
  try {
    if (JSON.parse(fs.readFileSync(cwdPackage, "utf8")).name === "qed-standard" && fs.existsSync(path.join(cwd, "bin", "qed-engine.js"))) {
      candidates.push([process.execPath, [path.join(cwd, "bin", "qed-engine.js")]]);
    }
  } catch (error) {
    if (error.code !== "ENOENT" && !(error instanceof SyntaxError)) throw error;
  }
  for (const [command, prefix] of candidates) {
    const result = probe(command, [...prefix, "--version"], cwd);
    if (result.status === 0) return { command, prefix };
    if (process.platform === "win32" && path.basename(command).toLowerCase() === "qed.cmd" && fs.existsSync(command)) {
      const detail = result.error ? result.error.message : (result.stderr || "").trim();
      process.stderr.write(`Q.E.D.: runner probe failed (${command}, status ${result.status})${detail ? `: ${detail}` : ""}\n`);
    }
  }
  return null;
}

function cleanCodeTree(cwd) {
  const git = spawnSync("git", ["status", "--porcelain=v1", "-z", "--untracked-files=all"], { cwd, encoding: "utf8", windowsHide: true });
  if (git.status !== 0) return false;
  const entries = git.stdout.split("\0");
  for (let i = 0; i < entries.length; i++) {
    const entry = entries[i];
    if (!entry) continue;
    const names = [entry.slice(3)];
    if (/[RC]/.test(entry.slice(0, 2))) names.push(entries[++i] || "");
    if (names.some((name) => CODE_EXTENSIONS.has(path.extname(name).toLowerCase()))) return false;
  }
  return true;
}

function main(event) {
  const cwd = process.cwd();
  const stop = event.hook_event_name === "Stop";
  const file = event.tool_input && (event.tool_input.file_path || event.tool_input.path);
  let receiptStatus = null;
  if (stop) {
    try {
      const receipt = JSON.parse(fs.readFileSync(path.join(cwd, ".qed", "receipt.json"), "utf8"));
      receiptStatus = receipt && receipt.status;
    } catch (error) {
      if (error.code !== "ENOENT") receiptStatus = "invalid";
    }
    if (receiptStatus === "failed") {
      process.stderr.write("Q.E.D.: verification failed; run qed verify before finishing.\n");
      return 2;
    }
    if (receiptStatus === null && cleanCodeTree(cwd)) return 0;
  } else {
    if (!file || typeof file !== "string" || !CODE_EXTENSIONS.has(path.extname(file).toLowerCase())) return 0;
    try { if (!fs.statSync(path.resolve(cwd, file)).isFile()) return 0; } catch (error) { if (error.code === "ENOENT" || error.code === "ENOTDIR") return 0; throw error; }
  }
  const runner = resolveRunner(cwd);
  if (!runner) {
    if (stop && receiptStatus === "passed" && cleanCodeTree(cwd)) return 0;
    process.stderr.write(stop ? "Q.E.D.: runner unavailable; cannot validate receipt. Run qed verify before finishing.\n" : "Q.E.D.: runner unavailable; runtime check skipped.\n");
    return stop ? 2 : 0;
  }
  const args = stop ? ["receipt", "--quiet"] : ["check", "--compact", path.resolve(cwd, file)];
  const result = probe(runner.command, [...runner.prefix, ...args], cwd);
  if (result.stdout) process.stdout.write(result.stdout);
  if (result.stderr) process.stderr.write(result.stderr);
  if (result.status !== 0 && stop && (receiptStatus === "passed" || receiptStatus === null) && cleanCodeTree(cwd)) return 0;
  if (result.status !== 0 && stop) process.stderr.write("Q.E.D.: receipt missing, invalid, stale, or unavailable; run qed verify before finishing.\n");
  return result.status === 0 ? 0 : 2;
}

try {
  const event = process.argv[2] ? JSON.parse(process.argv[2]) : JSON.parse(fs.readFileSync(0, "utf8") || "{}");
  process.exitCode = main(event);
} catch (error) {
  process.stderr.write(`Q.E.D.: runtime check failed: ${error.message}\n`);
  process.exitCode = 2;
}
