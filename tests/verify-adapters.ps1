# Q.E.D. Adapter & Installer Verification Test Suite
# Tests install.ps1 across each harness in local, global, and positional modes

$ErrorActionPreference = "Stop"
$ScriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$RepoRoot = Split-Path -Parent $ScriptDir

Write-Host "Running Q.E.D. Comprehensive Verification Suite (PowerShell)..." -ForegroundColor Cyan

$testRunDir = Join-Path ([System.IO.Path]::GetTempPath()) ("qed-test-" + [System.Guid]::NewGuid().ToString().Substring(0, 8))
New-Item -ItemType Directory -Path $testRunDir -Force | Out-Null

$results = @()

function Run-Harness-Test([string]$testName, [string]$targetMode, [string]$harness, [string[]]$expectedFiles, [string[]]$unexpectedFiles = @(), [switch]$Positional, [switch]$Lite) {
    $targetDir = Join-Path $testRunDir $testName
    New-Item -ItemType Directory -Path $targetDir -Force | Out-Null

    $origHome = $env:USERPROFILE
    if ($targetMode -eq "global") {
        $fakeHome = Join-Path $testRunDir ("home-" + $testName)
        New-Item -ItemType Directory -Path $fakeHome -Force | Out-Null
        $env:USERPROFILE = $fakeHome
        $env:HOME = $fakeHome
    }

    Push-Location $targetDir
    try {
        if ($Positional) {
            # Test positional syntax: install.ps1 <harness>
            if ($Lite) {
                & "$RepoRoot\install.ps1" $harness -Lite | Out-Null
            } else {
                & "$RepoRoot\install.ps1" $harness | Out-Null
            }
        } else {
            if ($Lite) {
                & "$RepoRoot\install.ps1" -Harness $harness -Target $targetMode -Lite | Out-Null
            } else {
                & "$RepoRoot\install.ps1" -Harness $harness -Target $targetMode | Out-Null
            }
        }

        $missing = @()
        $unexpected = @()
        $checkBase = if ($targetMode -eq "global") { $fakeHome } else { $targetDir }
        foreach ($file in $expectedFiles) {
            $fullPath = Join-Path $checkBase $file
            if (!(Test-Path $fullPath)) {
                $missing += $file
            }
        }
        foreach ($file in $unexpectedFiles) {
            $fullPath = Join-Path $checkBase $file
            if (Test-Path $fullPath) {
                $unexpected += $file
            }
        }

        if ($missing.Count -eq 0 -and $unexpected.Count -eq 0) {
            Write-Host "  [PASS] $testName ($($expectedFiles.Count) files verified)" -ForegroundColor Green
            return [PSCustomObject]@{ Test = $testName; Status = "PASS"; Missing = ""; Unexpected = "" }
        } else {
            $errs = @()
            if ($missing.Count -gt 0) { $errs += "Missing: $($missing -join ', ')" }
            if ($unexpected.Count -gt 0) { $errs += "Unexpected: $($unexpected -join ', ')" }
            Write-Host "  [FAIL] $testName ($($errs -join '; '))" -ForegroundColor Red
            return [PSCustomObject]@{ Test = $testName; Status = "FAIL"; Missing = ($missing -join ', '); Unexpected = ($unexpected -join ', ') }
        }
    } finally {
        Pop-Location
        if ($targetMode -eq "global") {
            $env:USERPROFILE = $origHome
            $env:HOME = $origHome
        }
    }
}

# --- SECTION 1: Local Installation ---
Write-Host "`n--- Section 1: Local Installation Tests ---" -ForegroundColor Yellow

$results += Run-Harness-Test "local-antigravity" "local" "antigravity" @(
    "GEMINI.md",
    ".antigravity-plugin\plugin.json"
) -unexpectedFiles @(
    "GEMINI.lite.md",
    "QED.lite.md"
)

$results += Run-Harness-Test "local-gemini" "local" "gemini" @(
    "GEMINI.md",
    "gemini-extension.json"
) -unexpectedFiles @(
    "GEMINI.lite.md",
    "QED.lite.md"
)

$results += Run-Harness-Test "local-cursor" "local" "cursor" @(
    ".cursorrules",
    ".cursor-plugin\plugin.json",
    ".cursor\rules\00-constitution.mdc",
    ".cursor\rules\01-blast-radius.mdc",
    ".cursor\rules\02-anti-duplication.mdc",
    ".cursor\rules\03-tdd-discipline.mdc",
    ".cursor\rules\04-three-am-readability.mdc",
    ".cursor\rules\05-verification-gate.mdc"
) -unexpectedFiles @(
    ".cursorrules.lite",
    "QED.lite.md"
)

$results += Run-Harness-Test "local-claude" "local" "claude" @(
    "CLAUDE.md",
    ".claude-plugin\plugin.json",
    ".claude-plugin\marketplace.json",
    ".claude\skills\qed-verify\SKILL.md",
    ".claude\skills\qed-review\SKILL.md",
    ".claude\skills\qed-blast-radius\SKILL.md",
    ".claude\skills\qed-boost\SKILL.md",
    "skills\qed-verify\SKILL.md",
    "skills\qed-review\SKILL.md",
    "skills\qed-blast-radius\SKILL.md",
    "skills\qed-boost\SKILL.md",
    ".claude\commands\qed-verify.md",
    ".claude\commands\qed-review.md",
    ".claude\commands\qed-blast-radius.md",
    ".claude\commands\qed-boost.md",
    ".claude\commands\boost.md"
)

$results += Run-Harness-Test "local-cline" "local" "cline" @(".clinerules")

$results += Run-Harness-Test "local-roo" "local" "roo" @(
    ".clinerules",
    ".roomodes"
)

$results += Run-Harness-Test "local-windsurf" "local" "windsurf" @(
    ".windsurfrules",
    ".windsurf\workflows\qed-spec-and-blast-radius.md",
    ".windsurf\workflows\qed-tdd-cycle.md",
    ".windsurf\workflows\qed-verification-gate.md",
    ".windsurf\workflows\qed-boost.md"
)

$results += Run-Harness-Test "local-aider" "local" "aider" @(
    ".aider.conf.yml",
    ".aider.conventions.md"
)

$results += Run-Harness-Test "local-copilot" "local" "copilot" @(
    ".github\copilot-instructions.md",
    ".github\prompts\qed-spec.prompt.md",
    ".github\prompts\qed-verify.prompt.md",
    ".github\prompts\qed-tdd.prompt.md",
    ".github\prompts\qed-boost.prompt.md"
)

$results += Run-Harness-Test "local-opencode" "local" "opencode" @(
    "opencode.json",
    ".opencoderules",
    "OPENCODE.md",
    ".opencode\plugins\qed.js",
    "index.js"
)

$results += Run-Harness-Test "local-deepseek" "local" "deepseek" @(
    "DEEPSEEK.md",
    ".deepseekrules",
    ".dsh\config.json",
    ".continue\config.json",
    ".continue\prompts\qed-spec.prompt",
    ".continue\prompts\qed-verify.prompt",
    ".continue\prompts\qed-boost.prompt"
)

$results += Run-Harness-Test "local-codex" "local" "codex" @(
    "CODEX.md",
    "AGENTS.md",
    ".codex-plugin\plugin.json"
)

$results += Run-Harness-Test "local-kimi" "local" "kimi" @(
    "KIMI.md",
    ".kimi-plugin\plugin.json"
)

$results += Run-Harness-Test "local-pi" "local" "pi" @(
    "PI.md",
    "package.json",
    ".pi\extensions\qed.ts"
)

$results += Run-Harness-Test "local-hermes" "local" "hermes" @(
    "HERMES.md",
    ".hermes-plugin\plugin.yaml",
    ".hermes-plugin\__init__.py"
)

$results += Run-Harness-Test "local-muse" "local" "muse" @(
    "MUSE.md",
    ".muse-plugin\plugin.json",
    ".muse-plugin\marketplace.json"
)

$results += Run-Harness-Test "local-devin" "local" "devin" @(
    "DEVIN.md",
    ".devin-plugin\plugin.json",
    ".devin\config.json"
)

$results += Run-Harness-Test "local-droid" "local" "droid" @(
    "DROID.md",
    ".agents\plugins\marketplace.json",
    ".droid\config.json"
)

$results += Run-Harness-Test "local-grok" "local" "grok" @(
    "GROK.md",
    ".grok-plugin\plugin.json",
    ".grok\config.json"
)

$results += Run-Harness-Test "local-qwen" "local" "qwen" @(
    "QWEN.md",
    ".qwenrules",
    ".qwen\config.json"
)

$results += Run-Harness-Test "local-all" "local" "all" @(
    "GEMINI.md",
    "gemini-extension.json",
    ".antigravity-plugin\plugin.json",
    ".cursorrules",
    ".cursor-plugin\plugin.json",
    ".cursor\rules\00-constitution.mdc",
    "CLAUDE.md",
    ".claude-plugin\plugin.json",
    ".claude\skills\qed-verify\SKILL.md",
    ".claude\skills\qed-boost\SKILL.md",
    ".claude\commands\boost.md",
    ".clinerules",
    ".roomodes",
    ".windsurfrules",
    ".windsurf\workflows\qed-boost.md",
    ".aider.conf.yml",
    ".github\copilot-instructions.md",
    ".github\prompts\qed-boost.prompt.md",
    "opencode.json",
    ".opencode\plugins\qed.js",
    "index.js",
    "DEEPSEEK.md",
    ".continue\prompts\qed-boost.prompt",
    "CODEX.md",
    "AGENTS.md",
    ".codex-plugin\plugin.json",
    "KIMI.md",
    ".kimi-plugin\plugin.json",
    "PI.md",
    "package.json",
    ".pi\extensions\qed.ts",
    "HERMES.md",
    ".hermes-plugin\plugin.yaml",
    "MUSE.md",
    ".muse-plugin\plugin.json",
    "DEVIN.md",
    ".devin-plugin\plugin.json",
    "DROID.md",
    ".agents\plugins\marketplace.json",
    "GROK.md",
    ".grok-plugin\plugin.json",
    "QWEN.md",
    ".qwenrules"
)

# --- SECTION 2: Positional Argument Handling ---
Write-Host "`n--- Section 2: Positional Argument Tests ---" -ForegroundColor Yellow

$results += Run-Harness-Test "positional-cursor" "local" "cursor" @(
    ".cursorrules",
    ".cursor\rules\00-constitution.mdc"
) -Positional

$results += Run-Harness-Test "positional-codex" "local" "codex" @(
    "CODEX.md",
    ".codex-plugin\plugin.json"
) -Positional

$results += Run-Harness-Test "positional-kimi" "local" "kimi" @(
    "KIMI.md",
    ".kimi-plugin\plugin.json"
) -Positional

# --- SECTION 3: Global Installation Tests ---
Write-Host "`n--- Section 3: Global Installation Tests ---" -ForegroundColor Yellow

$results += Run-Harness-Test "global-all" "global" "all" @(
    ".gemini\GEMINI.md",
    ".gemini\gemini-extension.json",
    ".cursorrules",
    ".cursor\rules\00-constitution.mdc",
    ".claude\CLAUDE.md",
    ".claude\skills\qed-verify\SKILL.md",
    ".claude\skills\qed-boost\SKILL.md",
    ".claude\commands\boost.md",
    ".clinerules",
    ".roomodes",
    ".windsurfrules",
    ".windsurf\workflows\qed-tdd-cycle.md",
    ".windsurf\workflows\qed-boost.md",
    ".aider.conf.yml",
    ".github\copilot-instructions.md",
    ".github\prompts\qed-boost.prompt.md",
    ".opencoderules",
    ".opencode\opencode.json",
    ".opencode\plugins\qed.js",
    ".deepseek\DEEPSEEK.md",
    ".deepseekrules",
    ".continue\prompts\qed-boost.prompt",
    ".codex\CODEX.md",
    ".agents\AGENTS.md",
    ".kimi\KIMI.md",
    ".pi\PI.md",
    ".pi\package.json",
    ".hermes\HERMES.md",
    ".muse\MUSE.md",
    ".devin\DEVIN.md",
    ".droid\DROID.md",
    ".grok\GROK.md",
    ".qwen\QWEN.md",
    ".qwenrules"
)
# --- SECTION 4: Lite Mode Installation Tests ---
Write-Host "`n--- Section 4: Lite Mode Installation Tests ---" -ForegroundColor Yellow

$results += Run-Harness-Test "lite-antigravity" "local" "antigravity" @(
    "GEMINI.md",
    ".antigravity-plugin\plugin.json"
) -unexpectedFiles @(
    "QED.lite.md",
    "GEMINI.lite.md"
) -Lite

$results += Run-Harness-Test "lite-gemini" "local" "gemini" @(
    "GEMINI.md",
    "gemini-extension.json"
) -unexpectedFiles @(
    "QED.lite.md",
    "GEMINI.lite.md"
) -Lite

$results += Run-Harness-Test "lite-cursor" "local" "cursor" @(
    ".cursor\rules\00-constitution.mdc",
    ".cursor-plugin\plugin.json"
) -unexpectedFiles @(
    "QED.lite.md",
    ".cursorrules",
    ".cursorrules.lite",
    ".cursor\rules\01-blast-radius.mdc",
    ".cursor\rules\02-anti-duplication.mdc",
    ".cursor\rules\03-tdd-discipline.mdc",
    ".cursor\rules\04-three-am-readability.mdc",
    ".cursor\rules\05-verification-gate.mdc"
) -Lite

$results += Run-Harness-Test "lite-claude" "local" "claude" @(
    "CLAUDE.md",
    ".claude-plugin\plugin.json"
) -unexpectedFiles @(
    "QED.lite.md",
    "CLAUDE.lite.md",
    ".claude\skills\qed-verify\SKILL.md",
    "skills\qed-verify\SKILL.md",
    ".claude\commands\boost.md"
) -Lite

$results += Run-Harness-Test "lite-windsurf" "local" "windsurf" @(
    ".windsurfrules"
) -unexpectedFiles @(
    "QED.lite.md",
    ".windsurfrules.lite",
    ".windsurf\workflows\qed-tdd-cycle.md",
    ".windsurf\workflows\qed-boost.md"
) -Lite

$results += Run-Harness-Test "lite-copilot" "local" "copilot" @(
    ".github\copilot-instructions.md"
) -unexpectedFiles @(
    "QED.lite.md",
    ".github\copilot-instructions.lite.md",
    ".github\prompts\qed-spec.prompt.md",
    ".github\prompts\qed-boost.prompt.md"
) -Lite

$results += Run-Harness-Test "lite-cline" "local" "cline" @(
    ".clinerules"
) -unexpectedFiles @(
    "QED.lite.md",
    ".clinerules.lite"
) -Lite

$results += Run-Harness-Test "lite-roo" "local" "roo" @(
    ".roomodes"
) -unexpectedFiles @(
    "QED.lite.md",
    ".clinerules",
    ".clinerules.lite",
    ".roomodes.lite"
) -Lite

$results += Run-Harness-Test "lite-deepseek" "local" "deepseek" @(
    "DEEPSEEK.md"
) -unexpectedFiles @(
    "QED.lite.md",
    "DEEPSEEK.lite.md",
    ".deepseekrules",
    ".deepseekrules.lite",
    ".continue\prompts\qed-boost.prompt"
) -Lite

$results += Run-Harness-Test "lite-positional-cursor" "local" "cursor" @(
    ".cursor\rules\00-constitution.mdc",
    ".cursor-plugin\plugin.json"
) -unexpectedFiles @(
    "QED.lite.md",
    ".cursorrules",
    ".cursorrules.lite"
) -Positional -Lite

$results += Run-Harness-Test "lite-all" "local" "all" @(
    "GEMINI.md",
    "CLAUDE.md",
    ".cursor\rules\00-constitution.mdc",
    ".clinerules",
    ".roomodes",
    "DEEPSEEK.md",
    "AGENTS.md"
) -unexpectedFiles @(
    "QED.lite.md",
    "GEMINI.lite.md",
    "CLAUDE.lite.md",
    ".cursorrules",
    ".cursorrules.lite",
    ".clinerules.lite",
    ".roomodes.lite",
    "DEEPSEEK.lite.md",
    "CODEX.md",
    "CODEX.lite.md",
    "AGENTS.lite.md"
) -Lite

# --- SECTION 5: qed update & Synchronization Tests ---
Write-Host "`n--- Section 5: qed update & Synchronization Tests ---" -ForegroundColor Yellow
$updateTestDir = Join-Path $testRunDir "update-test"
New-Item -ItemType Directory -Path $updateTestDir -Force | Out-Null
Set-Content -Path (Join-Path $updateTestDir "GEMINI.md") -Value "# Old Adapter without invariants"
$enginePath = Join-Path $repoRoot "bin\qed-engine.js"

& node $enginePath update $updateTestDir | Out-Null
$preservedContent = Get-Content -Path (Join-Path $updateTestDir "GEMINI.md") -Raw
& node $enginePath update $updateTestDir --force | Out-Null
$updatedContent = Get-Content -Path (Join-Path $updateTestDir "GEMINI.md") -Raw
if ($preservedContent.Trim() -eq "# Old Adapter without invariants" -and $updatedContent -match "Leash Invariant" -and $updatedContent -match "TRIGGER DIRECTIVE") {
    Write-Host "  [PASS] qed-update-synchronization (GEMINI.md refreshed with priming & trigger directives)" -ForegroundColor Green
    $results += [PSCustomObject]@{ Test = "qed-update"; Status = "PASS" }
} else {
    Write-Host "  [FAIL] qed-update-synchronization (GEMINI.md did not receive latest invariants)" -ForegroundColor Red
    $results += [PSCustomObject]@{ Test = "qed-update"; Status = "FAIL" }
}

# --- SECTION 6: qed init & Project Onboarding Tests ---
Write-Host "`n--- Section 6: qed init & Project Onboarding Tests ---" -ForegroundColor Yellow
$initTestDir = Join-Path $testRunDir "init-test"
New-Item -ItemType Directory -Path $initTestDir -Force | Out-Null
Set-Content -Path (Join-Path $initTestDir "package.json") -Value '{"name":"init-demo","scripts":{"test":"node --test"}}'
Set-Content -Path (Join-Path $initTestDir "README.md") -Value "# Init Demo Repo`nProject details here.`n"
New-Item -ItemType Directory -Path (Join-Path $initTestDir "src\utils") -Force | Out-Null
Set-Content -Path (Join-Path $initTestDir "src\utils\math.js") -Value "export function clamp(v, min, max) { return Math.min(Math.max(v, min), max); }"
& git init -q $initTestDir
if ($LASTEXITCODE -ne 0) { throw "Failed to initialize onboarding test repository" }

& node $enginePath init --badge --harness cursor $initTestDir | Out-Null

$briefPath = Join-Path $initTestDir ".qed\BRIEF.md"
$qedrcPath = Join-Path $initTestDir ".qedrc.json"
$hookPath = Join-Path $initTestDir ".git\hooks\pre-commit"
$readmeContent = Get-Content -Path (Join-Path $initTestDir "README.md") -Raw

if ((Test-Path $briefPath) -and (Test-Path $qedrcPath) -and (Test-Path $hookPath) -and ($readmeContent -match "keelbismark/qed")) {
    $briefContent = Get-Content -Path $briefPath -Raw
    if ($briefContent -match "Anti-Duplication Atlas" -and $briefContent -match "clamp") {
        Write-Host "  [PASS] qed-init-onboarding (BRIEF.md, .qedrc.json, Anti-Duplication Atlas, and hooks verified)" -ForegroundColor Green
        $results += [PSCustomObject]@{ Test = "qed-init"; Status = "PASS" }
    } else {
        Write-Host "  [FAIL] qed-init-onboarding (BRIEF.md missing Anti-Duplication Atlas or helpers)" -ForegroundColor Red
        $results += [PSCustomObject]@{ Test = "qed-init"; Status = "FAIL" }
    }
} else {
    Write-Host "  [FAIL] qed-init-onboarding (Expected onboarding artifacts not created)" -ForegroundColor Red
    $results += [PSCustomObject]@{ Test = "qed-init"; Status = "FAIL" }
}


# Verify explore is strictly read-only
$exploreTestDir = Join-Path $testRunDir "explore-test"
New-Item -ItemType Directory -Path $exploreTestDir -Force | Out-Null
Set-Content -Path (Join-Path $exploreTestDir "package.json") -Value '{"name":"explore-demo"}'
& node $enginePath explore $exploreTestDir | Out-Null

if (-not (Test-Path (Join-Path $exploreTestDir ".qed")) -and -not (Test-Path (Join-Path $exploreTestDir ".qedrc.json"))) {
    Write-Host "  [PASS] qed-explore-readonly (Reconnaissance is strictly read-only, zero disk mutation)" -ForegroundColor Green
    $results += [PSCustomObject]@{ Test = "qed-explore-readonly"; Status = "PASS" }
} else {
    Write-Host "  [FAIL] qed-explore-readonly (Explore mutated disk files)" -ForegroundColor Red
    $results += [PSCustomObject]@{ Test = "qed-explore-readonly"; Status = "FAIL" }
}

# Verify clean and zero adapter spam in clean projects
$cleanTestDir = Join-Path $testRunDir "clean-test"
New-Item -ItemType Directory -Path $cleanTestDir -Force | Out-Null
& node $enginePath init $cleanTestDir | Out-Null

$strayFiles = @(".cursorrules", "GEMINI.md", "CLAUDE.md", "CODEX.md", ".antigravity-plugin", ".cursor-plugin")
$hasSpam = $false
foreach ($sf in $strayFiles) {
    if (Test-Path (Join-Path $cleanTestDir $sf)) { $hasSpam = $true; break }
}

if (-not $hasSpam -and (Test-Path (Join-Path $cleanTestDir ".qed")) -and (Test-Path (Join-Path $cleanTestDir ".qedrc.json"))) {
    Write-Host "  [PASS] qed-init-pristine-root (Zero blind adapter spam in fresh projects)" -ForegroundColor Green
    $results += [PSCustomObject]@{ Test = "qed-init-pristine-root"; Status = "PASS" }
} else {
    Write-Host "  [FAIL] qed-init-pristine-root (Found unwanted adapter spam in clean repo)" -ForegroundColor Red
    $results += [PSCustomObject]@{ Test = "qed-init-pristine-root"; Status = "FAIL" }
}

# Test qed clean functionality
New-Item -ItemType Directory -Path (Join-Path $cleanTestDir ".cursor-plugin") -Force | Out-Null
Set-Content -Path (Join-Path $cleanTestDir ".cursorrules") -Value "user rules"
Copy-Item (Join-Path $repoRoot "adapters/antigravity/GEMINI.md") (Join-Path $cleanTestDir "GEMINI.md")
& node $enginePath clean $cleanTestDir --dry-run | Out-Null
$dryRunPreserved = Test-Path (Join-Path $cleanTestDir "GEMINI.md")
& node $enginePath clean $cleanTestDir | Out-Null

if ($dryRunPreserved -and (Get-Content (Join-Path $cleanTestDir ".cursorrules") -Raw).Trim() -eq "user rules" -and (Test-Path (Join-Path $cleanTestDir ".cursor-plugin")) -and -not (Test-Path (Join-Path $cleanTestDir "GEMINI.md")) -and (Test-Path (Join-Path $cleanTestDir ".qed"))) {
    Write-Host "  [PASS] qed-clean-prune (Removed verified adapter and preserved user files)" -ForegroundColor Green
    $results += [PSCustomObject]@{ Test = "qed-clean-prune"; Status = "PASS" }
} else {
    Write-Host "  [FAIL] qed-clean-prune (Failed to prune adapter clutter)" -ForegroundColor Red
    $results += [PSCustomObject]@{ Test = "qed-clean-prune"; Status = "FAIL" }
}

# Cleanup
Remove-Item -Path $testRunDir -Recurse -Force -ErrorAction SilentlyContinue

$failed = $results | Where-Object { $_.Status -eq "FAIL" }
if ($failed.Count -gt 0) {
    Write-Error "Verification failed: $($failed.Count) tests failed."
    exit 1
} else {
    Write-Host "`nAll $($results.Count) verification tests PASSED successfully!" -ForegroundColor Green
}
