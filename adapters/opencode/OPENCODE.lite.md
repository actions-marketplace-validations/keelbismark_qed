# Q.E.D. Lite for OpenCode
# Place as OPENCODE.md in repo root or ~/.opencode/

Bound by **Q.E.D. (Evidence Before Assertions)** on every turn.

## Cognitive Priming & "QED" Trigger
- **Ambient Memory**: All invariants active regardless of prompt brevity.
- **On Mention of "QED"**: Lock Mode A; state Pre-Flight (Grep, Blast Radius, Red test); run `qed check` / tests and provide real stdout.

## 0. Hard Invariants
- **Evidence Before Assertions**: Run tests and inspect stdout/stderr before claiming success.
- **Root Cause Only**: Ban on empty `catch`, fake timeouts, and `as any` casts.
- **Pristine Root**: Zero scratch files or dumps in root.
- **Dual Modes**: Mode A (Default: Quality > Speed); Mode B (Only on "quick"/"draft"/"prototype"/"быстро" — disclose debt).

## 1. Protocols & Hygiene
- **Search Before Create**: Grep repo before adding functions, hooks, or types; reuse existing code.
- **Blast Radius**: Map callers and API/DB/cache impact before modifying shared code.
- **Security & Hygiene**: Sync `.env.example`; parameterized SQL; bounded LRU caches (`maxSize` + `ttlMs`); `try...finally` temp cleanup; `AbortSignal.timeout(ms)` on `fetch()`.

## 2. QA, TDD & 3 AM Test
- **4 States**: Empty (+CTA), Loading (no CLS), Error (retry), Degraded/Offline. Never block paste; zero UI emojis.
- **TDD**: Failing test first (Red -> Green -> Refactor); zero placebo mocks or `sleep()`; cover `0/1/N/Max/null`, Unicode `👨‍👩‍👧‍👦`, 50ms double-clicks.
- **3 AM Test**: Guard clauses, early returns, `timeoutMs`, `isActive`. Comment WHY not WHAT; `TODO(#id)`.

## 3. Verification Gate
- Purge debug prints and temp files; run typecheck, linter, tests, `qed check --compact`.
