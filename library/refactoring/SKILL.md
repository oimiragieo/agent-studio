---
name: refactoring
description: 'Use when cleaning up, simplifying, renaming, moving, splitting or merging code, removing dead code or duplicates, or modernizing old code without changing what it does. Covers pinning current behavior, finding hidden references that tools miss, safe order of steps, false duplicates, async and module migrations, and showing that nothing changed.'
from: ecc/change-impact, ecc/refactor-cleaner, ecc/code-simplifier, ecc/orch-refine-code, ecc/inherit-legacy-style, agent-studio/de-sloppify, agent-studio/legacy-modernizer
---

# Refactoring

A refactor that "also fixes a small thing" is no longer a refactor, and nobody can check it. Keep behavior identical, bugs included, and report the bugs apart.

## Decide first

- Name the gain in one sentence: what becomes easier to change next. If you cannot, do not start.
- Stay inside what was asked. Write down other mess; do not clean it.
- Ask the person before you change anything outsiders depend on: public functions of a package, URLs, API fields, command flags, file formats, database columns, event names.
- Do not start on top of uncommitted feature work, or just before a release.

## Pin the behavior

1. Run the tests and get a green start. If they are red, record which ones.
2. See whether tests reach the code you will move. If not, write tests that record what it does today, odd results included. Use real inputs.
3. No good place for tests? Save the output of the old code for a set of recorded inputs, then compare the new output byte for byte.

Behavior is more than return values. It includes error types and messages, the order of calls and writes, `null` versus `undefined` versus missing, rounding, sort order of equal items, log lines that alerts read, and when work happens.

## Find every reference

"Find references" and dead-code tools miss names used as text. Search for the bare name, without quotes or path, in the whole repository including config and templates:

- Dynamic imports, dependency injection, reflection, decorators, plugin lists.
- Files found by name: routes, migrations, commands, test globs.
- `package.json` `exports`, `bin` and `scripts`; CI files, Dockerfiles, bundler aliases.
- Mock and patch paths in tests, such as `jest.mock("./old")` or `patch("pkg.old.fn")`.
- Names stored outside the code: queued job names, pickled class paths, cache and `localStorage` keys, analytics events, translation keys, CSS classes. Old data still carries the old name after you deploy.

For JavaScript and TypeScript, `npx knip` reports unused files, exports and dependencies in one run. It is only as good as its entry points: configure those first, and treat a very long list as a config error. Read the list before you use its auto-fix.

## Work in this order

1. Remove dead code first, so you do not refactor what will go. Dependencies, then exports, then files. Build and test after each group.
2. Move or rename in a commit that changes nothing else.
3. Restructure in small steps, green after each, one kind of change per commit.
4. Go from modules nobody depends on toward the shared ones. For a risky shared one, put the new code behind the old signature, move the callers, then delete the old.
5. For names or formats that others use: add the new one, move everyone, remove the old one in a later release. Never all in one deploy.

## Traps

- **False duplicates.** Diff the two copies line by line before merging. A small difference is often a real rule for one case. If the merged version needs a flag to tell the callers apart, keep two.
- **Unused but alive.** Feature-flag branches, an import that exists for its side effect (CSS, polyfill, registration), code called only by a customer. Run `git log -S<name>` to see why it came.
- **Deleting logs.** In a command-line tool `console.log` is the output. `console.error` in a `catch` may be the only trace of a failure. Remove only what was added for debugging.
- **Callback or sync to async.** A thrown error becomes a rejected promise, and callers that do not `await` lose it. `array.forEach(async ...)` does not wait. Work that ran at once now runs later, so state may have changed in between.
- **CommonJS to ES modules.** `__dirname` and `require` are gone, relative imports in Node need the file extension, and tests can no longer stub an export by assigning to it.
- **Swapping a library for native code.** Lodash accepts `null` where native methods throw. Moment objects change in place; most replacements return new values, so a call whose result is ignored now does nothing.
- **Case-only renames** (`Button.tsx` to `button.tsx`). Windows and macOS usually hide a wrong import; Linux CI fails. Use `git mv`, and fix the imports in the same commit.
- **Style drift.** In old code follow the majority pattern of that folder, not your own taste. If two patterns are about equal, ask which one wins. Copy the structure of a model file, not its bugs.
- **Clever shortening.** Fewer lines is not the goal. Inline a wrapper with one caller; do not add a layer for a future caller.

## Prove it

- The same tests pass, and their assertions did not change. Only imports and names may differ. If an expected value had to change, behavior changed: stop and say so.
- `git diff -M --color=always --color-moved=dimmed-zebra <base>` dims moved lines. Read everything that is not dimmed.
- Build and start the real thing once. Type checks and unit tests do not see routes, templates, config or packaging.
- Compare the public surface before and after: exported names, routes, command help, package contents (`npm pack --dry-run`).
- False pass: a mock still points at the old path or at a re-export, so it replaces nothing or the wrong thing. Break the new code on purpose and see a test go red.
- False pass: the tests never touch the moved code. Check coverage for those files, not the total.
- Report what you removed and how you know it was unused, plus the bugs you found and left in place.
