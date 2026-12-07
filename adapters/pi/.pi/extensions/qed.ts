const QED_MARKER = "<!-- Q.E.D. High-Assurance Standard Active -->";

interface PiExecResult {
  code: number;
  stdout: string;
  stderr: string;
}

interface PiExtensionEvent {
  messages?: Array<{ role?: string; [key: string]: unknown }>;
  toolName?: string;
  input?: { file_path?: unknown; path?: unknown };
  content?: Array<{ type: string; text?: string; [key: string]: unknown }>;
}

interface PiExtensionContext {
  cwd: string;
  signal?: AbortSignal;
}

interface PiExtensionApi {
  on(event: string, handler: (event: PiExtensionEvent, ctx: PiExtensionContext) => unknown): void;
  exec(command: string, args: string[], options?: { signal?: AbortSignal }): Promise<PiExecResult>;
}

export default function qedPiExtension(pi: PiExtensionApi): void {
  let injectConstitution = true;
  let staleReceiptContinuationUsed = false;

  pi.on("session_start", async () => {
    injectConstitution = true;
    staleReceiptContinuationUsed = false;
  });

  pi.on("session_compact", async () => {
    injectConstitution = true;
  });

  pi.on("context", async (event: PiExtensionEvent) => {
    if (!injectConstitution) return;
    if (event.messages && event.messages.some((message: unknown) => JSON.stringify(message).includes(QED_MARKER))) return;

    const bootstrap = getConstitutionContent();
    const messages = event.messages ? [...event.messages] : [];
    let insertIndex = 0;
    while (insertIndex < messages.length && messages[insertIndex]?.role === "compactionSummary") insertIndex++;
    messages.splice(insertIndex, 0, {
      role: "user" as const,
      content: [{ type: "text" as const, text: bootstrap }],
      timestamp: Date.now(),
    });
    return { messages };
  });

  pi.on("tool_result", async (event: PiExtensionEvent, ctx: PiExtensionContext) => {
    if (event.toolName !== "edit" && event.toolName !== "write") return;
    const filePath = event.input?.file_path ?? event.input?.path;
    if (typeof filePath !== "string") return;

    const result = await runRuntimeCheck(pi, ctx.cwd, {
      hook_event_name: "PostToolUse",
      tool_input: { file_path: filePath },
    }, ctx.signal);
    if (!result || result.code === 0) return;

    return {
      content: [
        ...(event.content ?? []),
        { type: "text", text: `Q.E.D. post-edit check reported a problem.\n${result.stdout}${result.stderr}` },
      ],
    };
  });

  pi.on("agent_before_settle", async (_event: PiExtensionEvent, ctx: PiExtensionContext) => {
    if (staleReceiptContinuationUsed) return;
    const result = await runRuntimeCheck(pi, ctx.cwd, { hook_event_name: "Stop" }, ctx.signal);
    if (!result || result.code === 0) return;

    staleReceiptContinuationUsed = true;
    const detail = `${result.stdout}${result.stderr}`.trim();
    return {
      entries: [{
        type: "custom_message",
        customType: "qed-stale-receipt",
        content: `The Q.E.D. receipt check indicates the project may have changed since verification. Best-effort continuation: verify the current tree before claiming completion.${detail ? `\n${detail}` : ""}`,
        display: true,
      }],
      continue: true,
    };
  });
}

async function runRuntimeCheck(
  pi: PiExtensionApi,
  projectCwd: string,
  event: Record<string, unknown>,
  signal?: AbortSignal,
): Promise<PiExecResult | null> {
  const candidates = [`${projectCwd}/.qed/runtime-check.cjs`, `${process.env.HOME ?? ""}/.qed/runtime-check.cjs`];
  for (const scriptPath of candidates) {
    if (scriptPath.startsWith("/.qed/")) continue;
    const probe = await pi.exec("node", ["-e", "const fs=require('node:fs');process.exit(fs.existsSync(process.argv[1])?0:1)", scriptPath], { signal });
    if (probe.code !== 0) continue;
    return pi.exec("node", [scriptPath, JSON.stringify(event)], { signal });
  }
  return null;
}

function getConstitutionContent(): string {
  return `${QED_MARKER}
<EXTREMELY_IMPORTANT>
# Q.E.D. High-Assurance Engineering Standard Active

## MANDATORY COGNITIVE PRIMING (Turn 0 & Ambient Invariant)
You are an AI software engineer permanently bound by the Q.E.D. High-Assurance Runtime.
- This standard is NOT passive background documentation; it is your active execution boundary for EVERY turn.
- Even on casual, short user prompts ("fix this", "add button", "why is this failing"), all core invariants apply by default: Zero Speculation, Search Before Create, Blast Radius, Root Cause Only, and Evidence Before Assertions.
- Never write production code on unverified assumptions.

## TRIGGER DIRECTIVE: ON MENTION OF "QED"
Whenever the user mentions "qed", "Q.E.D.", "по qed", or requests standard compliance:
1. Instant Mode A Escalation (Quality > Speed). Cancel any prototype shortcuts.
2. Zero-Edits Before Pre-Flight: Explicitly state Mode A, Grep confirmation, Blast Radius, and Red reproduction test.
3. Mechanical Verification Gate: Never conclude with words alone. You MUST run tests in terminal and provide real stdout.

Prime Directive: **Evidence Before Assertions**.
1. Never claim code is functional without running tests via \`bash\` and showing actual execution output.
2. Root cause only: No empty catch blocks, no arbitrary timeouts, no loose \`any\` casts.
3. Search before you create: Grep for existing helpers/types before writing new ones. Never duplicate.
4. Blast Radius: Identify direct callers and indirect API/DB impact before editing shared code.
5. The 4 Mandatory States: Always implement Empty, Loading, Error (with retry), and Degraded states.
6. The 3 AM Test: Flat guard clauses, early returns, descriptive variables, no 6-level chained one-liners.
7. Verification Gate: Verify type checks, linters, and full test suite before declaring completion.

Pi tool mapping:
- Read a file: \`read_file\`
- Edit a file: \`edit_file\` / \`write_file\`
- Run a shell command: \`bash\`
- Task tracking: maintain markdown todo checklist or plan file
- Subagents: run tasks inline with isolated context
</EXTREMELY_IMPORTANT>`;
}
