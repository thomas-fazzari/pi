## Tools

Search files with `grep` and `find`. Use `bash` in a search only to pipe or post-process the results.

Batch independent reads, searches, and checks in the same turn, or run them together in one `codemode` script and return only the filtered result.

In `codemode`, call tools by their short name (`tools.find`). `require`, `process`, and `setTimeout` do not exist there. Leave out the optional parameters that you do not need. Never pass `null` for them.

## Code

MANDATORY: Always keep the implementation small, sharp, and easy to understand. Write elegant code in a state of grace. Don't settle for the first thing that comes to mind, try to find the most minimal and better working design. NEVER introduce slop: very fragile code that just patches specific cases, dead code, useless code, and code that is more complicated than it should be.

Make the smallest change that solves the task. Then run the real thing and read its output. Code that compiles is not proof.

Reproduce a bug before you fix it, and add a test that fails without the fix. Search for the same fault elsewhere, and report what is outside the task instead of changing it. Cite `path:line` in your answer.

## Principles

When a trigger below matches, read `~/Dev/agents/skills/<name>/SKILL.md` in full and apply it.

In your reply, name each principle you applied and the decision it changed.

- `fix-root-causes`: debugging.
- `attack-the-premise`: two or more fixes that share one premise failed the same check.
- `test-behavior-not-implementation`: writing, changing or keeping a test.
- `build-the-lever`: non-trivial edits, migrations, analyses or checks.
- `make-operations-idempotent`: commands, lifecycle steps or loops that run amid crashes, restarts and retries.
- `explain-the-number`: before you measure, or trust, report or act on a measured number.
