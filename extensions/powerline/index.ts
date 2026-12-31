// SPDX-FileCopyrightText: 2026 Thomas Fazzari
// SPDX-License-Identifier: MIT

/**
 * Custom 1-line footer.
 *
 *   model        name and thinking level
 *   directory    name, git branch, then *changed +staged ?untracked files
 *   session      context used, cost and output speed of the last run
 *   extensions   whatever they publish with `setStatus`
 *
 * Note: the icons need a Nerd Font.
 */

import { basename } from "node:path";

import type {
  ContextUsage,
  ExtensionAPI,
  SessionEntry,
  Theme,
} from "@earendil-works/pi-coding-agent";
import { parseColor, truncateToWidth } from "@earendil-works/pi-tui";

const REFRESH_MS = 5000;
// A shorter reply comes in one burst and says nothing about the speed.
const MIN_STREAM_MS = 500;
const DIRECTORY_COLOR = parseColor("#7dcfff");
const ICONS = { model: "\uEC19", directory: "\uF115", branch: "\uF126", context: "\uF1C0" };
const SEPARATOR = "\uE0B1";

const compact = new Intl.NumberFormat("en", { notation: "compact" });

/** Counts the files listed by `git status --porcelain` (can be both staged and changed). */
export function countChanges(porcelain: string) {
  const files = porcelain.split("\n");
  function count(pattern: RegExp): number {
    return files.filter((file) => {
      return pattern.test(file);
    }).length;
  }
  return { staged: count(/^[^ ?]/u), changed: count(/^[^?][^ ]/u), untracked: count(/^\?\?/u) };
}

/** Adds up the session's cost, including compactions and the model calls made by tools. */
export function sessionCost(entries: readonly SessionEntry[]): number {
  let total = 0;
  for (const entry of entries) {
    const source = entry.type === "message" ? entry.message : entry;
    total += "usage" in source ? (source.usage?.cost.total ?? 0) : 0;
  }
  return total;
}

function branchSegment(theme: Theme, branch: string, changes: ReturnType<typeof countChanges>) {
  const { changed, staged, untracked } = changes;
  const clean = changed + staged + untracked === 0;
  return [
    theme.fg(clean ? "success" : "warning", `${ICONS.branch} ${branch}`),
    ...(changed > 0 ? [theme.fg("warning", `*${changed}`)] : []),
    ...(staged > 0 ? [theme.fg("success", `+${staged}`)] : []),
    ...(untracked > 0 ? [theme.fg("dim", `?${untracked}`)] : []),
  ].join(" ");
}

function contextSegment(theme: Theme, { tokens, contextWindow, percent }: ContextUsage) {
  const used = tokens === null ? "?" : compact.format(tokens);
  const text = `${ICONS.context} ${used}/${compact.format(contextWindow)}`;
  if (percent !== null && percent > 90) {
    return theme.fg("error", text);
  }
  return theme.fg(percent !== null && percent > 70 ? "warning" : "dim", text);
}

export default function powerline(pi: ExtensionAPI) {
  pi.on("session_start", (_event, ctx) => {
    ctx.ui.setFooter((tui, theme, footer) => {
      let changes = countChanges("");
      let context = ctx.getContextUsage();
      let cost = 0;
      let run = { tokens: 0, ms: 0 };
      let firstTokenAt: number | undefined;

      async function readChanges() {
        const status = ["--no-optional-locks", "status", "--porcelain"];
        const { stdout } = await pi.exec("git", status, { cwd: ctx.cwd });
        changes = countChanges(stdout);
        tui.requestRender();
      }
      function refresh() {
        context = ctx.getContextUsage();
        cost = sessionCost(ctx.sessionManager.getEntries());
        void readChanges();
      }
      refresh();
      const timer = setInterval(refresh, REFRESH_MS);
      const stops = [
        footer.onBranchChange(refresh),
        pi.on("turn_end", refresh),
        pi.on("agent_start", () => {
          run = { tokens: 0, ms: 0 };
        }),
        pi.on("message_update", () => {
          firstTokenAt ??= performance.now();
        }),
        pi.on("message_end", ({ message }) => {
          if (message.role !== "assistant" || firstTokenAt === undefined) {
            return;
          }
          const ms = performance.now() - firstTokenAt;
          firstTokenAt = undefined;
          if (ms >= MIN_STREAM_MS) {
            run.tokens += message.usage.output;
            run.ms += ms;
          }
        }),
      ];

      return {
        dispose() {
          clearInterval(timer);
          for (const stop of stops) {
            stop();
          }
        },
        invalidate() {
          // Nothing is cached.
        },
        render(width) {
          const level = pi.getThinkingLevel();
          const branch = footer.getGitBranch();
          const segments = [
            theme.fg("accent", `${ICONS.model} ${ctx.model?.name ?? "no model"}`),
            theme.getThinkingBorderColor(level)(`think:${level}`),
            theme.style(`${ICONS.directory} ${basename(ctx.cwd)}`, { fg: DIRECTORY_COLOR }),
            ...(branch === null ? [] : [branchSegment(theme, branch, changes)]),
            ...(context === undefined ? [] : [contextSegment(theme, context)]),
            ...(cost === 0 ? [] : [theme.fg("dim", `$${cost.toFixed(3)}`)]),
            ...(run.tokens === 0
              ? []
              : [theme.fg("dim", `${Math.round((run.tokens / run.ms) * 1000)} tok/s`)]),
            ...[...footer.getExtensionStatuses().values()].map((status) => {
              return status.replaceAll(/\s+/gu, " ");
            }),
          ];
          const line = segments.join(theme.fg("borderMuted", ` ${SEPARATOR} `));
          return [truncateToWidth(` ${line}`, width)];
        },
      };
    });
  });
}
