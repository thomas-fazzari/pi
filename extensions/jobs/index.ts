// SPDX-FileCopyrightText: 2026 Thomas Fazzari
// SPDX-License-Identifier: MIT

/**
 * Background jobs, for dev servers, watchers and long builds.
 *
 *   start_job   runs a command and returns its log file at once
 *   stop_job    stops a command and everything it started
 *   /jobs       lets me look at a job or stop it
 *
 * While a job runs, the model can read or grep its log.
 * When it ends, the model receives the result and the last lines.
 * When the session closes or reloads, every job stops.
 */

import { stripVTControlCharacters } from "node:util";

import type { ExtensionAPI, ExtensionUIContext } from "@earendil-works/pi-coding-agent";
import { Text } from "@earendil-works/pi-tui";
import { Type } from "typebox";

import { startJob, stopJob } from "./job.ts";
import type { Job } from "./job.ts";

const TAIL_BYTES = 4000;

function reply(text: string, isError = false) {
  return { content: [{ type: "text" as const, text }], details: undefined, isError };
}

export default function jobs(pi: ExtensionAPI) {
  // Only the code that removes a job from the map reports its end.
  const running = new Map<number, Job>();
  // Also has the jobs being stopped.
  const alive = new Set<Job>();
  let lastId = 0;

  function showCount(ui: ExtensionUIContext) {
    ui.setStatus("jobs", running.size === 0 ? undefined : `${running.size} running, /jobs`);
  }

  async function tail({ log }: Job): Promise<string> {
    const { stdout } = await pi.exec("tail", ["-c", `${TAIL_BYTES}`, log]);
    return stripVTControlCharacters(stdout).trim() || "The log is empty.";
  }

  async function report(event: string, job: Job): Promise<string> {
    return `${event}: ${job.command}\nLog: ${job.log}\n\n${await tail(job)}`;
  }

  function tell(content: string, triggerTurn: boolean) {
    pi.sendMessage({ customType: "jobs", content, display: true }, { triggerTurn });
  }

  async function watch(id: number, job: Job, ui: ExtensionUIContext) {
    const outcome = await job.ended;
    alive.delete(job);
    if (!running.has(id)) {
      return;
    }
    const text = await report(`Job ${id} ${outcome}`, job);
    // The session can close while we read the log.
    if (running.delete(id)) {
      showCount(ui);
      tell(text, true);
    }
  }

  function byLabel(): Map<string, readonly [number, Job]> {
    return new Map(
      [...running].map((entry) => {
        const [id, { command }] = entry;
        return [`${id}: ${command}`, entry];
      }),
    );
  }

  pi.registerTool({
    name: "start_job",
    label: "Start job",
    description:
      "Run a shell command in the background and return at once with its id and log file. Its end is reported to you with the last lines of the log. It gets no input, and it stops with the session.",
    promptSnippet: "Run a long shell command in the background",
    promptGuidelines: [
      "Use start_job, not bash with `&`, for servers, watchers and commands that take minutes. Read or grep the log to check on them.",
      "Never poll a job to wait for its end. Continue, or end your turn: the report wakes you up.",
    ],
    parameters: Type.Object({ command: Type.String() }),
    async execute(_toolCallId, { command }, _signal, _onUpdate, { cwd, hasUI, ui }) {
      const job = await startJob({ command, cwd });
      lastId += 1;
      running.set(lastId, job);
      alive.add(job);
      showCount(ui);
      void watch(lastId, job, ui);
      const end = hasUI
        ? ""
        : "\nThis session closes with your answer and stops the job. If you need its result, wait for it with bash before you answer.";
      return reply(`Job ${lastId} started. Log: ${job.log}${end}`);
    },
    renderCall({ command }, theme, { argsComplete }) {
      return new Text(
        `${theme.bold("start_job")} ${theme.fg("muted", argsComplete ? command : "")}`,
        0,
        0,
      );
    },
  });

  pi.registerTool({
    name: "stop_job",
    label: "Stop job",
    description: "Stop a background job and everything it started.",
    parameters: Type.Object({ id: Type.Integer() }),
    async execute(_toolCallId, { id }, _signal, _onUpdate, { ui }) {
      const job = running.get(id);
      if (job === undefined) {
        const others = [...byLabel().keys()].join("\n");
        return reply(`Job ${id} is not running. Running jobs:\n${others || "none"}`, true);
      }
      running.delete(id);
      await stopJob(job);
      showCount(ui);
      return reply(await report(`Job ${id} stopped`, job));
    },
  });

  pi.registerCommand("jobs", {
    description: "Look at a background job or stop it",
    async handler(_args, { ui }) {
      if (running.size === 0) {
        ui.notify("No job is running.", "info");
        return;
      }
      const labels = byLabel();
      const choice = await ui.select("Running jobs", [...labels.keys()]);
      const entry = labels.get(choice ?? "");
      if (entry === undefined) {
        return;
      }
      const [id, job] = entry;
      const action = await ui.select(await report(`Job ${id}`, job), ["Keep running", "Stop"]);
      if (action === "Stop" && running.delete(id)) {
        await stopJob(job);
        showCount(ui);
        tell(await report(`The user stopped job ${id}`, job), false);
      }
    },
  });

  pi.on("session_shutdown", async () => {
    running.clear();
    await Promise.all(
      [...alive].map(async (job) => {
        await stopJob(job);
      }),
    );
  });
}
