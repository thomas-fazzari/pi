// SPDX-FileCopyrightText: 2026 Thomas Fazzari
// SPDX-License-Identifier: MIT

/**
 * Site crawls, for searching a whole section (e.g. a library's documentation).
 *
 *   crawl   saves the pages under a URL as Markdown files and returns their list
 *
 * The model greps them in a temporary directory, which keeps them out of the context.
 */

import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";
import { parseEnv } from "node:util";

import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { Text } from "@earendil-works/pi-tui";
import { Type } from "typebox";

import { crawlSite } from "./firecrawl.ts";
import type { Page } from "./firecrawl.ts";

const ENV = join(homedir(), "Dev/pi/.env");
const CRAWL_TIMEOUT_MS = 10 * 60 * 1000;

export function savePages(dir: string, pages: readonly Page[]): string[] {
  return pages.flatMap(({ markdown, metadata: { sourceURL } }, index) => {
    if (markdown === undefined || markdown === "") {
      return [];
    }
    const slug = new URL(sourceURL).pathname.replaceAll(/[^\w.]+/gu, "-").slice(0, 80);
    const name = `${index + 1}${slug}.md`;
    writeFileSync(join(dir, name), `Source: ${sourceURL}\n\n${markdown}\n`);
    return [`${name} ${sourceURL}`];
  });
}

function reply(text: string, isError = false) {
  return { content: [{ type: "text" as const, text }], details: undefined, isError };
}

export default function crawl(pi: ExtensionAPI) {
  pi.registerTool({
    name: "crawl",
    label: "Crawl",
    description:
      "Download the pages under a URL, such as a documentation section, as Markdown files. Returns the directory and the list of files, not their content. PDFs are cut to their first page: use fetch_content for the rest. Each page costs credits.",
    promptSnippet: "Download a whole site section as Markdown files to search",
    promptGuidelines: [
      "Use crawl only when a question needs many pages of one site. Use fetch_content for pages you can name.",
      "After crawl, grep the returned directory and read only the files that matter.",
    ],
    parameters: Type.Object({
      url: Type.String({
        description: "Root of the section. Only pages below this path are followed.",
      }),
      limit: Type.Optional(
        Type.Integer({ minimum: 1, maximum: 100, description: "Most pages, 20 by default" }),
      ),
    }),
    async execute(_toolCallId, { url, limit = 20 }, signal, onUpdate) {
      const key = parseEnv(readFileSync(ENV, "utf8"))["FIRECRAWL_API_KEY"];
      if (key === undefined || key === "") {
        return reply(`FIRECRAWL_API_KEY is missing from ${ENV}.`, true);
      }
      const timeout = AbortSignal.timeout(CRAWL_TIMEOUT_MS);
      const result = await crawlSite(
        { api: "https://api.firecrawl.dev/v2", key, pollMs: 2000 },
        {
          url,
          limit,
          signal: signal === undefined ? timeout : AbortSignal.any([signal, timeout]),
          onProgress({ completed, total }) {
            onUpdate?.(reply(`${completed}/${total} pages`));
          },
        },
      );
      if (result.kind === "failed") {
        return reply(`Crawl failed: ${result.reason}`, true);
      }
      const dir = mkdtempSync(join(tmpdir(), "pi-crawl-"));
      const files = savePages(dir, result.value.pages);
      return reply(
        [`Crawl ${result.value.status}, ${files.length} pages saved in ${dir}`, ...files].join(
          "\n",
        ),
        files.length === 0,
      );
    },
    renderCall({ url }, theme, { argsComplete }) {
      return new Text(`${theme.bold("crawl")} ${theme.fg("muted", argsComplete ? url : "")}`, 0, 0);
    },
  });
}
