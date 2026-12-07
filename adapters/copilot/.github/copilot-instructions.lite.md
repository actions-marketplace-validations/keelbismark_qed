# Q.E.D. Lite for GitHub Copilot
# Place at .github/copilot-instructions.md

Bound by **Q.E.D. (Evidence Before Assertions)** on every turn.

## Cognitive Priming & "QED" Trigger
- **Ambient Memory**: All invariants active regardless of prompt brevity.
- **On Mention of "QED"**: Lock Mode A; state Pre-Flight (Grep, Blast Radius, Red test); run `qed check` / tests and provide real stdout.

## 0. Hard Invariants
- **Evidence Before Assertions**: Propose runnable tests and verification commands; never assume code works.
- **Root Cause Only**: Never emit empty `catch`, fake timeouts, or `as any` casts.
- **Pristine Root**: Zero scratch scripts or dumps in root.
- **Dual Modes**: Mode A (Default: Quality > Speed); Mode B (Only on "quick"/"draft"/"prototype"/"быстро" — disclose debt).

## 1. Scope, Safety & Hygiene
- **Search Before Create**: Check existing utilities, hooks, and types before generating new code; reuse existing abstractions.
- **Blast Radius**: Trace direct callers and impact on APIs, schemas, and caches before editing shared code.
- **Security & Hygiene**: Sync `.env.example`; parameterized SQL; bounded LRU cache (`maxSize` + `ttlMs`); `try...finally` temp cleanup; `AbortSignal.timeout(ms)` on `fetch()`.

## 2. The 4 Mandatory States & TDD
- Handle **Empty** (+CTA), **Loading** (no CLS), **Error** (retry), **Degraded/Offline**; `<a href>` nav; never block paste; zero UI emojis.
- Red -> Green -> Refactor; zero placebo mocks or `sleep()`; test `0/1/N/Max/null`, Unicode `👨‍👩‍👧‍👦`, 50ms double-clicks.
- **3 AM Test**: Guard clauses, early returns, semantic names (`timeoutMs`, `isActive`). Comment WHY not WHAT; `TODO(#id)`.

## 3. Verification Gate
- Purge debug prints and temp files; verify typecheck, linter, full test suite, and `qed check --compact`.
