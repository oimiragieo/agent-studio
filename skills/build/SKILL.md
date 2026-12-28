---
name: build
description: Use when someone wants something made, changed, fixed or cleaned up from start to finish - a feature, an app, a bug fix, a refactor - and expects it working, tested and reviewed, not a plan or a draft. Sizes the job first, so that small things stay quick.
argument-hint: what to build or change
---

# Build

What they asked for: $ARGUMENTS

Their request is the go-ahead. Stop to ask only when a wrong guess would be expensive to undo: money, data, something public, or two readings that lead to different products.

## 1. Size it

Take the highest row that anything reaches, say which in one line, and do no more ceremony than it names.

| Size   | Looks like                                                                           | Do                       |
| ------ | ------------------------------------------------------------------------------------ | ------------------------ |
| Tiny   | One obvious edit                                                                     | 4, and run it            |
| Small  | One place, or a new one-file tool, clear once you have read it                       | 4, 5                     |
| Medium | Several files, or one real choice to make                                            | 2, 3, 4, 5               |
| Large  | A whole app, a public contract, a new dependency, or questions you cannot answer yet | All, one slice at a time |

Sign-in, payments, permissions, personal data and database changes are at least medium, however few lines they take.

## 2. Look before you plan

- What does the project already have for this? Send `agent-studio:scout` if it is a big place. Follow its conventions, including the ones you dislike.
- What was decided earlier? `agent-studio:historian` can find out.
- Get the playbooks for the jobs in front of you. They cost nothing until opened:

  ```bash
  node "${CLAUDE_PLUGIN_ROOT}/cli/studio.js" pick "people sign in with a passkey" --limit 5 --json
  ```

  Search once per job, open the `SKILL.md` at each `path` that really fits, and follow it. A project's own skill beats a library one.

## 3. Cut it into slices

Each slice is something a person could use or see, thin enough to finish and merge by itself. The first one goes through every layer, however plainly: that is where the unpleasant surprises are. "All the database work" is not a slice. Neither is something nobody asked for, or a step that only reports.

Write them to `build-plan.md` in the project folder, each with the sentence that will prove it: "a second click on Pay does not charge twice". Tick them off as you go, and note what you decided and why, what you changed outside the project, and exact values that later slices need. If a slice fails and you try again, write what will be different this time. If nothing is, stop and say so. A later session continues from this file. Delete it when everything is done.

## 4. Make it

| Kind     | First move                                                                                       |
| -------- | ------------------------------------------------------------------------------------------------ |
| New      | A test for the sentence that proves the slice, seen failing                                      |
| Change   | Change the old test to say the new thing, seen failing                                           |
| Fix      | Make it happen again, in a test. Cause not clear? `agent-studio:detective`                       |
| Clean-up | Tests that pass before you start. If there are none, write down what it does today and test that |

Then the least code that passes. Run it for real as well: open the page, call the endpoint, use the command. Tests show what you thought of.

Merge each slice before you start the next, the way this project does it.

## 5. Have it looked at

Read your own diff first and delete what the job did not need. Then:

- **Small:** `agent-studio:skeptic`, with the diff and the sentence it should prove.
- **Medium and large:** `/agent-studio:inspect`. Give the skeptic the path of the playbook for this kind of work (`security-review`, `postgres`, `react`), so that it knows where the bodies are usually buried.

Fix what they can demonstrate.

## 6. Hand it over

What they can do now and how to try it, in their words. What you ran and what it showed. What you decided for them. What is not done. Remove branches, temporary files and servers you started.
