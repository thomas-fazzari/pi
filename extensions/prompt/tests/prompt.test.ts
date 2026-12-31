// SPDX-FileCopyrightText: 2026 Thomas Fazzari
// SPDX-License-Identifier: MIT

import { expect, test } from "bun:test";

import {
  ProcessTerminal,
  stripTerminalSequences,
  TuiMainScreen,
  visibleWidth,
} from "@earendil-works/pi-tui";

// The package index exports only the type of this class.
import { KeybindingsManager } from "../../../node_modules/@earendil-works/pi-coding-agent/dist/core/keybindings.js";
import { PromptEditor } from "../index.ts";

function plain(text: string): string {
  return text;
}

function renderText(text: string, width = 20): string[] {
  const selectList = {
    selectedPrefix: plain,
    selectedText: plain,
    description: plain,
    scrollInfo: plain,
    noMatch: plain,
  };
  const editor = new PromptEditor(
    new TuiMainScreen(new ProcessTerminal()),
    { borderColor: plain, selectList },
    new KeybindingsManager(),
    () => {
      return "model · high";
    },
  );
  editor.setText(text);
  return editor.render(width).map((line) => {
    return stripTerminalSequences(line);
  });
}

test("draws a closed box and marks the first line", () => {
  expect(renderText("one\ntwo")).toEqual([
    "╭──────────────────╮",
    "│ ❯ one            │",
    "│   two            │",
    "╰──────────────────╯",
  ]);
});

test("shows the label in the top edge when there is room", () => {
  expect(renderText("one", 44)[0]).toBe(`╭${"─".repeat(27)} model · high ─╮`);
});

test("keeps the box closed when the cursor follows a full line", () => {
  expect(renderText("x".repeat(12))[1]).toBe(`│ ❯ ${"x".repeat(12)}   │`);
});

test("shows the number of hidden lines", () => {
  expect(renderText("line\n".repeat(200))[0]).toMatch(/^╭─+ ↑ \d+ more ─+╮$/u);
});

test("fills the width of any terminal", () => {
  for (let width = 1; width <= 60; width += 1) {
    for (const line of renderText("some text\nmore", width)) {
      expect(visibleWidth(line)).toBe(width);
    }
  }
});
