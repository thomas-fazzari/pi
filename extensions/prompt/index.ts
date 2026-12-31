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

import { paintRainbow } from "./rainbow.ts";

const BOX_COLOR = parseColor("#414b5c");
// The padding holds a side of the box, a space, the symbol, and a space.
const PADDING = 4;
// Pi reduces the padding of a narrower editor.
const MIN_WIDTH = 2 * PADDING + 1;
// The top edge hides the label when the working status would get fewer columns.
const MIN_STATUS_WIDTH = 24;
const RAINBOW_PHRASE = /make no mistake/iu;
const FRAME_MS = 80;

export class PromptEditor extends CustomEditor {
  private readonly boxColor: EditorTheme["borderColor"];
  private readonly label: () => string;
  private nextFrame: ReturnType<typeof setTimeout> | undefined;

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

    const box = lines.slice(0, bottom + 1).map((line, row) => {
      const inside = row > 0 && row < bottom;
      return inside ? `${side} ${row === 1 ? symbol : " "}${line.slice(3, -1)}${side}` : line;
    });

    return [...this.decorate(box), ...lines.slice(bottom + 1)].map((line) => {
      return truncateToWidth(line, width, "");
    });
  }

  private decorate(box: readonly string[]): readonly string[] {
    if (!RAINBOW_PHRASE.test(this.getText())) {
      return box;
    }
    // Only a render with the phrase schedules the next one.
    // The animation stops without it.
    clearTimeout(this.nextFrame);
    this.nextFrame = setTimeout(() => {
      this.tui.requestRender();
    }, FRAME_MS).unref();
    return paintRainbow(box, performance.now());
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
