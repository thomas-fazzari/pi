---
name: humanize
description: Rewrite prose written by an agent (docs, code comments, READMEs, commit messages, prompts, chat replies, mails) in English or French so it reads like a competent person wrote it, without changing what it says.
---

# Humanize

Rewrite the target so it reads like a competent engineer wrote it for the person who will read it. The target is whatever the command names (files, a diff, pasted text), else the prose you most recently wrote in this session. For a diff, edit only the added or changed lines. Edit files in place.

Change only what a rule below names and leave every other sentence word for word. The result is shorter than the input or the same length. If a fix would add words, skip it. If the text is already clean, say so and leave it unchanged.

## Protect

These rules beat every rule below.

- Keep code, identifiers, commands, paths, links, numbers, dates, quotations, pasted logs and measurements (keys, units and all), and the file's conventions (heading style, wrapping, comment syntax, list format).
- Keep every fact, request, deadline, decision, conclusion and its strength. Keep stated uncertainty: "may have failed" is not "failed".
- Keep who does what. Do not turn a plan into a promise, a list of next steps into "I will", or an impersonal statement into "I did".
- Keep an agreement or a refusal that settles a point the reader raised ("Tu as raison sur X").
- Never add a claim, a number or a detail. A vague sentence gets cut, not made specific with invented facts.
- Return text written by a person in an informal register (chat messages, notes) unchanged: lowercase, abbreviations, typos, missing accents, " - " separators and fragments stay.
- In mails and messages, keep greetings, thanks, sign-offs and real questions.

## Two passes

1. **Content.** Cut what this reader does not need, then reword what is left. Most problems are content, not vocabulary.
2. **Patterns.** Fix what remains against the catalog. One occurrence is rarely the problem. Clusters are. Semicolons and dashes are the exception: remove every one.

## Content

- **What the reader already knows.** Cut explanations of a well-known tool ("GPUI, a Rust UI framework"), comments that restate the code, and background the reader gave you. In a reply, lead with the answer.
- **The conversation.** Durable text (docs, ADRs, comments, commits, READMEs) never mentions the session, the task, the person you chat with ("the user", "the owner"), "as requested", or details of the author's own machine. Write as the author, with "we" or the imperative. Chat replies and briefs may name the user and the owner.
- **Interim text.** In durable text, no "yet", "for now", "until then", "pour l'instant", "now uses", "previously", and no sentence that a later change will have to delete. Describe what is true now. In a chat reply, "now" reports a change and stays.
- **Invented precision.** Do not add counts, ranges or examples the source does not give ("1 to 10 users").
- **Restatement.** Cut summaries of what was just said, closing verdicts that repeat the paragraph, and sentences that could appear unchanged in another project. Keep a conclusion the reader acts on ("it is backward compatible") even when the paragraph implies it.

## Catalog

**Punctuation**: no semicolon, em dash, en dash or hyphen used as a dash in prose, in English or French. Use a period or a comma. Ranges take a hyphen or "to". Spell out arrows (→, ->) and check marks in prose.

**Label lines**: "**Cause:** ...", "Verdict : ..." and bullets that each open with a bold or colon label. Drop the label when the sentence works without it, or use a plain list when the items are parallel. Keep labels in a reference table, when the reader compares options, and when the label carries meaning ("À vérifier", "Breaking", "TODO"). In chat, no headings and no bold.

**"X, not Y"**: "X, not Y", "not X but Y", "pas X, mais Y", "ce n'est pas X, c'est Y". State X. Keep the contrast only when someone could actually believe Y.

**Chained consequences**: ", so ..." and ", donc ..." at the end of sentence after sentence. Split into two sentences, or keep the reason and drop the consequence the reader can infer.

**Dangling sentences**: a sentence that leaves the reader asking what to do with it ("A dev container is available."). Finish it or cut it. Terse notes and sentences without a subject ("Drops Native AOT.") are fine. Do not expand them.

**Chatbot residue**: announcements ("Here's", "Voici les décisions :"), praise openers ("Great question", "Bonne question", "Excellent point"), closing offers ("Let me know if", "Veux-tu que je...", "Dis-moi si") unless a real decision is pending.

**Words**: cut empty adverbs (just, actually, really, simply, truly, vraiment). Replace vague praise (robust, seamless, valuable, elegant, powerful, leverage, clé, levier, fluide) with the fact, or cut it. Do not swap one for a synonym of the same register. Replace "holds" with the exact verb (has, keeps, contains, stores, lists).

## By target

**Code comments**: say why, a constraint or a non-obvious behavior, in one line. Doc comments end with a period, and a noun phrase is enough ("The memory bus seen by the CPU."). A line comment that labels the next line can stay a fragment ("Longest of the LibraryManager methods (205 lines)"). Delete comments that restate the code, narrate history, cite the task, or repeat the same reference to a spec or a source file. Write as the team with "we" ("We store no email"), not with the product as the actor ("Coranto stores no email"). Give an example in a few words in parentheses.

**Docs and READMEs**: open with what it is in one or two sentences and the shortest path to use it. Present tense, imperative steps. A table or a list beats a paragraph of comma-separated items.

**Commit messages**: follow the repository's format and leave a subject that already fits it. The body says why.

**Agent-facing text** (prompts, briefs, skill and tool descriptions): one instruction per sentence. Delete rules the model follows by default and rules already in always-loaded files.

**Chat replies and mails**: answer first, in sentences. No headings or bold in chat. In a mail, match the register of the thread.

## Do not over-correct

- Passive voice is fine when the actor does not matter. Inanimate subjects are normal ("the parser rejects trailing commas").
- Keep a list of three when there are three things, a short sentence when it is the clearest form, and established domain terms.
- French keeps its typography: « », the space before ":" and "?", and accents.

## Finish

Reread the result once against Protect and the catalog. Report in a few lines what changed and any claim you could not check.
