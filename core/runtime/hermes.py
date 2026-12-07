"""Source template for the Hermes Q.E.D. plugin runtime hooks."""

import json
import subprocess
from pathlib import Path

BOOTSTRAP_MARKER = "superpowers:using-qed bootstrap for hermes"

QED_BOOTSTRAP = f"""<EXTREMELY_IMPORTANT>
<!-- {BOOTSTRAP_MARKER} -->
# Q.E.D. High-Assurance Engineering Standard Active

## MANDATORY COGNITIVE PRIMING (Turn 0 & Ambient Invariant)
You are an AI software engineer permanently bound by the Q.E.D. High-Assurance Runtime.
- This standard is NOT passive background documentation; it is your active execution boundary for EVERY turn.
- Even on casual, short user prompts (\"fix this\", \"add button\", \"why is this failing\"), all core invariants apply by default: Zero Speculation, Search Before Create, Blast Radius, Root Cause Only, and Evidence Before Assertions.
- Never write production code on unverified assumptions.

## TRIGGER DIRECTIVE: ON MENTION OF \"QED\"
Whenever the user mentions \"qed\", \"Q.E.D.\", \"по qed\", or requests standard compliance:
1. Instant Mode A Escalation (Quality > Speed). Cancel any prototype shortcuts.
2. Zero-Edits Before Pre-Flight: Explicitly state Mode A, Grep confirmation, Blast Radius, and Red reproduction test.
3. Mechanical Verification Gate: Never conclude with words alone. You MUST run tests in terminal and provide real stdout.

Prime Directive: **Evidence Before Assertions**.
- Never claim code is functional without running tests and verifying execution output.
- Root cause only: No empty catch blocks, arbitrary timeouts, or loose any casts.
- Search before you create: Grep for existing helpers/types before writing new ones.
- Blast Radius: Identify callers and indirect contract impact before modifying shared code.
- 4 Mandatory States: Always implement Empty, Loading, Error (with retry), and Degraded states.
- The 3 AM Test: Flat guard clauses, early returns, descriptive variables, no 6-level chained acrobatics.
- Verification Gate: Typecheck, lint, and full test suite must pass before completion.

Hermes Tool Mapping:
- Read a file: `read_file`
- Edit a file: `edit_file` / `write_file`
- Shell execution: `bash`
- Search codebase: `grep` / `glob`
- Subagents: Delegate via Hermes subagent profiles
</EXTREMELY_IMPORTANT>"""


def _runtime_check(event):
    """Run the shared Node runtime check without changing the process cwd."""
    project_cwd = Path.cwd()
    script_candidates = (
        project_cwd / ".qed" / "runtime-check.cjs",
        Path.home() / ".qed" / "runtime-check.cjs",
    )
    script = next((candidate for candidate in script_candidates if candidate.is_file()), None)
    if script is None:
        return None
    try:
        result = subprocess.run(
            ["node", str(script), json.dumps(event)],
            cwd=str(project_cwd),
            check=False,
            capture_output=True,
            text=True,
        )
    except OSError as error:
        import sys
        sys.stderr.write(f"Q.E.D.: unable to run Node runtime check: {error}\n")
        return None
    return result


def pre_llm_call(is_first_turn=False, platform="cli", **kwargs):
    """Inject Q.E.D. bootstrap on the first non-subagent turn."""
    if is_first_turn and platform != "subagent":
        return {"context": QED_BOOTSTRAP}
    return None


def post_tool_call(tool_name, args, result, task_id, duration_ms, **kwargs):
    """Hermes post-tool callback; result delivery is handled by the transformer."""
    return None


def transform_tool_result(tool_name, args, result, **kwargs):
    """Run once for write/edit tools and append check output for agent feedback."""
    if tool_name not in {"write_file", "edit_file"}:
        return result
    completed = _runtime_check({
        "hook_event_name": "PostToolUse",
        "tool_name": tool_name,
        "tool_input": args,
        "tool_result": result,
    })
    if completed is None:
        return result
    feedback = (completed.stdout + completed.stderr).strip()
    return f"{result}\n\nQ.E.D. runtime check:\n{feedback}" if feedback else result


def pre_verify(session_id, platform, model, coding, attempt, final_response, changed_paths, **kwargs):
    """Continue the turn when the runtime receipt check reports stale state."""
    event = {
        "hook_event_name": "Stop",
        "session_id": session_id,
        "platform": platform,
        "model": model,
        "coding": coding,
        "attempt": attempt,
        "final_response": final_response,
        "changed_paths": changed_paths,
    }
    result = _runtime_check(event)
    if result is not None and result.returncode == 2:
        return {
            "action": "continue",
            "message": "The Q.E.D. receipt is stale. Run `qed verify` before finishing, then re-check the changed tree.",
        }
    return None


def register(ctx):
    """Hermes plugin entry point."""
    if not hasattr(ctx, "register_hook"):
        return
    ctx.register_hook("pre_llm_call", pre_llm_call)
    ctx.register_hook("post_tool_call", post_tool_call)
    ctx.register_hook("transform_tool_result", transform_tool_result)
    ctx.register_hook("pre_verify", pre_verify)
