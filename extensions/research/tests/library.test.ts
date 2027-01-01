// SPDX-FileCopyrightText: 2026 Thomas Fazzari
// SPDX-License-Identifier: MIT

import { afterEach, beforeEach, expect, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { read, save, search } from "../library.ts";

let directory: string;
beforeEach(() => {
  directory = mkdtempSync(join(tmpdir(), "pi-research-"));
});
afterEach(() => {
  rmSync(directory, { recursive: true, force: true });
});

const page = {
  url: "https://example.org/guide",
  title: "Pagination",
  content: "La première page contient une étoile.",
};

test("a later session finds a phrase and reads the original source offline", async () => {
  await save(directory, { sources: [page] });
  const result = await search(directory, { query: 'pagination AND "une etoile"' });
  expect(result).toMatchObject({
    kind: "ok",
    value: [{ url: page.url, title: page.title, excerpt: page.content }],
  });
  const saved = await read(directory, { url: page.url });
  expect(saved).toMatchObject({ kind: "ok", value: page });
  if (saved.kind === "ok") {
    expect(new Date(saved.value.savedAt).toISOString()).toBe(saved.value.savedAt);
  }
});

test("reindexing a URL replaces its old matches and keeps other sources intact", async () => {
  const other = { ...page, url: "https://example.org/other" };
  await save(directory, { sources: [page, other] });
  const updated = { ...page, content: "A new example." };
  expect(await save(directory, { sources: [page, updated] })).toEqual({ kind: "ok", value: 1 });
  expect(await search(directory, { query: "etoile" })).toMatchObject({
    kind: "ok",
    value: [{ url: other.url }],
  });
  expect(await search(directory, { query: "example" })).toMatchObject({
    kind: "ok",
    value: [{ url: page.url, excerpt: updated.content }],
  });
});

test.each(["https://user:pass@example.org", "https://"])(
  "rejects the whole batch when given %s",
  async (url) => {
    const result = await save(directory, { sources: [page, { ...page, url }] });
    expect(result.kind).toBe("failed");
    if (result.kind === "failed") {
      expect(String(result.cause)).not.toContain("pass");
    }
    const saved = await read(directory, { url: page.url });
    expect(saved.kind).toBe("failed");
  },
);

test("malformed queries are distinct from searches with no matches", async () => {
  const invalid = await search(directory, { query: '"unfinished' });
  expect(invalid.kind).toBe("failed");
  expect(await search(directory, { query: "missing" })).toEqual({ kind: "ok", value: [] });
});

test("limit caps the number of returned matches", async () => {
  const pages = [page, { ...page, url: "https://example.org/other" }];
  await save(directory, { sources: pages });
  const limited = await search(directory, { query: "pagination", limit: 1 });
  expect(limited.kind).toBe("ok");
  if (limited.kind === "ok") {
    expect(limited.value).toHaveLength(1);
  }
});

test("saving waits for another process to release the database lock", async () => {
  const hold = `
    import { DatabaseSync } from "node:sqlite";
    using db = new DatabaseSync(process.argv[1]);
    db.exec("BEGIN IMMEDIATE; CREATE TABLE held(x)");
    console.log("held");
    await Bun.sleep(250);
    db.exec("ROLLBACK");
  `;
  const holder = Bun.spawn([process.execPath, "-e", hold, join(directory, "sources.db")], {
    stdout: "pipe",
  });
  try {
    const reader = holder.stdout.getReader();
    const { value } = await reader.read();
    reader.releaseLock();
    expect(new TextDecoder().decode(value).trim()).toBe("held");
    expect(await save(directory, { sources: [page] })).toEqual({ kind: "ok", value: 1 });
    expect(await holder.exited).toBe(0);
    expect(await read(directory, { url: page.url })).toMatchObject({ kind: "ok", value: page });
  } finally {
    await holder.exited;
  }
});
