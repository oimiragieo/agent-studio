---
name: inspect
description: Use when a feature, fix, page or document looks finished and matters enough to be sure, before merging or handing it over, or when someone asks for an audit, a thorough review or "is this really done". Sends independent agents to use it, look at it and attack it, fixes what they prove, and repeats until a fresh pair of eyes finds nothing.
argument-hint: what to inspect (default - the latest change)
---

# Inspect

What to inspect, if they said: $ARGUMENTS

You made it, so you cannot see it. Others look, you check what they say, and only someone new can call it done.

## 1. Say what it promises

Write three to seven sentences someone could prove wrong: "a second click gets you off the train", "a mistyped option is refused". Take them from the request, not from the code. Note the exact commit or files. Number them, and use the person's words where you can: a promise you reworded is one you may have shrunk.

## 2. Send the ones that fit

At the same time, each knowing only what it needs, and never your reasoning or another's findings:

Give the skeptic the **Prove it** part of the playbook for this kind of work as well (`/agent-studio:pick` finds it). Those are ways to check, not extra promises.

| Agent                   | When                | Give it                                                   |
| ----------------------- | ------------------- | --------------------------------------------------------- |
| `agent-studio:skeptic`  | Always              | The promises, the diff, how to run it                     |
| `agent-studio:newcomer` | Someone will use it | A way in and a goal. Not how it works                     |
| `agent-studio:eye`      | It has a face       | Screenshots, wide and phone, of every state you can reach |

For a small change the skeptic alone is enough: a full round with three agents costs real time and money.

Do not edit what they are looking at until all of them have answered.

## 3. Judge what comes back

A finding counts when it shows a way to make it happen. Make it happen yourself. What you cannot reproduce goes in the report as unconfirmed, and is not fixed on faith. If it happens and nobody knows why, send `agent-studio:detective`.

Give every numbered promise its own verdict: **held**, **broken** or **unknown**, with the command or picture that shows it. It has to be newer than the last change to that part. A promise without evidence is unknown, however likely it is. When only the evidence is wrong or missing, get the evidence. Do not redo the work.

## 4. Fix the kind, not the case

Write the failing test first, then the smallest fix. Then search for the same mistake elsewhere: a second one means the fix belongs in shared code. A third patch to one check means its design is wrong, so replace it.

## 5. Go round again

Send a **new** skeptic at the fixed version, without the earlier findings. It is done when that one breaks nothing. Stop after three rounds whatever happens, and say what is still open: more rounds find less and invent more.

## Report

What was promised and what held, what was wrong and is fixed (with its test), what is still open or unconfirmed, and which agents really answered. An agent that failed or said nothing is not a yes.
