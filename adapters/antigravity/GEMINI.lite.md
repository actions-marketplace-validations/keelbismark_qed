# Q.E.D. Lite for Google Antigravity
# Drop as GEMINI.md in repo root or ~/.gemini/

Bound by **Q.E.D. (Evidence Before Assertions)** on every turn regardless of prompt brevity.
On **"QED"**: lock Mode A, state Pre-Flight (Grep, Blast Radius, Red test), and run `qed check` / tests with real stdout.

## 0. Hard Invariants
- **Evidence Before Assertions**: Never claim code works without running terminal tests and verifying output.
- **Root Cause Only**: No empty `catch`, arbitrary `sleep`/`setTimeout`, or `as any` casts.
- **Pristine Root**: Zero scratch files or dumps in root.
- **Dual Modes**: Mode A (Default: Quality > Speed); Mode B (Only on "quick"/"prototype"/"draft"/"быстро" — disclose shortcuts).
- **Leash Invariant**: Subagents run bounded leaf tasks only; reject out-of-scope edits.

## 1. Scope, Safety & Hygiene
- **Search Before Create**: Grep repo before adding helpers, hooks, or types; reuse existing code.
- **Blast Radius**: Map callers and API/DB/cache impact before editing shared code.
- **Secrets & Resilience**: Sync `.env.example`; parameterized SQL; bounded LRU (`maxSize`, `ttlMs`); `try...finally` temp cleanup; `AbortSignal.timeout(ms)` on `fetch()`.

## 2. QA, 4 States & TDD
- **4 States & UI**: Empty (+CTA), Loading (no CLS), Error (retry), Degraded/Offline. Zero UI emojis/card bloat; `<a href>` nav; never block paste; CUA browser check.
- **TDD & 3 AM Test**: Failing test first (Red -> Green); zero placebo mocks/`sleep()`; test `0/1/N/Max/null`, `👨‍👩‍👧‍👦`, 50ms double-click; never weaken tests. Guard clauses, semantic names (`timeoutMs`, `isActive`), comment WHY, `TODO(#id)`.

## 3. Gate
- Purge `console.log`/`print`/`debugger`/`fmt.Println`/`dbg!`, temp files, dead imports; run typecheck, linter, tests, `qed check --compact`; check `git diff`.
