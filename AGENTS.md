# Pi configuration

Run `mise run setup` to deploy this configuration to `~/.pi/agent`.

## Extension rules

Type data so invalid states cannot be constructed, and keep runtime checks at the boundary.

Keep the implementation small, sharp, and easy to understand. Write elegant code in a state of grace. Don't settle for the first thing that comes to mind, try to find the most minimal and better working design. Don't introduce slop: very fragile code that just patches specific cases, dead code, useless code, and code that is more complicated than it should be.

### TypeScript

| Topic                 | Rule                                                                                                                                                                                                                                      |
| --------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Discriminated unions  | Model state variants with a literal `kind` field so impossible combinations cannot exist. Never pack booleans and nullable fields into one bag.                                                                                           |
| Branded types         | Brand primitives with `& { readonly __brand: "Name" }` when raw strings or numbers can be confused. Narrow once with a verifying guard.                                                                                                   |
| Constructive modeling | Encode invariants in the shape (`readonly [T, ...T[]]` for non-empty, `start` plus `durationMs` for a range) instead of repeating runtime guards.                                                                                         |
| Simplest total type   | Keep `readonly T[]` while operations stay total. Strengthen to a non-empty tuple only when the loose type would force `!`, a cast, or a throw.                                                                                            |
| Exhaustive switches   | Add a `default` branch that assigns the value to `const exhaustive: never` so adding a variant fails compilation. When the branches differ only by a value, use a table with `satisfies Record<Kind, Value>` instead.                     |
| Contract-derived      | Import Pi types from `@earendil-works/pi-coding-agent` and derive subsets with `Pick`, `Omit`, `Parameters`, `ReturnType`, or `Awaited`. `Pick` removes nothing at runtime, so build the object field by field before you store a subset. |
| Schemas before guards | Parse an untyped external format with one schema and infer the type from it instead of hand-writing field guards.                                                                                                                         |
| Verifying guards      | Every user-defined type guard (`isX` or `hasX`) must verify its full claim.                                                                                                                                                               |
| Object arguments      | Pass an options object when a function takes multiple positional arguments whose order could be swapped. Skip on hot paths.                                                                                                               |
| Failures              | Return expected failures as a discriminated union, never as an empty value. Throw only for bugs. Catch a throwing API once, at the boundary.                                                                                              |
| Real tests            | Keep tests and offline fakes in `extensions/<name>/tests/` so the extension itself ships production code only.                                                                                                                            |

### Narrowing order

Use the narrowest tool that fits:

1. Discriminated union `switch` or `if` on `kind`.
2. Property check with the `in` operator.
3. `instanceof` for class instances. Store a caught cause as it is instead of formatting `error.message` in every `catch`.
4. Verifying user-defined type guard returning `value is Target`.

When a boundary module must parse untyped input, such as persisted JSON, keep the parsing in that module. Justify the exception with a `// oxlint-disable-next-line <rule> -- <reason>` comment.

## Checks

Run `mise run lint` and `mise run test`. When a lint rule fires, fix the code instead of disabling the rule.
