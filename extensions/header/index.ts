// SPDX-FileCopyrightText: 2026 Thomas Fazzari
// SPDX-License-Identifier: MIT

import { readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

import type { ExtensionAPI, Theme } from "@earendil-works/pi-coding-agent";
import { mixColors, parseColor, truncateToWidth, visibleWidth } from "@earendil-works/pi-tui";

const DARK = parseColor("#1653bd");
const LIGHT = parseColor("#97cdff");
const GLOW = parseColor("#f0f8ff");

// Space or empty braille cell.
const BLANK = /[ \u2800]/u;

const MIN_ROWS_LEFT = 12;
const FRAME_MS = 80;
const SWEEP_MS = 2500;
const GLOW_WIDTH = 0.12;
const MORPH_WIDTH = 0.25;
const MORPH = "⠁⠢⠕⡪⢕⡯⣻⣿";

function shortPath(path: string): string {
  const home = homedir();
  return `${path}/`.startsWith(`${home}/`) ? `~${path.slice(home.length)}` : path;
}

function center(text: string, width: number): string {
  const margin = Math.max(0, Math.floor((width - visibleWidth(text)) / 2));
  return truncateToWidth(" ".repeat(margin) + text, width);
}

/** Reads a drawing as rows of equal length. */
function readArt(name: string): string[] {
  const rows = readFileSync(join(import.meta.dirname, name), "utf8")
    .trimEnd()
    .split("\n");
  const width = Math.max(
    ...rows.map((line) => {
      return line.length;
    }),
  );
  return rows.map((line) => {
    return line.padEnd(width);
  });
}

interface Scene {
  readonly snorlax: readonly string[];
  readonly sky: readonly string[];
  readonly width: number;
  readonly elapsedMs: number;
}

/** Scatters the cells between 0 and 1, so that neighbors do not appear together. */
function scatter(row: number, column: number): number {
  return Math.abs(Math.sin(row * 12.9898 + column * 78.233) * 43_758.5453) % 1;
}

/** Condenses a character out of dots: nothing before 0, the character itself from 1. */
function morph(character: string, progress: number): string {
  if (progress >= 1 || BLANK.test(character)) {
    return character;
  }
  return progress < 0 ? " " : MORPH.charAt(Math.floor(progress * MORPH.length));
}

/** Centers Snorlax in the sky, from dark to light. Both appear in the wake of a glow. */
function paintScene(theme: Theme, { snorlax, sky, width, elapsedMs }: Scene): string[] {
  const snorlaxWidth = snorlax[0]?.length ?? 0;
  const skyWidth = sky[0]?.length ?? 0;
  const last = snorlax.length + snorlaxWidth - 2;
  const snorlaxStart = Math.floor((width - snorlaxWidth) / 2);
  const skyStart = Math.floor((width - skyWidth) / 2);
  // The sweep starts at the left edge of the sky and ends past the right one.
  const glowAt = (elapsedMs / SWEEP_MS) * 2.15 - 0.35;

  return snorlax.map((line, row) => {
    return Array.from({ length: width }, (_, column) => {
      const drawn = line[column - snorlaxStart] ?? " ";
      const character = BLANK.test(drawn) ? (sky[row]?.[column - skyStart] ?? " ") : drawn;
      const position = (row + column - snorlaxStart) / last;
      const base = mixColors(DARK, LIGHT, Math.min(1, Math.max(0, position)));
      const glow = Math.exp(-(((position - glowAt) / GLOW_WIDTH) ** 2));
      const progress =
        elapsedMs >= SWEEP_MS ? 1 : (glowAt - position) / MORPH_WIDTH - scatter(row, column) / 2;
      return theme.style(morph(character, progress), { fg: mixColors(base, GLOW, glow) });
    }).join("");
  });
}

export default function header(pi: ExtensionAPI) {
  pi.on("session_start", (_event, { cwd, sessionManager, ui }) => {
    ui.setHeader((tui, theme) => {
      const snorlax = readArt("snorlax.txt");
      const sky = readArt("sky.txt");
      const started = sessionManager.getEntries().some(({ type }) => {
        return type === "message";
      });
      // The header must be complete from the start when it cannot change later.
      const animated = !started && tui.terminal.rows >= snorlax.length + MIN_ROWS_LEFT;
      let elapsedMs = animated ? 0 : SWEEP_MS;
      const timer = setInterval(() => {
        // Changing a line that has scrolled off the screen makes Pi wipe the scrollback.
        const fits = tui.render(tui.terminal.columns).length <= tui.terminal.rows;
        if (!fits || elapsedMs >= SWEEP_MS) {
          clearInterval(timer);
          return;
        }
        elapsedMs += FRAME_MS;
        tui.requestRender();
      }, FRAME_MS);

      return {
        dispose() {
          clearInterval(timer);
        },
        invalidate() {
          // Nothing is cached.
        },
        render(width) {
          const directory = theme.style(shortPath(cwd), { fg: LIGHT });
          return [
            "",
            ...paintScene(theme, { snorlax, sky, width, elapsedMs }),
            elapsedMs >= SWEEP_MS ? center(directory, width) : "",
            "",
          ];
        },
      };
    });
  });
}
