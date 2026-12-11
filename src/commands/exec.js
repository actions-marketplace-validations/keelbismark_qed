"use strict";

const { spawnSync } = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");
const { colors, print, printErr } = require("../output");

function spawnCommand(commandArgs) {
  const [command, ...args] = commandArgs;
  const options = { stdio: "pipe", encoding: "utf8", maxBuffer: 64 * 1024 * 1024 };
  if (process.platform !== "win32") return spawnSync(command, args, options);
  let script = /\.(?:cmd|bat)$/i.test(command) ? command : null;
  if (!script && !path.extname(command)) {
    const candidates = (process.env.PATH || process.env.Path || "").split(";");
    for (const dir of candidates) {
      const candidate = path.join(dir.replace(/^"|"$/g, ""), `${command}.cmd`);
      if (fs.existsSync(candidate)) { script = candidate; break; }
    }
  }
  if (!script) return spawnSync(command, args, options);
  const values = [script, ...args];
  if (values.some((value) => /["\r\n]/.test(value))) return { status: null, error: new Error("Unsafe quote or newline in batch argument") };
  const env = { ...process.env };
  const tokens = values.map((value, index) => {
    const name = `QED_EXEC_ARG_${index}`;
    env[name] = value;
    return `"%${name}%"`;
  });
  return spawnSync(process.env.ComSpec || process.env.COMSPEC || "cmd.exe", ["/d", "/v:off", "/s", "/c", `"${tokens.join(" ")}"`], { ...options, env, windowsVerbatimArguments: true });
}

function runCompactExec(commandArgs) {
  if (commandArgs.length === 0) {
    printErr(colors.red("Error: No command specified for exec."));
    printErr("Usage: node bin/qed-engine.js exec <command...>");
    return 1;
  }

  const cmdString = commandArgs.join(" ");
  const res = spawnCommand(commandArgs);

  const stdout = res.stdout || "";
  const stderr = res.stderr || (res.error ? res.error.message : "");
  const combined = stdout + (stderr ? "\n" + stderr : "");
  const lines = combined.split(/\r?\n/).filter(Boolean);

  if (res.status === 0) {
    const summaryMatch = lines.find((l) => /(?:passed|passing|tests?|ok\b|build.*success|clean)/i.test(l));
    const summary = summaryMatch ? summaryMatch.trim() : "All checks passed successfully.";
    print(colors.green(`✓ PASS [exit 0]: ${summary}`));
    return 0;
  }

  print(colors.red(`✗ FAIL [exit ${res.status}]: ${cmdString}\n`));
  const relevantLines = lines.filter((l) => /\b(?:error|fail(?:ed|ure)?)\b/i.test(l) || !/^\s*(?:\[PASS\]|✓|PASS\b|\d+\s+passing\b)/i.test(l));

  const maxLines = 40;
  if (relevantLines.length <= maxLines) {
    print(relevantLines.join("\n"));
  } else {
    const head = relevantLines.slice(0, 15);
    const tail = relevantLines.slice(-20);
    print(head.join("\n"));
    print(colors.yellow(`\n[... ${relevantLines.length - 35} noise lines omitted for context economics ...]\n`));
    print(tail.join("\n"));
  }

  return res.status || 1;
}

module.exports = { runCompactExec };
