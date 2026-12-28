---
name: api-design
description: "Use when designing, changing or reviewing an API: REST endpoints, GraphQL schema, webhooks, a contract between frontend and backend, or connecting to another company's API. Covers lists and paging, errors, retries and duplicate requests, what counts as a breaking change, versioning, OpenAPI contracts, and connectors that fit the codebase."
from: ecc/api-design, ecc/contract-first, ecc/api-connector-builder, agent-studio/api-development-expert, agent-studio/graphql-expert, agent-studio/graphql-pro, agent-studio/api-designer, agent-studio/dynamic-api-integration, noca/controller-errors
---

# API design

Naming and verbs are the easy part. APIs go wrong on what is left unsaid: what null means, what happens on a retry, and which changes break someone.

## Before designing

- Copy the house style. Read two recent endpoints for error shape, field case, paging and 400 versus 422. Consistency with them beats every preference below.
- Start from what each consumer must show or do, not from the table. Returning the database row makes every column a public promise.
- If consumer and provider are built or released separately, keep one machine-readable contract (OpenAPI, Protobuf, AsyncAPI, JSON Schema). Change it first, and generate types and mocks from it. If both ship in one commit, a shared type is enough.

## Fields

- IDs are strings. JavaScript rounds integers above 2^53, and converting after the database driver has already rounded does not bring the digits back.
- Money is integer minor units plus a currency, or a decimal string. Never a float. Not every currency has two decimals.
- Times are RFC 3339 with an offset. A birthday or due date is a plain date, not midnight UTC.
- Say what absent, null and empty each mean. In a partial update, absent means leave alone and null means clear. Check that your validator can tell them apart; many defaults cannot.
- OpenAPI 3.1 writes nullable as `type: [string, "null"]`. The 3.0 keyword `nullable: true` has no effect there. Check which version your generator supports first.
- Accept only listed fields for writing, sorting and filtering. Binding the body to the model lets a caller set `role`. Free sorting leaks hidden columns and runs without an index.

## Errors

- Give each a stable `code` for programs, a message for people, the field it concerns, and a request ID. With no house style, use `application/problem+json` (RFC 9457, which replaced 7807). Say in the body whether a retry can help. For a timeout the honest answer is "unknown", with a way to look it up.
- For another customer's object return 404, the same as for a missing one. 403 confirms that it exists.
- Work that takes longer than a request: 202 with a status URL.
- Batch calls: state whether all succeed or each item has its own result.

## Repeats and collisions

- Any POST that creates, charges or sends takes an `Idempotency-Key`. Claim it first, under a unique constraint per caller and with a hash of the body. Save the response together with the effect. Same key with another body: 422. Same key still running: 409. Say how long keys live.
- Two editors on one record: use an `ETag` with `If-Match`, or a version field, and refuse the stale write. Otherwise the last save silently wins.
- Webhooks you send: sign the raw body with a timestamp, include an event ID, and document that events may repeat and arrive out of order.

## Lists

- Every list has a page size with a maximum the server enforces. Adding paging later is a breaking change.
- Use a cursor for anything that grows. Offset is fine for small admin tables that need page numbers.
- Sort by a unique order, such as `(created_at, id)`, and compare both in the cursor. Sorting by date alone skips or repeats rows with equal times.
- Precision trap: Postgres stores microseconds and a JavaScript `Date` keeps milliseconds. A cursor passed through `Date` skips or repeats rows.
- A cursor is user input. Validate it, and tie it to the filter and sort it was made with.
- Fetch one row more than the limit to know if there is a next page. Make a total count optional, since it can cost more than the page.

## Changing a live API

Adding an endpoint, an optional input or a response field is normally safe. These break clients and are often missed: a new enum value, a field that can now be null, stricter validation, a different default, sort order or error code, a lower page limit.

- Tell clients from day one to ignore unknown fields and to handle unknown enum values.
- Add the new, move callers, watch who still uses the old, then remove it. Do not make a v2 for something you can add.
- `Sunset` takes an HTTP date. `Deprecation` (RFC 9745) takes `@` plus Unix seconds, not `true`.
- Protobuf: never reuse a field number. Reserve it.

## GraphQL

- Worth it when several clients need different shapes of connected data. For one frontend you own, plain endpoints are less work.
- Errors usually arrive with status 200, so monitoring by status code misses them.
- A failing non-null field blanks its parent, up to the whole response. Mark non-null only what you can guarantee.
- Create batch loaders per request. A shared one leaks data between users. The batch function must return results in the order of the keys, one for each.
- A depth limit does not stop wide queries. Limit cost, cap list arguments, and count aliases: one request can hold hundreds of login attempts.
- Check permissions in the business layer, since the same object is reachable by many paths. Hiding introspection is not access control.

## Connecting to someone else's API

- Read the two newest connectors in the codebase and follow them, including the registration step, config schema and tests.
- Retry only network failures, 429 and 5xx, and only calls that are safe to repeat. Obey `Retry-After`, add jitter, and set a total time limit. Other 4xx will not improve.
- Page until the API says there is no next page. A short page is not always the last. Some APIs return 200 with an error in the body.
- When a token expires, let one request refresh it while the others wait.
- Build test fixtures from real recorded responses with secrets removed. Documentation examples are often wrong.

## Prove it

- Validate real serialized responses against the contract, errors and empty lists included. By default JSON Schema allows extra fields, so a leaked column passes. Forbid extras in tests.
- Compare contracts in CI: `oasdiff breaking old.yaml new.yaml --fail-on ERR`, or `buf breaking --against ".git#branch=main"`. Without `--fail-on`, oasdiff reports breaks and still exits 0.
- Send the same create twice, then twice at the same moment, with one key. Count the rows.
- Page through rows that share a timestamp while inserting more. Every original row must appear exactly once.
- Request another user's object by ID, on each route and method.
- False pass: both sides pass their own tests against their own mocks. Run one real call end to end.
