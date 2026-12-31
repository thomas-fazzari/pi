// SPDX-FileCopyrightText: 2026 Thomas Fazzari
// SPDX-License-Identifier: MIT

import type {
  ExtensionAPI,
  ExtensionUIContext,
  ExtensionUIDialogOptions,
} from "@earendil-works/pi-coding-agent";
import { Text } from "@earendil-works/pi-tui";
import { Type } from "typebox";
import type { Static } from "typebox";

const OWN_ANSWER = "Write my own answer";

const Question = Type.Object({
  question: Type.String({ description: "One self-contained question" }),
  options: Type.Array(
    Type.Object({
      label: Type.String({ description: "Short answer" }),
      description: Type.Optional(Type.String({ description: "What choosing it implies" })),
    }),
    {
      minItems: 2,
      maxItems: 5,
      description: `Likely answers. "${OWN_ANSWER}" is always added, never include it.`,
    },
  ),
});

type Dialogs = Pick<ExtensionUIContext, "input" | "select">;

/** Resolves to the chosen option, the user's own words, or `undefined` when they dismiss the question. */
export async function ask(
  ui: Dialogs,
  { question, options }: Static<typeof Question>,
  dialog: ExtensionUIDialogOptions,
): Promise<string | undefined> {
  const choices = options.map(({ label, description }) => {
    return description === undefined ? label : `${label}: ${description}`;
  });
  const choice = await ui.select(question, [...choices, OWN_ANSWER], dialog);
  if (choice !== OWN_ANSWER) {
    return choice;
  }
  const answer = await ui.input(question, undefined, dialog);
  return answer === undefined || answer.trim() === ""
    ? await ask(ui, { question, options }, dialog)
    : answer;
}

function reply(text: string) {
  return { content: [{ type: "text" as const, text }], details: undefined };
}

export default function askUser(pi: ExtensionAPI) {
  pi.registerTool({
    name: "ask_user",
    label: "Ask user",
    description:
      "Ask the user one multiple-choice question and wait for the answer. They can also write their own answer or dismiss the question.",
    promptSnippet: "Ask the user a multiple-choice question",
    promptGuidelines: [
      "Use ask_user, not plain text, when a decision only the user can make blocks you and its likely answers can be listed.",
      "Never use ask_user for something you can find out yourself.",
    ],
    parameters: Question,
    executionMode: "sequential",
    async execute(_toolCallId, question, signal, _onUpdate, { hasUI, ui }) {
      if (!hasUI) {
        return reply("Nobody can answer in this mode. State your assumption and continue.");
      }
      const answer = await ask(ui, question, signal === undefined ? {} : { signal });
      return reply(
        answer === undefined
          ? "The user dismissed the question. Do not assume an answer."
          : `The user answered: ${answer}`,
      );
    },
    renderCall({ question }, theme, { argsComplete }) {
      return new Text(
        `${theme.bold("ask_user")} ${theme.fg("muted", argsComplete ? question : "")}`,
        0,
        0,
      );
    },
  });
}
