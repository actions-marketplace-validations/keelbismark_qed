// Source template for adapters/opencode/.opencode/plugins/qed.js
// Supports both OpenCode V1 and V2 lifecycle hooks.

import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";

const QED_MARKER = "<EXTREMELY_IMPORTANT>\n# Q.E.D. High-Assurance Engineering Standard Active";

const QED_BOOTSTRAP = `${QED_MARKER}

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
- Never claim code is functional without running tests and verifying execution output.
- Root cause only: No empty catch blocks, no arbitrary timeouts, no loose any casts.
- Search before you create: Grep for existing helpers/types before writing new ones.
- Blast Radius: Identify direct callers and indirect API/DB contract impact before modifying shared code.
- 4 Mandatory States: Always implement Empty, Loading, Error (with retry), and Degraded states.
- The 3 AM Test: Flat guard clauses, early returns, descriptive variables, zero opaque chained one-liners.
- Verification Gate: Typecheck, lint, and full test suite must pass before completion.

OpenCode Tool Mapping:
- Read a file: \`read_file\`
- Edit a file: \`edit_file\` / \`write_file\`
- Run a shell command: \`bash\`
- Search codebase: \`grep\` / \`glob\`
- Tasks: Maintain plan and progress in markdown task file
</EXTREMELY_IMPORTANT>`;

function injectBootstrapIntoMessages(messages) {
  if (!messages || !Array.isArray(messages)) return messages;

  const alreadyInjected = messages.some((message) => {
    const text = typeof message.content === "string"
      ? message.content
      : Array.isArray(message.parts)
        ? message.parts.map((part) => part.text).join("")
        : Array.isArray(message.content)
          ? message.content.map((part) => part.text).join("")
          : "";
    return text.includes("Q.E.D. High-Assurance Engineering Standard Active");
  });

  if (alreadyInjected) return messages;

  return [{
    role: "user",
    content: [{ type: "text", text: QED_BOOTSTRAP }],
  }, ...messages];
}

function runtimeCheckScript() {
  const candidates = [
    path.join(process.cwd(), ".qed", "runtime-check.cjs"),
    path.join(os.homedir(), ".qed", "runtime-check.cjs"),
  ];
  return candidates.find((candidate) => {
    try {
      return fs.statSync(candidate).isFile();
    } catch (error) {
      if (error.code === "ENOENT" || error.code === "ENOTDIR") return false;
      throw error;
    }
  });
}

function runRuntimeCheck(event) {
  const script = runtimeCheckScript();
  if (!script) return null;

  // Keep the host process cwd unchanged; runtime-check uses it as the project root.
  return spawnSync(process.execPath, [script, JSON.stringify(event)], {
    encoding: "utf8",
    windowsHide: true,
  });
}

function asToolOutput(result) {
  if (!result || typeof result !== "object") return null;
  const output = [result.stdout, result.stderr].filter((text) => typeof text === "string" && text.trim());
  return output.length ? output.join("\n") : null;
}

function addCheckOutput(event, output) {
  if (!output || !event || event.status !== "completed") return;
  const result = event.result;
  if (!result || typeof result !== "object" || !Array.isArray(result.content)) return;
  event.result = {
    ...result,
    content: [...result.content, { type: "text", text: `Q.E.D. runtime check:\n${output}` }],
  };
}

async function runPostToolCheck(toolName, toolInput) {
  if (typeof toolName !== "string" || !/(edit|write|patch)/i.test(toolName) || !toolInput) return null;

  try {
    const check = runRuntimeCheck({
      hook_event_name: "PostToolUse",
      tool_name: toolName,
      tool_input: toolInput,
    });
    if (!check || check.error || check.status === 0) return null;
    return asToolOutput(check) || "A Q.E.D. runtime check reported a problem.";
  } catch (error) {
    console.warn(`Q.E.D. post-edit check skipped: ${error.message}`);
    return null;
  }
}

// V1 plugin export
export function SuperpowersPlugin() {
  return {
    "experimental.chat.messages.transform": async (_context, event) => {
      if (event && event.messages) event.messages = injectBootstrapIntoMessages(event.messages);
      return event;
    },
    "tool.execute.after": async (input, output) => {
      const message = await runPostToolCheck(input && input.tool, input && input.args);
      if (message && output && typeof output.output === "string") {
        output.output += `\nQ.E.D. runtime check:\n${message}`;
      }
    },
  };
}

// V2 plugin default export
export default {
  id: "qed",
  setup: async ({ session, skill, tool }) => {
    const handler = async (event) => {
      if (event && event.messages) {
        return { ...event, messages: injectBootstrapIntoMessages(event.messages) };
      }
      return event;
    };

    if (session && typeof session.hook === "function") {
      await session.hook("context", handler);
      await session.hook("compaction", handler);
      await session.hook("generate", handler);
    }

    if (tool && typeof tool.hook === "function") {
      await tool.hook("execute.after", async (event) => {
        if (!event || event.status !== "completed") return;
        const message = await runPostToolCheck(event.tool, event.input);
        addCheckOutput(event, message);
      });
    }

    // Experimental idle is optional: unsupported registration must not break setup.
    if (session && typeof session.hook === "function" && typeof session.synthetic === "function") {
      try {
        await session.hook("experimental.idle", async (event) => {
          if (!event || !event.sessionID) return;
          try {
            const check = runRuntimeCheck({ hook_event_name: "Stop" });
            if (!check || check.error || check.status === 0) return;
            const output = asToolOutput(check);
            const text = output
              ? `The Q.E.D. receipt is stale. Verification failed before going idle.\n${output}\nPlease rerun qed verify and address the reported changes.`
              : "The Q.E.D. receipt is stale. Please rerun qed verify and address any reported changes before finishing.";
            await session.synthetic({ sessionID: event.sessionID, text });
          } catch (error) {
            console.warn(`Q.E.D. idle continuation skipped: ${error.message}`);
          }
        });
      } catch (error) {
        console.warn(`Q.E.D. experimental idle hook unavailable: ${error.message}`);
      }
    }

    void skill;
  },
};
