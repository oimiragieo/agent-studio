---
name: architecture
description: 'Use when deciding how a system should be put together or reviewing a design: monolith or microservices, where boundaries go, which database or queue, splitting or restructuring a big codebase, or recording why a choice was made (ADR). Covers when to split, ports and adapters, failure and data ownership, safe migration and enforcing boundaries.'
from: ecc/hexagonal-architecture, ecc/architecture-decision-records, ecc/module-governance, ecc/architect, agent-studio/architecture-review, agent-studio/microservices-architect
---

# Architecture

The common mistake is choosing a pattern first and finding reasons afterwards. Start from numbers and from what is hard to undo. Everything else can stay simple and change later.

## Get the forces first

- Find out, or ask: peak requests, data size and growth, how stale data may be, how long it may be down, how much data may be lost, who runs it at night, budget, legal limits. Mark guesses as guesses.
- Read existing decision records and the current structure. A second style beside the first costs more than a slightly worse single style. Depart from the house style only with a reason you can write down.
- Spend the debate on what is hard to undo: data model, identifiers, tenant separation, public interfaces, login provider, language, region. For the rest, pick the familiar option and move on.

## Choose

**Default: one deployable with enforced modules and one database.** Split out a service only for a present, named reason:

| Split when                                                      | Keep together when                                            |
| --------------------------------------------------------------- | ------------------------------------------------------------- |
| A separate team must release on its own schedule                | One transaction covers both                                   |
| Measured load differs a lot and scaling the whole is too costly | Most changes touch both (check the git history)               |
| A crash or breach on one side must not reach the other          | The split follows technical layers, not business capabilities |
| It needs another runtime, such as a GPU                         | The reason is "we may grow"                                   |

User count alone is not a reason to split. Signs you built a distributed monolith: services must be released together, they share tables, or one page needs a long chain of calls. Five services in a row at 99.9% each give about 99.5%.

**Ports (an interface between core logic and the outside)** pay off where there is a slow or paid dependency, a second real implementation, or business rules worth testing alone. Do not wrap loggers or make an interface per class.

- Name the port after what the core needs (`chargeCustomer`), not the vendor. If a vendor type, ORM entity or HTTP status appears in its signature, it is not a boundary.
- Pass in the clock and ID generator when rules depend on them.
- Decide who owns the transaction. Two repositories saved in one use case, each with its own connection, is a silent loss of atomicity.

## Data and failure

- Write one table: each kind of data, its single owner, who holds copies, how stale a copy may be, how it is rebuilt.
- For each dependency, answer three cases: down, slow, and returning wrong data. Slow is usually worse than down, because it uses up threads and connections. Say what the user sees.
- Timeouts: every inner call shorter than the outer one. Retry in one layer only. Three tries at each of three layers is 27 calls to a service that is already struggling.
- Calling an outside service and then saving is unsafe: a crash in between leaves a charge with no record. Save the intent as pending, call with an idempotency key made from it, save the result, and run a job that settles old pending rows.
- Database write plus event: put the event in an outbox table in the same transaction and publish from there. It can be delivered twice, so consumers must ignore repeats.
- Multi-step work across services: let services react to events for up to about four steps, then use a coordinator. Undo steps are new business actions that can fail too.
- Cache: name what invalidates it, and check that the system survives an empty one.

## Change an existing system

1. Pin current behavior with tests at the boundary, odd results included.
2. Take one slice end to end. Prefer code that changes often and does little damage when it breaks.
3. Put a switch in front of it, so old and new can be swapped without a release.
4. Move, compare, then delete the old path. Set the deletion date at the start, or you will maintain both.

Switching the route back does not undo data. If the new path writes a new shape, the old path must be able to read it before you turn the switch on.

## Record the decision

Write a record when the choice is hard to undo, would surprise a newcomer, and had a real alternative. All three. Use the project's existing folder and numbering (`docs/adr`, `doc/adr`, `docs/decisions`). Ask before starting a new one.

```markdown
# 0007: Keep orders and billing in one service

Status: accepted | superseded by 0012 Date: YYYY-MM-DD
Context: the forces, with numbers
Decision: one or two sentences
Rejected: each real alternative, and the reason it lost
Consequences: what gets harder. What would make us revisit this
```

- Never edit an accepted record to say something else. Write a new one and link both ways.
- Two branches often take the same number. Check at merge.
- Recording an old decision afterwards: mark it as reconstructed, keep what history shows apart from what you infer, and let the owner confirm it.

## Enforce the boundary

A boundary that is only a drawing is gone in months. Add an import rule that runs in CI: dependency-cruiser or eslint-plugin-boundaries (JavaScript), import-linter (Python), ArchUnit (Java), `internal/` packages (Go).

## Prove it

- Build the thinnest path through every part, deployed, before filling anything in.
- Take the three most likely future changes and list the files each would touch. If one small change crosses most modules, the boundaries are wrong.
- Add a forbidden import on purpose. CI must fail. Then remove it.
- Stop or slow each dependency in a test environment and compare what you see with your failure answers.
- Load test at expected peak with production-sized data.
- False passes: every test uses fakes, so real mapping and transactions never run. A load test on an empty database. A cycle check that read no files: `npx madge --circular src` skips TypeScript unless you add `--extensions ts,tsx`, so read the count of processed files.
