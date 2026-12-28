---
name: codebase-onboarding
description: 'Use when starting on unfamiliar or inherited code: understand this repo, explain how it works, find where something happens, take over a legacy project, write a CLAUDE.md or guide for newcomers, or match the existing style. Covers reading order, search traps that hide code, git history, which pattern to copy, and checking that your map is true.'
from: ecc/codebase-onboarding, ecc/code-explorer, ecc/inherit-legacy-style, ecc/brownfield-retrospective, ecc/code-tour, ecc/repo-scan, agent-studio/project-onboarding, agent-studio/codebase-exploration
---

# Codebase onboarding

The typical bad result is a tour of folder names, taken from the README and never checked. What helps is one real path traced end to end, commands that ran, and a list of what is still unknown.

## Aim first

Ask what the understanding is for: one change, a takeover, a guide for others. For one change, trace that path and stop. Map everything only when asked to.

## Reading order

1. Instructions: `CLAUDE.md`, `AGENTS.md`, `CONTRIBUTING`.
2. CI config. It holds the build and test commands that really run. The README holds the ones that ran once.
3. Manifest and lockfile. The lockfile tells you the package manager. Two lockfiles is a question for the team.
4. Deploy config and entry points. They show which of several similar folders is live.
5. One request or command, from entry to storage and back. Include a write and an error path, since that is where the real rules are.
6. The tests of that path, as examples of use.

Set a limit of about ten files read closely, and note `path:line` for each finding as you go. Over about 500 source files, map one area at a time.

## Search traps

An empty search is evidence only if the search works. First run it on something you know exists.

- ripgrep skips hidden and ignored files, so `.github` is invisible. Add `--hidden -g "!.git"`, and `--no-ignore` for generated code.
- In ripgrep, "or" is `a|b`. The grep form `a\|b` looks for a literal bar and finds nothing, with no error.
- `-l` prints file names only. Leave it out when you want the signatures.
- "No callers" does not mean dead. Look for routes by string, dependency injection, decorators, event names, reflection, templates, config, scheduled jobs and other repositories.
- Before editing a file, check whether it is generated or vendored: a header comment, the ignore file, a codegen script. Change the source instead.

## Ask the history

Check `git rev-parse --is-shallow-repository` first. In a shallow clone, all of this misleads.

Files that change most, which is where the work and the risk are:

```bash
# macOS, Linux, Git Bash
git log --since="12 months ago" --format= --name-only | sort | uniq -c | sort -rn | head -30
```

```powershell
git log --since="12 months ago" --format= --name-only | Group-Object -NoElement | Sort-Object Count -Descending | Select-Object -First 30
```

- Why does this line exist? `git blame -w -C <file>`, then read the whole commit and its pull request.
- When did this text appear or vanish? `git log -S"text" --oneline -- <path>`.
- What was tried and undone? `git log -i --grep=revert --oneline`.

## Which pattern to copy

- In old code the most common pattern is often the one being left behind. Look at what recent, reviewed commits use, and copy from one or two of those files.
- Note the choices a linter does not catch: order inside a file, how loading and errors are represented, where shared helpers live, how tests are named and set up.
- Copy the structure, not the bugs.
- If two patterns are both recent and both common, ask the person which one wins, with a path for each. Do not ask about a handful of leftovers.

## Running it safely

- Check where the default config points before starting anything. A dev script may use a shared database.
- Installing can run the repository's scripts and, depending on the package manager version, its dependencies' scripts. In a repository you do not trust, read them first or use `npm ci --ignore-scripts`.
- Run the tests before any change and write down what already fails, so you are not blamed for it and do not hide it.

## Taking over a legacy area

- Take one slice, at most about 15 files or 2,000 lines, not the whole repository. Without a named slice, propose two or three of the most changed areas.
- Look first and fix later. Fixes made during the audit destroy your before picture.
- Keep one list: gap, `path:line`, harm, size of the fix, status. A gap you cannot point at is an opinion. "Won't fix" needs its reason.
- Separate what the history shows from what you guess about intent. Ask someone who was there.

## Writing it down

- In chat: what it does, how one request flows, where to change what, the commands, the surprises, the unknowns. Readable in two minutes.
- In an instructions file, keep only what a newcomer would get wrong: commands with their odd flags, rules no tool enforces, places not to touch. Aim for under 100 lines. Do not list folders with obvious names or repeat the linter.
- If the file exists, merge into it and say what you changed. If the project uses `AGENTS.md`, a `CLAUDE.md` containing `@AGENTS.md` avoids two copies.
- Write "could not determine" where that is the truth.
- For a CodeTour `.tour` file, leave out `ref` or point it at a commit that contains every file. For a pull request that is the PR branch, because on the base branch the new files do not open. Anchor by `pattern` when lines move often.

## Prove it

- Predict, then check. Pick a small change, name the files and the test it would affect, then look.
- Break one line on the path you traced. The test you named should fail. Put the line back. If nothing fails, your trace is wrong or the path is untested, and both are worth knowing.
- Run the documented setup in a fresh clone in another folder.
- False passes: a suite that ran zero tests or skipped most of them. A setup that works only because of a local `.env`, a global tool or a database that already exists.
