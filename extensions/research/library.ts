// SPDX-FileCopyrightText: 2026 Thomas Fazzari
// SPDX-License-Identifier: MIT

import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";

import { Type } from "typebox";
import type { Static } from "typebox";
import { Value } from "typebox/value";

const Source = Type.Object({
  url: Type.String({ pattern: "^https?://" }),
  title: Type.String(),
  content: Type.String({ pattern: String.raw`\S` }),
});

export const Save = Type.Object({ sources: Type.Array(Source, { minItems: 1 }) });
export const Search = Type.Object({
  query: Type.String({ minLength: 1 }),
  limit: Type.Optional(Type.Integer({ minimum: 1, maximum: 50 })),
});
export const Read = Type.Object({ url: Type.String() });
export const Matches = Type.Array(
  Type.Object({
    url: Type.String(),
    title: Type.String(),
    savedAt: Type.String(),
    excerpt: Type.String(),
  }),
);
export const SavedSource = Type.Object({ ...Source.properties, savedAt: Type.String() });

export type Outcome<T> =
  | { readonly kind: "ok"; readonly value: T }
  | { readonly kind: "failed"; readonly cause: Error | string };

async function withLibrary<T>(
  directory: string,
  use: (db: DatabaseSync) => Outcome<T>,
): Promise<Outcome<T>> {
  try {
    await mkdir(directory, { recursive: true });
    using db = new DatabaseSync(join(directory, "sources.db"), { timeout: 5000 });
    db.exec(`
      CREATE TABLE IF NOT EXISTS sources (
        id INTEGER PRIMARY KEY,
        url TEXT NOT NULL UNIQUE,
        savedAt TEXT NOT NULL
      );
      CREATE VIRTUAL TABLE IF NOT EXISTS pages USING fts5(title, content);
    `);
    return use(db);
  } catch (cause) {
    return { kind: "failed", cause: cause instanceof Error ? cause : String(cause) };
  }
}

export async function save(
  directory: string,
  { sources }: Static<typeof Save>,
): Promise<Outcome<number>> {
  const pages = new Map<string, Static<typeof Source>>();
  for (const source of sources) {
    const url = URL.parse(source.url);
    if (url === null) {
      return { kind: "failed", cause: `Nothing was saved. Invalid URL: ${source.url}` };
    }
    if (url.username || url.password) {
      return {
        kind: "failed",
        cause: `Nothing was saved. URL must not include credentials: ${url.origin}${url.pathname}`,
      };
    }
    pages.set(url.href, source);
  }
  return await withLibrary(directory, (db) => {
    // Keep a stable rowid for each URL. Closing the connection rolls back an unfinished batch.
    db.exec("BEGIN IMMEDIATE");
    const upsert = db.prepare(`
      INSERT INTO sources(url, savedAt) VALUES (?, ?)
      ON CONFLICT(url) DO UPDATE SET savedAt = excluded.savedAt
    `);
    const index = db.prepare(`
      INSERT OR REPLACE INTO pages(rowid, title, content)
      SELECT id, ?, ? FROM sources WHERE url = ?
    `);
    const savedAt = new Date().toISOString();
    for (const [url, source] of pages) {
      upsert.run(url, savedAt);
      index.run(source.title, source.content, url);
    }
    db.exec("COMMIT");
    return { kind: "ok", value: pages.size };
  });
}

export async function search(
  directory: string,
  { query, limit = 10 }: Static<typeof Search>,
): Promise<Outcome<Static<typeof Matches>>> {
  return await withLibrary(directory, (db) => {
    const hits = db
      .prepare(`
        SELECT url, title, savedAt, snippet(pages, 1, '', '', '…', 32) AS excerpt
        FROM pages JOIN sources ON pages.rowid = sources.id
        WHERE pages MATCH ? ORDER BY rank LIMIT ?
      `)
      .all(query, limit);
    return { kind: "ok", value: Value.Parse(Matches, hits) };
  });
}

export async function read(
  directory: string,
  { url }: Static<typeof Read>,
): Promise<Outcome<Static<typeof SavedSource>>> {
  const parsed = URL.parse(url);
  if (parsed === null) {
    return { kind: "failed", cause: `Invalid URL: ${url}` };
  }
  return await withLibrary(directory, (db) => {
    const row = db
      .prepare(`
        SELECT url, title, savedAt, content FROM sources JOIN pages ON pages.rowid = sources.id
        WHERE url = ?
      `)
      .get(parsed.href);
    return row === undefined
      ? { kind: "failed", cause: "No saved source for this URL." }
      : { kind: "ok", value: Value.Parse(SavedSource, row) };
  });
}
