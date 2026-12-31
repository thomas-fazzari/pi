// SPDX-FileCopyrightText: 2026 Thomas Fazzari
// SPDX-License-Identifier: MIT

import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { setTimeout as sleep } from "node:timers/promises";

import { startJob, stopJob } from "../job.ts";
import type { Job } from "../job.ts";

const cwd = tmpdir();

async function printedPid(job: Job): Promise<number> {
  const line = /^(\d+)\n/u.exec(readFileSync(job.log, "utf8"));
  if (line === null) {
    await sleep(10);
    return await printedPid(job);
  }
  return Number(line[1]);
}

function isAlive(pid: number): boolean {
  return Bun.spawnSync(["ps", "-p", `${pid}`]).exitCode === 0;
}

test("a finished job reports its exit code and leaves both output streams in the log", async () => {
  const job = await startJob({ command: "echo out; echo err >&2; exit 3", cwd });
  expect(await job.ended).toBe("exited with code 3");
  expect(readFileSync(job.log, "utf8")).toBe("out\nerr\n");
});

test("a job that reads its input gets none instead of hanging", async () => {
  const job = await startJob({ command: "cat; echo done", cwd });
  expect(await job.ended).toBe("exited with code 0");
});

test("stopping a job stops what it started and lets it clean up", async () => {
  const command = `bash -c 'trap "sleep 0.2; echo cleaned; exit" TERM; echo $$; while :; do sleep 0.05; done'; true`;
  const job = await startJob({ command, cwd });
  const child = await printedPid(job);
  expect(isAlive(child)).toBe(true);
  await stopJob(job);
  expect(isAlive(child)).toBe(false);
  expect(readFileSync(job.log, "utf8")).toEndWith("cleaned\n");
});

test("a job that ignores the request to stop is killed", async () => {
  const job = await startJob({
    command: `trap "" TERM; echo $$; while :; do sleep 0.05; done`,
    cwd,
  });
  await printedPid(job);
  await stopJob(job, 200);
  expect(await job.ended).toBe("was killed by SIGKILL");
});

test("processes left in the background end with their job", async () => {
  const job = await startJob({ command: "sleep 60 & echo $!", cwd });
  await job.ended;
  expect(isAlive(await printedPid(job))).toBe(false);
});
