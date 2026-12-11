"use strict";

const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { parseGitPaths } = require("../src/commands/check");
const { QedLinter } = require("../src/linter");

test("Git NUL paths preserve newlines, spaces, and Unicode", () => {
  const names = ["src/name\nnewline.js", "src/file with spaces.js", "src/имя.js"];
  assert.deepEqual(parseGitPaths(Buffer.from(names.join("\0") + "\0", "utf8")), names);
  assert.deepEqual(parseGitPaths(Buffer.alloc(0)), []);
});

test("QED013 normalizes atlas paths and violation paths with Windows separators", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "qed-paths-"));
  try {
    fs.mkdirSync(path.join(dir, ".qed"));
    fs.mkdirSync(path.join(dir, "src"));
    fs.writeFileSync(path.join(dir, ".qed", "atlas.json"), JSON.stringify({ files: [{ file: "src\\first.js", symbols: ["formatDate"] }] }));
    fs.writeFileSync(path.join(dir, "src", "first.js"), "export function formatDate() {}\n");
    fs.writeFileSync(path.join(dir, "src", "second.js"), "export function format_date() {}\n");
    const relative = path.relative;
    let violations;
    try {
      path.relative = (...args) => relative(...args).replace(/\//g, "\\");
      violations = new QedLinter(dir).run().filter((v) => v.ruleId.startsWith("QED013"));
    } finally {
      path.relative = relative;
    }
    assert.equal(violations.length, 1);
    assert.equal(violations[0].file, "src/second.js");
    assert.match(violations[0].message, /src\/first\.js/);
    const linter = new QedLinter(dir);
    try {
      path.relative = () => "src\\nested\\file.js";
      linter.addViolation("QED002/ZERO_DEBUG", "test", "placeholder");
    } finally {
      path.relative = relative;
    }
    assert.equal(linter.violations[0].file, "src/nested/file.js");
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
