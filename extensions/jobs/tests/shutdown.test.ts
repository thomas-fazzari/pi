// SPDX-FileCopyrightText: 2026 Thomas Fazzari
// SPDX-License-Identifier: MIT

import { expect, test } from "bun:test";
import { existsSync, mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import {
  createAgentSession,
  DefaultResourceLoader,
  SessionManager,
} from "@earendil-works/pi-coding-agent";

import jobs from "../index.ts";

async function writtenPid(path: string): Promise<string> {
  const pid = existsSync(path) ? readFileSync(path, "utf8").trim() : "";
  if (pid === "") {
    await Bun.sleep(10);
    return await writtenPid(path);
  }
  return pid;
}

test("closing the session waits for a job that is already being stopped", async () => {
  const cwd = mkdtempSync(join(tmpdir(), "pi-jobs-"));
  const resourceLoader = new DefaultResourceLoader({
    cwd,
    agentDir: cwd,
    extensionFactories: [jobs],
  });
  await resourceLoader.reload();
  const { session } = await createAgentSession({
    cwd,
    agentDir: cwd,
    resourceLoader,
    sessionManager: SessionManager.inMemory(cwd),
  });
  await session.bindExtensions({ mode: "print" });
  const runner = session.extensionRunner;
  async function call(name: string, params: Record<string, string | number>) {
    const context = runner.createToolContext(name, new AbortController().signal);
    return await runner
      .getToolDefinition(name)
      ?.execute(name, params, undefined, undefined, context);
  }

  const pidFile = join(cwd, "pid");
  await call("start_job", {
    command: `trap "" TERM; echo $$ > ${pidFile}; while :; do sleep 0.05; done`,
  });
  const pid = await writtenPid(pidFile);
  const stopped = call("stop_job", { id: 1 });
  await runner.emit({ type: "session_shutdown", reason: "quit" });
  expect(Bun.spawnSync(["ps", "-p", pid]).exitCode).not.toBe(0);
  await stopped;
  session.dispose();
});
