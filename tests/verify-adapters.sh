#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"

echo "Running Q.E.D. Comprehensive Bash Verification Suite..."

TEST_DIR="$(mktemp -d /tmp/qed-bash-test.XXXXXX)"
trap 'rm -rf "$TEST_DIR"' EXIT

run_local_test() {
    local harness="$1"
    shift
    local expected=("$@")
    local target_dir="$TEST_DIR/local-$harness"
    mkdir -p "$target_dir"

    (
        cd "$target_dir"
        bash "$REPO_ROOT/install.sh" local "$harness" > /dev/null

        for file in "${expected[@]}"; do
            if [ ! -e "$file" ]; then
                echo "  [FAIL] local-$harness (Missing: $file)"
                exit 1
            fi
        done
        echo "  [PASS] local-$harness (${#expected[@]} files verified)"
    )
}

run_positional_test() {
    local harness="$1"
    shift
    local expected=("$@")
    local target_dir="$TEST_DIR/pos-$harness"
    mkdir -p "$target_dir"

    (
        cd "$target_dir"
        bash "$REPO_ROOT/install.sh" "$harness" > /dev/null

        for file in "${expected[@]}"; do
            if [ ! -e "$file" ]; then
                echo "  [FAIL] positional-$harness (Missing: $file)"
                exit 1
            fi
        done
        echo "  [PASS] positional-$harness (${#expected[@]} files verified)"
    )
}

run_lite_test() {
    local harness="$1"
    shift
    local expected=("$@")
    local target_dir="$TEST_DIR/lite-$harness"
    mkdir -p "$target_dir"

    (
        cd "$target_dir"
        bash "$REPO_ROOT/install.sh" --lite "$harness" > /dev/null

        for file in "${expected[@]}"; do
            if [ ! -e "$file" ]; then
                echo "  [FAIL] lite-$harness (Missing: $file)"
                exit 1
            fi
        done
        echo "  [PASS] lite-$harness (${#expected[@]} files verified)"
    )
}

run_lite_positional_test() {
    local harness="$1"
    shift
    local expected=("$@")
    local target_dir="$TEST_DIR/pos-lite-$harness"
    mkdir -p "$target_dir"

    (
        cd "$target_dir"
        bash "$REPO_ROOT/install.sh" "$harness" --lite > /dev/null

        for file in "${expected[@]}"; do
            if [ ! -e "$file" ]; then
                echo "  [FAIL] pos-lite-$harness (Missing: $file)"
                exit 1
            fi
        done
        echo "  [PASS] pos-lite-$harness (${#expected[@]} files verified)"
    )
}

run_absence_test() {
    local test_name="$1"
    local cmd="$2"
    shift 2
    local unexpected=("$@")
    local target_dir="$TEST_DIR/absence-$test_name"
    mkdir -p "$target_dir"

    (
        cd "$target_dir"
        eval "$cmd" > /dev/null
        for file in "${unexpected[@]}"; do
            if [ -e "$file" ]; then
                echo "  [FAIL] $test_name (Unexpected file found: $file)"
                exit 1
            fi
        done
        echo "  [PASS] $test_name (Absence of ${#unexpected[@]} unneeded files verified)"
    )
}

run_global_test() {
    local fake_home="$TEST_DIR/fake-home"
    mkdir -p "$fake_home"

    (
        HOME="$fake_home"
        cd "$TEST_DIR"
        if ! bash "$REPO_ROOT/install.sh" global all > "$TEST_DIR/global-install.log"; then
            echo "  [FAIL] global-all (installer failed; output follows)" >&2
            cat "$TEST_DIR/global-install.log" >&2
            exit 1
        fi

        expected=(
            "$fake_home/.gemini/GEMINI.md"
            "$fake_home/.gemini/gemini-extension.json"
            "$fake_home/.cursorrules"
            "$fake_home/.cursor/rules/00-constitution.mdc"
            "$fake_home/.claude/CLAUDE.md"
            "$fake_home/.claude/skills/qed-verify/SKILL.md"
            "$fake_home/.claude/skills/qed-boost/SKILL.md"
            "$fake_home/.claude/commands/boost.md"
            "$fake_home/.clinerules"
            "$fake_home/.roomodes"
            "$fake_home/.windsurfrules"
            "$fake_home/.windsurf/workflows/qed-tdd-cycle.md"
            "$fake_home/.windsurf/workflows/qed-boost.md"
            "$fake_home/.aider.conf.yml"
            "$fake_home/.github/copilot-instructions.md"
            "$fake_home/.github/prompts/qed-boost.prompt.md"
            "$fake_home/.opencoderules"
            "$fake_home/.opencode/opencode.json"
            "$fake_home/.opencode/plugins/qed.js"
            "$fake_home/.deepseek/DEEPSEEK.md"
            "$fake_home/.deepseekrules"
            "$fake_home/.continue/prompts/qed-boost.prompt"
            "$fake_home/.codex/CODEX.md"
            "$fake_home/.agents/AGENTS.md"
            "$fake_home/.kimi/KIMI.md"
            "$fake_home/.pi/PI.md"
            "$fake_home/.pi/package.json"
            "$fake_home/.hermes/HERMES.md"
            "$fake_home/.muse/MUSE.md"
            "$fake_home/.devin/DEVIN.md"
            "$fake_home/.droid/DROID.md"
            "$fake_home/.grok/GROK.md"
            "$fake_home/.qwen/QWEN.md"
            "$fake_home/.qwenrules"
        )

        for file in "${expected[@]}"; do
            if [ ! -e "$file" ]; then
                echo "  [FAIL] global-all (Missing: $file)"
                exit 1
            fi
        done
        echo "  [PASS] global-all (${#expected[@]} files verified)"
    )
}

run_piped_remote_test() {
    local target_dir="$TEST_DIR/piped-test"
    local port_file="$TEST_DIR/piped-port.txt"
    mkdir -p "$target_dir"

    local server_pid
    if command -v node >/dev/null 2>&1; then
        (
            cd "$REPO_ROOT"
            node -e '
const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const portFile = process.argv[1];
const root = process.cwd();
const server = http.createServer((req, res) => {
  const reqPath = (req.url || "/").split("?")[0].replace(/^\/+/, "");
  const filePath = path.resolve(root, reqPath);
  if (!filePath.startsWith(root + path.sep) && filePath !== root) {
    res.writeHead(403);
    res.end();
    return;
  }
  if (fs.existsSync(filePath) && fs.statSync(filePath).isFile()) {
    res.writeHead(200);
    fs.createReadStream(filePath).pipe(res);
  } else {
    res.writeHead(404);
    res.end();
  }
});
server.listen(0, "127.0.0.1", () => {
  fs.writeFileSync(portFile, String(server.address().port), "utf8");
});
' "$port_file" > /dev/null 2>&1
        ) &
        server_pid=$!
    elif command -v python3 >/dev/null 2>&1; then
        (
            cd "$REPO_ROOT"
            python3 -c '
import http.server, socketserver, sys
port_file = sys.argv[1]
class QuietHandler(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *args): pass
with socketserver.TCPServer(("127.0.0.1", 0), QuietHandler) as httpd:
    with open(port_file, "w") as f:
        f.write(str(httpd.server_address[1]))
    httpd.serve_forever()
' "$port_file" > /dev/null 2>&1
        ) &
        server_pid=$!
    else
        echo "  [FAIL] piped-remote (Neither node nor python3 available for ephemeral server)"
        exit 1
    fi

    # Deterministic polling: wait until server writes bound port and responds (zero arbitrary sleep)
    local port=""
    local ready=0
    for _ in $(seq 1 60); do
        if [ -s "$port_file" ]; then
            port=$(cat "$port_file" 2>/dev/null || true)
            if [ -n "$port" ] && NO_PROXY="127.0.0.1,localhost" no_proxy="127.0.0.1,localhost" curl -s -f -o /dev/null "http://127.0.0.1:$port/install.sh" 2>/dev/null; then
                ready=1
                break
            fi
        fi
        node -e 'const start = Date.now(); while (Date.now() - start < 50) {}' 2>/dev/null || true
    done

    if [ "$ready" -ne 1 ]; then
        echo "  [FAIL] piped-remote (Local HTTP test server failed to bind ephemeral port)"
        kill "$server_pid" 2>/dev/null || true
        exit 1
    fi

    (
        cd "$target_dir"
        # Simulate piped execution: cat install.sh | bash -s -- --harness cursor
        cat "$REPO_ROOT/install.sh" | NO_PROXY="127.0.0.1,localhost" no_proxy="127.0.0.1,localhost" QED_RAW_BASE_URL="http://127.0.0.1:$port" bash -s -- --harness cursor > /dev/null

        expected=(
            ".cursorrules"
            ".cursor-plugin/plugin.json"
            ".cursor/rules/00-constitution.mdc"
            ".cursor/rules/05-verification-gate.mdc"
        )
        for file in "${expected[@]}"; do
            if [ ! -e "$file" ]; then
                echo "  [FAIL] piped-remote (Missing: $file)"
                kill "$server_pid" 2>/dev/null || true
                exit 1
            fi
        done
        echo "  [PASS] piped-remote (${#expected[@]} files verified via ephemeral port $port)"
    )
    kill "$server_pid" 2>/dev/null || true
}

echo "--- Section 1: Local Installation Tests ---"
run_local_test "antigravity" "GEMINI.md" ".antigravity-plugin/plugin.json"
run_local_test "gemini" "GEMINI.md" "gemini-extension.json"
run_local_test "cursor" ".cursorrules" ".cursor/rules/00-constitution.mdc" ".cursor-plugin/plugin.json"
run_local_test "claude" "CLAUDE.md" ".claude/skills/qed-verify/SKILL.md" ".claude/commands/boost.md" "skills/qed-verify/SKILL.md" ".claude-plugin/plugin.json"
run_local_test "cline" ".clinerules"
run_local_test "roo" ".clinerules" ".roomodes"
run_local_test "windsurf" ".windsurfrules" ".windsurf/workflows/qed-tdd-cycle.md" ".windsurf/workflows/qed-boost.md"
run_local_test "aider" ".aider.conf.yml" ".aider.conventions.md"
run_local_test "copilot" ".github/copilot-instructions.md" ".github/prompts/qed-spec.prompt.md" ".github/prompts/qed-boost.prompt.md"
run_local_test "opencode" "opencode.json" ".opencoderules" "OPENCODE.md" ".opencode/plugins/qed.js" "index.js"
run_local_test "deepseek" "DEEPSEEK.md" ".deepseekrules" ".dsh/config.json" ".continue/config.json" ".continue/prompts/qed-boost.prompt"
run_local_test "codex" "CODEX.md" "AGENTS.md" ".codex-plugin/plugin.json"
run_local_test "kimi" "KIMI.md" ".kimi-plugin/plugin.json"
run_local_test "pi" "PI.md" "package.json" ".pi/extensions/qed.ts"
run_local_test "hermes" "HERMES.md" ".hermes-plugin/plugin.yaml" ".hermes-plugin/__init__.py"
run_local_test "muse" "MUSE.md" ".muse-plugin/plugin.json" ".muse-plugin/marketplace.json"
run_local_test "devin" "DEVIN.md" ".devin-plugin/plugin.json" ".devin/config.json"
run_local_test "droid" "DROID.md" ".agents/plugins/marketplace.json" ".droid/config.json"
run_local_test "grok" "GROK.md" ".grok-plugin/plugin.json" ".grok/config.json"
run_local_test "qwen" "QWEN.md" ".qwenrules" ".qwen/config.json"

run_local_test "all" \
    "GEMINI.md" \
    "gemini-extension.json" \
    ".cursorrules" \
    "CLAUDE.md" \
    ".claude/commands/boost.md" \
    "skills/qed-verify/SKILL.md" \
    ".clinerules" \
    ".roomodes" \
    ".windsurfrules" \
    ".windsurf/workflows/qed-boost.md" \
    ".aider.conf.yml" \
    ".github/copilot-instructions.md" \
    ".github/prompts/qed-boost.prompt.md" \
    "opencode.json" \
    ".opencode/plugins/qed.js" \
    "index.js" \
    "DEEPSEEK.md" \
    ".continue/prompts/qed-boost.prompt" \
    "CODEX.md" \
    "AGENTS.md" \
    "KIMI.md" \
    "PI.md" \
    "HERMES.md" \
    "MUSE.md" \
    "DEVIN.md" \
    "DROID.md" \
    "GROK.md" \
    "QWEN.md"

echo "--- Section 2: Positional Argument Tests ---"
run_positional_test "cursor" ".cursorrules" ".cursor/rules/00-constitution.mdc"
run_positional_test "codex" "CODEX.md" ".codex-plugin/plugin.json"
run_positional_test "kimi" "KIMI.md" ".kimi-plugin/plugin.json"

echo "--- Section 3: Global Installation Tests ---"
run_global_test

echo "--- Section 4: Piped Remote Execution Tests ---"
run_piped_remote_test

echo "--- Section 5: Lite Mode Installation Tests ---"
run_lite_test "antigravity" "GEMINI.md"
run_lite_test "gemini" "GEMINI.md"
run_lite_test "cursor" ".cursor/rules/00-constitution.mdc"
run_lite_test "claude" "CLAUDE.md"
run_lite_test "cline" ".clinerules"
run_lite_test "roo" ".roomodes"
run_lite_test "windsurf" ".windsurfrules"
run_lite_test "copilot" ".github/copilot-instructions.md"
run_lite_test "deepseek" "DEEPSEEK.md"
run_lite_positional_test "cursor" ".cursor/rules/00-constitution.mdc"
run_lite_test "all" "GEMINI.md" "CLAUDE.md" ".cursor/rules/00-constitution.mdc" ".roomodes" "AGENTS.md"

echo "--- Section 6: Cleanliness & Absence Tests ---"
run_absence_test "clean-std-antigravity" "bash \"$REPO_ROOT/install.sh\" local antigravity" "GEMINI.lite.md" "QED.lite.md"
run_absence_test "clean-std-cursor" "bash \"$REPO_ROOT/install.sh\" local cursor" ".cursorrules.lite" "QED.lite.md"
run_absence_test "clean-std-claude" "bash \"$REPO_ROOT/install.sh\" local claude" "CLAUDE.lite.md" "QED.lite.md"
run_absence_test "clean-lite-antigravity" "bash \"$REPO_ROOT/install.sh\" --lite antigravity" "QED.lite.md" "GEMINI.lite.md"
run_absence_test "clean-lite-cursor" "bash \"$REPO_ROOT/install.sh\" --lite cursor" "QED.lite.md" ".cursorrules" ".cursorrules.lite" ".cursor/rules/01-blast-radius.mdc" ".cursor/rules/05-verification-gate.mdc"
run_absence_test "clean-lite-claude" "bash \"$REPO_ROOT/install.sh\" --lite claude" "QED.lite.md" "CLAUDE.lite.md" ".claude/skills/qed-verify/SKILL.md" ".claude/commands/boost.md"
run_absence_test "clean-lite-roo" "bash \"$REPO_ROOT/install.sh\" --lite roo" "QED.lite.md" ".clinerules" ".clinerules.lite" ".roomodes.lite"
run_absence_test "clean-lite-windsurf" "bash \"$REPO_ROOT/install.sh\" --lite windsurf" "QED.lite.md" ".windsurfrules.lite" ".windsurf/workflows/qed-boost.md" ".windsurf/workflows/qed-tdd-cycle.md"
run_absence_test "clean-lite-copilot" "bash \"$REPO_ROOT/install.sh\" --lite copilot" "QED.lite.md" ".github/copilot-instructions.lite.md" ".github/prompts/qed-boost.prompt.md"
run_absence_test "clean-lite-deepseek" "bash \"$REPO_ROOT/install.sh\" --lite deepseek" "QED.lite.md" "DEEPSEEK.lite.md" ".deepseekrules" ".deepseekrules.lite" ".continue/prompts/qed-boost.prompt"

echo "--- Section 7: qed update & Synchronization Tests ---"
UPDATE_TEST_DIR="$TEST_DIR/update-test"
mkdir -p "$UPDATE_TEST_DIR"

(
    cd "$UPDATE_TEST_DIR"
    echo "# Old Adapter without invariants" > "GEMINI.md"
    node "$REPO_ROOT/bin/qed-engine.js" update . >/dev/null 2>&1
    if [ "$(cat GEMINI.md)" != "# Old Adapter without invariants" ]; then
        echo "  [FAIL] qed-update overwrote modified adapter without --force"
        exit 1
    fi
    node "$REPO_ROOT/bin/qed-engine.js" update . --force >/dev/null 2>&1
    if grep -q "Leash Invariant" "GEMINI.md" && grep -q "TRIGGER DIRECTIVE" "GEMINI.md"; then
        echo -e "  \033[0;32m[PASS]\033[0m qed-update-synchronization (GEMINI.md refreshed with priming & trigger directives)"
    else
        echo -e "  \033[0;31m[FAIL]\033[0m qed-update-synchronization"
        exit 1
    fi
)

echo "--- Section 8: qed init & Project Onboarding Tests ---"
INIT_TEST_DIR="$TEST_DIR/init-test"
mkdir -p "$INIT_TEST_DIR/src/utils"
git init -q "$INIT_TEST_DIR"
cat << 'EOF' > "$INIT_TEST_DIR/package.json"
{"name":"init-demo","scripts":{"test":"node --test"}}
EOF
cat << 'EOF' > "$INIT_TEST_DIR/README.md"
# Init Demo Repo
Project details here.
EOF
cat << 'EOF' > "$INIT_TEST_DIR/src/utils/math.js"
export function clamp(v, min, max) { return Math.min(Math.max(v, min), max); }
EOF

(
    cd "$INIT_TEST_DIR"
    node "$REPO_ROOT/bin/qed-engine.js" init --badge --harness cursor . >/dev/null 2>&1
    if [ -f ".qed/BRIEF.md" ] && [ -f ".qedrc.json" ] && [ -f ".git/hooks/pre-commit" ] && grep -q "keelbismark/qed" "README.md"; then
        if grep -q "Anti-Duplication Atlas" ".qed/BRIEF.md" && grep -q "clamp" ".qed/BRIEF.md"; then
            echo -e "  \033[0;32m[PASS]\033[0m qed-init-onboarding (BRIEF.md, .qedrc.json, Anti-Duplication Atlas, and hooks verified)"
        else
            echo -e "  \033[0;31m[FAIL]\033[0m qed-init-onboarding (BRIEF.md missing Anti-Duplication Atlas or helpers)"
            exit 1
        fi
    else
        echo -e "  \033[0;31m[FAIL]\033[0m qed-init-onboarding (Expected onboarding artifacts not created)"
        exit 1
    fi
)

EXPLORE_TEST_DIR="$TEST_DIR/explore-test"
mkdir -p "$EXPLORE_TEST_DIR"
echo '{"name":"explore-demo"}' > "$EXPLORE_TEST_DIR/package.json"
(
    cd "$EXPLORE_TEST_DIR"
    node "$REPO_ROOT/bin/qed-engine.js" explore . >/dev/null 2>&1
    if [ ! -d ".qed" ] && [ ! -f ".qedrc.json" ]; then
        echo -e "  \033[0;32m[PASS]\033[0m qed-explore-readonly (Reconnaissance is strictly read-only, zero disk mutation)"
    else
        echo -e "  \033[0;31m[FAIL]\033[0m qed-explore-readonly (Explore mutated disk files)"
        exit 1
    fi
)

CLEAN_TEST_DIR="$TEST_DIR/clean-test"
mkdir -p "$CLEAN_TEST_DIR"
(
    cd "$CLEAN_TEST_DIR"
    node "$REPO_ROOT/bin/qed-engine.js" init . >/dev/null 2>&1
    if [ ! -f ".cursorrules" ] && [ ! -f "GEMINI.md" ] && [ ! -f "CLAUDE.md" ] && [ ! -d ".cursor-plugin" ] && [ -d ".qed" ] && [ -f ".qedrc.json" ]; then
        echo -e "  \033[0;32m[PASS]\033[0m qed-init-pristine-root (Zero blind adapter spam in fresh projects)"
    else
        echo -e "  \033[0;31m[FAIL]\033[0m qed-init-pristine-root (Found unwanted adapter spam in clean repo)"
        exit 1
    fi

    mkdir -p ".cursor-plugin"
    echo 'user rules' > ".cursorrules"
    cp "$REPO_ROOT/adapters/antigravity/GEMINI.md" GEMINI.md
    node "$REPO_ROOT/bin/qed-engine.js" clean . --dry-run >/dev/null 2>&1
    if [ ! -f GEMINI.md ]; then
        echo "  [FAIL] qed-clean dry-run removed adapter"
        exit 1
    fi
    node "$REPO_ROOT/bin/qed-engine.js" clean . >/dev/null 2>&1
    if [ "$(cat .cursorrules)" = 'user rules' ] && [ -d ".cursor-plugin" ] && [ ! -f GEMINI.md ] && [ -d ".qed" ]; then
        echo -e "  \033[0;32m[PASS]\033[0m qed-clean-prune (Removed verified adapter and preserved user files)"
    else
        echo -e "  \033[0;31m[FAIL]\033[0m qed-clean-prune (Incorrect removal or preservation)"
        exit 1
    fi
)

echo ""
echo "All Bash verification tests PASSED successfully!"
