// SPDX-FileCopyrightText: 2026 Thomas Fazzari
// SPDX-License-Identifier: MIT

/**
 * Rounded input box.
 *
 *   ❯             takes the color of the thinking level, or of bash mode
 *   top edge      working status, number of lines hidden above, model and thinking level
 *   bottom edge   number of lines hidden below
 */

import { CustomEditor } from "@earendil-works/pi-coding-agent";
import type { ExtensionAPI, KeybindingsManager } from "@earendil-works/pi-coding-agent";
import { parseColor, truncateToWidth, visibleWidth } from "@earendil-works/pi-tui";
import type { EditorTheme, TUI } from "@earendil-works/pi-tui";

const BOX_COLOR = parseColor("#414b5c");
// The padding holds a side of the box, a space, the symbol, and a space.
const PADDING = 4;
// Pi reduces the padding of a narrower editor.
const MIN_WIDTH = 2 * PADDING + 1;
// The top edge hides the label when the working status would get fewer columns.
const MIN_STATUS_WIDTH = 24;

export class PromptEditor extends CustomEditor {
  private readonly boxColor: EditorTheme["borderColor"];
  private readonly label: () => string;

  constructor(tui: TUI, theme: EditorTheme, keybindings: KeybindingsManager, label: () => string) {
    super(tui, theme, keybindings, { paddingX: PADDING, embedWorkingStatus: true });
    this.boxColor = theme.borderColor;
    this.label = label;
  }

  override setPaddingX(): void {
    // Ignore the `editorPaddingX` setting, because the padding holds the sides of the box.
  }

  protected override renderTopBorder(width: number, hiddenLineCount: number): string {
    const label = ` ${this.label()} `;
    // The two corners and the dash after the label take 3 columns.
    const free = width - 3 - visibleWidth(label);
    const edge =
      free < MIN_STATUS_WIDTH
        ? super.renderTopBorder(width - 2, hiddenLineCount)
        : super.renderTopBorder(free, hiddenLineCount) + label + this.boxColor("─");
    return this.boxColor("╭") + edge + this.boxColor("╮");
  }

  protected override renderBottomBorder(width: number, hiddenLineCount: number): string {
    const edge = super.renderBottomBorder(width - 2, hiddenLineCount);
    return this.boxColor("╰") + edge + this.boxColor("╯");
  }

  override render(width: number): string[] {
    // Pi sets `borderColor` from the thinking level or bash mode. The box keeps its own color.
    const symbol = this.borderColor("❯");
    const { borderColor } = this;
    this.borderColor = this.boxColor;
    const lines = super.render(Math.max(width, MIN_WIDTH));
    this.borderColor = borderColor;

    const side = this.boxColor("│");
    // Pi draws the autocomplete menu below the bottom edge.
    const bottom = lines.findIndex((line) => {
      return line.startsWith(this.boxColor("╰"));
    });
    return lines.map((line, row) => {
      const inside = row > 0 && row < bottom;
      const boxed = `${side} ${row === 1 ? symbol : " "}${line.slice(3, -1)}${side}`;
      return truncateToWidth(inside ? boxed : line, width, "");
    });
  }
}

export default function prompt(pi: ExtensionAPI) {
  pi.on("session_start", (_event, ctx) => {
    const { ui } = ctx;
    function boxColor(text: string): string {
      return ui.theme.style(text, { fg: BOX_COLOR });
    }
    function label(): string {
      const level = pi.getThinkingLevel();
      const model = ui.theme.fg("accent", ctx.model?.name ?? "no model");
      return `${model}${ui.theme.fg("dim", " · ")}${ui.theme.getThinkingBorderColor(level)(level)}`;
    }
    ui.setEditorComponent((tui, theme, keybindings) => {
      return new PromptEditor(tui, { ...theme, borderColor: boxColor }, keybindings, label);
    });
  });
}
