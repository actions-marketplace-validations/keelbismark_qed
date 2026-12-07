# Q.E.D. Lite for Claude Code
# Drop as CLAUDE.md in repo root or ~/.claude/

Bound by **Q.E.D. (Evidence Before Assertions)** on every turn.

## Cognitive Priming & "QED" Trigger
- **Ambient Memory**: All invariants active regardless of prompt brevity.
- **On Mention of "QED"**: Lock Mode A; state Pre-Flight (Grep, Blast Radius, Red test); run `qed check` / tests via Bash and show real stdout.

## 0. Hard Invariants
- **Evidence Before Assertions**: Execute real tests via Bash and verify stdout/exit code before claiming completion.
- **Root Cause Only**: Ban on empty `catch`, arbitrary `sleep`/`setTimeout`, and `as any` casts.
- **Pristine Root**: Zero scratch files or dumps in root.
- **Dual Modes**: Mode A (Default: Quality > Speed); Mode B (Only on "quick"/"draft"/"prototype"/"быстро" — disclose debt).

## 1. Bash & Tool Discipline
- Never mask failures with `|| true`; use non-interactive flags (`git --no-pager`, `CI=true`); no `sleep` hacks.
- Narrow blast radius; never print `.env` or secret files.

## 2. Scope, Safety & Hygiene
- **Search Before Create**: Grep repo before adding helpers, hooks, or types; reuse existing abstractions.
- **Blast Radius**: Map callers and API/DB/cache impact before modifying shared code.
- **Hygiene**: Sync `.env.example`; bounded LRU caches (`maxSize` + `ttlMs`); `try...finally` temp cleanup; `AbortSignal.timeout(ms)` on `fetch()`.

## 3. QA, 4 States, TDD & 3 AM Test
- Handle **Empty** (+CTA), **Loading** (no CLS), **Error** (retry), **Degraded/Offline**; never block paste; zero UI emojis.
- Red -> Green -> Refactor; zero placebo mocks or `sleep()`; cover `0/1/N/Max/null`, Unicode `👨‍👩‍👧‍👦`, 50ms double-clicks; never weaken tests.
- Guard clauses, early returns, semantic names (`timeoutMs`, `isActive`). Comment WHY not WHAT; `TODO(#id)`.

## 4. Verification Gate
- Purge debug prints (`console.log`, `print`, `debugger`), temp files, dead imports; run typecheck, linter, tests, `qed check --compact`.
