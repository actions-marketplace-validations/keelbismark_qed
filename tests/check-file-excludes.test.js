"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const engine = path.resolve(__dirname, "../bin/qed-engine.js");

test("single-file checks honor ignore patterns and excluded directories", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "qed-file-excludes-"));
  try {
    fs.writeFileSync(path.join(dir, ".qedrc.json"), JSON.stringify({
      ignorePatterns: ["ignored/**", "nested/specific.js"],
      excludeDirs: ["third_party"],
      rules: { QED002: "error" },
    }));
    for (const file of ["ignored/a.js", "nested/specific.js", "nested/third_party/a.js", "included.js"]) {
      const target = path.join(dir, file);
      fs.mkdirSync(path.dirname(target), { recursive: true });
      fs.writeFileSync(target, "console.log('debug');\n");
    }
    function check(file) {
      const result = spawnSync(process.execPath, [engine, "check", path.join(dir, file), "--json", "--no-baseline"], { cwd: dir, encoding: "utf8" });
      assert.ok(result.status === 0 || result.status === 1, result.stderr);
      return JSON.parse(result.stdout);
    }
    for (const file of ["ignored/a.js", "nested/specific.js", "nested/third_party/a.js"]) {
      assert.equal(check(file).total, 0, file);
    }
    assert.ok(check("included.js").violations.some((v) => v.ruleId.startsWith("QED002")));
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
