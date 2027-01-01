// SPDX-FileCopyrightText: 2026 Thomas Fazzari
// SPDX-License-Identifier: MIT

import type { AssistantMessage } from "@earendil-works/pi-ai";
import {
  createAgentSession,
  createCodemodeExtension,
  createMcpExtension,
  createToolSearchExtension,
  DefaultResourceLoader,
  getAgentDir,
  SessionManager,
  SettingsManager,
} from "@earendil-works/pi-coding-agent";
import type { AgentSession, CreateAgentSessionOptions } from "@earendil-works/pi-coding-agent";

// Subagents have no user to ask, no later turn to hear about a job, and one desktop to share.
const EXCLUDED_TOOLS = ["run_subagent", "ask_user", "start_job", "stop_job", "mcp__cua_driver__*"];
const DEFAULT_TIMEOUT_MS = 600_000;

const RULES = `You are a subagent. Your task comes from another agent, and others may be working on the same files.

Stay inside the task, and report what you find outside it instead of changing it. Leave the git index, history and branch alone, and never revert changes you did not make. Nobody can answer questions: state your assumption and continue.

The other agent sees only your final answer. Give the result first, then the evidence (\`path:line\`, URL, or command and its output), then what you did not check or left undone.`;

export interface Subagent extends Pick<CreateAgentSessionOptions, "model" | "thinkingLevel"> {
  readonly task: string;
  readonly cwd: string;
  readonly projectTrusted: boolean;
  readonly signal: AbortSignal | undefined;
  readonly timeoutMs?: number;
  readonly onTool: (name: string) => void;
  readonly onMessage: (message: AssistantMessage) => void;
}

export type Outcome =
  | { readonly kind: "answered"; readonly answer: string }
  | { readonly kind: "failed"; readonly reason: string };

function outcomeOf(session: AgentSession): Outcome {
  const last = session.messages.at(-1);
  if (last?.role !== "assistant") {
    return { kind: "failed", reason: "it stopped before it answered" };
  }
  if (last.stopReason !== "stop") {
    return { kind: "failed", reason: last.errorMessage ?? `it stopped early (${last.stopReason})` };
  }
  const answer = session.getLastAssistantText();
  return answer === undefined || answer === ""
    ? { kind: "failed", reason: "its answer is empty" }
    : { kind: "answered", answer };
}

/** Runs `task` in an in-memory session with the parent's extensions and instructions. */
export async function runSubagent(subagent: Subagent): Promise<Outcome> {
  const {
    task,
    cwd,
    projectTrusted,
    signal,
    timeoutMs = DEFAULT_TIMEOUT_MS,
    onTool,
    onMessage,
    model,
    thinkingLevel,
  } = subagent;
  const agentDir = getAgentDir();
  const settingsManager = SettingsManager.create(cwd, agentDir, { projectTrusted });
  const resourceLoader = new DefaultResourceLoader({
    cwd,
    agentDir,
    settingsManager,
    // Only the pi command adds these three by itself.
    extensionFactories: [
      createCodemodeExtension(),
      createToolSearchExtension(),
      createMcpExtension(),
    ],
  });
  await resourceLoader.reload();
  const { session } = await createAgentSession({
    cwd,
    model,
    thinkingLevel,
    excludeTools: EXCLUDED_TOOLS,
    sessionManager: SessionManager.inMemory(cwd),
    settingsManager,
    resourceLoader,
  });
  session.subscribe((event) => {
    if (event.type === "tool_execution_start") {
      onTool(event.toolName);
    } else if (event.type === "message_end" && event.message.role === "assistant") {
      onMessage(event.message);
    }
  });

  const timeout = new AbortController();
  const timer = setTimeout(() => {
    timeout.abort();
    void session.abort();
  }, timeoutMs);

  function abort() {
    void session.abort();
  }

  signal?.addEventListener("abort", abort);

  try {
    await session.bindExtensions({ mode: "print" });
    if (signal?.aborted !== true && !timeout.signal.aborted) {
      await session.prompt(`${RULES}\n\n# Task\n\n${task}`, { expandPromptTemplates: false });
    }
    const outcome = outcomeOf(session);
    return timeout.signal.aborted && outcome.kind === "failed"
      ? { kind: "failed", reason: "it timed out" }
      : outcome;
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener("abort", abort);
    await session.extensionRunner.emit({ type: "session_shutdown", reason: "quit" });
    session.dispose();
  }
}
