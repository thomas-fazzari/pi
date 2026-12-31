## Tools

Search files with `grep` and `find`. Use `bash` in a search only to pipe or post-process the results. In `codemode`, call tools by their short name (`tools.find`). `require`, `process`, and `setTimeout` do not exist there. Leave out the optional parameters that you do not need. Never pass `null` for them.

## Research

Search first, then read only the sections you need. Prefer the primary source. Stop when the question is answered. Cite the source of each claim. Say when sources disagree, and mark what you infer.

## Code

Keep the implementation small, sharp, and easy to understand. Write elegant code in a state of grace. Don't settle for the first thing that comes to mind, try to find the most minimal and better working design. Don't introduce slop: very fragile code that just patches specific cases, dead code, useless code, and code that is more complicated than it should be.

Make the smallest change that solves the task. Then run the real thing and read its output. Code that compiles is not proof.

Reproduce a bug before you fix it, and add a test that fails without the fix. Search for the same fault elsewhere, and report what is outside the task instead of changing it. Cite `path:line` in your answer.
