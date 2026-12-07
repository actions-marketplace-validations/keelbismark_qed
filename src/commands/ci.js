"use strict";

const { spawnSync } = require("node:child_process");
const { colors, print, printErr, parseJsonSafe } = require("../output");

function watchCI(targetDir, extraArgs = []) {
  const ghProbe = spawnSync("gh", ["--version"], { encoding: "utf8" });
  if (ghProbe.status !== 0) {
    print(colors.yellow("GitHub CLI (gh) is not installed. Polling requires gh CLI."));
    print("Install gh CLI from: https://cli.github.com/");
    return 1;
  }

  const explicitRunId = extraArgs.find((a) => /^\d{5,}$/.test(a));
  if (explicitRunId) {
    print(colors.bold(`Watching explicitly specified CI Run #${explicitRunId}...\n`));
    const watchRes = spawnSync("gh", ["run", "watch", explicitRunId, "--exit-status"], {
      cwd: targetDir,
      stdio: "inherit",
    });
    return watchRes.status ?? 1;
  }

  let currentBranch = null;
  const branchFlagIndex = extraArgs.indexOf("--branch");
  if (branchFlagIndex !== -1 && extraArgs[branchFlagIndex + 1]) {
    currentBranch = extraArgs[branchFlagIndex + 1];
  } else {
    const branchRes = spawnSync("git", ["rev-parse", "--abbrev-ref", "HEAD"], {
      cwd: targetDir,
      encoding: "utf8",
    });
    if (branchRes.status === 0 && branchRes.stdout) {
      currentBranch = branchRes.stdout.trim();
    }
  }

  print(colors.cyan(`Connecting to GitHub Actions CI stream${currentBranch ? ` for branch [${currentBranch}]` : ""}...`));

  const listArgs = ["run", "list", "--limit", "1", "--json", "databaseId,status,conclusion,name,headBranch"];
  if (currentBranch && currentBranch !== "HEAD") {
    listArgs.push("--branch", currentBranch);
  }

  const res = spawnSync("gh", listArgs, { cwd: targetDir, encoding: "utf8" });
  if (res.status !== 0 || !res.stdout) {
    printErr(colors.red("Failed to query GitHub Actions runs."));
    return 1;
  }

  const parsed = parseJsonSafe(res.stdout);
  if (!parsed.ok) {
    printErr(colors.red(`Error parsing GitHub Actions response: ${parsed.error?.message || "Invalid JSON"}`));
    return 1;
  }

  const runs = parsed.data;
  if (!runs || runs.length === 0) {
    print(colors.yellow(`No recent CI runs found${currentBranch ? ` for branch ${currentBranch}` : ""}.`));
    return 0;
  }

  const runId = runs[0].databaseId;
  print(colors.bold(`Watching CI Run #${runId} (${runs[0].name}) on [${runs[0].headBranch || "unknown"}]...\n`));
  const watchRes = spawnSync("gh", ["run", "watch", runId.toString(), "--exit-status"], {
    cwd: targetDir,
    stdio: "inherit",
  });
  return watchRes.status ?? 1;
}

module.exports = { watchCI };
