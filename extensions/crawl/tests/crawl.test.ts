// SPDX-FileCopyrightText: 2026 Thomas Fazzari
// SPDX-License-Identifier: MIT

import { afterEach, expect, test } from "bun:test";
import { mkdtempSync, readdirSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { crawlSite } from "../firecrawl.ts";
import type { Crawl } from "../firecrawl.ts";
import { savePages } from "../index.ts";

function page(path: string, markdown = `# ${path}`) {
  return { markdown, metadata: { sourceURL: `https://site.test${path}` } };
}

let stop = async () => {
  await Promise.resolve();
};
afterEach(async () => {
  await stop();
});

/** Answers each status request with the next of `responses`, then repeats the last. */
function fakeFirecrawl(responses: Crawl[]) {
  const requests: string[] = [];
  const server = Bun.serve({
    port: 0,
    fetch({ method, url }) {
      requests.push(`${method} ${url.slice(server.url.origin.length)}`);
      if (method !== "GET") {
        return Response.json({ id: "job" });
      }
      return Response.json(responses.length > 1 ? responses.shift() : responses[0]);
    },
  });
  stop = async () => {
    await server.stop(true);
  };
  return { requests, client: { api: server.url.origin, key: "key", pollMs: 1 } };
}

const RUNNING = { status: "scraping", completed: 1, total: 2, data: [page("/a")] };
const DONE = { status: "completed", completed: 2, total: 2 };

const SITE = {
  url: "https://site.test/docs",
  limit: 5,
  signal: new AbortController().signal,
  onProgress(this: void) {
    // Only the cancellation test reacts to progress.
  },
};

test("waits for the end of the crawl, then returns the pages of every response", async () => {
  const responses: Crawl[] = [RUNNING];
  const { client } = fakeFirecrawl(responses);
  const next = `${client.api}/crawl/job?skip=1`;
  responses.push(
    { ...DONE, data: [page("/a")], next },
    { ...DONE, data: [page("/b")], next },
    { ...DONE, data: [], next },
  );
  expect(await crawlSite(client, SITE)).toEqual({
    kind: "ok",
    value: { status: "completed", pages: [page("/a"), page("/b")] },
  });
});

test("stopping the crawl cancels it at Firecrawl without waiting for the next poll", async () => {
  const { requests, client } = fakeFirecrawl([RUNNING]);
  const controller = new AbortController();
  const result = await crawlSite(
    { ...client, pollMs: 60_000 },
    {
      ...SITE,
      signal: controller.signal,
      onProgress() {
        setTimeout(() => {
          controller.abort();
        }, 10);
      },
    },
  );
  expect(result.kind).toBe("failed");
  expect(requests.at(-1)).toBe("DELETE /crawl/job");
});

test("a crawl stopped before it starts sends nothing", async () => {
  const { requests, client } = fakeFirecrawl([RUNNING]);
  const result = await crawlSite(client, { ...SITE, signal: AbortSignal.abort() });
  expect(result.kind).toBe("failed");
  expect(requests).toEqual([]);
});

test("saves each page in its own file inside the directory", () => {
  const dir = mkdtempSync(join(tmpdir(), "crawl-test-"));
  const pages = [
    page("/"),
    page("/docs/a?v=1"),
    page("/docs/a?v=2"),
    page("/%2e%2e%2fx"),
    page("/empty", ""),
  ];
  const files = savePages(dir, pages);
  expect(files).toHaveLength(4);
  expect(readdirSync(dir)).toHaveLength(4);
  expect(readFileSync(join(dir, "2-docs-a.md"), "utf8")).toBe(
    "Source: https://site.test/docs/a?v=1\n\n# /docs/a?v=1\n",
  );
});
