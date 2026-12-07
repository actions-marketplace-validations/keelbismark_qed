"use strict";

const { spawnSync } = require("node:child_process");
const { colors, print, printErr } = require("../output");

function runCompactExec(commandArgs) {
  if (commandArgs.length === 0) {
    printErr(colors.red("Error: No command specified for exec."));
    printErr("Usage: node bin/qed-engine.js exec <command...>");
    return 1;
  }

  const cmdString = commandArgs.join(" ");
  const res = spawnSync(cmdString, {
    shell: true,
    stdio: "pipe",
    encoding: "utf8",
  });

  const stdout = res.stdout || "";
  const stderr = res.stderr || "";
  const combined = stdout + (stderr ? "\n" + stderr : "");
  const lines = combined.split(/\r?\n/).filter(Boolean);

  if (res.status === 0) {
    const summaryMatch = lines.find((l) => /(?:passed|passing|tests?|ok\b|build.*success|clean)/i.test(l));
    const summary = summaryMatch ? summaryMatch.trim() : "All checks passed successfully.";
    print(colors.green(`✓ PASS [exit 0]: ${summary}`));
    return 0;
  }

  print(colors.red(`✗ FAIL [exit ${res.status}]: ${cmdString}\n`));
  const relevantLines = lines.filter((l) => !/^\s*(?:\[PASS\]|✓|PASS\b|.*passing)/.test(l));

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
