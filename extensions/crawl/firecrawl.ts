// SPDX-FileCopyrightText: 2026 Thomas Fazzari
// SPDX-License-Identifier: MIT

import { setTimeout as sleep } from "node:timers/promises";

import { Type } from "typebox";
import type { Static, TSchema } from "typebox";
import { Value } from "typebox/value";

const REQUEST_TIMEOUT_MS = 30_000;

const JobSchema = Type.Object({ id: Type.String() });
const PageSchema = Type.Object({
  markdown: Type.Optional(Type.String()),
  metadata: Type.Object({ sourceURL: Type.String() }),
});
const CrawlSchema = Type.Object({
  status: Type.String(),
  completed: Type.Number(),
  total: Type.Number(),
  data: Type.Array(PageSchema),
  next: Type.Optional(Type.Union([Type.String(), Type.Null()])),
});

export type Page = Static<typeof PageSchema>;
export type Crawl = Static<typeof CrawlSchema>;

type Result<T> =
  | { readonly kind: "ok"; readonly value: T }
  | { readonly kind: "failed"; readonly reason: string };

export interface Firecrawl {
  readonly api: string;
  readonly key: string;
  readonly pollMs: number;
}

interface Request<T extends TSchema> {
  readonly schema: T;
  readonly url: string;
  readonly init?: RequestInit;
  readonly signal?: AbortSignal;
}

async function send<T extends TSchema>(
  { key }: Firecrawl,
  { schema, url, init, signal }: Request<T>,
): Promise<Result<Static<T>>> {
  const timeout = AbortSignal.timeout(REQUEST_TIMEOUT_MS);
  try {
    const response = await fetch(url, {
      ...init,
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      signal: signal === undefined ? timeout : AbortSignal.any([signal, timeout]),
    });
    return response.ok
      ? { kind: "ok", value: Value.Parse(schema, await response.json()) }
      : { kind: "failed", reason: `HTTP ${response.status} ${await response.text()}` };
  } catch (cause) {
    return { kind: "failed", reason: String(cause) };
  }
}

interface Watch {
  readonly url: string;
  readonly signal: AbortSignal;
  readonly onProgress: (crawl: Crawl) => void;
}

async function waitForEnd(firecrawl: Firecrawl, watch: Watch): Promise<Result<Crawl>> {
  const { url, signal, onProgress } = watch;
  const crawl = await send(firecrawl, { schema: CrawlSchema, url, signal });
  if (crawl.kind === "failed" || crawl.value.status !== "scraping") {
    return crawl;
  }
  onProgress(crawl.value);
  try {
    await sleep(firecrawl.pollMs, undefined, { signal });
  } catch (cause) {
    return { kind: "failed", reason: String(cause) };
  }
  return await waitForEnd(firecrawl, watch);
}

/** Follows `next`, which Firecrawl can also send after the last page, until a response is empty. */
async function allPages(
  firecrawl: Firecrawl,
  { data, next }: Crawl,
  signal: AbortSignal,
): Promise<Result<Page[]>> {
  if (next === undefined || next === null || data.length === 0) {
    return { kind: "ok", value: data };
  }
  const following = await send(firecrawl, { schema: CrawlSchema, url: next, signal });
  if (following.kind === "failed") {
    return following;
  }
  const rest = await allPages(firecrawl, following.value, signal);
  return rest.kind === "failed" ? rest : { kind: "ok", value: [...data, ...rest.value] };
}

interface Site extends Omit<Watch, "url"> {
  readonly url: string;
  readonly limit: number;
}

/** Crawls the pages under `url`. A crawl we stop waiting for is cancelled, since each page is billed. */
export async function crawlSite(
  firecrawl: Firecrawl,
  { url, limit, signal, onProgress }: Site,
): Promise<Result<{ readonly status: string; readonly pages: readonly Page[] }>> {
  if (signal.aborted) {
    return { kind: "failed", reason: String(signal.reason) };
  }
  // Not abortable: without the id in the answer, we could not cancel the crawl.
  const job = await send(firecrawl, {
    schema: JobSchema,
    url: `${firecrawl.api}/crawl`,
    init: {
      method: "POST",
      // Every PDF page is billed, and the first one shows whether the file is worth fetching.
      body: JSON.stringify({
        url,
        limit,
        scrapeOptions: { formats: ["markdown"], parsers: [{ type: "pdf", maxPages: 1 }] },
      }),
    },
  });
  if (job.kind === "failed") {
    return job;
  }
  const jobUrl = `${firecrawl.api}/crawl/${job.value.id}`;
  const crawl = await waitForEnd(firecrawl, { url: jobUrl, signal, onProgress });
  if (crawl.kind === "failed") {
    await send(firecrawl, { schema: Type.Unknown(), url: jobUrl, init: { method: "DELETE" } });
    return crawl;
  }
  const pages = await allPages(firecrawl, crawl.value, signal);
  return pages.kind === "failed"
    ? pages
    : { kind: "ok", value: { status: crawl.value.status, pages: pages.value } };
}
