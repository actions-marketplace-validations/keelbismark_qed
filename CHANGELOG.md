# Changelog

## [1.1.1] - 2026-12-07

### Fixed
- Run the full JavaScript test suite in CI and preserve executable script permissions and LF hook wrappers.
- Bind binary-safe tree hashes to HEAD; prevent verification TOCTOU and write atomic, strict receipts. Stop hooks fail closed after failed verification or unverified code changes.
- Make `clean --dry-run` safe and protect user files and hooks from unintended removal or replacement.
- Correct scoped Git checks in subdirectories, separate JavaScript and Python package managers, enable `stack.customRules`, and fail closed on invalid CLI configuration.
- Harden `ci`, `exec` and `update`; resolve hook paths correctly in Git worktrees and respect `core.hooksPath`.
- Include QED014–QED016 in configuration schemas and generated defaults; document v1.1.0 workflow rollout status in the READMEs.

## [1.1.0] - 2026-12-07

### Added
- Modular zero-runtime-dependency CLI with project onboarding, stack and tier configuration, an anti-duplication Atlas, custom rules and polyglot checks.
- Rules QED013–QED016 for Atlas helper comparisons, Python bare exceptions, Rust unwrap patterns and tier-based complexity ceilings; extended timeout checks for Python and Go.
- Changed/staged checks and baselines, plus `verify`, tree-bound verification receipts and `handoff` summaries.
- Shared post-edit and stop runtime checks and adapter integrations for Claude, Hermes, OpenCode and Pi; runtime support and live-session limitations are documented in the README.
- Generated harness catalog and adapter synchronization checks, with cross-platform and receipt regression suites.

### Changed
- Defined LF text and CRLF Windows script checkout policies; ignored local Q.E.D. receipts, working artifacts and the root OpenCode installation.
- Clarified CLI help, package contents, verification workflow and the distinction between mechanical fixture measurements and LLM quality.
