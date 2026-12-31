// SPDX-FileCopyrightText: 2026 Thomas Fazzari
// SPDX-License-Identifier: MIT

import { getTerminalColorMode, oklchColor, styleText, visibleWidth } from "@earendil-works/pi-tui";

const TURN_MS = 1800;

export function paintRainbow(box: readonly string[], elapsedMs: number): string[] {
  const mode = getTerminalColorMode();
  const turn = (elapsedMs / TURN_MS) * 360;
  return box.map((line, row) => {
    const last = visibleWidth(line) - 1;
    const isEdge = row === 0 || row === box.length - 1;
    return line.replaceAll(/[─│╭╮╰╯]/gu, (character, offset: number) => {
      const column = visibleWidth(line.slice(0, offset));
      // Box characters inside the box belong to the text.
      if (!isEdge && column > 0 && column < last) {
        return character;
      }
      // The hue grows from left to right on the top edge, and from right to left on the bottom edge.
      const angle = (column / last) * 180;
      const hue = (turn + (row === box.length - 1 ? 360 - angle : angle)) % 360;
      return styleText(character, { fg: oklchColor(0.72, 0.2, hue) }, mode);
    });
  });
}
