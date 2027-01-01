// SPDX-FileCopyrightText: 2026 Thomas Fazzari
// SPDX-License-Identifier: MIT

/**
 * Subagents, for independent work with a separate context.
 *
 * Each `run_subagent` call runs one task and returns its answer.
 * Several calls in one turn run in parallel. Esc stops them all.
 */

import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { Text } from "@earendil-works/pi-tui";
import { Type } from "typebox";

import { runSubagent } from "./subagent.ts";

const DEFAULT_CODEMODE_WORKERS = "8";

function reply(text: string, isError = false) {
  return { content: [{ type: "text" as const, text }], details: undefined, isError };
}

export default function subagents(pi: ExtensionAPI) {
  // In-process subagents share one QuickJS worker pool (Pi defaults to 2).
  process.env.PI_CODEMODE_MAX_WORKERS ??= DEFAULT_CODEMODE_WORKERS;

  pi.registerTool({
    name: "run_subagent",
    label: "Run subagent",
    description:
      "Give a task to a subagent and wait for its answer. It has your tools and your working directory, but sees nothing of this conversation.",
    promptSnippet: "Give an independent task to a subagent with its own context",
    promptGuidelines: [
      "Use run_subagent for independent tasks that can run in parallel, or that would fill your context with material you do not need. Do short work yourself.",
      "To run subagents in parallel, call run_subagent several times in the same turn. Never let two of them edit the same file.",
      "Write each run_subagent task so it stands alone: the goal, the paths, what you already know, the limits and the answer you expect. Check what a subagent claims before you rely on it.",
    ],
    parameters: Type.Object({
      title: Type.String({ description: "A few words, shown to the user" }),
      task: Type.String(),
    }),
    async execute(_toolCallId, { task }, signal, onUpdate, ctx) {
      let calls = 0;
      const outcome = await runSubagent({
        task,
        cwd: ctx.cwd,
        projectTrusted: ctx.isProjectTrusted(),
        model: ctx.model,
        thinkingLevel: ctx.thinkingLevel,
        signal,
        onTool(name) {
          calls += 1;
          onUpdate?.(reply(`${calls} tool calls, now ${name}`));
        },
        onMessage({ provider, model, usage }) {
          pi.appendUsage({ kind: "subagent", provider, model, usage });
        },
      });
      return outcome.kind === "answered"
        ? reply(outcome.answer)
        : reply(`The subagent failed: ${outcome.reason}`, true);
    },
    renderCall({ title }, theme, { argsComplete }) {
      return new Text(
        `${theme.bold("subagent")} ${theme.fg("muted", argsComplete ? title : "")}`,
        0,
        0,
      );
    },
  });
}
