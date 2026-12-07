"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { treeHash } = require("../src/commands/tree-hash");

test("binary CRLF and LF are distinct in non-Git and Git projects", (t) => {
  for (const useGit of [false, true]) {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "qed-hash-bytes-"));
    t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
    if (useGit) {
      const result = spawnSync("git", ["init", "-q"], { cwd: dir });
      assert.equal(result.status, 0);
    }
    const file = path.join(dir, "data.bin");
    fs.writeFileSync(file, Buffer.from([0, 13, 10, 255]));
    const crlf = treeHash(dir);
    fs.writeFileSync(file, Buffer.from([0, 10, 255]));
    assert.notEqual(treeHash(dir), crlf);
  }
});

test("temporary receipt files are excluded outside Git", (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "qed-hash-receipt-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const initial = treeHash(dir);
  fs.mkdirSync(path.join(dir, ".qed"));
  fs.writeFileSync(path.join(dir, ".qed", "receipt.json.tmp-123"), "temporary receipt");
  assert.equal(treeHash(dir), initial);
  fs.writeFileSync(path.join(dir, ".qed", "other"), "tracked content");
  assert.notEqual(treeHash(dir), initial);
});
