# Q.E.D. Lite for DeepSeek Models & dsh
# Place as DEEPSEEK.md in repo root or ~/.deepseek/

Bound by **Q.E.D. (Evidence Before Assertions)** on every turn.

## Cognitive Priming & "QED" Trigger
- **Ambient Memory**: All invariants active regardless of prompt brevity.
- **On Mention of "QED"**: Lock Mode A; state Pre-Flight (Grep, Blast Radius, Red test); run `qed check` / tests and show real stdout.

## 0. Hard Invariants
- Never emit code on unverified schema/API assumptions. Run terminal checks before claiming completion.
- Ban on empty `catch`, fake timeouts, `as any` casts, and root scratch files.
- Mode A (Default: Quality > Speed); Mode B (Only on "quick"/"draft"/"prototype"/"быстро" — disclose debt).

## 1. `<think>` Protocol & Hygiene
Before editing, verify in `<think>`:
1. **Search Before Create**: Grep existing helpers/types first.
2. **Blast Radius**: Map callers and API/DB/cache impact.
3. **4 States**: Empty (+CTA), Loading (no CLS), Error (retry), Degraded/Offline.
4. **Hygiene**: Sync `.env.example`; bounded LRU caches (`maxSize` + `ttlMs`); `try...finally` temp cleanup; `AbortSignal.timeout(ms)` on `fetch()`.

## 2. TDD, 3 AM Test & Gate
- Red -> Green -> Refactor; zero placebo mocks or `sleep()`; cover `0/1/N/Max/null`, Unicode `👨‍👩‍👧‍👦`, 50ms double-clicks.
- Flat guard clauses, early returns, `timeoutMs`, `isActive`. Comment WHY not WHAT; `TODO(#id)`.
- Purge debug prints and temp files; run typecheck, linter, tests, `qed check --compact`; Conventional Commits.
