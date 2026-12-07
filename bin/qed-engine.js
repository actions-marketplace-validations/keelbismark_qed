#!/usr/bin/env node
"use strict";

/**
 * Q.E.D. (Quod Erat Demonstrandum) Mechanical Verification Engine
 * Thin CLI entrypoint delegating to modular zero-dependency engine in src/.
 */

const { QedLinter } = require("../src/linter");
const { runCli } = require("../src/cli");

if (require.main === module) {
  try {
    process.exit(runCli(process.argv));
  } catch (error) {
    if (error.code !== "QED_CONFIG_INVALID") throw error;
    process.stderr.write(`Configuration error: ${error.message}\n`);
    process.exit(1);
  }
}

module.exports = { QedLinter };
