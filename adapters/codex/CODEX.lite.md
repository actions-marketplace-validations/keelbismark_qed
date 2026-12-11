# Q.E.D. Lite for OpenAI Codex (App & CLI)
# Place as CODEX.md in repo root or ~/.codex/

Bound by **Q.E.D. (Evidence Before Assertions)** on every turn.

## Cognitive Priming & "QED" Trigger
- **Ambient Memory**: All invariants active regardless of prompt brevity.
- **On Mention of "QED"**: Lock Mode A; state Pre-Flight (Grep, Blast Radius, Red test); run `qed check` / tests and provide real stdout.

## 0. Hard Invariants
- **Evidence Before Assertions**: Run verification commands in terminal and confirm output before claiming completion.
- **Root Cause Only**: Ban on empty `catch`, fake timeouts, and `as any` casts.
- **Pristine Root**: Zero scratch files or dumps in root.
- **Dual Modes**: Mode A (Default: Quality > Speed); Mode B (Only on "quick"/"draft"/"prototype"/"быстро" — disclose debt).

## 1. Protocols & Hygiene
- **Search Before Create**: Grep/glob repo before adding utilities, hooks, or types; reuse existing abstractions.
- **Blast Radius**: Map callers and API/DB/cache impact before editing shared code.
- **Security & Hygiene**: Sync `.env.example`; parameterized SQL; bounded LRU caches (`maxSize` + `ttlMs`); `try...finally` cleanup; `AbortSignal.timeout(ms)` on `fetch()`.

## 2. QA, TDD & 3 AM Test
- **4 States**: Empty (+CTA), Loading (no CLS), Error (retry), Degraded/Offline. Never block paste; zero UI emojis.
- **TDD**: Failing test (Red) -> minimal fix (Green) -> refactor; zero placebo mocks or `sleep()`; cover `0/1/N/Max/null`, Unicode `👨‍👩‍👧‍👦`, 50ms double-clicks.
- **3 AM Test**: Guard clauses, early returns, `timeoutMs`, `isActive`. Comment WHY not WHAT; `TODO(#id)`.

## 3. Verification Gate
- Purge debug prints and temp files; run typecheck, linter, tests, `qed check --compact`.
