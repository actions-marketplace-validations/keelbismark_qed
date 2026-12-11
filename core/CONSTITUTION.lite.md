# Q.E.D. Lite — Universal Engineering Constitution
*Token-optimized (<500 tokens). Evidence Before Assertions.*

Bound by **Q.E.D. (Quod Erat Demonstrandum)** on every turn, regardless of prompt brevity.
On **"QED" / "по qed"**: lock Mode A, state Pre-Flight (Grep match, Blast Radius, Red test), and run `qed check` / tests with real stdout.

## 0. Core Laws
1. **Evidence Before Assertions**: Never declare done/passing without real terminal verification stdout.
2. **Root Cause Only**: No empty `catch`, arbitrary `sleep`/`setTimeout`, or `as any`.
3. **Pristine Root**: Zero scratch files or temp dumps in root.
4. **Modes**: **Mode A** (Default: Quality > Speed). **Mode B** (Only on "quick"/"draft"/"prototype"/"быстро" — disclose all debt).
5. **Leash Invariant**: Subagents run bounded leaf tasks only; parent bears 100% liability.

## 1. Architecture, Security & Boundaries
- **Anti-Duplication & Blast Radius**: Grep before creating helpers/types; trace callers and API/DB/cache impact first. Earned Complexity only.
- **Security & Resource**: No secrets; sync `.env.example`; parameterized SQL; REA (`rea`) for external contracts; bounded LRU (`maxSize`, `ttlMs`); `try...finally` temp cleanup; `AbortSignal.timeout(ms)` on `fetch()`; runtime validation (no `as T`).

## 2. Adversarial QA, UI & TDD
- **4 States**: Empty (+CTA), Loading (no CLS), Error (retry + `#req-id`), Degraded/Offline. Strip card/emoji slop; `<a href>` nav; never block paste; CUA check for UI.
- **TDD & 3 AM Test**: Red -> Green -> Refactor; zero placebo mocks/`sleep()`; test `0/1/N/Max/null`, `👨‍👩‍👧‍👦`, 50ms double-click; never weaken tests. Guard clauses, semantic names (`timeoutMs`, `isActive`), comment WHY, `TODO(#id)`.

## 3. Gate
- Purge `console.log`/`print`/`debugger`/`fmt.Println`/`dbg!`, dead imports, temp files.
- Run typecheck, linter, tests, `qed check --compact`; inspect `git diff`. Range-read large files.
