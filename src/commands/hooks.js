"use strict";

const fs = require("node:fs");
const path = require("node:path");
const { colors, print, printErr } = require("../output");

function buildHookScript(title, subcommand, blockMsg, includePsTestsFallback = false) {
  const extraFallback = includePsTestsFallback
    ? `elif [ -f "./tests/verify-linter.ps1" ] && command -v powershell >/dev/null 2>&1; then
    powershell -ExecutionPolicy Bypass -File "./tests/verify-linter.ps1"
    EXIT_CODE=$?
`
    : `elif [ -f "./bin/qed" ]; then
    ./bin/qed ${subcommand}
    EXIT_CODE=$?
elif [ -f "./bin/qed.ps1" ]; then
    pwsh -ExecutionPolicy Bypass -File "./bin/qed.ps1" ${subcommand} || powershell -ExecutionPolicy Bypass -File "./bin/qed.ps1" ${subcommand}
    EXIT_CODE=$?
`;

  return `#!/usr/bin/env sh
# Q.E.D. Automated Mechanical Gate (${subcommand})

echo "${title}"

if command -v qed >/dev/null 2>&1; then
    qed ${subcommand}
    EXIT_CODE=$?
elif [ -x "./node_modules/.bin/qed" ] || [ -f "./node_modules/.bin/qed" ]; then
    ./node_modules/.bin/qed ${subcommand}
    EXIT_CODE=$?
elif command -v npx >/dev/null 2>&1 && npx --no-install qed-standard --version >/dev/null 2>&1; then
    npx --no-install qed-standard ${subcommand}
    EXIT_CODE=$?
elif command -v node >/dev/null 2>&1 && [ -f "./bin/qed-engine.js" ]; then
    node "./bin/qed-engine.js" ${subcommand}
    EXIT_CODE=$?
${extraFallback}else
    echo "ERROR: Q.E.D. runner not found. Install 'qed-standard' locally (npm i -D qed-standard) or globally (npm i -g qed-standard)." >&2
    exit 1
fi

if [ "$EXIT_CODE" -ne 0 ]; then
    echo "${blockMsg}" >&2
    exit 1
fi
exit 0
`;
}

function writeExecutableHook(filePath, content) {
  fs.writeFileSync(filePath, content, { mode: 0o755, encoding: "utf8" });
  if (process.platform !== "win32") {
    fs.chmodSync(filePath, 0o755);
  }
}

function installGitHooks(hooksDir) {
  // Keep generated receipt state local without changing the project's .gitignore.
  const gitDir = path.dirname(path.resolve(hooksDir));
  const excludePath = path.join(gitDir, "info", "exclude");
  fs.mkdirSync(path.dirname(excludePath), { recursive: true });
  let exclude = "";
  try {
    exclude = fs.readFileSync(excludePath, "utf8");
  } catch (err) {
    if (err.code !== "ENOENT") throw err;
  }
  if (!exclude.split(/\r?\n/).some((line) => line.trim() === ".qed/receipt.json")) {
    const separator = exclude.length > 0 && !exclude.endsWith("\n") ? "\n" : "";
    fs.writeFileSync(excludePath, `${exclude}${separator}.qed/receipt.json\n`, "utf8");
  }

  if (!fs.existsSync(hooksDir)) {
    fs.mkdirSync(hooksDir, { recursive: true });
  }

  const preCommitScript = buildHookScript(
    "Running Q.E.D. Pre-Commit Gate...",
    "check --staged",
    "Commit BLOCKED by Q.E.D. Mechanical Verification Gate.",
    false
  );
  writeExecutableHook(path.join(hooksDir, "pre-commit"), preCommitScript);

  const prePushScript = buildHookScript(
    "Running Q.E.D. Pre-Push Test Gate...",
    "test",
    "Push BLOCKED by Q.E.D. Test Verification Gate.",
    true
  );
  writeExecutableHook(path.join(hooksDir, "pre-push"), prePushScript);
}

function runHookCommand(targetDir) {
  const gitDir = path.join(path.resolve(targetDir), ".git");
  const hooksDir = path.join(gitDir, "hooks");
  if (!fs.existsSync(gitDir)) {
    printErr(colors.red("Error: No .git directory found. Cannot install hooks."));
    return 1;
  }
  installGitHooks(hooksDir);
  print(colors.green(`[+] Installed Q.E.D. hooks: pre-commit & pre-push to ${hooksDir}`));
  return 0;
}

module.exports = {
  buildHookScript,
  installGitHooks,
  runHookCommand,
};
