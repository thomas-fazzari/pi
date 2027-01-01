// SPDX-FileCopyrightText: 2026 Thomas Fazzari
// SPDX-License-Identifier: MIT

import { afterEach, beforeEach, expect, test } from "bun:test";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { runSubagent } from "../subagent.ts";

const AGENT_DIR = "PI_CODING_AGENT_DIR";
const previousDir = process.env[AGENT_DIR];

let respond: () => Response | Promise<Response>;
let requests: string[];
let cwd: string;
let server: Bun.Server<undefined>;

interface Delta {
  readonly content?: string;
  readonly tool_calls?: readonly {
    readonly index: number;
    readonly id: string;
    readonly type: "function";
    readonly function: { readonly name: string; readonly arguments: string };
  }[];
}

function streamed(delta: Delta, finish: string) {
  const chunks = [
    { choices: [{ index: 0, delta, finish_reason: null }] },
    { choices: [{ index: 0, delta: {}, finish_reason: finish }] },
  ].map((chunk) => {
    return `data: ${JSON.stringify({ id: "1", object: "chat.completion.chunk", ...chunk })}\n\n`;
  });
  return new Response(`${chunks.join("")}data: [DONE]\n\n`, {
    headers: { "content-type": "text/event-stream" },
  });
}

/** A Pi configuration directory whose only model is a local server. */
beforeEach(() => {
  requests = [];
  server = Bun.serve({
    port: 0,
    async fetch(request) {
      requests.push(await request.text());
      return await respond();
    },
  });
  cwd = mkdtempSync(join(tmpdir(), "pi-subagent-"));
  writeFileSync(join(cwd, "note.txt"), "the code is 4217");
  const local = {
    baseUrl: `${server.url.origin}/v1`,
    api: "openai-completions",
    apiKey: "key",
    models: [{ id: "fake" }],
  };
  writeFileSync(join(cwd, "models.json"), JSON.stringify({ providers: { local } }));
  writeFileSync(
    join(cwd, "settings.json"),
    JSON.stringify({ defaultProvider: "local", defaultModel: "fake", retry: { enabled: false } }),
  );
  process.env[AGENT_DIR] = cwd;
});

afterEach(async () => {
  if (previousDir === undefined) {
    Reflect.deleteProperty(process.env, AGENT_DIR);
  } else {
    process.env[AGENT_DIR] = previousDir;
  }
  await server.stop(true);
});

async function run(signal?: AbortSignal, timeoutMs?: number) {
  const tools: string[] = [];
  let messages = 0;
  const outcome = await runSubagent({
    task: "Read note.txt",
    cwd,
    projectTrusted: false,
    model: undefined,
    thinkingLevel: undefined,
    signal,
    timeoutMs,
    onTool(name) {
      tools.push(name);
    },
    onMessage() {
      messages += 1;
    },
  });
  return { outcome, tools, messages };
}

test("works on the task with tools, then returns the final answer", async () => {
  const call = { name: "read", arguments: JSON.stringify({ path: "note.txt" }) };
  const replies = [
    streamed(
      { tool_calls: [{ index: 0, id: "a", type: "function", function: call }] },
      "tool_calls",
    ),
    streamed({ content: "It is 4217." }, "stop"),
  ];
  respond = () => {
    return replies.shift() ?? new Response("unexpected request", { status: 400 });
  };

  expect(await run()).toEqual({
    outcome: { kind: "answered", answer: "It is 4217." },
    tools: ["read"],
    messages: 2,
  });
  expect(requests[0]).toContain("Read note.txt");
  expect(requests[1]).toContain("the code is 4217");
});

test("reports a model error as a failure", async () => {
  respond = () => {
    return new Response("quota exceeded", { status: 400 });
  };
  const { outcome } = await run();
  expect(outcome.kind).toBe("failed");
  expect(JSON.stringify(outcome)).toContain("quota exceeded");
});

test("reports a truncated answer as a failure", async () => {
  respond = () => {
    return streamed({ content: "It is" }, "length");
  };
  const { outcome } = await run();
  expect(outcome.kind).toBe("failed");
});

test("stops when the parent is aborted, during a request or before it", async () => {
  const controller = new AbortController();
  respond = async () => {
    controller.abort();
    return await new Promise<Response>(() => {
      // The model never answers.
    });
  };
  const during = await run(controller.signal);
  expect(during.outcome.kind).toBe("failed");
  expect(requests).toHaveLength(1);
  const before = await run(controller.signal);
  expect(before.outcome.kind).toBe("failed");
  expect(requests).toHaveLength(1);
});

test("stops when a subagent exceeds its timeout", async () => {
  respond = async () => {
    return await new Promise<Response>(() => {
      // The model never answers.
    });
  };
  const { outcome } = await run(undefined, 50);
  expect(outcome).toEqual({ kind: "failed", reason: "it timed out" });
});
