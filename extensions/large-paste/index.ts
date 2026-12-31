// SPDX-FileCopyrightText: 2026 Thomas Fazzari
// SPDX-License-Identifier: MIT

/**
 * Large pastes, kept out of the context.
 *
 *   paste >= 32,000 characters   saved to `~/.pi/agent/pastes`
 *   file older than 7 days       deleted at startup
 *
 * The editor receives the file path and a short preview.
 * The model can grep or read the rest.
 */

import { createHash } from "node:crypto";
import { mkdirSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { getAgentDir, truncateLine } from "@earendil-works/pi-coding-agent";
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";

const PASTES = join(getAgentDir(), "pastes");
const RETENTION_MS = 7 * 24 * 60 * 60 * 1000;
const MIN_CHARS = 32_000;
const HEAD_LINES = 3;
const TAIL_LINES = 10;
const LINE_CHARS = 200;

// Pi hands a whole paste to terminal listeners as one bracketed sequence.
const PASTE_START = "\u001B[200~";
const PASTE_END = "\u001B[201~";

function preview(lines: readonly string[]): string {
  const omitted = lines.length - HEAD_LINES - TAIL_LINES;
  const shown =
    omitted > 0
      ? [...lines.slice(0, HEAD_LINES), `[${omitted} lines omitted]`, ...lines.slice(-TAIL_LINES)]
      : lines;
  return shown
    .map((line) => {
      return truncateLine(line, LINE_CHARS).text;
    })
    .join("\n");
}

interface TerminalInput {
  readonly data: string;
  readonly dir: string;
}

/** Saves a large paste to `dir` and returns a paste of its reference. Other input comes back as is. */
export function shrinkPaste({ data, dir }: TerminalInput): string {
  if (data.length < MIN_CHARS || !data.startsWith(PASTE_START)) {
    return data;
  }
  const text = data.slice(PASTE_START.length, -PASTE_END.length).replaceAll(/\r\n?/gu, "\n");
  const path = join(dir, `${createHash("sha256").update(text).digest("hex").slice(0, 12)}.txt`);
  writeFileSync(path, text);

  const lines = text.trimEnd().split("\n");
  const reference = [
    `<paste path="${path}" lines="${lines.length}">`,
    "Preview only. Grep the file or read slices of it for the rest.",
    preview(lines),
    "</paste>",
  ].join("\n");
  return `${PASTE_START}${reference}${PASTE_END}`;
}

function pruneExpired(): void {
  for (const name of readdirSync(PASTES)) {
    const path = join(PASTES, name);
    if (Date.now() - statSync(path).mtimeMs > RETENTION_MS) {
      rmSync(path);
    }
  }
}

export default function largePaste(pi: ExtensionAPI) {
  pi.on("session_start", (_event, { hasUI, ui }) => {
    if (!hasUI) {
      return;
    }
    mkdirSync(PASTES, { recursive: true, mode: 0o700 });
    ui.onTerminalInput((data) => {
      try {
        return { data: shrinkPaste({ data, dir: PASTES }) };
      } catch (cause) {
        ui.notify(`Large paste kept inline: ${String(cause)}`, "error");
        return { data };
      }
    });
    pruneExpired();
  });
}
