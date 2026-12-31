// SPDX-FileCopyrightText: 2026 Thomas Fazzari
// SPDX-License-Identifier: MIT

import { expect, test } from "bun:test";

import { ask } from "../index.ts";

const QUESTION = {
  question: "Which database?",
  options: [{ label: "SQLite", description: "one file" }, { label: "Postgres" }],
};

function user(picks: (number | undefined)[], typed: (string | undefined)[] = []) {
  return {
    select: async (_title: string, options: string[]) => {
      const pick = picks.shift();
      return await Promise.resolve(pick === undefined ? undefined : options.at(pick));
    },
    input: async () => {
      return await Promise.resolve(typed.shift());
    },
  };
}

test("returns the chosen option with what it implies", async () => {
  expect(await ask(user([0]), QUESTION, {})).toBe("SQLite: one file");
  expect(await ask(user([1]), QUESTION, {})).toBe("Postgres");
});

test("the last choice lets the user write their own answer", async () => {
  expect(await ask(user([-1], ["DuckDB"]), QUESTION, {})).toBe("DuckDB");
});

test("leaving the text field empty or cancelling it goes back to the options", async () => {
  expect(await ask(user([-1, -1, 1], [undefined, "  "]), QUESTION, {})).toBe("Postgres");
});

test("dismissing the question gives no answer", async () => {
  expect(await ask(user([undefined]), QUESTION, {})).toBeUndefined();
});
