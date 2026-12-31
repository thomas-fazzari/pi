// SPDX-FileCopyrightText: 2026 Thomas Fazzari
// SPDX-License-Identifier: MIT

import { spawn } from "node:child_process";
import type { ChildProcess } from "node:child_process";
import { once } from "node:events";
import { closeSync, mkdtempSync, openSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";

import { getShellConfig } from "@earendil-works/pi-coding-agent";

const POLL_MS = 50;
const GRACE_MS = 3000;

export interface Job {
  readonly command: string;
  readonly log: string;
  /** Also the id of the process group. */
  readonly pid: number;
  /** Resolves to how the command ended, once nothing it started is left. */
  readonly ended: Promise<string>;
}

function signalGroup(pid: number, signal: NodeJS.Signals | 0): boolean {
  try {
    return process.kill(-pid, signal);
  } catch (cause) {
    // macOS answers EPERM instead of ESRCH while the last process of a group is being reaped.
    if (
      cause instanceof Error &&
      "code" in cause &&
      /^(?:ESRCH|EPERM)$/u.test(String(cause.code))
    ) {
      return false;
    }
    throw cause;
  }
}

async function groupGone(pid: number, deadline: number): Promise<boolean> {
  if (!signalGroup(pid, 0)) {
    return true;
  }
  if (Date.now() > deadline) {
    return false;
  }
  await sleep(POLL_MS);
  return await groupGone(pid, deadline);
}

async function endGroup(pid: number, graceMs: number): Promise<void> {
  signalGroup(pid, "SIGTERM");
  if (!(await groupGone(pid, Date.now() + graceMs))) {
    signalGroup(pid, "SIGKILL");
  }
}

async function endOf(child: ChildProcess, pid: number): Promise<string> {
  await once(child, "exit");
  await endGroup(pid, GRACE_MS);
  return child.exitCode === null
    ? `was killed by ${child.signalCode}`
    : `exited with code ${child.exitCode}`;
}

/** Runs `command` in its own process group and logs both output streams. */
export async function startJob({ command, cwd }: Record<"command" | "cwd", string>): Promise<Job> {
  const log = join(mkdtempSync(join(tmpdir(), "pi-job-")), "output.log");
  const output = openSync(log, "a");
  const { shell, args } = getShellConfig();
  const child = spawn(shell, [...args, command], {
    cwd,
    detached: true,
    stdio: ["ignore", output, output],
  });
  closeSync(output);
  await once(child, "spawn");
  const { pid } = child;
  if (pid === undefined) {
    throw new Error("A spawned process has no pid");
  }

  return { command, log, pid, ended: endOf(child, pid) };
}

/** Stops the whole process group, by force after `graceMs`. */
export async function stopJob({ pid, ended }: Job, graceMs = GRACE_MS): Promise<void> {
  await endGroup(pid, graceMs);
  await ended;
}
