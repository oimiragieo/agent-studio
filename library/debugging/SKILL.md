---
name: debugging
description: 'Use when something is broken, crashes, gives a wrong result, stopped working, works on one machine but not another, or fails only sometimes, and when an earlier fix did not help. Covers proving which code runs, reproducing, ranking causes, git bisect, flaky and order-dependent tests, safe logging, when to stop guessing, and how many clean runs prove a fix.'
from: agent-studio/debugging, agent-studio/smart-debug, agent-studio/advanced-debugging, agent-studio/troubleshooting-regression, ecc/agent-introspection-debugging, ecc/orch-fix-defect
---

# Debugging

The usual mistake is a plausible fix for a cause nobody confirmed. No fix until you can say what happens, where, and which observation proves it.

## First, check the ground

- **Is your code even running?** Add an obvious marker or a deliberate `throw` on the path and look for it. If it does not appear, the problem is a stale build, an old server on the port, another copy of the package, the wrong folder or the wrong branch.
- Read the first error, not the last. Later ones are often fallout. Read the "caused by" chain to its end.
- Get the exact case: input, account, time with time zone, version, browser. If a person reported it, ask for these before guessing, and ask what they expected to see.
- Reproduce it with one command or one short list of steps. If you cannot, collect more evidence. Do not "fix" it on theory and call it done.
- On live systems, only read. Restarting may clear the symptom and the evidence, so save logs and state first.

## Narrow it down

- **It used to work:** let git find the commit.

  ```bash
  git bisect start <bad> <good>
  git bisect run <command that exits 0 when good, 1 when bad>
  git bisect reset
  ```

  Exit code 125 skips a commit that cannot be built. Keep the test script outside the repository or untracked, so that checkouts do not change it. If no commit is guilty, compare the lockfile, environment variables, flags, data, certificates and the runtime version.

- **It works elsewhere:** list every difference between the working and the broken case, including the ones that "cannot matter". Halve the list each time.
- **Several parts involved:** record what goes in and what comes out at each boundary, run once, and find the first boundary where the value is wrong. Work only on that part.
- **A bad value deep in the stack:** walk up the callers until you find where it was born. Typical: an empty string passed as a path or `cwd` quietly means the current folder.

## Rank causes, then test

1. Write down at least three causes, each with an observation that would rule it out. One idea is an anchor, not a diagnosis.
2. Run the cheapest check that separates the top two. One variable at a time.
3. Undo every experiment that did not help before the next. Leftover "maybe" changes become the next bug.
4. Tag temporary logs with one unique word, for example `DBG7F3`, so that they can all be found again. Log before the risky call, not after it. In tests write to stderr, because loggers are often muted.
5. Never print secrets. Log whether a value is set, not the value. In a shell use `echo "${TOKEN:+set}"`. The common `${TOKEN:+set}${TOKEN:-unset}` prints the token itself.

| Symptom                               | Check first                                                                                                   |
| ------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| Button does nothing, no error         | A later call in the same handler, or an effect, resets the state the first call set                           |
| Value is always `undefined`           | The query or serializer never included the field                                                              |
| Fails only in the full test run       | Another test leaves state behind. Run it alone, then with half of the files before it, and halve again        |
| Fails only in CI                      | File name case, time zone, locale, missing env var, fewer cores, install from the lockfile                    |
| `ECONNREFUSED`                        | Wrong port or host, service not up yet, `localhost` meaning IPv6 on one side, or meaning the container itself |
| 429 or growing timeouts               | Your own retries. Count the requests                                                                          |
| File is "missing" right after writing | Different working folder, or a write nobody awaited                                                           |
| Traces do not join between services   | The trace header is not forwarded. Fix that before studying the logic                                         |

## Failures that come and go

- Measure the rate first: run it in a loop and write down failures out of runs.
- Raise the rate before you hunt: more parallel runs, a slower CPU, an added delay at the suspected gap.
- Adding logs can hide a timing bug. If it vanishes when you log, treat that as evidence for a race.
- Put a request or run id in every log line and compare failing runs with passing ones. What is only in the failing ones?

## Fix it

- Fix it where the bad value is born. Add a second guard only where the damage would be serious, such as deleting files or taking money.
- These are not fixes: a longer timeout, a `sleep`, a retry, an added `?.`, an empty `catch`, a disabled test. Use one only if the cause is outside your control, and write that reason beside it.
- Write the failing test first, with the reported input. Then make one small change, with no clean-up in the same commit.
- Search for the same mistake elsewhere. It is rarely there only once.

## When to stop

- The same command failed twice with the same message: do not run it a third time. Change what you look at.
- Three fixes failed, or each fix moves the problem: the design or your model of it is wrong. Stop, write down what is known and what was ruled out, and take the choice to the person.
- "It went away" is not a cause. Say "not reproduced, cause unknown", and leave a log line that will catch it next time.

## Prove it

1. The original steps now work, not just the unit test.
2. The new test fails without the fix and passes with it.
3. For a failure that hits a share `p` of runs, you need about `3 / p` clean runs to be fairly sure. One in 20 needs about 60. Three clean runs prove nothing there.
4. The full suite is no worse than before.
5. `git grep -n DBG7F3` finds nothing. `git status` shows no stray files, and `git stash list` no forgotten stash. `git grep` skips untracked files, so check those too.
6. You can explain every symptom that was reported. If one is left over, there is a second bug.
