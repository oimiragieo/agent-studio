---
name: spec
description: "Use when a request is vague, big or risky and needs pinning down before building: write a spec, PRD, requirements or acceptance criteria, clarify a feature idea, review someone's spec, or work out what existing code promises. Covers which questions to ask, facts versus guesses, testable criteria, the cases people forget, and handoff."
from: ecc/intent-driven-development, ecc/product-capability, ecc/product-lens, ecc/spec-miner, ecc/plan-prd, agent-studio/ask-questions-if-underspecified, agent-studio/spec-gathering, agent-studio/spec-critique
---

# Spec

The usual failure is a tidy document that repeats the request in more words and fills the gaps with invented business rules. A spec earns its place by exposing the decisions nobody has made yet.

## Is one needed?

- Skip it when the result is clear and easy to undo. State your assumptions in one or two lines and build.
- Write one when it touches money, access, personal data, deletion, stored data or a public interface, when several people or agents build in parallel, or when two sensible readers would build different things.
- If a spec, issue or plan already exists, review that one. Do not start discovery again.

## Read before you ask

- The repository tells you how the system behaves today. It never tells you what the business wants. A limit of 100 found in code is "current behavior", not a requirement. Prices, retention, legal duties, priorities and target users come from the person or from a document they own.
- In an existing issue, read the later comments too. The body is often out of date. "Phase A is done" is a claim until you have seen the evidence.
- Check that every package, endpoint, file and setting the spec names really exists.

## Ask little, and ask well

- At most three questions, in one message, each with your recommended answer. A person should be able to reply "yes to all". Ask one at a time only when the answer decides what the next question is.
- Ask about outcomes ("should this work offline?"), not implementation ("IndexedDB or localStorage?"). You decide the second kind.
- Order by the cost of guessing wrong. First: who may see or do this, what happens to existing data, what cannot be undone, what costs money.
- No answer to a low-risk question: take your default, record it as an assumption, carry on.
- Wait for a real answer when the open choice could lose data, expose data, spend money, break other people's clients or cannot be reversed.
- For a new product idea, ask who exactly has the problem, what they do about it today, and what they have seen that shows it is real. If there is no evidence, write "assumption, to be checked by <method>". Never invent a target such as "50% fewer complaints".

## Write it, one page if you can

1. **Goal**: one sentence about what is different for whom. Not a technology.
2. **In scope**, and **out of scope** with the tempting neighbors named.
3. **Facts** (each with a file path or link), **rules from the person**, **assumptions**. Keep the three apart. This is the part reviewers use most.
4. **Always true**: rules that hold at any moment, such as "stock is never negative" or "a customer sees only their own orders".
5. **Criteria**: three to seven for a normal change.
6. **Open decisions**, each with who decides and what is blocked until then.

A criterion that two people would judge the same way:

```text
AC-2: Export contains only what the user may see
Given: a signed-in user, a filter that matches 3 of their rows
When:  they click "Export CSV"
Then:  a file downloads with a header plus those 3 rows
Must not: include other users' rows, or internal columns
Check: integration test with two users; open the file once by hand
```

- "Must not" is where most security and data bugs are caught. Fill it in, or decide on purpose that there is nothing.
- Replace fast, secure, easy, robust and properly with something observable: "p95 under 300 ms with 100,000 rows on the production plan", "a viewer gets 403 and nothing changes". If only a human can judge it, name the human.
- Leave out file lists, class names and library choices unless they are real constraints. They belong in the plan.

## Cases people forget

Go through this list and keep only what applies:

- Nothing there yet, exactly at the limit, one over the limit.
- The same action twice: double click, retry, refresh after paying.
- Two people changing the same thing at the same moment.
- Failure halfway: what is saved, what does the person see, can they try again?
- Records created before this change, and old clients still running after it.
- Deleting something that other things point to.
- Time zones, month ends, currencies.
- Undo: how is a mistake by the user, or a bad release, reversed?

## Attack it before building

- For each criterion, try to build something that passes it and is still wrong. If you can, tighten it.
- Map both ways. A request with no criterion is a gap. A criterion with no request behind it is scope creep, so cut it or ask.
- Look for pairs of criteria that cannot both be true. They hide in permissions, limits and defaults.

## Specs from existing code

- Start at routes, commands, jobs and public functions. Follow each one level down. Stop after three files in a row that add no new behavior, and list what you did not read.
- Record what callers rely on, not what the docstring says. Give each statement the file and function that enforces it.
- Mark unclear behavior as unclear and do not fix it. Ask which odd behaviors someone depends on, because one person's bug may be another's workflow.

## During the work

- If a criterion turns out to be impossible, mark it revised, say why, and show only what changed. Never weaken one quietly to get a pass.
- Present it in this order: what will be built, what will not, what you assumed, which decisions you need. Do not send a long document and ask "ok?".

## Prove it

- Give the spec alone, without the conversation, to a fresh reader or agent. Ask them to list the tests they would write and what they would have to guess. Each guess is a gap.
- Run each new-behavior check before building. It should fail now. One that already passes tests nothing new, or the feature exists.
- At the end, go through the criteria by ID with the evidence for each. "All tests pass" is not evidence for a criterion no test covers.
- False pass: "looks good" on a long document. Ask directly about the one or two decisions that would hurt most if wrong.
