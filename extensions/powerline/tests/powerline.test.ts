// SPDX-FileCopyrightText: 2026 Thomas Fazzari
// SPDX-License-Identifier: MIT

import { expect, test } from "bun:test";

import { countChanges } from "../index.ts";

test("counts staged, changed and untracked files", () => {
  const status = [
    "M  staged.ts",
    " M changed.ts",
    "MM staged-then-changed.ts",
    "A  added.ts",
    " D deleted.ts",
    "?? new-1.ts",
    "?? new-2.ts",
    "",
  ].join("\n");
  expect(countChanges(status)).toEqual({ staged: 3, changed: 3, untracked: 2 });
});

test("a clean repository has no change", () => {
  expect(countChanges("")).toEqual({ staged: 0, changed: 0, untracked: 0 });
});
