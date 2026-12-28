---
name: documentation
description: 'Use when writing or fixing docs: a README, setup guide, how-to, API reference, runbook, architecture page or diagram, or when the docs are out of date, scattered or contradict the code. Covers one owner per fact, commands that really run, finding stale pages after a change, generated sections, Mermaid traps, and testing with a fresh reader.'
from: ecc/living-docs-governance, ecc/docs-governance, ecc/doc-updater, ecc/update-docs, agent-studio/readme, agent-studio/doc-generator, agent-studio/doc-coauthoring, agent-studio/diagram-generator
---

# Documentation

Generated docs tend to be plausible and untested: a command nobody ran, an option the code does not have, a second copy of something explained elsewhere. Write less, and run everything you write.

## Before writing

- Name the reader and what they do next: install it, fix it at night, decide on it, call it. One page serves one of these.
- Look for the page that already covers it. Update that one. Ask before adding a new top-level document or moving things around.
- Read the code for behavior. Issues, old docs and comments tell you what someone intended. If they disagree with the code, say so. It may be the code that is wrong.
- Take version requirements from the manifest or CI, never from memory.

## One owner per fact

Every fact lives in one place and other pages link to it. Four jobs are often mixed up:

| Job     | Holds                                                    | Keep out                  |
| ------- | -------------------------------------------------------- | ------------------------- |
| Rules   | What contributors must do                                | Status, long explanations |
| Map     | What exists, where, who owns it                          | Health, history           |
| Status  | What works, what is blocked, what was removed on purpose | Structure                 |
| History | Decisions and why                                        | A copy of the git log     |

These are jobs, not file names. Use the files the project has. If deleted code keeps coming back, list it under status with the reason and its replacement.

## README

1. Two sentences: what it is, and who it is for.
2. What must be installed first, with versions.
3. The shortest path to a visible result, with the expected output.
4. Links to everything else.

A long feature list or claims like "blazing fast" before the first command lose the reader. Say what it does not do, if people will assume it does.

## Commands and examples

- Run each command and paste the real output. If you could not run it, say so next to it.
- Say which shell it is for when it matters. `export X=1` and a trailing backslash fail in PowerShell.
- Make placeholders obvious (`<your-project-id>`) and say where to find the value.
- Environment variables: compare the names the code reads with the names in `.env.example`, in both directions. Never open or copy a real `.env` into docs.
- Prefer samples pulled from files that CI compiles or tests. A pasted sample is out of date after the first rename.

## Runbooks

Write for someone tired who has never seen the system. Each step has the command, what they should see, and what to do if they see something else. Put the warning before the dangerous command, not after it. Include how to undo it and who to call.

## Keeping it true

- Change the docs in the same change as the code.
- After a rename or removal, search all docs for the old name: flags, variables, paths, menu labels. `git grep -n "old-name" -- "*.md" "*.mdx"`. Screenshots do not show up in a search, so check them by eye.
- Age is a poor sign of staleness. A page is suspect when the code it describes changed after it did.
- Do not add "last updated" lines by hand. Git knows, and a fresh date looks like a check that nobody made. For a snapshot, write the version or commit it was checked against.
- Generated sections: put start and end markers around them, never edit inside, and leave the text outside alone. In CI, regenerate and fail if `git status --porcelain` prints anything. `git diff --exit-code` alone misses new files.

## Diagrams

- Draw one only when the relations are the point. Sequence for who calls whom over time, state for a life cycle, ER for tables, flowchart for the rest. A tree of folders is a list.
- Stay under about 20 boxes. Beyond that, make an overview and a detail diagram.
- Label the arrows. An unlabeled arrow can mean calls, contains, sends or depends on.
- Mermaid traps: a node named lowercase `end` breaks a flowchart. Text with brackets or parentheses needs quotes, as in `A["Save (draft)"]`. A target starting with `o` or `x` right after `---` turns into a circle or cross arrow, so add a space.
- To switch a theme on a live page, keep the source text. After rendering, the element holds an SVG, not the diagram.

## Writing with someone

- Agree on the outline and on what readers should be able to decide or do. Then draft it whole or in sections, as they prefer.
- Offer two options only where the direction is really open. Do not present a menu for every section.
- Edit in place and keep their voice. Do not reprint a long page to show one changed sentence.
- Mark what you do not know as a question to a named person. Do not cover it with smooth text.

## Prove it

- Follow the guide literally in a fresh clone in an empty folder, or a clean container. Type only what is written.
- Give only the page to a fresh reader or agent. Ask what it is for, what they would do first, and what they would have to ask. Compare that with what you meant.
- Check links from the folder of the page, not from the root, with their `#section` parts.
- Render the page and its diagrams where people will read them.
- False passes: it works on your machine because the tool, the login or the database was already there. A link in the wrong upper or lower case works on Windows and macOS and breaks on Linux and GitHub. A link checker that skips `#` parts.
