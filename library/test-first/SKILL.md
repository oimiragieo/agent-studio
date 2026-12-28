---
name: test-first
description: 'Use when building a feature, fixing a bug or changing behavior in code that has or needs tests: write tests first, TDD, add a regression test, make sure this never breaks again, tests pass but the app is broken. Covers a valid failing test, mocks that hide bugs, sandbox versus production paths, property-based tests, and tests that can never fail.'
from: ecc/tdd-workflow, ecc/ai-regression-testing, ecc/test-collaboration, ecc/react-testing, ecc/pr-test-analyzer, agent-studio/tdd, agent-studio/property-based-testing
---

# Test first

The common failure is not a missing test. It is a test written by the author of the code, with the same wrong assumption in it, that nobody ever saw fail.

## Before the first test

- Find the real runner: read the `test` script and one existing test file. The package manager is not the runner. `bun test` starts Bun's own runner; `bun run test` runs the package script, which may be Jest or Vitest.
- Run the suite once and note what already fails, so you do not blame or hide it later.
- Check where the test config points. If it is a shared or production database or API, stop and ask.
- List the behaviors as short sentences, including one refusal or error case. Work through them one at a time. Add new ones to the list, not to the current test.
- Skip test-first for throwaway spikes and pure config. Say that you skipped it.
- Ask the person when the expected result is a business choice (rounding, limits, who may see what). Do not let the code decide it.

## Get a valid failure

1. Write one test through the public entry point, with the real input. For a bug, use the reported input, not an easier one that looks similar.
2. Run only that test. Read the message.
3. It counts only if it fails on the assertion, for the missing behavior. A bad import, a typo or a missing fixture is not a valid failure. If the function does not exist yet, add a stub that returns the wrong value, so that the assertion itself is what fails.
4. If it passes at once, the behavior already exists or the test checks nothing. Find out which before you go on.

## Make it pass

- Write only what this test needs. Then run the tests of the callers, not just this file.
- Do not touch the assertion while making it pass. If the assertion was wrong, say so, fix it, and watch it fail again.
- After three failed attempts, stop patching. The test is too big or the design is wrong.
- Never branch on test mode, hard-code the expected value, or add a production method that only tests call.
- Refactor only when green, and rerun the same tests.

## Traps that produce green lies

- **Two paths, one tested.** Code with a sandbox, demo or mock branch gets a new field in one branch only. Run the same required-fields check against both branches.
- **Field in the response, not in the query.** The response names a new column but the `SELECT` does not fetch it, so it is always `undefined`. Assert on the serialized response, including the new field, with a row where it has a value.
- **Loop over nothing.** Assertions inside `for (const x of rows)` or `if (rows.length)` pass on an empty list. Assert the count first.
- **Missing `await`.** `expect(p).rejects.toThrow()` without `await` can pass whatever happens. In tests that assert inside a `catch`, add `expect.assertions(n)`.
- **Mocking the part under test.** If the assertion is about something the mock returned, delete it. Before mocking a function, list its side effects: the test may need one of them.
- **Partial mocks.** Copy the full shape of a real response. Fields you leave out are the ones that break in production.
- **Stand-in database.** SQLite in place of Postgres or MySQL hides differences in types, constraints and locking. Use the real engine for query tests.
- **Both sides green, still incompatible.** Client tests and server tests with separate hand-written shapes prove nothing about each other. Drive both from one schema and validate the real serialized output against it.
- **Snapshots of markup** get approved without reading. Use them for generated files and serialized output, not for UI.

Mock at the network edge, and make unknown calls fail: with MSW use `server.listen({ onUnhandledRequest: 'error' })`. Fix the clock, time zone and random seed. Wait for a condition, never for a number of milliseconds, unless the timing itself is under test.

## When examples are not enough

For parsers, encoders, normalizers, money math and permission checks, add a property test after the examples pass. Pick from:

- Round trip: `decode(encode(x))` equals `x`. Choose a generator for values the format can hold. JSON drops `undefined` and turns `-0` into `0`, so "anything" fails for reasons that are not your bug.
- Idempotence: normalizing twice equals normalizing once.
- Oracle: the fast version equals a slow, obvious version.
- Closed by default: no malformed input is ever allowed.

A fast-check predicate fails when it throws or returns `false`. An arrow function with braces and no `return` returns `undefined` and always passes. When a run fails, keep the shrunk input as a normal example test.

## How much is enough

- New or changed behavior gets a test. Every fixed bug gets one. Do not back-fill tests for code you are not touching unless asked.
- Use the project's own coverage threshold. Do not invent one, and do not write empty tests to reach it. In Jest the key is `coverageThreshold`, singular; the plural is not a valid option and enforces nothing.
- A flaky test is a failing test. For async, timer or file tests, repeat the run before calling it green.
- If a bug cannot be tested automatically, write the manual check and its result, and say so.

## Prove it

1. Take the fix out and watch the new test fail: `git stash push -- <source paths>`, run the test, `git stash pop`. This needs the source change to be uncommitted and in tracked files.
2. Read the counts, not the exit code. A name filter that matches nothing exits 0 in Jest, Go and Cargo. Look for "0 tests", "no tests to run" and unexpected skips.
3. Run the full suite and compare it with the first run.
4. Diff the test files since the first failure. A weakened assertion, a new `skip` or a wider tolerance needs a reason you can say aloud.
5. For login, permissions and money, break the code on purpose: flip a comparison, delete a check. If nothing goes red, the tests are decoration. A mutation tool (Stryker, mutmut) does this in bulk; limit it to those files.
