// SPDX-FileCopyrightText: 2026 Thomas Fazzari
// SPDX-License-Identifier: MIT

import { join } from "node:path";

import { getAgentDir } from "@earendil-works/pi-coding-agent";
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { Type } from "typebox";

import { Matches, Read, Save, SavedSource, Search, read, save, search } from "./library.ts";
import type { Outcome } from "./library.ts";

const namespace = {
  name: "research",
  description: "Save and search public sources in a local library shared across Pi sessions.",
};

function reply<T>(outcome: Outcome<T>) {
  if (outcome.kind === "failed") {
    return {
      content: [{ type: "text" as const, text: String(outcome.cause) }],
      details: undefined,
      isError: true,
    };
  }
  return {
    content: [{ type: "text" as const, text: JSON.stringify(outcome.value) }],
    structuredContent: outcome.value,
    details: undefined,
  };
}

export default function library(pi: ExtensionAPI) {
  const directory = join(getAgentDir(), "research");
  pi.registerTool({
    name: "research__save",
    label: "Save sources",
    namespace,
    exposure: "codemode",
    description:
      "Save original public text by URL, replacing prior copies. Never store private or authenticated material. Returns the number of URLs saved.",
    parameters: Save,
    outputSchema: Type.Integer(),
    async execute(_id, args) {
      return reply(await save(directory, args));
    },
  });
  pi.registerTool({
    name: "research__search",
    label: "Search sources",
    namespace,
    exposure: "codemode",
    description:
      "Search saved titles and text offline with SQLite FTS5. Quote phrases and punctuation. Returns ranked excerpts with URLs and save dates.",
    parameters: Search,
    outputSchema: Matches,
    async execute(_id, args) {
      return reply(await search(directory, args));
    },
  });
  pi.registerTool({
    name: "research__read",
    label: "Read source",
    namespace,
    exposure: "codemode",
    description:
      "Read the saved text of a URL offline. Return only relevant passages from the script.",
    parameters: Read,
    outputSchema: SavedSource,
    async execute(_id, args) {
      return reply(await read(directory, args));
    },
  });
}
