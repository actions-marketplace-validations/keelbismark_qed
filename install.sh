#!/usr/bin/env bash
# Q.E.D. Installer for Linux / macOS
# Usage:
#   ./install.sh cursor
#   ./install.sh local cursor
#   ./install.sh --harness claude
#   ./install.sh --lite                      # Install token-optimized Lite version (<500 tokens)
#   ./install.sh --lite cursor
#   ./install.sh -Harness all -Target local
#   ./install.sh global antigravity
#   curl -fsSL https://raw.githubusercontent.com/keelbismark/qed/main/install.sh | bash -s -- --harness cursor
#
# File mappings are NOT maintained here: they are generated from harnesses.json into the
# block below. From a local checkout this script delegates to the qed CLI (same catalog).

set -euo pipefail

# >>> QED-GENERATED-MANIFEST (edit harnesses.json, then run: node scripts/build-adapters.js) >>>
QED_VERSION="1.1.1"
QED_HARNESSES="antigravity gemini cursor claude cline roo windsurf copilot codex deepseek opencode aider kimi pi hermes muse devin droid grok qwen"
qed_resolve_harness() {
    case "$1" in
        gemini-cli) echo "gemini" ;;
        claude-code) echo "claude" ;;
        roo-code) echo "roo" ;;
        github-copilot) echo "copilot" ;;
        dsh) echo "deepseek" ;;
        deepseek-harness) echo "deepseek" ;;
        kimi-code) echo "kimi" ;;
        hermes-agent) echo "hermes" ;;
        devin-cli) echo "devin" ;;
        factory-droid) echo "droid" ;;
        grok-build) echo "grok" ;;
        qwen-code) echo "qwen" ;;
        codex-cli) echo "codex" ;;
        codex-app) echo "codex" ;;
        *) echo "$1" ;;
    esac
}
qed_manifest() {
    printf '%s\n' 'antigravity|local|full|adapters/antigravity/GEMINI.md|GEMINI.md' 'antigravity|local|full|adapters/antigravity/.antigravity-plugin/plugin.json|.antigravity-plugin/plugin.json' 'antigravity|local|full|adapters/antigravity/skills/using-qed/SKILL.md|.gemini/skills/using-qed/SKILL.md' 'antigravity|local|full|adapters/antigravity/skills/qed-debug/SKILL.md|.gemini/skills/qed-debug/SKILL.md'
    printf '%s\n' 'antigravity|local|full|adapters/antigravity/skills/systematic-debugging/SKILL.md|.gemini/skills/systematic-debugging/SKILL.md' 'antigravity|local|full|adapters/antigravity/skills/qed-reconnaissance/SKILL.md|.gemini/skills/qed-reconnaissance/SKILL.md' 'antigravity|local|full|adapters/antigravity/skills/qed-blast-radius/SKILL.md|.gemini/skills/qed-blast-radius/SKILL.md' 'antigravity|local|full|adapters/antigravity/skills/qed-verify/SKILL.md|.gemini/skills/qed-verify/SKILL.md'
    printf '%s\n' 'antigravity|local|full|adapters/antigravity/skills/qed-boost/SKILL.md|.gemini/skills/qed-boost/SKILL.md' 'antigravity|local|full|adapters/antigravity/skills/qed-review/SKILL.md|.gemini/skills/qed-review/SKILL.md' 'antigravity|local|lite|adapters/antigravity/GEMINI.lite.md|GEMINI.md' 'antigravity|local|lite|adapters/antigravity/.antigravity-plugin/plugin.json|.antigravity-plugin/plugin.json'
    printf '%s\n' 'antigravity|global|full|adapters/antigravity/GEMINI.md|.gemini/config/GEMINI.md' 'antigravity|global|full|adapters/antigravity/.antigravity-plugin/plugin.json|.gemini/config/plugins/qed/plugin.json' 'antigravity|global|full|adapters/antigravity/hooks/hooks.json|.gemini/config/plugins/qed/hooks/hooks.json' 'antigravity|global|full|adapters/antigravity/hooks/run-hook.cmd|.gemini/config/plugins/qed/hooks/run-hook.cmd'
    printf '%s\n' 'antigravity|global|full|adapters/antigravity/hooks/session-start|.gemini/config/plugins/qed/hooks/session-start' 'antigravity|global|full|adapters/antigravity/skills/using-qed/SKILL.md|.gemini/config/skills/using-qed/SKILL.md' 'antigravity|global|full|adapters/antigravity/skills/qed-debug/SKILL.md|.gemini/config/skills/qed-debug/SKILL.md' 'antigravity|global|full|adapters/antigravity/skills/systematic-debugging/SKILL.md|.gemini/config/skills/systematic-debugging/SKILL.md'
    printf '%s\n' 'antigravity|global|full|adapters/antigravity/skills/qed-reconnaissance/SKILL.md|.gemini/config/skills/qed-reconnaissance/SKILL.md' 'antigravity|global|full|adapters/antigravity/skills/qed-blast-radius/SKILL.md|.gemini/config/skills/qed-blast-radius/SKILL.md' 'antigravity|global|full|adapters/antigravity/skills/qed-verify/SKILL.md|.gemini/config/skills/qed-verify/SKILL.md' 'antigravity|global|full|adapters/antigravity/skills/qed-boost/SKILL.md|.gemini/config/skills/qed-boost/SKILL.md'
    printf '%s\n' 'antigravity|global|full|adapters/antigravity/skills/qed-review/SKILL.md|.gemini/config/skills/qed-review/SKILL.md' 'antigravity|global|lite|adapters/antigravity/GEMINI.lite.md|.gemini/config/GEMINI.md' 'gemini|local|full|adapters/gemini/GEMINI.md|GEMINI.md' 'gemini|local|full|adapters/gemini/gemini-extension.json|gemini-extension.json'
    printf '%s\n' 'gemini|local|lite|adapters/gemini/GEMINI.lite.md|GEMINI.md' 'gemini|local|lite|adapters/gemini/gemini-extension.json|gemini-extension.json' 'gemini|global|full|adapters/gemini/GEMINI.md|.gemini/GEMINI.md' 'gemini|global|full|adapters/gemini/gemini-extension.json|.gemini/gemini-extension.json'
    printf '%s\n' 'gemini|global|lite|adapters/gemini/GEMINI.lite.md|.gemini/GEMINI.md' 'gemini|global|lite|adapters/gemini/gemini-extension.json|.gemini/gemini-extension.json' 'cursor|local|full|adapters/cursor/.cursorrules|.cursorrules' 'cursor|local|full|adapters/cursor/.cursor-plugin/plugin.json|.cursor-plugin/plugin.json'
    printf '%s\n' 'cursor|local|full|adapters/cursor/.cursor/rules/00-constitution.mdc|.cursor/rules/00-constitution.mdc' 'cursor|local|full|adapters/cursor/.cursor/rules/01-blast-radius.mdc|.cursor/rules/01-blast-radius.mdc' 'cursor|local|full|adapters/cursor/.cursor/rules/02-anti-duplication.mdc|.cursor/rules/02-anti-duplication.mdc' 'cursor|local|full|adapters/cursor/.cursor/rules/03-tdd-discipline.mdc|.cursor/rules/03-tdd-discipline.mdc'
    printf '%s\n' 'cursor|local|full|adapters/cursor/.cursor/rules/04-three-am-readability.mdc|.cursor/rules/04-three-am-readability.mdc' 'cursor|local|full|adapters/cursor/.cursor/rules/05-verification-gate.mdc|.cursor/rules/05-verification-gate.mdc' 'cursor|local|full|adapters/cursor/.cursor/rules/06-documentation-and-visuals.mdc|.cursor/rules/06-documentation-and-visuals.mdc' 'cursor|local|full|adapters/cursor/.cursor/rules/07-context-economics.mdc|.cursor/rules/07-context-economics.mdc'
    printf '%s\n' 'cursor|local|full|adapters/cursor/.cursor/rules/08-security.mdc|.cursor/rules/08-security.mdc' 'cursor|local|full|adapters/cursor/.cursor/rules/09-database-migrations.mdc|.cursor/rules/09-database-migrations.mdc' 'cursor|local|lite|adapters/cursor/.cursor-plugin/plugin.json|.cursor-plugin/plugin.json' 'cursor|local|lite|adapters/cursor/.cursor/rules/00-constitution.lite.mdc|.cursor/rules/00-constitution.mdc'
    printf '%s\n' 'cursor|global|full|adapters/cursor/.cursorrules|.cursorrules' 'cursor|global|full|adapters/cursor/.cursor/rules/00-constitution.mdc|.cursor/rules/00-constitution.mdc' 'cursor|global|full|adapters/cursor/.cursor/rules/01-blast-radius.mdc|.cursor/rules/01-blast-radius.mdc' 'cursor|global|full|adapters/cursor/.cursor/rules/02-anti-duplication.mdc|.cursor/rules/02-anti-duplication.mdc'
    printf '%s\n' 'cursor|global|full|adapters/cursor/.cursor/rules/03-tdd-discipline.mdc|.cursor/rules/03-tdd-discipline.mdc' 'cursor|global|full|adapters/cursor/.cursor/rules/04-three-am-readability.mdc|.cursor/rules/04-three-am-readability.mdc' 'cursor|global|full|adapters/cursor/.cursor/rules/05-verification-gate.mdc|.cursor/rules/05-verification-gate.mdc' 'cursor|global|full|adapters/cursor/.cursor/rules/06-documentation-and-visuals.mdc|.cursor/rules/06-documentation-and-visuals.mdc'
    printf '%s\n' 'cursor|global|full|adapters/cursor/.cursor/rules/07-context-economics.mdc|.cursor/rules/07-context-economics.mdc' 'cursor|global|full|adapters/cursor/.cursor/rules/08-security.mdc|.cursor/rules/08-security.mdc' 'cursor|global|full|adapters/cursor/.cursor/rules/09-database-migrations.mdc|.cursor/rules/09-database-migrations.mdc' 'cursor|global|lite|adapters/cursor/.cursor/rules/00-constitution.lite.mdc|.cursor/rules/00-constitution.mdc'
    printf '%s\n' 'claude|local|full|adapters/claude-code/CLAUDE.md|CLAUDE.md' 'claude|local|full|adapters/claude-code/.claude-plugin/plugin.json|.claude-plugin/plugin.json' 'claude|local|full|adapters/claude-code/.claude-plugin/marketplace.json|.claude-plugin/marketplace.json' 'claude|local|full|adapters/claude-code/.claude/skills/using-qed/SKILL.md|.claude/skills/using-qed/SKILL.md'
    printf '%s\n' 'claude|local|full|adapters/claude-code/.claude/skills/qed-debug/SKILL.md|.claude/skills/qed-debug/SKILL.md' 'claude|local|full|adapters/claude-code/.claude/skills/systematic-debugging/SKILL.md|.claude/skills/systematic-debugging/SKILL.md' 'claude|local|full|adapters/claude-code/.claude/skills/qed-reconnaissance/SKILL.md|.claude/skills/qed-reconnaissance/SKILL.md' 'claude|local|full|adapters/claude-code/.claude/skills/qed-blast-radius/SKILL.md|.claude/skills/qed-blast-radius/SKILL.md'
    printf '%s\n' 'claude|local|full|adapters/claude-code/.claude/skills/qed-verify/SKILL.md|.claude/skills/qed-verify/SKILL.md' 'claude|local|full|adapters/claude-code/.claude/skills/qed-boost/SKILL.md|.claude/skills/qed-boost/SKILL.md' 'claude|local|full|adapters/claude-code/.claude/skills/qed-review/SKILL.md|.claude/skills/qed-review/SKILL.md' 'claude|local|full|adapters/claude-code/skills/using-qed/SKILL.md|skills/using-qed/SKILL.md'
    printf '%s\n' 'claude|local|full|adapters/claude-code/skills/qed-debug/SKILL.md|skills/qed-debug/SKILL.md' 'claude|local|full|adapters/claude-code/skills/systematic-debugging/SKILL.md|skills/systematic-debugging/SKILL.md' 'claude|local|full|adapters/claude-code/skills/qed-reconnaissance/SKILL.md|skills/qed-reconnaissance/SKILL.md' 'claude|local|full|adapters/claude-code/skills/qed-blast-radius/SKILL.md|skills/qed-blast-radius/SKILL.md'
    printf '%s\n' 'claude|local|full|adapters/claude-code/skills/qed-verify/SKILL.md|skills/qed-verify/SKILL.md' 'claude|local|full|adapters/claude-code/skills/qed-boost/SKILL.md|skills/qed-boost/SKILL.md' 'claude|local|full|adapters/claude-code/skills/qed-review/SKILL.md|skills/qed-review/SKILL.md' 'claude|local|full|adapters/claude-code/.claude/commands/boost.md|.claude/commands/boost.md'
    printf '%s\n' 'claude|local|full|adapters/claude-code/.claude/commands/qed-boost.md|.claude/commands/qed-boost.md' 'claude|local|full|adapters/claude-code/.claude/commands/qed-verify.md|.claude/commands/qed-verify.md' 'claude|local|full|adapters/claude-code/.claude/commands/qed-review.md|.claude/commands/qed-review.md' 'claude|local|full|adapters/claude-code/.claude/commands/qed-blast-radius.md|.claude/commands/qed-blast-radius.md'
    printf '%s\n' 'claude|local|full|core/hooks/hooks.json|hooks/hooks.json' 'claude|local|full|core/hooks/run-hook.cmd|hooks/run-hook.cmd' 'claude|local|full|core/hooks/session-start|hooks/session-start' 'claude|local|full|core/hooks/runtime-check|hooks/runtime-check'
    printf '%s\n' 'claude|local|full|core/hooks/runtime-check.cjs|hooks/runtime-check.cjs' 'claude|local|lite|adapters/claude-code/CLAUDE.lite.md|CLAUDE.md' 'claude|local|lite|adapters/claude-code/.claude-plugin/plugin.json|.claude-plugin/plugin.json' 'claude|local|lite|core/hooks/hooks.json|hooks/hooks.json'
    printf '%s\n' 'claude|local|lite|core/hooks/run-hook.cmd|hooks/run-hook.cmd' 'claude|local|lite|core/hooks/session-start|hooks/session-start' 'claude|local|lite|core/hooks/runtime-check|hooks/runtime-check' 'claude|local|lite|core/hooks/runtime-check.cjs|hooks/runtime-check.cjs'
    printf '%s\n' 'claude|global|full|adapters/claude-code/CLAUDE.md|.claude/CLAUDE.md' 'claude|global|full|adapters/claude-code/.claude/skills/using-qed/SKILL.md|.claude/skills/using-qed/SKILL.md' 'claude|global|full|adapters/claude-code/.claude/skills/qed-debug/SKILL.md|.claude/skills/qed-debug/SKILL.md' 'claude|global|full|adapters/claude-code/.claude/skills/systematic-debugging/SKILL.md|.claude/skills/systematic-debugging/SKILL.md'
    printf '%s\n' 'claude|global|full|adapters/claude-code/.claude/skills/qed-reconnaissance/SKILL.md|.claude/skills/qed-reconnaissance/SKILL.md' 'claude|global|full|adapters/claude-code/.claude/skills/qed-blast-radius/SKILL.md|.claude/skills/qed-blast-radius/SKILL.md' 'claude|global|full|adapters/claude-code/.claude/skills/qed-verify/SKILL.md|.claude/skills/qed-verify/SKILL.md' 'claude|global|full|adapters/claude-code/.claude/skills/qed-boost/SKILL.md|.claude/skills/qed-boost/SKILL.md'
    printf '%s\n' 'claude|global|full|adapters/claude-code/.claude/skills/qed-review/SKILL.md|.claude/skills/qed-review/SKILL.md' 'claude|global|full|adapters/claude-code/.claude/commands/boost.md|.claude/commands/boost.md' 'claude|global|full|adapters/claude-code/.claude/commands/qed-boost.md|.claude/commands/qed-boost.md' 'claude|global|full|adapters/claude-code/.claude/commands/qed-verify.md|.claude/commands/qed-verify.md'
    printf '%s\n' 'claude|global|full|adapters/claude-code/.claude/commands/qed-review.md|.claude/commands/qed-review.md' 'claude|global|full|adapters/claude-code/.claude/commands/qed-blast-radius.md|.claude/commands/qed-blast-radius.md' 'claude|global|full|adapters/claude-code/.claude-plugin/plugin.json|.claude/plugins/qed/.claude-plugin/plugin.json' 'claude|global|full|core/hooks/hooks.json|.claude/plugins/qed/hooks/hooks.json'
    printf '%s\n' 'claude|global|full|core/hooks/run-hook.cmd|.claude/plugins/qed/hooks/run-hook.cmd' 'claude|global|full|core/hooks/session-start|.claude/plugins/qed/hooks/session-start' 'claude|global|full|core/hooks/runtime-check|.claude/plugins/qed/hooks/runtime-check' 'claude|global|full|core/hooks/runtime-check.cjs|.claude/plugins/qed/hooks/runtime-check.cjs'
    printf '%s\n' 'claude|global|lite|adapters/claude-code/CLAUDE.lite.md|.claude/CLAUDE.md' 'claude|global|lite|adapters/claude-code/.claude-plugin/plugin.json|.claude/plugins/qed/.claude-plugin/plugin.json' 'claude|global|lite|core/hooks/hooks.json|.claude/plugins/qed/hooks/hooks.json' 'claude|global|lite|core/hooks/run-hook.cmd|.claude/plugins/qed/hooks/run-hook.cmd'
    printf '%s\n' 'claude|global|lite|core/hooks/session-start|.claude/plugins/qed/hooks/session-start' 'claude|global|lite|core/hooks/runtime-check|.claude/plugins/qed/hooks/runtime-check' 'claude|global|lite|core/hooks/runtime-check.cjs|.claude/plugins/qed/hooks/runtime-check.cjs' 'cline|local|full|adapters/cline/.clinerules|.clinerules'
    printf '%s\n' 'cline|local|lite|adapters/cline/.clinerules.lite|.clinerules' 'cline|global|full|adapters/cline/.clinerules|.clinerules' 'cline|global|lite|adapters/cline/.clinerules.lite|.clinerules' 'roo|local|full|adapters/roo-code/.clinerules|.clinerules'
    printf '%s\n' 'roo|local|full|adapters/roo-code/.roomodes|.roomodes' 'roo|local|lite|adapters/roo-code/.roomodes.lite|.roomodes' 'roo|global|full|adapters/roo-code/.clinerules|.roo/rules/qed.md' 'roo|global|full|adapters/roo-code/.roomodes|.roomodes'
    printf '%s\n' 'roo|global|lite|adapters/roo-code/.roomodes.lite|.roomodes' 'windsurf|local|full|adapters/windsurf/.windsurfrules|.windsurfrules' 'windsurf|local|full|adapters/windsurf/.windsurf/workflows/qed-spec-and-blast-radius.md|.windsurf/workflows/qed-spec-and-blast-radius.md' 'windsurf|local|full|adapters/windsurf/.windsurf/workflows/qed-tdd-cycle.md|.windsurf/workflows/qed-tdd-cycle.md'
    printf '%s\n' 'windsurf|local|full|adapters/windsurf/.windsurf/workflows/qed-verification-gate.md|.windsurf/workflows/qed-verification-gate.md' 'windsurf|local|full|adapters/windsurf/.windsurf/workflows/qed-boost.md|.windsurf/workflows/qed-boost.md' 'windsurf|local|lite|adapters/windsurf/.windsurfrules.lite|.windsurfrules' 'windsurf|global|full|adapters/windsurf/.windsurfrules|.windsurfrules'
    printf '%s\n' 'windsurf|global|full|adapters/windsurf/.windsurf/workflows/qed-spec-and-blast-radius.md|.windsurf/workflows/qed-spec-and-blast-radius.md' 'windsurf|global|full|adapters/windsurf/.windsurf/workflows/qed-tdd-cycle.md|.windsurf/workflows/qed-tdd-cycle.md' 'windsurf|global|full|adapters/windsurf/.windsurf/workflows/qed-verification-gate.md|.windsurf/workflows/qed-verification-gate.md' 'windsurf|global|full|adapters/windsurf/.windsurf/workflows/qed-boost.md|.windsurf/workflows/qed-boost.md'
    printf '%s\n' 'windsurf|global|lite|adapters/windsurf/.windsurfrules.lite|.windsurfrules' 'copilot|local|full|adapters/copilot/.github/copilot-instructions.md|.github/copilot-instructions.md' 'copilot|local|full|adapters/copilot/.github/prompts/qed-boost.prompt.md|.github/prompts/qed-boost.prompt.md' 'copilot|local|full|adapters/copilot/.github/prompts/qed-verify.prompt.md|.github/prompts/qed-verify.prompt.md'
    printf '%s\n' 'copilot|local|full|adapters/copilot/.github/prompts/qed-tdd.prompt.md|.github/prompts/qed-tdd.prompt.md' 'copilot|local|full|adapters/copilot/.github/prompts/qed-spec.prompt.md|.github/prompts/qed-spec.prompt.md' 'copilot|local|lite|adapters/copilot/.github/copilot-instructions.lite.md|.github/copilot-instructions.md' 'copilot|global|full|adapters/copilot/.github/copilot-instructions.md|.github/copilot-instructions.md'
    printf '%s\n' 'copilot|global|full|adapters/copilot/.github/prompts/qed-spec.prompt.md|.github/prompts/qed-spec.prompt.md' 'copilot|global|full|adapters/copilot/.github/prompts/qed-tdd.prompt.md|.github/prompts/qed-tdd.prompt.md' 'copilot|global|full|adapters/copilot/.github/prompts/qed-verify.prompt.md|.github/prompts/qed-verify.prompt.md' 'copilot|global|full|adapters/copilot/.github/prompts/qed-boost.prompt.md|.github/prompts/qed-boost.prompt.md'
    printf '%s\n' 'copilot|global|lite|adapters/copilot/.github/copilot-instructions.lite.md|.github/copilot-instructions.md' 'codex|local|full|adapters/codex/CODEX.md|CODEX.md' 'codex|local|full|adapters/codex/AGENTS.md|AGENTS.md' 'codex|local|full|adapters/codex/.codex-plugin/plugin.json|.codex-plugin/plugin.json'
    printf '%s\n' 'codex|local|lite|adapters/codex/AGENTS.lite.md|AGENTS.md' 'codex|local|lite|adapters/codex/.codex-plugin/plugin.json|.codex-plugin/plugin.json' 'codex|global|full|adapters/codex/AGENTS.md|.agents/AGENTS.md' 'codex|global|full|adapters/codex/CODEX.md|.codex/CODEX.md'
    printf '%s\n' 'codex|global|lite|adapters/codex/AGENTS.lite.md|.agents/AGENTS.md' 'deepseek|local|full|adapters/deepseek/DEEPSEEK.md|DEEPSEEK.md' 'deepseek|local|full|adapters/deepseek/.deepseekrules|.deepseekrules' 'deepseek|local|full|adapters/deepseek/.dsh/config.json|.dsh/config.json'
    printf '%s\n' 'deepseek|local|full|adapters/deepseek/.continue/config.json|.continue/config.json' 'deepseek|local|full|adapters/deepseek/.continue/prompts/qed-spec.prompt|.continue/prompts/qed-spec.prompt' 'deepseek|local|full|adapters/deepseek/.continue/prompts/qed-verify.prompt|.continue/prompts/qed-verify.prompt' 'deepseek|local|full|adapters/deepseek/.continue/prompts/qed-boost.prompt|.continue/prompts/qed-boost.prompt'
    printf '%s\n' 'deepseek|local|lite|adapters/deepseek/DEEPSEEK.lite.md|DEEPSEEK.md' 'deepseek|local|lite|adapters/deepseek/.dsh/config.json|.dsh/config.json' 'deepseek|local|lite|adapters/deepseek/.continue/config.json|.continue/config.json' 'deepseek|global|full|adapters/deepseek/DEEPSEEK.md|.deepseek/DEEPSEEK.md'
    printf '%s\n' 'deepseek|global|full|adapters/deepseek/.deepseekrules|.deepseekrules' 'deepseek|global|full|adapters/deepseek/.dsh/config.json|.dsh/config.json' 'deepseek|global|full|adapters/deepseek/.continue/config.json|.continue/config.json' 'deepseek|global|full|adapters/deepseek/.continue/prompts/qed-spec.prompt|.continue/prompts/qed-spec.prompt'
    printf '%s\n' 'deepseek|global|full|adapters/deepseek/.continue/prompts/qed-verify.prompt|.continue/prompts/qed-verify.prompt' 'deepseek|global|full|adapters/deepseek/.continue/prompts/qed-boost.prompt|.continue/prompts/qed-boost.prompt' 'deepseek|global|lite|adapters/deepseek/DEEPSEEK.lite.md|.deepseek/DEEPSEEK.md' 'deepseek|global|lite|adapters/deepseek/.dsh/config.json|.dsh/config.json'
    printf '%s\n' 'deepseek|global|lite|adapters/deepseek/.continue/config.json|.continue/config.json' 'opencode|local|full|adapters/opencode/opencode.json|opencode.json' 'opencode|local|full|adapters/opencode/OPENCODE.md|OPENCODE.md' 'opencode|local|full|adapters/opencode/.opencoderules|.opencoderules'
    printf '%s\n' 'opencode|local|full|adapters/opencode/.opencode/plugins/qed.js|.opencode/plugins/qed.js' 'opencode|local|full|adapters/opencode/index.js|index.js' 'opencode|local|full|core/hooks/runtime-check.cjs|.qed/runtime-check.cjs' 'opencode|local|lite|adapters/opencode/opencode.json|opencode.json'
    printf '%s\n' 'opencode|local|lite|adapters/opencode/OPENCODE.lite.md|OPENCODE.md' 'opencode|local|lite|adapters/opencode/.opencode/plugins/qed.js|.opencode/plugins/qed.js' 'opencode|local|lite|adapters/opencode/index.js|index.js' 'opencode|local|lite|core/hooks/runtime-check.cjs|.qed/runtime-check.cjs'
    printf '%s\n' 'opencode|global|full|adapters/opencode/opencode.json|.opencode/opencode.json' 'opencode|global|full|adapters/opencode/OPENCODE.md|.opencode/OPENCODE.md' 'opencode|global|full|adapters/opencode/.opencode/plugins/qed.js|.opencode/plugins/qed.js' 'opencode|global|full|adapters/opencode/.opencoderules|.opencoderules'
    printf '%s\n' 'opencode|global|full|core/hooks/runtime-check.cjs|.qed/runtime-check.cjs' 'opencode|global|lite|adapters/opencode/opencode.json|.opencode/opencode.json' 'opencode|global|lite|adapters/opencode/OPENCODE.lite.md|.opencode/OPENCODE.md' 'opencode|global|lite|adapters/opencode/.opencode/plugins/qed.js|.opencode/plugins/qed.js'
    printf '%s\n' 'opencode|global|lite|core/hooks/runtime-check.cjs|.qed/runtime-check.cjs' 'aider|local|full|adapters/aider/.aider.conf.yml|.aider.conf.yml' 'aider|local|full|adapters/aider/.aider.conventions.md|.aider.conventions.md' 'aider|local|lite|adapters/aider/.aider.conf.yml|.aider.conf.yml'
    printf '%s\n' 'aider|local|lite|adapters/aider/.aider.conventions.lite.md|.aider.conventions.md' 'aider|global|full|adapters/aider/.aider.conf.yml|.aider.conf.yml' 'aider|global|full|adapters/aider/.aider.conventions.md|.aider.conventions.md' 'aider|global|lite|adapters/aider/.aider.conf.yml|.aider.conf.yml'
    printf '%s\n' 'aider|global|lite|adapters/aider/.aider.conventions.lite.md|.aider.conventions.md' 'kimi|local|full|adapters/kimi/KIMI.md|KIMI.md' 'kimi|local|full|adapters/kimi/.kimi-plugin/plugin.json|.kimi-plugin/plugin.json' 'kimi|local|lite|adapters/kimi/KIMI.lite.md|KIMI.md'
    printf '%s\n' 'kimi|local|lite|adapters/kimi/.kimi-plugin/plugin.json|.kimi-plugin/plugin.json' 'kimi|global|full|adapters/kimi/KIMI.md|.kimi/KIMI.md' 'kimi|global|lite|adapters/kimi/KIMI.lite.md|.kimi/KIMI.md' 'pi|local|full|adapters/pi/PI.md|PI.md'
    printf '%s\n' 'pi|local|full|adapters/pi/package.json|package.json' 'pi|local|full|adapters/pi/.pi/extensions/qed.ts|.pi/extensions/qed.ts' 'pi|local|full|core/hooks/runtime-check.cjs|.qed/runtime-check.cjs' 'pi|local|lite|adapters/pi/PI.lite.md|PI.md'
    printf '%s\n' 'pi|local|lite|adapters/pi/package.json|package.json' 'pi|local|lite|adapters/pi/.pi/extensions/qed.ts|.pi/extensions/qed.ts' 'pi|local|lite|core/hooks/runtime-check.cjs|.qed/runtime-check.cjs' 'pi|global|full|adapters/pi/PI.md|.pi/PI.md'
    printf '%s\n' 'pi|global|full|adapters/pi/package.json|.pi/package.json' 'pi|global|full|adapters/pi/.pi/extensions/qed.ts|.pi/extensions/qed.ts' 'pi|global|full|core/hooks/runtime-check.cjs|.qed/runtime-check.cjs' 'pi|global|lite|adapters/pi/PI.lite.md|.pi/PI.md'
    printf '%s\n' 'pi|global|lite|adapters/pi/package.json|.pi/package.json' 'pi|global|lite|adapters/pi/.pi/extensions/qed.ts|.pi/extensions/qed.ts' 'pi|global|lite|core/hooks/runtime-check.cjs|.qed/runtime-check.cjs' 'hermes|local|full|adapters/hermes/HERMES.md|HERMES.md'
    printf '%s\n' 'hermes|local|full|adapters/hermes/.hermes-plugin/plugin.yaml|.hermes-plugin/plugin.yaml' 'hermes|local|full|adapters/hermes/.hermes-plugin/__init__.py|.hermes-plugin/__init__.py' 'hermes|local|full|core/hooks/runtime-check.cjs|.qed/runtime-check.cjs' 'hermes|local|lite|adapters/hermes/HERMES.lite.md|HERMES.md'
    printf '%s\n' 'hermes|local|lite|adapters/hermes/.hermes-plugin/plugin.yaml|.hermes-plugin/plugin.yaml' 'hermes|local|lite|adapters/hermes/.hermes-plugin/__init__.py|.hermes-plugin/__init__.py' 'hermes|local|lite|core/hooks/runtime-check.cjs|.qed/runtime-check.cjs' 'hermes|global|full|adapters/hermes/HERMES.md|.hermes/HERMES.md'
    printf '%s\n' 'hermes|global|full|adapters/hermes/.hermes-plugin/plugin.yaml|.hermes/plugins/qed/plugin.yaml' 'hermes|global|full|adapters/hermes/.hermes-plugin/__init__.py|.hermes/plugins/qed/__init__.py' 'hermes|global|full|core/hooks/runtime-check.cjs|.qed/runtime-check.cjs' 'hermes|global|lite|adapters/hermes/HERMES.lite.md|.hermes/HERMES.md'
    printf '%s\n' 'hermes|global|lite|adapters/hermes/.hermes-plugin/plugin.yaml|.hermes/plugins/qed/plugin.yaml' 'hermes|global|lite|adapters/hermes/.hermes-plugin/__init__.py|.hermes/plugins/qed/__init__.py' 'hermes|global|lite|core/hooks/runtime-check.cjs|.qed/runtime-check.cjs' 'muse|local|full|adapters/muse/MUSE.md|MUSE.md'
    printf '%s\n' 'muse|local|full|adapters/muse/.muse-plugin/plugin.json|.muse-plugin/plugin.json' 'muse|local|full|adapters/muse/.muse-plugin/marketplace.json|.muse-plugin/marketplace.json' 'muse|local|lite|adapters/muse/MUSE.lite.md|MUSE.md' 'muse|local|lite|adapters/muse/.muse-plugin/plugin.json|.muse-plugin/plugin.json'
    printf '%s\n' 'muse|local|lite|adapters/muse/.muse-plugin/marketplace.json|.muse-plugin/marketplace.json' 'muse|global|full|adapters/muse/MUSE.md|.muse/MUSE.md' 'muse|global|lite|adapters/muse/MUSE.lite.md|.muse/MUSE.md' 'devin|local|full|adapters/devin/DEVIN.md|DEVIN.md'
    printf '%s\n' 'devin|local|full|adapters/devin/.devin-plugin/plugin.json|.devin-plugin/plugin.json' 'devin|local|full|adapters/devin/.devin/config.json|.devin/config.json' 'devin|local|lite|adapters/devin/DEVIN.lite.md|DEVIN.md' 'devin|local|lite|adapters/devin/.devin-plugin/plugin.json|.devin-plugin/plugin.json'
    printf '%s\n' 'devin|local|lite|adapters/devin/.devin/config.json|.devin/config.json' 'devin|global|full|adapters/devin/DEVIN.md|.devin/DEVIN.md' 'devin|global|full|adapters/devin/.devin/config.json|.devin/config.json' 'devin|global|lite|adapters/devin/DEVIN.lite.md|.devin/DEVIN.md'
    printf '%s\n' 'devin|global|lite|adapters/devin/.devin/config.json|.devin/config.json' 'droid|local|full|adapters/droid/DROID.md|DROID.md' 'droid|local|full|adapters/droid/.droid/config.json|.droid/config.json' 'droid|local|full|adapters/droid/.agents/plugins/marketplace.json|.agents/plugins/marketplace.json'
    printf '%s\n' 'droid|local|lite|adapters/droid/DROID.lite.md|DROID.md' 'droid|local|lite|adapters/droid/.droid/config.json|.droid/config.json' 'droid|local|lite|adapters/droid/.agents/plugins/marketplace.json|.agents/plugins/marketplace.json' 'droid|global|full|adapters/droid/DROID.md|.droid/DROID.md'
    printf '%s\n' 'droid|global|full|adapters/droid/.droid/config.json|.droid/config.json' 'droid|global|lite|adapters/droid/DROID.lite.md|.droid/DROID.md' 'droid|global|lite|adapters/droid/.droid/config.json|.droid/config.json' 'grok|local|full|adapters/grok/GROK.md|GROK.md'
    printf '%s\n' 'grok|local|full|adapters/grok/.grok-plugin/plugin.json|.grok-plugin/plugin.json' 'grok|local|full|adapters/grok/.grok/config.json|.grok/config.json' 'grok|local|lite|adapters/grok/GROK.lite.md|GROK.md' 'grok|local|lite|adapters/grok/.grok-plugin/plugin.json|.grok-plugin/plugin.json'
    printf '%s\n' 'grok|local|lite|adapters/grok/.grok/config.json|.grok/config.json' 'grok|global|full|adapters/grok/GROK.md|.grok/GROK.md' 'grok|global|full|adapters/grok/.grok/config.json|.grok/config.json' 'grok|global|lite|adapters/grok/GROK.lite.md|.grok/GROK.md'
    printf '%s\n' 'grok|global|lite|adapters/grok/.grok/config.json|.grok/config.json' 'qwen|local|full|adapters/qwen/QWEN.md|QWEN.md' 'qwen|local|full|adapters/qwen/.qwenrules|.qwenrules' 'qwen|local|full|adapters/qwen/.qwen/config.json|.qwen/config.json'
    printf '%s\n' 'qwen|local|lite|adapters/qwen/QWEN.lite.md|QWEN.md' 'qwen|local|lite|adapters/qwen/.qwen/config.json|.qwen/config.json' 'qwen|global|full|adapters/qwen/QWEN.md|.qwen/QWEN.md' 'qwen|global|full|adapters/qwen/.qwen/config.json|.qwen/config.json'
    printf '%s\n' 'qwen|global|full|adapters/qwen/.qwenrules|.qwenrules' 'qwen|global|lite|adapters/qwen/QWEN.lite.md|.qwen/QWEN.md' 'qwen|global|lite|adapters/qwen/.qwen/config.json|.qwen/config.json'
}
# <<< QED-GENERATED-MANIFEST <<<

TARGET="local"
HARNESS="all"
LITE=0

if [ "${QED_LITE:-0}" = "1" ] || [ "${QED_LITE:-0}" = "true" ]; then
    LITE=1
fi

is_known_harness() {
    local candidate="$1"
    [ "$candidate" = "all" ] && return 0
    case " $QED_HARNESSES " in
        *" $candidate "*) return 0 ;;
    esac
    return 1
}

lower() {
    echo "$1" | tr '[:upper:]' '[:lower:]'
}

# Argument parsing supporting positional and flag arguments
while [[ $# -gt 0 ]]; do
    arg="$(lower "$1")"
    case "$arg" in
        -target|--target|-t)
            TARGET="$(lower "${2:-}")"
            shift 2
            ;;
        -harness|--harness|-h|-agent|--agent)
            value="$(lower "${2:-}")"
            if [ "$value" = "lite" ]; then
                LITE=1
                HARNESS="all"
            else
                HARNESS="$value"
            fi
            shift 2
            ;;
        -lite|--lite|-l|lite)
            LITE=1
            shift
            ;;
        local|global)
            TARGET="$arg"
            shift
            ;;
        *)
            if is_known_harness "$(qed_resolve_harness "$arg")"; then
                HARNESS="$arg"
                shift
            else
                echo "Unknown argument: $1" >&2
                exit 1
            fi
            ;;
    esac
done

HARNESS="$(qed_resolve_harness "$HARNESS")"
if ! is_known_harness "$HARNESS"; then
    echo "Unknown harness: $HARNESS (known: all $QED_HARNESSES)" >&2
    exit 1
fi
if [ "$TARGET" != "local" ] && [ "$TARGET" != "global" ]; then
    echo "Unknown target: $TARGET (expected local or global)" >&2
    exit 1
fi

RAW_BASE_URL="${QED_RAW_BASE_URL:-https://raw.githubusercontent.com/keelbismark/qed/main}"

# Safe SCRIPT_DIR detection even when piped into bash
SCRIPT_DIR=""
if [ -n "${BASH_SOURCE[0]:-}" ] && [ -f "${BASH_SOURCE[0]}" ]; then
    SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
fi

IS_LOCAL=0
if [ -n "$SCRIPT_DIR" ] && [ -d "$SCRIPT_DIR/adapters" ]; then
    IS_LOCAL=1
fi

# Prefer the package CLI when running from a complete local checkout. Piped
# remote installs use the generated manifest above because no local CLI exists.
if [ "$IS_LOCAL" -eq 1 ] && command -v node >/dev/null 2>&1 && [ -f "$SCRIPT_DIR/bin/qed-engine.js" ]; then
    cli_args=(init --harness "$HARNESS")
    [ "$LITE" -eq 1 ] && cli_args+=(--lite)
    [ "$TARGET" = "global" ] && cli_args+=(--global)
    # Native Windows Node uses USERPROFILE, not HOME, for os.homedir(). Git Bash's
    # HOME may be an MSYS path such as /tmp/..., which native Node cannot resolve.
    case "${MSYSTEM:-}:$(uname -s)" in
        *:MINGW*|*:MSYS*|*:CYGWIN*|MINGW*:*)
            if [ -n "${HOME:-}" ]; then
                if ! command -v cygpath >/dev/null 2>&1; then
                    echo "Cannot translate HOME for Windows Node: cygpath not found" >&2
                    exit 1
                fi
                native_home="$(cygpath -w "$HOME")" || exit 1
                export HOME="$native_home" USERPROFILE="$native_home"
            fi
            ;;
    esac
    exec node "$SCRIPT_DIR/bin/qed-engine.js" "${cli_args[@]}"
fi

EDITION="full"
[ "$LITE" -eq 1 ] && EDITION="lite"

echo "=========================================================="
echo " Q.E.D. (Quod Erat Demonstrandum) Installer v$QED_VERSION"
echo " Evidence Before Assertions"
echo "=========================================================="
echo "Target mode: $TARGET"
echo "Selected harness: $HARNESS"
if [ "$LITE" -eq 1 ]; then
    echo "Edition: Lite (Token-Optimized, <500 tokens)"
else
    echo "Edition: Standard (Full Specification)"
fi
echo "Source: $([ "$IS_LOCAL" -eq 1 ] && echo "Local repository ($SCRIPT_DIR)" || echo "Remote GitHub ($RAW_BASE_URL)")"
echo ""

INSTALLED_COUNT=0
FAILED_COUNT=0

install_file() {
    local rel_src="$1"
    local dest="$2"
    mkdir -p "$(dirname "$dest")"

    if [ "$IS_LOCAL" -eq 1 ]; then
        local local_src="$SCRIPT_DIR/$rel_src"
        if [ -f "$local_src" ]; then
            cp -f "$local_src" "$dest"
            echo "  [+] Installed $dest"
            INSTALLED_COUNT=$((INSTALLED_COUNT + 1))
        else
            echo "  [!] Error: Local source not found: $local_src" >&2
            FAILED_COUNT=$((FAILED_COUNT + 1))
        fi
        return
    fi

    local url="$RAW_BASE_URL/$rel_src"
    if command -v curl >/dev/null 2>&1; then
        if curl -fsSL "$url" -o "$dest"; then
            echo "  [+] Downloaded $dest"
            INSTALLED_COUNT=$((INSTALLED_COUNT + 1))
        else
            echo "  [!] Error: Failed to fetch $url via curl" >&2
            FAILED_COUNT=$((FAILED_COUNT + 1))
        fi
    elif command -v wget >/dev/null 2>&1; then
        if wget -q -O "$dest" "$url"; then
            echo "  [+] Downloaded $dest"
            INSTALLED_COUNT=$((INSTALLED_COUNT + 1))
        else
            echo "  [!] Error: Failed to fetch $url via wget" >&2
            FAILED_COUNT=$((FAILED_COUNT + 1))
        fi
    else
        echo "  [!] Error: Neither curl nor wget is available for remote installation" >&2
        FAILED_COUNT=$((FAILED_COUNT + 1))
    fi
}

BASE_DIR="."
if [ "$TARGET" = "global" ]; then
    BASE_DIR="$HOME"
    echo "Installing Q.E.D. globally to user profile ($BASE_DIR)..."
else
    echo "Installing Q.E.D. locally to current project directory..."
fi

# Read the manifest into memory first so install_file can update the counters in this shell.
MANIFEST_ROWS=()
while IFS= read -r row; do
    MANIFEST_ROWS+=("$row")
done < <(qed_manifest)

for row in "${MANIFEST_ROWS[@]}"; do
    IFS='|' read -r row_harness row_scope row_edition row_src row_dest <<< "$row"
    [ "$row_scope" = "$TARGET" ] || continue
    [ "$row_edition" = "$EDITION" ] || continue
    [ "$HARNESS" = "all" ] || [ "$HARNESS" = "$row_harness" ] || continue
    # Never clobber an existing project package.json / index.js with adapter scaffolding.
    if [ "$TARGET" = "local" ] && { [ "$row_dest" = "package.json" ] || [ "$row_dest" = "index.js" ]; } && [ -e "$BASE_DIR/$row_dest" ]; then
        echo "  [=] Kept existing $row_dest"
        continue
    fi
    install_file "$row_src" "$BASE_DIR/$row_dest"
done

echo ""
echo "=========================================================="
if [ "$FAILED_COUNT" -eq 0 ] && [ "$INSTALLED_COUNT" -gt 0 ]; then
    echo " Q.E.D. installation complete! ($INSTALLED_COUNT files verified)"
    echo " Evidence Before Assertions."
    echo "=========================================================="
    exit 0
else
    echo " Q.E.D. installation completed with errors!"
    echo " Installed: $INSTALLED_COUNT, Failed: $FAILED_COUNT"
    echo "=========================================================="
    exit 1
fi
