# Supported Harnesses & Platform Integration Guide
*Part of the Q.E.D. Engineering Framework*

This document provides the complete integration matrix and setup reference for all 20 supported AI coding environments.

---

## 1. Quick Harness Directory

<!-- GENERATED:START -->
| Harness | Tier | Local (project) files | Global (`~/`) files | Lite local files |
| --- | ---: | --- | --- | --- |
| Google Antigravity (`antigravity`) | 1 | `GEMINI.md`, `.antigravity-plugin/plugin.json`, `.gemini/skills/using-qed/SKILL.md`, `.gemini/skills/qed-debug/SKILL.md`, `.gemini/skills/systematic-debugging/SKILL.md`, `.gemini/skills/qed-reconnaissance/SKILL.md`, `.gemini/skills/qed-blast-radius/SKILL.md`, `.gemini/skills/qed-verify/SKILL.md`, `.gemini/skills/qed-boost/SKILL.md`, `.gemini/skills/qed-review/SKILL.md` | `.gemini/config/GEMINI.md`, `.gemini/config/plugins/qed/plugin.json`, `.gemini/config/plugins/qed/hooks/hooks.json`, `.gemini/config/plugins/qed/hooks/run-hook.cmd`, `.gemini/config/plugins/qed/hooks/session-start`, `.gemini/config/skills/using-qed/SKILL.md`, `.gemini/config/skills/qed-debug/SKILL.md`, `.gemini/config/skills/systematic-debugging/SKILL.md`, `.gemini/config/skills/qed-reconnaissance/SKILL.md`, `.gemini/config/skills/qed-blast-radius/SKILL.md`, `.gemini/config/skills/qed-verify/SKILL.md`, `.gemini/config/skills/qed-boost/SKILL.md`, `.gemini/config/skills/qed-review/SKILL.md` | `GEMINI.md`, `.antigravity-plugin/plugin.json` |
| Gemini CLI (`gemini`) | 2 | `GEMINI.md`, `gemini-extension.json` | `.gemini/GEMINI.md`, `.gemini/gemini-extension.json` | `GEMINI.md`, `gemini-extension.json` |
| Cursor IDE (`cursor`) | 1 | `.cursorrules`, `.cursor-plugin/plugin.json`, `.cursor/rules/00-constitution.mdc`, `.cursor/rules/01-blast-radius.mdc`, `.cursor/rules/02-anti-duplication.mdc`, `.cursor/rules/03-tdd-discipline.mdc`, `.cursor/rules/04-three-am-readability.mdc`, `.cursor/rules/05-verification-gate.mdc`, `.cursor/rules/06-documentation-and-visuals.mdc`, `.cursor/rules/07-context-economics.mdc`, `.cursor/rules/08-security.mdc`, `.cursor/rules/09-database-migrations.mdc` | `.cursorrules`, `.cursor/rules/00-constitution.mdc`, `.cursor/rules/01-blast-radius.mdc`, `.cursor/rules/02-anti-duplication.mdc`, `.cursor/rules/03-tdd-discipline.mdc`, `.cursor/rules/04-three-am-readability.mdc`, `.cursor/rules/05-verification-gate.mdc`, `.cursor/rules/06-documentation-and-visuals.mdc`, `.cursor/rules/07-context-economics.mdc`, `.cursor/rules/08-security.mdc`, `.cursor/rules/09-database-migrations.mdc` | `.cursor-plugin/plugin.json`, `.cursor/rules/00-constitution.mdc` |
| Claude Code (`claude`) | 1 | `CLAUDE.md`, `.claude-plugin/plugin.json`, `.claude-plugin/marketplace.json`, `.claude/skills/using-qed/SKILL.md`, `.claude/skills/qed-debug/SKILL.md`, `.claude/skills/systematic-debugging/SKILL.md`, `.claude/skills/qed-reconnaissance/SKILL.md`, `.claude/skills/qed-blast-radius/SKILL.md`, `.claude/skills/qed-verify/SKILL.md`, `.claude/skills/qed-boost/SKILL.md`, `.claude/skills/qed-review/SKILL.md`, `skills/using-qed/SKILL.md`, `skills/qed-debug/SKILL.md`, `skills/systematic-debugging/SKILL.md`, `skills/qed-reconnaissance/SKILL.md`, `skills/qed-blast-radius/SKILL.md`, `skills/qed-verify/SKILL.md`, `skills/qed-boost/SKILL.md`, `skills/qed-review/SKILL.md`, `.claude/commands/boost.md`, `.claude/commands/qed-boost.md`, `.claude/commands/qed-verify.md`, `.claude/commands/qed-review.md`, `.claude/commands/qed-blast-radius.md`, `hooks/hooks.json`, `hooks/run-hook.cmd`, `hooks/session-start`, `hooks/runtime-check`, `hooks/runtime-check.cjs` | `.claude/CLAUDE.md`, `.claude/skills/using-qed/SKILL.md`, `.claude/skills/qed-debug/SKILL.md`, `.claude/skills/systematic-debugging/SKILL.md`, `.claude/skills/qed-reconnaissance/SKILL.md`, `.claude/skills/qed-blast-radius/SKILL.md`, `.claude/skills/qed-verify/SKILL.md`, `.claude/skills/qed-boost/SKILL.md`, `.claude/skills/qed-review/SKILL.md`, `.claude/commands/boost.md`, `.claude/commands/qed-boost.md`, `.claude/commands/qed-verify.md`, `.claude/commands/qed-review.md`, `.claude/commands/qed-blast-radius.md`, `.claude/plugins/qed/.claude-plugin/plugin.json`, `.claude/plugins/qed/hooks/hooks.json`, `.claude/plugins/qed/hooks/run-hook.cmd`, `.claude/plugins/qed/hooks/session-start`, `.claude/plugins/qed/hooks/runtime-check`, `.claude/plugins/qed/hooks/runtime-check.cjs` | `CLAUDE.md`, `.claude-plugin/plugin.json`, `hooks/hooks.json`, `hooks/run-hook.cmd`, `hooks/session-start`, `hooks/runtime-check`, `hooks/runtime-check.cjs` |
| Cline (`cline`) | 2 | `.clinerules` | `.clinerules` | `.clinerules` |
| Roo Code (`roo`) | 1 | `.clinerules`, `.roomodes` | `.roo/rules/qed.md`, `.roomodes` | `.roomodes` |
| Windsurf (`windsurf`) | 2 | `.windsurfrules`, `.windsurf/workflows/qed-spec-and-blast-radius.md`, `.windsurf/workflows/qed-tdd-cycle.md`, `.windsurf/workflows/qed-verification-gate.md`, `.windsurf/workflows/qed-boost.md` | `.windsurfrules`, `.windsurf/workflows/qed-spec-and-blast-radius.md`, `.windsurf/workflows/qed-tdd-cycle.md`, `.windsurf/workflows/qed-verification-gate.md`, `.windsurf/workflows/qed-boost.md` | `.windsurfrules` |
| GitHub Copilot (`copilot`) | 2 | `.github/copilot-instructions.md`, `.github/prompts/qed-boost.prompt.md`, `.github/prompts/qed-verify.prompt.md`, `.github/prompts/qed-tdd.prompt.md`, `.github/prompts/qed-spec.prompt.md` | `.github/copilot-instructions.md`, `.github/prompts/qed-spec.prompt.md`, `.github/prompts/qed-tdd.prompt.md`, `.github/prompts/qed-verify.prompt.md`, `.github/prompts/qed-boost.prompt.md` | `.github/copilot-instructions.md` |
| Codex & AGENTS.md (`codex`) | 1 | `CODEX.md`, `AGENTS.md`, `.codex-plugin/plugin.json` | `.agents/AGENTS.md`, `.codex/CODEX.md` | `AGENTS.md`, `.codex-plugin/plugin.json` |
| DeepSeek & Continue.dev (`deepseek`) | 2 | `DEEPSEEK.md`, `.deepseekrules`, `.dsh/config.json`, `.continue/config.json`, `.continue/prompts/qed-spec.prompt`, `.continue/prompts/qed-verify.prompt`, `.continue/prompts/qed-boost.prompt` | `.deepseek/DEEPSEEK.md`, `.deepseekrules`, `.dsh/config.json`, `.continue/config.json`, `.continue/prompts/qed-spec.prompt`, `.continue/prompts/qed-verify.prompt`, `.continue/prompts/qed-boost.prompt` | `DEEPSEEK.md`, `.dsh/config.json`, `.continue/config.json` |
| OpenCode (`opencode`) | 1 | `opencode.json`, `OPENCODE.md`, `.opencoderules`, `.opencode/plugins/qed.js`, `index.js`, `.qed/runtime-check.cjs` | `.opencode/opencode.json`, `.opencode/OPENCODE.md`, `.opencode/plugins/qed.js`, `.opencoderules`, `.qed/runtime-check.cjs` | `opencode.json`, `OPENCODE.md`, `.opencode/plugins/qed.js`, `index.js`, `.qed/runtime-check.cjs` |
| Aider (`aider`) | 2 | `.aider.conf.yml`, `.aider.conventions.md` | `.aider.conf.yml`, `.aider.conventions.md` | `.aider.conf.yml`, `.aider.conventions.md` |
| Kimi (`kimi`) | 2 | `KIMI.md`, `.kimi-plugin/plugin.json` | `.kimi/KIMI.md` | `KIMI.md`, `.kimi-plugin/plugin.json` |
| Pi Agent (`pi`) | 1 | `PI.md`, `package.json`, `.pi/extensions/qed.ts`, `.qed/runtime-check.cjs` | `.pi/PI.md`, `.pi/package.json`, `.pi/extensions/qed.ts`, `.qed/runtime-check.cjs` | `PI.md`, `package.json`, `.pi/extensions/qed.ts`, `.qed/runtime-check.cjs` |
| Hermes Agent (`hermes`) | 1 | `HERMES.md`, `.hermes-plugin/plugin.yaml`, `.hermes-plugin/__init__.py`, `.qed/runtime-check.cjs` | `.hermes/HERMES.md`, `.hermes/plugins/qed/plugin.yaml`, `.hermes/plugins/qed/__init__.py`, `.qed/runtime-check.cjs` | `HERMES.md`, `.hermes-plugin/plugin.yaml`, `.hermes-plugin/__init__.py`, `.qed/runtime-check.cjs` |
| Muse Agent (`muse`) | 2 | `MUSE.md`, `.muse-plugin/plugin.json`, `.muse-plugin/marketplace.json` | `.muse/MUSE.md` | `MUSE.md`, `.muse-plugin/plugin.json`, `.muse-plugin/marketplace.json` |
| Devin (`devin`) | 2 | `DEVIN.md`, `.devin-plugin/plugin.json`, `.devin/config.json` | `.devin/DEVIN.md`, `.devin/config.json` | `DEVIN.md`, `.devin-plugin/plugin.json`, `.devin/config.json` |
| Factory Droid (`droid`) | 2 | `DROID.md`, `.droid/config.json`, `.agents/plugins/marketplace.json` | `.droid/DROID.md`, `.droid/config.json` | `DROID.md`, `.droid/config.json`, `.agents/plugins/marketplace.json` |
| Grok (`grok`) | 2 | `GROK.md`, `.grok-plugin/plugin.json`, `.grok/config.json` | `.grok/GROK.md`, `.grok/config.json` | `GROK.md`, `.grok-plugin/plugin.json`, `.grok/config.json` |
| Qwen (`qwen`) | 2 | `QWEN.md`, `.qwenrules`, `.qwen/config.json` | `.qwen/QWEN.md`, `.qwen/config.json`, `.qwenrules` | `QWEN.md`, `.qwen/config.json` |
<!-- GENERATED:END -->

---

## 2. Platform-Specific Details

### Cursor AI
* **Legacy rule**: `.cursorrules` placed in project root.
* **Modern MDC rules** (Cursor 0.42+): Placed in `.cursor/rules/*.mdc`. Each file uses strict YAML frontmatter:
  ```yaml
  ---
  description: "Rule description"
  globs: "*"
  alwaysApply: true
  ---
  ```
* **Installed files**:
  - `00-constitution.mdc`
  - `01-blast-radius.mdc`
  - `02-anti-duplication.mdc`
  - `03-tdd-discipline.mdc`
  - `04-three-am-readability.mdc`
  - `05-verification-gate.mdc`

### Claude Code
* **Global / Local config**: `CLAUDE.md`.
* **Skills**: Placed in `.claude/skills/<name>/SKILL.md` (and `skills/<name>/SKILL.md` for plugin compatibility).
* **Slash Commands**: Placed in `.claude/commands/<name>.md`. Accessible in the Claude Code REPL via `/boost`, `/qed-boost`, `/qed-verify`, `/qed-review`, and `/qed-blast-radius`.

### Roo Code & Cline
* **Cline**: Reads `.clinerules` in repository root.
* **Roo Code**: Extends Cline with `.roomodes` declaring 3 distinct engineering personas:
  1. `qed-architect`: Focuses on specifications, user scenarios, and Blast Radius analysis. Edit access restricted to docs/specs.
  2. `qed-tdd`: Implementation specialist bound by the Red-Green-Refactor loop.
  3. `qed-reviewer`: Independent auditor validating code against the 4 states and the 3 AM test.

### DeepSeek Harness (`dsh`) & Continue.dev
* **DeepSeek Reasoning Directives (`DEEPSEEK.md`)**: Instructs DeepSeek-R1 to structure its `<think>` block before generating code:
  1. Search for existing helpers (Anti-Duplication).
  2. Map callers (Blast Radius).
  3. Cover Empty, Loading, Error, and Degraded states.
  4. Write failing test first.
* **Continue.dev**: Configures custom slash commands in `.continue/config.json` and `.continue/prompts/`.

---

## 3. Targeted Installation Examples

```bash
# Install Cursor rules only
./install.sh cursor

# Install Claude Code rules only
./install.sh claude

# Install DeepSeek rules only
./install.sh deepseek

# Install Roo Code rules only
./install.sh roo

# Install for all harnesses locally
./install.sh local all

# Install globally to user home directory
./install.sh global all
```
