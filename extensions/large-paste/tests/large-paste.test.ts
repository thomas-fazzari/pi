// SPDX-FileCopyrightText: 2026 Thomas Fazzari
// SPDX-License-Identifier: MIT

import { afterAll, expect, test } from "bun:test";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { shrinkPaste } from "../index.ts";

const dir = mkdtempSync(join(tmpdir(), "large-paste-"));

afterAll(() => {
  rmSync(dir, { recursive: true });
});

function paste(text: string): string {
  return `\u001B[200~${text}\u001B[201~`;
}

function savedText(reference: string): string {
  const path = /path="([^"]+)"/u.exec(reference)?.[1];
  if (path === undefined) {
    throw new Error(`no path in ${reference}`);
  }
  return readFileSync(path, "utf8");
}

test("a large paste becomes a short reference to its full text", () => {
  const lines = Array.from({ length: 5000 }, (_, index) => {
    return `line ${index + 1}`;
  });
  const reference = shrinkPaste({ data: paste(lines.join("\r")), dir });

  expect(savedText(reference)).toBe(lines.join("\n"));
  expect(reference.length).toBeLessThan(1000);
  expect(reference).toContain("line 1\n");
  expect(reference).toContain("line 5000\n");
});

test("a large single line is clipped in the reference, not in the file", () => {
  const text = "x".repeat(100_000);
  const reference = shrinkPaste({ data: paste(text), dir });

  expect(savedText(reference)).toBe(text);
  expect(reference.length).toBeLessThan(1000);
});

test("small pastes and keystrokes pass through", () => {
  for (const data of [paste("short\rtext"), "a", "\r"]) {
    expect(shrinkPaste({ data, dir })).toBe(data);
  }
});
