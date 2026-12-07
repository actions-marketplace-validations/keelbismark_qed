# Q.E.D. Lite — Machine Instruction Set
*Token-optimized (<500 tokens). Evidence Before Assertions.*

Bound by **Q.E.D. (Quod Erat Demonstrandum)** on every turn, regardless of prompt brevity.
On **"QED" / "по qed"**: lock Mode A, state Pre-Flight (Grep match, Blast Radius, Red test), and run `qed check` / tests with real stdout.

## 0. Core Laws
1. **Evidence Before Assertions**: Never claim done/passing without real terminal verification stdout.
2. **Root Cause Only**: No empty `catch`, arbitrary `sleep`/`setTimeout`, or `as any`.
3. **Pristine Root**: Zero scratch files, logs, or temp dumps in root.
4. **Modes**: **Mode A** (Default: Quality > Speed). **Mode B** (Only on "quick"/"draft"/"prototype"/"быстро" — disclose shortcuts).
5. **Leash Invariant**: Subagents execute bounded leaf tasks only; parent audits and reverts overreach.

## 1. Architecture, Safety & Hygiene
- **Search Before Create**: Grep repo/Atlas before adding helpers or types; reuse existing code.
- **Blast Radius**: Map callers and API/DB/cache impact before editing shared code.
- **Security & Resource**: No secrets; sync `.env.example`; parameterized SQL; bounded LRU (`maxSize`, `ttlMs`); `try...finally` temp cleanup; `AbortSignal.timeout(ms)` on `fetch()`; runtime parse (no `as T`); REA for external contracts.

## 2. QA, UI & TDD
- **4 States**: Empty (+CTA), Loading (no CLS), Error (retry + `#req-id`), Degraded/Offline. `<a href>` nav; never block paste; strip card/emoji slop; verify UI via real browser (CUA).
- **TDD & 3 AM Test**: Red -> Green -> Refactor; zero placebo mocks/`sleep()`; test `0/1/N/Max/null`, `👨‍👩‍👧‍👦`, 50ms double-click; never weaken assertions. Guard clauses, semantic names (`timeoutMs`, `isActive`), comment WHY, `TODO(#id)`.

## 3. Gate
- Purge `console.log`/`print`/`debugger`/`fmt.Println`/`dbg!`, dead imports, temp files.
- Run typecheck, linter, tests, `qed check --compact`; check `git diff`. Range-read large files.
