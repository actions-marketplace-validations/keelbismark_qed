"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");

test("tracked hook wrappers are executable and use LF", () => {
  const root = path.join(__dirname, "..");
  const result = spawnSync("git", ["ls-files", "-s", "*run-hook.cmd", "bin/qed", "install.sh", "core/hooks/runtime-check", "core/hooks/session-start"], { cwd: root, encoding: "utf8" });
  assert.equal(result.status, 0, result.stderr);
  const entries = result.stdout.trim().split("\n");
  assert.equal(entries.length, 8);
  for (const entry of entries) {
    assert.match(entry, /^100755 /);
    const file = entry.slice(entry.indexOf("\t") + 1);
    if (file.endsWith("run-hook.cmd")) assert.equal(fs.readFileSync(path.join(root, file)).includes(Buffer.from("\r\n")), false, file);
  }
});
