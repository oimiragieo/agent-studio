---
name: agent-design
description: Use when building or fixing an AI agent, assistant or automation that calls tools, runs in a loop, or splits work over several agents, and when an agent gets stuck, burns money, says it is done when it is not, or got worse after a change. Covers when one agent is enough, tool contracts, stop rules, independent checks, parallel work and finding the failing layer.
from: ecc/agent-harness-construction, ecc/agentic-engineering, ecc/agent-architecture-audit, ecc/loop-design-check, ecc/autonomous-loops, ecc/team-agent-orchestration, ecc/parallel-execution-optimizer, agent-studio/agent-tool-design, agent-studio/multi-agent-architecture-reference, agent-studio/behavioral-loop-detection, agent-studio/wave-executor, noca/agent-runtime
---

# Agent design

Agents rarely fail for lack of more agents. They fail because the program trusts the model's word: that a tool ran, that the work is done, that this retry will be different.

## Choose the smallest shape

Take the first one that fits:

1. **Plain code**, if the steps are known. Use a model call only for the step that needs judgement.
2. **A fixed chain** of model calls with code checks between them, if the order is known but each step needs a model.
3. **One agent with tools**, if the path depends on what it finds.
4. **Several agents**, only for a reason you can name: independent parts that save real time, reading too large for one context, different permissions, or a reviewer that must not be the author.

Roles such as "architect" and "developer" are not a reason. Each handoff loses detail, and each agent pays again to read the same material. Before choosing 4, measure one agent on the same tasks and compare cost per finished task.

## Decide before writing the loop

- **Done**: a command or query that answers yes or no. Prefer comparison with something the agent cannot edit (a reference file, a total from the source system) over checks it can.
- **Must not**: list it beside "done". With only "all tests pass", deleting the tests is a valid solution.
- **Questions**: settle them before an unattended run. The agent will not stop to ask. It will finish the wrong answer.
- **Not without a person**: money, publishing, deleting, messages to others, permission changes. Enforce it in the tool, not in the prompt.

If no program can judge "done", do not run it unattended. Keep a person in each round.

## Tools

- Two tools the model could confuse will be confused. Merge them, or say in each description when to use the other.
- Give dangerous actions their own narrow tool. A general `run_sql` or `http_request` cannot be permissioned properly.
- Return what the next step needs: ids, paths, counts. Cap the output, and when you cut it, say so and how to get the rest. Silent truncation is read as "that is all there is".
- An error says what was wrong, whether a retry can help, and what to do instead. "Not found" with the path that was tried saves several turns.
- A failed operation and an empty result must look different. So must transport success and operation success: a 200 can carry `ok: false`.
- Writes will be repeated. Take an idempotency key, or make the write naturally repeatable. After a timeout the outcome is **unknown**: read the state back before trying again. Store "sending" before you send, so that a crash also leaves "unknown" behind and not "never happened".
- For a batch, return what succeeded and what failed, item by item.
- "You must call X first" in a prompt is a wish. Make the later tool refuse without the token or state that X produces.

## Stop rules

Every loop needs all of these, in code outside the model:

- A limit on turns, on money and on wall-clock time.
- A no-progress rule. Compare the outside state between rounds (failing tests, open items, diff), not only the actions. Useful starting points: after 3 near-identical calls ask for a new plan, after 5 demand another method, after 8 stop.
- Exceptions for calls that repeat by nature: polling, paging, reading many files. Compare full arguments. Reducing paths to file names makes ten different `index.ts` files look like a loop.
- A retry must carry new information, such as the error or the diff. The same prompt after the same failure is only cost. After three failed repairs, hand over to a person. Let code refuse a new plan that equals the failed one.
- A forced stop ends as **stopped, incomplete**, with what is left. Never record it as completed.
- Warn before the end, not at it. With about 15 percent of the budget left, tell the agent once to save every deliverable and to start nothing new. Runs that hit a limit mostly have the work and never hand it in.
- A reply cut off by the output limit did nothing. Drop it, say that none of its calls ran, and ask for smaller ones. Twice, then stop.

## The checker

- The agent that wrote the work does not approve it. Use a fresh context that receives the requirement and the result, not the author's reasoning.
- Deterministic checks decide first. A model reviews only what they cannot see.
- The builder has no write access to acceptance tests, reference data or the check script. Verify that with a diff after the run.
- One verdict for each requirement: met, unmet or unknown, with the step that shows it. Let code reject a verdict that skips a requirement or cites a step that does not exist or failed.
- Evidence ages. What was seen before the last change to that thing no longer counts.
- A wrong citation is a fault in the report. Fix the report, and do not redo the work.

## Runs longer than one context

- Keep state in files: done, remaining, decisions, evidence. A fresh process per round that reads this file beats one endless conversation.
- Hand over a short record, not raw output: status, what is true now, what was changed and how often, exact values with their source, and what is still unverified.
- Record a unit as done only after its check passes, so a crash resumes there and does not repeat finished effects.
- A summary is second-hand. After a compaction give back the person's own words, the files changed and the open failures from the log, and say where the full log is. Never cut between a call and its result.
- When scripting `claude -p`, exit code 0 means the process ran, not that the task succeeded. Run the tests yourself between steps.
- `--allowedTools` approves tools in advance. It is not a sandbox. For a read-only pass also deny the write tools, and remember that a shell can write.

## Parallel work

- Split by **write surface**: files, tables, branches. Two workers never own the same one. Give each code writer its own git worktree.
- Shared contracts (types, schema, API shape, lockfile) come first, by one worker. Then fan out.
- Keep a feature and its tests in one unit.
- Give each worker its own angle or item. Asking five agents to "be different" returns five similar answers.
- Merge one at a time: rebase, run the tests, land. Send a conflict back with the conflicting diff.
- Never parallel: migrations, deploys, writes to the same rows.
- Check how many results came back against how many you sent. A worker that died returns nothing, and a summary hides that.

## When it misbehaves

First run the exact same input straight against the model, without your wrapper. If that is good, the fault is yours. Follow one bad answer through the layers and stop at the first one where it is wrong:

final prompt as sent, history and memory added, tools offered, tool really executed, tool result as returned, model output, post-processing, what the user saw.

Usual culprits: old memory that outranks a correction by the user, a summary fed back as fact, a hidden retry that rewrites the answer, the same instruction in three versions, a "tool result" the model wrote itself. Remove layers before adding prompt text.

## Prove it

- Keep 10 to 20 real tasks with a checkable end state. Run each several times and report the pass rate, turns and cost per **successful** task.
- Break things on purpose: a tool that errors, one that times out after the write went through, an empty result, an impossible task. The impossible one must end in an honest "could not".
- Trip each limit once and see that it stops and says incomplete.
- False passes: the agent's own summary, a green suite with fewer tests than before, one good demo run, and a log line that says a tool was called without a record on the tool's side.
