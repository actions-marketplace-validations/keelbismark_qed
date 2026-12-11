# Q.E.D. Installer for Windows (PowerShell)
# Usage:
#   .\install.ps1 -Harness cursor
#   .\install.ps1 cursor
#   .\install.ps1 -Harness all -Target local
#   .\install.ps1 -Target global -Harness antigravity
#   .\install.ps1 -Lite                      # Install token-optimized Lite version (<500 tokens)
#   .\install.ps1 cursor -Lite
#   irm https://raw.githubusercontent.com/keelbismark/qed/main/install.ps1 | iex
#
# File mappings are NOT maintained here: they are generated from harnesses.json into the
# block below. From a local checkout this script delegates to the qed CLI (same catalog).

param (
    [string]$Target = "local",  # "local" for project directory, "global" for user profile home
    [string]$Harness = "all",   # "all" or specific harness
    [string]$Agent = "",        # Backwards-compatible alias for -Harness
    [switch]$Lite = $false      # Install token-optimized Lite version (<500 tokens)
)

# >>> QED-GENERATED-MANIFEST (edit harnesses.json, then run: node scripts/build-adapters.js) >>>
$QedVersion = "1.1.1"
$QedHarnesses = @("antigravity", "gemini", "cursor", "claude", "cline", "roo", "windsurf", "copilot", "codex", "deepseek", "opencode", "aider", "kimi", "pi", "hermes", "muse", "devin", "droid", "grok", "qwen")
$QedAliases = @{
    "gemini-cli" = "gemini"
    "claude-code" = "claude"
    "roo-code" = "roo"
    "github-copilot" = "copilot"
    "dsh" = "deepseek"
    "deepseek-harness" = "deepseek"
    "kimi-code" = "kimi"
    "hermes-agent" = "hermes"
    "devin-cli" = "devin"
    "factory-droid" = "droid"
    "grok-build" = "grok"
    "qwen-code" = "qwen"
    "codex-cli" = "codex"
    "codex-app" = "codex"
}
$QedManifest = @(
    'antigravity|local|full|adapters/antigravity/GEMINI.md|GEMINI.md', 'antigravity|local|full|adapters/antigravity/.antigravity-plugin/plugin.json|.antigravity-plugin/plugin.json', 'antigravity|local|full|adapters/antigravity/skills/using-qed/SKILL.md|.gemini/skills/using-qed/SKILL.md', 'antigravity|local|full|adapters/antigravity/skills/qed-debug/SKILL.md|.gemini/skills/qed-debug/SKILL.md',
    'antigravity|local|full|adapters/antigravity/skills/systematic-debugging/SKILL.md|.gemini/skills/systematic-debugging/SKILL.md', 'antigravity|local|full|adapters/antigravity/skills/qed-reconnaissance/SKILL.md|.gemini/skills/qed-reconnaissance/SKILL.md', 'antigravity|local|full|adapters/antigravity/skills/qed-blast-radius/SKILL.md|.gemini/skills/qed-blast-radius/SKILL.md', 'antigravity|local|full|adapters/antigravity/skills/qed-verify/SKILL.md|.gemini/skills/qed-verify/SKILL.md',
    'antigravity|local|full|adapters/antigravity/skills/qed-boost/SKILL.md|.gemini/skills/qed-boost/SKILL.md', 'antigravity|local|full|adapters/antigravity/skills/qed-review/SKILL.md|.gemini/skills/qed-review/SKILL.md', 'antigravity|local|lite|adapters/antigravity/GEMINI.lite.md|GEMINI.md', 'antigravity|local|lite|adapters/antigravity/.antigravity-plugin/plugin.json|.antigravity-plugin/plugin.json',
    'antigravity|global|full|adapters/antigravity/GEMINI.md|.gemini/config/GEMINI.md', 'antigravity|global|full|adapters/antigravity/.antigravity-plugin/plugin.json|.gemini/config/plugins/qed/plugin.json', 'antigravity|global|full|adapters/antigravity/hooks/hooks.json|.gemini/config/plugins/qed/hooks/hooks.json', 'antigravity|global|full|adapters/antigravity/hooks/run-hook.cmd|.gemini/config/plugins/qed/hooks/run-hook.cmd',
    'antigravity|global|full|adapters/antigravity/hooks/session-start|.gemini/config/plugins/qed/hooks/session-start', 'antigravity|global|full|adapters/antigravity/skills/using-qed/SKILL.md|.gemini/config/skills/using-qed/SKILL.md', 'antigravity|global|full|adapters/antigravity/skills/qed-debug/SKILL.md|.gemini/config/skills/qed-debug/SKILL.md', 'antigravity|global|full|adapters/antigravity/skills/systematic-debugging/SKILL.md|.gemini/config/skills/systematic-debugging/SKILL.md',
    'antigravity|global|full|adapters/antigravity/skills/qed-reconnaissance/SKILL.md|.gemini/config/skills/qed-reconnaissance/SKILL.md', 'antigravity|global|full|adapters/antigravity/skills/qed-blast-radius/SKILL.md|.gemini/config/skills/qed-blast-radius/SKILL.md', 'antigravity|global|full|adapters/antigravity/skills/qed-verify/SKILL.md|.gemini/config/skills/qed-verify/SKILL.md', 'antigravity|global|full|adapters/antigravity/skills/qed-boost/SKILL.md|.gemini/config/skills/qed-boost/SKILL.md',
    'antigravity|global|full|adapters/antigravity/skills/qed-review/SKILL.md|.gemini/config/skills/qed-review/SKILL.md', 'antigravity|global|lite|adapters/antigravity/GEMINI.lite.md|.gemini/config/GEMINI.md', 'gemini|local|full|adapters/gemini/GEMINI.md|GEMINI.md', 'gemini|local|full|adapters/gemini/gemini-extension.json|gemini-extension.json',
    'gemini|local|lite|adapters/gemini/GEMINI.lite.md|GEMINI.md', 'gemini|local|lite|adapters/gemini/gemini-extension.json|gemini-extension.json', 'gemini|global|full|adapters/gemini/GEMINI.md|.gemini/GEMINI.md', 'gemini|global|full|adapters/gemini/gemini-extension.json|.gemini/gemini-extension.json',
    'gemini|global|lite|adapters/gemini/GEMINI.lite.md|.gemini/GEMINI.md', 'gemini|global|lite|adapters/gemini/gemini-extension.json|.gemini/gemini-extension.json', 'cursor|local|full|adapters/cursor/.cursorrules|.cursorrules', 'cursor|local|full|adapters/cursor/.cursor-plugin/plugin.json|.cursor-plugin/plugin.json',
    'cursor|local|full|adapters/cursor/.cursor/rules/00-constitution.mdc|.cursor/rules/00-constitution.mdc', 'cursor|local|full|adapters/cursor/.cursor/rules/01-blast-radius.mdc|.cursor/rules/01-blast-radius.mdc', 'cursor|local|full|adapters/cursor/.cursor/rules/02-anti-duplication.mdc|.cursor/rules/02-anti-duplication.mdc', 'cursor|local|full|adapters/cursor/.cursor/rules/03-tdd-discipline.mdc|.cursor/rules/03-tdd-discipline.mdc',
    'cursor|local|full|adapters/cursor/.cursor/rules/04-three-am-readability.mdc|.cursor/rules/04-three-am-readability.mdc', 'cursor|local|full|adapters/cursor/.cursor/rules/05-verification-gate.mdc|.cursor/rules/05-verification-gate.mdc', 'cursor|local|full|adapters/cursor/.cursor/rules/06-documentation-and-visuals.mdc|.cursor/rules/06-documentation-and-visuals.mdc', 'cursor|local|full|adapters/cursor/.cursor/rules/07-context-economics.mdc|.cursor/rules/07-context-economics.mdc',
    'cursor|local|full|adapters/cursor/.cursor/rules/08-security.mdc|.cursor/rules/08-security.mdc', 'cursor|local|full|adapters/cursor/.cursor/rules/09-database-migrations.mdc|.cursor/rules/09-database-migrations.mdc', 'cursor|local|lite|adapters/cursor/.cursor-plugin/plugin.json|.cursor-plugin/plugin.json', 'cursor|local|lite|adapters/cursor/.cursor/rules/00-constitution.lite.mdc|.cursor/rules/00-constitution.mdc',
    'cursor|global|full|adapters/cursor/.cursorrules|.cursorrules', 'cursor|global|full|adapters/cursor/.cursor/rules/00-constitution.mdc|.cursor/rules/00-constitution.mdc', 'cursor|global|full|adapters/cursor/.cursor/rules/01-blast-radius.mdc|.cursor/rules/01-blast-radius.mdc', 'cursor|global|full|adapters/cursor/.cursor/rules/02-anti-duplication.mdc|.cursor/rules/02-anti-duplication.mdc',
    'cursor|global|full|adapters/cursor/.cursor/rules/03-tdd-discipline.mdc|.cursor/rules/03-tdd-discipline.mdc', 'cursor|global|full|adapters/cursor/.cursor/rules/04-three-am-readability.mdc|.cursor/rules/04-three-am-readability.mdc', 'cursor|global|full|adapters/cursor/.cursor/rules/05-verification-gate.mdc|.cursor/rules/05-verification-gate.mdc', 'cursor|global|full|adapters/cursor/.cursor/rules/06-documentation-and-visuals.mdc|.cursor/rules/06-documentation-and-visuals.mdc',
    'cursor|global|full|adapters/cursor/.cursor/rules/07-context-economics.mdc|.cursor/rules/07-context-economics.mdc', 'cursor|global|full|adapters/cursor/.cursor/rules/08-security.mdc|.cursor/rules/08-security.mdc', 'cursor|global|full|adapters/cursor/.cursor/rules/09-database-migrations.mdc|.cursor/rules/09-database-migrations.mdc', 'cursor|global|lite|adapters/cursor/.cursor/rules/00-constitution.lite.mdc|.cursor/rules/00-constitution.mdc',
    'claude|local|full|adapters/claude-code/CLAUDE.md|CLAUDE.md', 'claude|local|full|adapters/claude-code/.claude-plugin/plugin.json|.claude-plugin/plugin.json', 'claude|local|full|adapters/claude-code/.claude-plugin/marketplace.json|.claude-plugin/marketplace.json', 'claude|local|full|adapters/claude-code/.claude/skills/using-qed/SKILL.md|.claude/skills/using-qed/SKILL.md',
    'claude|local|full|adapters/claude-code/.claude/skills/qed-debug/SKILL.md|.claude/skills/qed-debug/SKILL.md', 'claude|local|full|adapters/claude-code/.claude/skills/systematic-debugging/SKILL.md|.claude/skills/systematic-debugging/SKILL.md', 'claude|local|full|adapters/claude-code/.claude/skills/qed-reconnaissance/SKILL.md|.claude/skills/qed-reconnaissance/SKILL.md', 'claude|local|full|adapters/claude-code/.claude/skills/qed-blast-radius/SKILL.md|.claude/skills/qed-blast-radius/SKILL.md',
    'claude|local|full|adapters/claude-code/.claude/skills/qed-verify/SKILL.md|.claude/skills/qed-verify/SKILL.md', 'claude|local|full|adapters/claude-code/.claude/skills/qed-boost/SKILL.md|.claude/skills/qed-boost/SKILL.md', 'claude|local|full|adapters/claude-code/.claude/skills/qed-review/SKILL.md|.claude/skills/qed-review/SKILL.md', 'claude|local|full|adapters/claude-code/skills/using-qed/SKILL.md|skills/using-qed/SKILL.md',
    'claude|local|full|adapters/claude-code/skills/qed-debug/SKILL.md|skills/qed-debug/SKILL.md', 'claude|local|full|adapters/claude-code/skills/systematic-debugging/SKILL.md|skills/systematic-debugging/SKILL.md', 'claude|local|full|adapters/claude-code/skills/qed-reconnaissance/SKILL.md|skills/qed-reconnaissance/SKILL.md', 'claude|local|full|adapters/claude-code/skills/qed-blast-radius/SKILL.md|skills/qed-blast-radius/SKILL.md',
    'claude|local|full|adapters/claude-code/skills/qed-verify/SKILL.md|skills/qed-verify/SKILL.md', 'claude|local|full|adapters/claude-code/skills/qed-boost/SKILL.md|skills/qed-boost/SKILL.md', 'claude|local|full|adapters/claude-code/skills/qed-review/SKILL.md|skills/qed-review/SKILL.md', 'claude|local|full|adapters/claude-code/.claude/commands/boost.md|.claude/commands/boost.md',
    'claude|local|full|adapters/claude-code/.claude/commands/qed-boost.md|.claude/commands/qed-boost.md', 'claude|local|full|adapters/claude-code/.claude/commands/qed-verify.md|.claude/commands/qed-verify.md', 'claude|local|full|adapters/claude-code/.claude/commands/qed-review.md|.claude/commands/qed-review.md', 'claude|local|full|adapters/claude-code/.claude/commands/qed-blast-radius.md|.claude/commands/qed-blast-radius.md',
    'claude|local|full|core/hooks/hooks.json|hooks/hooks.json', 'claude|local|full|core/hooks/run-hook.cmd|hooks/run-hook.cmd', 'claude|local|full|core/hooks/session-start|hooks/session-start', 'claude|local|full|core/hooks/runtime-check|hooks/runtime-check',
    'claude|local|full|core/hooks/runtime-check.cjs|hooks/runtime-check.cjs', 'claude|local|lite|adapters/claude-code/CLAUDE.lite.md|CLAUDE.md', 'claude|local|lite|adapters/claude-code/.claude-plugin/plugin.json|.claude-plugin/plugin.json', 'claude|local|lite|core/hooks/hooks.json|hooks/hooks.json',
    'claude|local|lite|core/hooks/run-hook.cmd|hooks/run-hook.cmd', 'claude|local|lite|core/hooks/session-start|hooks/session-start', 'claude|local|lite|core/hooks/runtime-check|hooks/runtime-check', 'claude|local|lite|core/hooks/runtime-check.cjs|hooks/runtime-check.cjs',
    'claude|global|full|adapters/claude-code/CLAUDE.md|.claude/CLAUDE.md', 'claude|global|full|adapters/claude-code/.claude/skills/using-qed/SKILL.md|.claude/skills/using-qed/SKILL.md', 'claude|global|full|adapters/claude-code/.claude/skills/qed-debug/SKILL.md|.claude/skills/qed-debug/SKILL.md', 'claude|global|full|adapters/claude-code/.claude/skills/systematic-debugging/SKILL.md|.claude/skills/systematic-debugging/SKILL.md',
    'claude|global|full|adapters/claude-code/.claude/skills/qed-reconnaissance/SKILL.md|.claude/skills/qed-reconnaissance/SKILL.md', 'claude|global|full|adapters/claude-code/.claude/skills/qed-blast-radius/SKILL.md|.claude/skills/qed-blast-radius/SKILL.md', 'claude|global|full|adapters/claude-code/.claude/skills/qed-verify/SKILL.md|.claude/skills/qed-verify/SKILL.md', 'claude|global|full|adapters/claude-code/.claude/skills/qed-boost/SKILL.md|.claude/skills/qed-boost/SKILL.md',
    'claude|global|full|adapters/claude-code/.claude/skills/qed-review/SKILL.md|.claude/skills/qed-review/SKILL.md', 'claude|global|full|adapters/claude-code/.claude/commands/boost.md|.claude/commands/boost.md', 'claude|global|full|adapters/claude-code/.claude/commands/qed-boost.md|.claude/commands/qed-boost.md', 'claude|global|full|adapters/claude-code/.claude/commands/qed-verify.md|.claude/commands/qed-verify.md',
    'claude|global|full|adapters/claude-code/.claude/commands/qed-review.md|.claude/commands/qed-review.md', 'claude|global|full|adapters/claude-code/.claude/commands/qed-blast-radius.md|.claude/commands/qed-blast-radius.md', 'claude|global|full|adapters/claude-code/.claude-plugin/plugin.json|.claude/plugins/qed/.claude-plugin/plugin.json', 'claude|global|full|core/hooks/hooks.json|.claude/plugins/qed/hooks/hooks.json',
    'claude|global|full|core/hooks/run-hook.cmd|.claude/plugins/qed/hooks/run-hook.cmd', 'claude|global|full|core/hooks/session-start|.claude/plugins/qed/hooks/session-start', 'claude|global|full|core/hooks/runtime-check|.claude/plugins/qed/hooks/runtime-check', 'claude|global|full|core/hooks/runtime-check.cjs|.claude/plugins/qed/hooks/runtime-check.cjs',
    'claude|global|lite|adapters/claude-code/CLAUDE.lite.md|.claude/CLAUDE.md', 'claude|global|lite|adapters/claude-code/.claude-plugin/plugin.json|.claude/plugins/qed/.claude-plugin/plugin.json', 'claude|global|lite|core/hooks/hooks.json|.claude/plugins/qed/hooks/hooks.json', 'claude|global|lite|core/hooks/run-hook.cmd|.claude/plugins/qed/hooks/run-hook.cmd',
    'claude|global|lite|core/hooks/session-start|.claude/plugins/qed/hooks/session-start', 'claude|global|lite|core/hooks/runtime-check|.claude/plugins/qed/hooks/runtime-check', 'claude|global|lite|core/hooks/runtime-check.cjs|.claude/plugins/qed/hooks/runtime-check.cjs', 'cline|local|full|adapters/cline/.clinerules|.clinerules',
    'cline|local|lite|adapters/cline/.clinerules.lite|.clinerules', 'cline|global|full|adapters/cline/.clinerules|.clinerules', 'cline|global|lite|adapters/cline/.clinerules.lite|.clinerules', 'roo|local|full|adapters/roo-code/.clinerules|.clinerules',
    'roo|local|full|adapters/roo-code/.roomodes|.roomodes', 'roo|local|lite|adapters/roo-code/.roomodes.lite|.roomodes', 'roo|global|full|adapters/roo-code/.clinerules|.roo/rules/qed.md', 'roo|global|full|adapters/roo-code/.roomodes|.roomodes',
    'roo|global|lite|adapters/roo-code/.roomodes.lite|.roomodes', 'windsurf|local|full|adapters/windsurf/.windsurfrules|.windsurfrules', 'windsurf|local|full|adapters/windsurf/.windsurf/workflows/qed-spec-and-blast-radius.md|.windsurf/workflows/qed-spec-and-blast-radius.md', 'windsurf|local|full|adapters/windsurf/.windsurf/workflows/qed-tdd-cycle.md|.windsurf/workflows/qed-tdd-cycle.md',
    'windsurf|local|full|adapters/windsurf/.windsurf/workflows/qed-verification-gate.md|.windsurf/workflows/qed-verification-gate.md', 'windsurf|local|full|adapters/windsurf/.windsurf/workflows/qed-boost.md|.windsurf/workflows/qed-boost.md', 'windsurf|local|lite|adapters/windsurf/.windsurfrules.lite|.windsurfrules', 'windsurf|global|full|adapters/windsurf/.windsurfrules|.windsurfrules',
    'windsurf|global|full|adapters/windsurf/.windsurf/workflows/qed-spec-and-blast-radius.md|.windsurf/workflows/qed-spec-and-blast-radius.md', 'windsurf|global|full|adapters/windsurf/.windsurf/workflows/qed-tdd-cycle.md|.windsurf/workflows/qed-tdd-cycle.md', 'windsurf|global|full|adapters/windsurf/.windsurf/workflows/qed-verification-gate.md|.windsurf/workflows/qed-verification-gate.md', 'windsurf|global|full|adapters/windsurf/.windsurf/workflows/qed-boost.md|.windsurf/workflows/qed-boost.md',
    'windsurf|global|lite|adapters/windsurf/.windsurfrules.lite|.windsurfrules', 'copilot|local|full|adapters/copilot/.github/copilot-instructions.md|.github/copilot-instructions.md', 'copilot|local|full|adapters/copilot/.github/prompts/qed-boost.prompt.md|.github/prompts/qed-boost.prompt.md', 'copilot|local|full|adapters/copilot/.github/prompts/qed-verify.prompt.md|.github/prompts/qed-verify.prompt.md',
    'copilot|local|full|adapters/copilot/.github/prompts/qed-tdd.prompt.md|.github/prompts/qed-tdd.prompt.md', 'copilot|local|full|adapters/copilot/.github/prompts/qed-spec.prompt.md|.github/prompts/qed-spec.prompt.md', 'copilot|local|lite|adapters/copilot/.github/copilot-instructions.lite.md|.github/copilot-instructions.md', 'copilot|global|full|adapters/copilot/.github/copilot-instructions.md|.github/copilot-instructions.md',
    'copilot|global|full|adapters/copilot/.github/prompts/qed-spec.prompt.md|.github/prompts/qed-spec.prompt.md', 'copilot|global|full|adapters/copilot/.github/prompts/qed-tdd.prompt.md|.github/prompts/qed-tdd.prompt.md', 'copilot|global|full|adapters/copilot/.github/prompts/qed-verify.prompt.md|.github/prompts/qed-verify.prompt.md', 'copilot|global|full|adapters/copilot/.github/prompts/qed-boost.prompt.md|.github/prompts/qed-boost.prompt.md',
    'copilot|global|lite|adapters/copilot/.github/copilot-instructions.lite.md|.github/copilot-instructions.md', 'codex|local|full|adapters/codex/CODEX.md|CODEX.md', 'codex|local|full|adapters/codex/AGENTS.md|AGENTS.md', 'codex|local|full|adapters/codex/.codex-plugin/plugin.json|.codex-plugin/plugin.json',
    'codex|local|lite|adapters/codex/AGENTS.lite.md|AGENTS.md', 'codex|local|lite|adapters/codex/.codex-plugin/plugin.json|.codex-plugin/plugin.json', 'codex|global|full|adapters/codex/AGENTS.md|.agents/AGENTS.md', 'codex|global|full|adapters/codex/CODEX.md|.codex/CODEX.md',
    'codex|global|lite|adapters/codex/AGENTS.lite.md|.agents/AGENTS.md', 'deepseek|local|full|adapters/deepseek/DEEPSEEK.md|DEEPSEEK.md', 'deepseek|local|full|adapters/deepseek/.deepseekrules|.deepseekrules', 'deepseek|local|full|adapters/deepseek/.dsh/config.json|.dsh/config.json',
    'deepseek|local|full|adapters/deepseek/.continue/config.json|.continue/config.json', 'deepseek|local|full|adapters/deepseek/.continue/prompts/qed-spec.prompt|.continue/prompts/qed-spec.prompt', 'deepseek|local|full|adapters/deepseek/.continue/prompts/qed-verify.prompt|.continue/prompts/qed-verify.prompt', 'deepseek|local|full|adapters/deepseek/.continue/prompts/qed-boost.prompt|.continue/prompts/qed-boost.prompt',
    'deepseek|local|lite|adapters/deepseek/DEEPSEEK.lite.md|DEEPSEEK.md', 'deepseek|local|lite|adapters/deepseek/.dsh/config.json|.dsh/config.json', 'deepseek|local|lite|adapters/deepseek/.continue/config.json|.continue/config.json', 'deepseek|global|full|adapters/deepseek/DEEPSEEK.md|.deepseek/DEEPSEEK.md',
    'deepseek|global|full|adapters/deepseek/.deepseekrules|.deepseekrules', 'deepseek|global|full|adapters/deepseek/.dsh/config.json|.dsh/config.json', 'deepseek|global|full|adapters/deepseek/.continue/config.json|.continue/config.json', 'deepseek|global|full|adapters/deepseek/.continue/prompts/qed-spec.prompt|.continue/prompts/qed-spec.prompt',
    'deepseek|global|full|adapters/deepseek/.continue/prompts/qed-verify.prompt|.continue/prompts/qed-verify.prompt', 'deepseek|global|full|adapters/deepseek/.continue/prompts/qed-boost.prompt|.continue/prompts/qed-boost.prompt', 'deepseek|global|lite|adapters/deepseek/DEEPSEEK.lite.md|.deepseek/DEEPSEEK.md', 'deepseek|global|lite|adapters/deepseek/.dsh/config.json|.dsh/config.json',
    'deepseek|global|lite|adapters/deepseek/.continue/config.json|.continue/config.json', 'opencode|local|full|adapters/opencode/opencode.json|opencode.json', 'opencode|local|full|adapters/opencode/OPENCODE.md|OPENCODE.md', 'opencode|local|full|adapters/opencode/.opencoderules|.opencoderules',
    'opencode|local|full|adapters/opencode/.opencode/plugins/qed.js|.opencode/plugins/qed.js', 'opencode|local|full|adapters/opencode/index.js|index.js', 'opencode|local|full|core/hooks/runtime-check.cjs|.qed/runtime-check.cjs', 'opencode|local|lite|adapters/opencode/opencode.json|opencode.json',
    'opencode|local|lite|adapters/opencode/OPENCODE.lite.md|OPENCODE.md', 'opencode|local|lite|adapters/opencode/.opencode/plugins/qed.js|.opencode/plugins/qed.js', 'opencode|local|lite|adapters/opencode/index.js|index.js', 'opencode|local|lite|core/hooks/runtime-check.cjs|.qed/runtime-check.cjs',
    'opencode|global|full|adapters/opencode/opencode.json|.opencode/opencode.json', 'opencode|global|full|adapters/opencode/OPENCODE.md|.opencode/OPENCODE.md', 'opencode|global|full|adapters/opencode/.opencode/plugins/qed.js|.opencode/plugins/qed.js', 'opencode|global|full|adapters/opencode/.opencoderules|.opencoderules',
    'opencode|global|full|core/hooks/runtime-check.cjs|.qed/runtime-check.cjs', 'opencode|global|lite|adapters/opencode/opencode.json|.opencode/opencode.json', 'opencode|global|lite|adapters/opencode/OPENCODE.lite.md|.opencode/OPENCODE.md', 'opencode|global|lite|adapters/opencode/.opencode/plugins/qed.js|.opencode/plugins/qed.js',
    'opencode|global|lite|core/hooks/runtime-check.cjs|.qed/runtime-check.cjs', 'aider|local|full|adapters/aider/.aider.conf.yml|.aider.conf.yml', 'aider|local|full|adapters/aider/.aider.conventions.md|.aider.conventions.md', 'aider|local|lite|adapters/aider/.aider.conf.yml|.aider.conf.yml',
    'aider|local|lite|adapters/aider/.aider.conventions.lite.md|.aider.conventions.md', 'aider|global|full|adapters/aider/.aider.conf.yml|.aider.conf.yml', 'aider|global|full|adapters/aider/.aider.conventions.md|.aider.conventions.md', 'aider|global|lite|adapters/aider/.aider.conf.yml|.aider.conf.yml',
    'aider|global|lite|adapters/aider/.aider.conventions.lite.md|.aider.conventions.md', 'kimi|local|full|adapters/kimi/KIMI.md|KIMI.md', 'kimi|local|full|adapters/kimi/.kimi-plugin/plugin.json|.kimi-plugin/plugin.json', 'kimi|local|lite|adapters/kimi/KIMI.lite.md|KIMI.md',
    'kimi|local|lite|adapters/kimi/.kimi-plugin/plugin.json|.kimi-plugin/plugin.json', 'kimi|global|full|adapters/kimi/KIMI.md|.kimi/KIMI.md', 'kimi|global|lite|adapters/kimi/KIMI.lite.md|.kimi/KIMI.md', 'pi|local|full|adapters/pi/PI.md|PI.md',
    'pi|local|full|adapters/pi/package.json|package.json', 'pi|local|full|adapters/pi/.pi/extensions/qed.ts|.pi/extensions/qed.ts', 'pi|local|full|core/hooks/runtime-check.cjs|.qed/runtime-check.cjs', 'pi|local|lite|adapters/pi/PI.lite.md|PI.md',
    'pi|local|lite|adapters/pi/package.json|package.json', 'pi|local|lite|adapters/pi/.pi/extensions/qed.ts|.pi/extensions/qed.ts', 'pi|local|lite|core/hooks/runtime-check.cjs|.qed/runtime-check.cjs', 'pi|global|full|adapters/pi/PI.md|.pi/PI.md',
    'pi|global|full|adapters/pi/package.json|.pi/package.json', 'pi|global|full|adapters/pi/.pi/extensions/qed.ts|.pi/extensions/qed.ts', 'pi|global|full|core/hooks/runtime-check.cjs|.qed/runtime-check.cjs', 'pi|global|lite|adapters/pi/PI.lite.md|.pi/PI.md',
    'pi|global|lite|adapters/pi/package.json|.pi/package.json', 'pi|global|lite|adapters/pi/.pi/extensions/qed.ts|.pi/extensions/qed.ts', 'pi|global|lite|core/hooks/runtime-check.cjs|.qed/runtime-check.cjs', 'hermes|local|full|adapters/hermes/HERMES.md|HERMES.md',
    'hermes|local|full|adapters/hermes/.hermes-plugin/plugin.yaml|.hermes-plugin/plugin.yaml', 'hermes|local|full|adapters/hermes/.hermes-plugin/__init__.py|.hermes-plugin/__init__.py', 'hermes|local|full|core/hooks/runtime-check.cjs|.qed/runtime-check.cjs', 'hermes|local|lite|adapters/hermes/HERMES.lite.md|HERMES.md',
    'hermes|local|lite|adapters/hermes/.hermes-plugin/plugin.yaml|.hermes-plugin/plugin.yaml', 'hermes|local|lite|adapters/hermes/.hermes-plugin/__init__.py|.hermes-plugin/__init__.py', 'hermes|local|lite|core/hooks/runtime-check.cjs|.qed/runtime-check.cjs', 'hermes|global|full|adapters/hermes/HERMES.md|.hermes/HERMES.md',
    'hermes|global|full|adapters/hermes/.hermes-plugin/plugin.yaml|.hermes/plugins/qed/plugin.yaml', 'hermes|global|full|adapters/hermes/.hermes-plugin/__init__.py|.hermes/plugins/qed/__init__.py', 'hermes|global|full|core/hooks/runtime-check.cjs|.qed/runtime-check.cjs', 'hermes|global|lite|adapters/hermes/HERMES.lite.md|.hermes/HERMES.md',
    'hermes|global|lite|adapters/hermes/.hermes-plugin/plugin.yaml|.hermes/plugins/qed/plugin.yaml', 'hermes|global|lite|adapters/hermes/.hermes-plugin/__init__.py|.hermes/plugins/qed/__init__.py', 'hermes|global|lite|core/hooks/runtime-check.cjs|.qed/runtime-check.cjs', 'muse|local|full|adapters/muse/MUSE.md|MUSE.md',
    'muse|local|full|adapters/muse/.muse-plugin/plugin.json|.muse-plugin/plugin.json', 'muse|local|full|adapters/muse/.muse-plugin/marketplace.json|.muse-plugin/marketplace.json', 'muse|local|lite|adapters/muse/MUSE.lite.md|MUSE.md', 'muse|local|lite|adapters/muse/.muse-plugin/plugin.json|.muse-plugin/plugin.json',
    'muse|local|lite|adapters/muse/.muse-plugin/marketplace.json|.muse-plugin/marketplace.json', 'muse|global|full|adapters/muse/MUSE.md|.muse/MUSE.md', 'muse|global|lite|adapters/muse/MUSE.lite.md|.muse/MUSE.md', 'devin|local|full|adapters/devin/DEVIN.md|DEVIN.md',
    'devin|local|full|adapters/devin/.devin-plugin/plugin.json|.devin-plugin/plugin.json', 'devin|local|full|adapters/devin/.devin/config.json|.devin/config.json', 'devin|local|lite|adapters/devin/DEVIN.lite.md|DEVIN.md', 'devin|local|lite|adapters/devin/.devin-plugin/plugin.json|.devin-plugin/plugin.json',
    'devin|local|lite|adapters/devin/.devin/config.json|.devin/config.json', 'devin|global|full|adapters/devin/DEVIN.md|.devin/DEVIN.md', 'devin|global|full|adapters/devin/.devin/config.json|.devin/config.json', 'devin|global|lite|adapters/devin/DEVIN.lite.md|.devin/DEVIN.md',
    'devin|global|lite|adapters/devin/.devin/config.json|.devin/config.json', 'droid|local|full|adapters/droid/DROID.md|DROID.md', 'droid|local|full|adapters/droid/.droid/config.json|.droid/config.json', 'droid|local|full|adapters/droid/.agents/plugins/marketplace.json|.agents/plugins/marketplace.json',
    'droid|local|lite|adapters/droid/DROID.lite.md|DROID.md', 'droid|local|lite|adapters/droid/.droid/config.json|.droid/config.json', 'droid|local|lite|adapters/droid/.agents/plugins/marketplace.json|.agents/plugins/marketplace.json', 'droid|global|full|adapters/droid/DROID.md|.droid/DROID.md',
    'droid|global|full|adapters/droid/.droid/config.json|.droid/config.json', 'droid|global|lite|adapters/droid/DROID.lite.md|.droid/DROID.md', 'droid|global|lite|adapters/droid/.droid/config.json|.droid/config.json', 'grok|local|full|adapters/grok/GROK.md|GROK.md',
    'grok|local|full|adapters/grok/.grok-plugin/plugin.json|.grok-plugin/plugin.json', 'grok|local|full|adapters/grok/.grok/config.json|.grok/config.json', 'grok|local|lite|adapters/grok/GROK.lite.md|GROK.md', 'grok|local|lite|adapters/grok/.grok-plugin/plugin.json|.grok-plugin/plugin.json',
    'grok|local|lite|adapters/grok/.grok/config.json|.grok/config.json', 'grok|global|full|adapters/grok/GROK.md|.grok/GROK.md', 'grok|global|full|adapters/grok/.grok/config.json|.grok/config.json', 'grok|global|lite|adapters/grok/GROK.lite.md|.grok/GROK.md',
    'grok|global|lite|adapters/grok/.grok/config.json|.grok/config.json', 'qwen|local|full|adapters/qwen/QWEN.md|QWEN.md', 'qwen|local|full|adapters/qwen/.qwenrules|.qwenrules', 'qwen|local|full|adapters/qwen/.qwen/config.json|.qwen/config.json',
    'qwen|local|lite|adapters/qwen/QWEN.lite.md|QWEN.md', 'qwen|local|lite|adapters/qwen/.qwen/config.json|.qwen/config.json', 'qwen|global|full|adapters/qwen/QWEN.md|.qwen/QWEN.md', 'qwen|global|full|adapters/qwen/.qwen/config.json|.qwen/config.json',
    'qwen|global|full|adapters/qwen/.qwenrules|.qwenrules', 'qwen|global|lite|adapters/qwen/QWEN.lite.md|.qwen/QWEN.md', 'qwen|global|lite|adapters/qwen/.qwen/config.json|.qwen/config.json'
) -join "`n"
# <<< QED-GENERATED-MANIFEST <<<

function Resolve-QedHarness([string]$name) {
    $n = ("" + $name).ToLower().Trim()
    if ($QedAliases.ContainsKey($n)) { return $QedAliases[$n] }
    return $n
}

function Test-QedHarness([string]$name) {
    return ($name -eq "all") -or ($QedHarnesses -contains $name)
}

# Handle backwards-compatible alias
if ($Agent -ne "" -and $Harness -eq "all") {
    $Harness = $Agent
}

# Handle environment variable override for Lite mode
if ($env:QED_LITE -eq "1" -or $env:QED_LITE -eq "true") {
    $Lite = $true
}

$targetNormalized = $Target.ToLower().Trim()

# Positional first argument binds to -Target: accept 'lite' or a harness name there
if ($targetNormalized -eq "lite") {
    $Lite = $true
    $Target = "local"
} elseif ($targetNormalized -ne "local" -and $targetNormalized -ne "global" -and (Test-QedHarness (Resolve-QedHarness $targetNormalized))) {
    if ($Harness -eq "all") {
        $Harness = $targetNormalized
    }
    $Target = "local"
}

# Inspect any extra unbound args
foreach ($a in $args) {
    $aNorm = ("" + $a).ToLower().Trim()
    if ($aNorm -eq "lite" -or $aNorm -eq "-lite" -or $aNorm -eq "--lite") {
        $Lite = $true
    } elseif ($aNorm -eq "local" -or $aNorm -eq "global") {
        $Target = $aNorm
    } elseif (Test-QedHarness (Resolve-QedHarness $aNorm)) {
        $Harness = $aNorm
    }
}

$Target = $Target.ToLower().Trim()
if ($Harness.ToLower().Trim() -eq "lite") {
    $Lite = $true
    $Harness = "all"
}
$Harness = Resolve-QedHarness $Harness

if (-not (Test-QedHarness $Harness)) {
    Write-Error "Unknown harness: $Harness (known: all $($QedHarnesses -join ' '))"
    exit 1
}
if ($Target -ne "local" -and $Target -ne "global") {
    Write-Error "Unknown target: $Target (expected local or global)"
    exit 1
}

$ScriptDir = ""
if ($MyInvocation.MyCommand -and $MyInvocation.MyCommand.Path) {
    $ScriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
}
$IsLocal = ($ScriptDir -ne "" -and (Test-Path (Join-Path $ScriptDir "adapters")))
$LocalCli = if ($ScriptDir) { Join-Path $ScriptDir "bin\qed-engine.js" } else { "" }

# Prefer the package CLI when running from a complete local checkout. Remote installs
# (irm | iex) use the generated manifest above because no local CLI exists.
if ($IsLocal -and (Get-Command node -ErrorAction SilentlyContinue) -and (Test-Path $LocalCli)) {
    $cliArgs = @($LocalCli, "init", "--harness", $Harness)
    if ($Lite) { $cliArgs += "--lite" }
    if ($Target -eq "global") { $cliArgs += "--global" }
    & node @cliArgs
    exit $LASTEXITCODE
}

$RawBaseUrl = if ($env:QED_RAW_BASE_URL) { $env:QED_RAW_BASE_URL } else { "https://raw.githubusercontent.com/keelbismark/qed/main" }
$Edition = if ($Lite) { "lite" } else { "full" }

Write-Host "==========================================================" -ForegroundColor Cyan
Write-Host " Q.E.D. (Quod Erat Demonstrandum) Installer v$QedVersion" -ForegroundColor Cyan
Write-Host " Evidence Before Assertions" -ForegroundColor DarkGray
Write-Host "==========================================================" -ForegroundColor Cyan
Write-Host "Target mode: $Target" -ForegroundColor White
Write-Host "Selected harness: $Harness" -ForegroundColor White
if ($Lite) {
    Write-Host "Edition: Lite (Token-Optimized, <500 tokens)`n" -ForegroundColor Magenta
} else {
    Write-Host "Edition: Standard (Full Specification)`n" -ForegroundColor Gray
}

$script:installedCount = 0
$script:failedCount = 0

function Install-File($relSrc, $dest) {
    try {
        $parent = Split-Path -Parent $dest
        if ($parent -and !(Test-Path $parent)) {
            New-Item -ItemType Directory -Path $parent -Force | Out-Null
        }

        if ($IsLocal) {
            $localSrc = Join-Path $ScriptDir $relSrc
            if (Test-Path $localSrc) {
                Copy-Item -Path $localSrc -Destination $dest -Force
                Write-Host "  [+] Installed $dest" -ForegroundColor Green
                $script:installedCount++
            } else {
                Write-Warning "Source file not found: $localSrc"
                $script:failedCount++
            }
        } else {
            $url = "$RawBaseUrl/" + ($relSrc -replace '\\', '/')
            Invoke-RestMethod -Uri $url -OutFile $dest -TimeoutSec 15
            Write-Host "  [+] Downloaded $dest" -ForegroundColor Green
            $script:installedCount++
        }
    } catch {
        Write-Error "Failed to install $dest : $_"
        $script:failedCount++
    }
}

$userHome = if ($env:USERPROFILE) { $env:USERPROFILE } elseif ($env:HOME) { $env:HOME } else { $HOME }
$baseDir = if ($Target -eq "global") { $userHome } else { (Get-Location).Path }

if ($Target -eq "global") {
    Write-Host "Installing Q.E.D. globally to user profile ($baseDir)..." -ForegroundColor Yellow
} else {
    Write-Host "Installing Q.E.D. locally to current project directory..." -ForegroundColor Yellow
}

foreach ($row in ($QedManifest -split "`r?`n")) {
    if ($row.Trim() -eq "") { continue }
    $parts = $row.Split("|")
    $rowHarness = $parts[0]; $rowScope = $parts[1]; $rowEdition = $parts[2]; $rowSrc = $parts[3]; $rowDest = $parts[4]
    if ($rowScope -ne $Target -or $rowEdition -ne $Edition) { continue }
    if ($Harness -ne "all" -and $Harness -ne $rowHarness) { continue }
    $destPath = Join-Path $baseDir $rowDest
    # Never clobber an existing project package.json / index.js with adapter scaffolding.
    if ($Target -eq "local" -and ($rowDest -eq "package.json" -or $rowDest -eq "index.js") -and (Test-Path $destPath)) {
        Write-Host "  [=] Kept existing $rowDest" -ForegroundColor DarkGray
        continue
    }
    Install-File $rowSrc $destPath
}

Write-Host "`n==========================================================" -ForegroundColor Cyan
if ($script:failedCount -eq 0 -and $script:installedCount -gt 0) {
    Write-Host " Q.E.D. installation complete! ($script:installedCount files verified)" -ForegroundColor Green
    Write-Host " Evidence Before Assertions." -ForegroundColor DarkGray
    Write-Host "==========================================================" -ForegroundColor Cyan
    exit 0
} else {
    Write-Host " Q.E.D. installation completed with errors!" -ForegroundColor Red
    Write-Host " Installed: $script:installedCount, Failed: $script:failedCount" -ForegroundColor Red
    Write-Host "==========================================================" -ForegroundColor Cyan
    exit 1
}
