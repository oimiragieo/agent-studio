---
name: browser-testing
description: 'Use when checking a website or web app in a real browser: does the button work, test the login or checkout, check it on a phone, click through it before launch, write or fix Playwright end-to-end tests, or find out why they are flaky. Covers safe targets, waiting correctly, dead buttons, screenshots, mobile widths, accessibility, and test runs that pass falsely.'
from: ecc/e2e-testing, ecc/browser-qa, ecc/click-path-audit, ecc/e2e-runner, ecc/react-testing, agent-studio/qa-workflow, noca/verification
---

# Browser testing

A page that loads without errors is not a feature that works. Check the result of each action where it counts: on screen, after a reload, and in the data.

## Before you click

- Know what you are pointed at. Buying, deleting, sending mail or inviting people happens only on a test system with test accounts. A hostname or a variable that says "staging" is not proof: check which database, payment keys and mail service sit behind it. If you cannot tell, stop before the first write and ask.
- On a live site, only look.
- Make sure it is your build. An old server on the same port or a service worker can serve yesterday's code. Look for your change on the page first. In Playwright, `reuseExistingServer: true` tests whatever already uses the port.
- Test the production build at least once before release. Dev mode hides caching, minification and missing-variable problems, and React Strict Mode runs effects twice there.
- Write the list of journeys first, money and login on top. For each, note the starting state and the visible result that means success.

## Walk through it

1. Open the page signed out, signed in, and as a user without permission. Open the deep link directly, not only through the menu.
2. Do the action and check what the label promises. Then reload: is it still there?
3. Break it: empty form, wrong value, very long text, double click on submit, Back after submit, slow network, a failing API. Is there a clear message, and does the typed text survive?
4. Watch the console and the network the whole time. Report failed requests even if the page looks fine. List errors from third-party scripts apart; do not drop them.
5. Look at the empty list, the single item and the long list.

Widths: 320, 375, 768 and 1440 pixels, plus dark mode if there is one. This finds sideways scrolling, but not content cut off by `overflow: hidden`:

```js
document.documentElement.scrollWidth > document.documentElement.clientWidth;
```

A narrow desktop window is not a phone. The on-screen keyboard, `100vh`, touch and Safari behavior need WebKit at least, and a real device for anything important. Say which one you used.

Keyboard: reach and use every control with Tab, Enter, Space and Escape, with visible focus, and with focus moving into and out of dialogs. An automated accessibility scan finds only part of the problems, so never report "accessible" from a scan alone.

## A button that does nothing

When the handler exists, runs and throws no error, read it as a sequence:

1. For each call, list the state it sets and the state it resets. Store actions often clear fields that belong to something else.
2. Look for a later call that undoes an earlier one, an effect that resets the value, a condition that is never true here, an old value captured in a closure, or two requests where the slower one wins.
3. Compare the final state with the button's label. If you changed a shared store action, do this for all of its callers.

Example: `openEditor()` followed by `select(null)`, where `select` also closes the editor. Both work alone; together nothing happens.

## Writing Playwright tests

- Find elements as a user does: `getByRole` with a name, then `getByLabel`. Use a test id when neither is stable. Avoid CSS classes and position.
- Use `await expect(locator).toBeVisible()`. It retries. `expect(await locator.isVisible()).toBe(true)` and `await locator.count()` look once, which makes tests flaky.
- A forgotten `await` before `expect(locator)` may check nothing. Turn on the `no-floating-promises` lint rule.
- Start waiting before you act, or a fast response is missed:

```ts
const saved = page.waitForResponse(
  r => r.url().includes('/api/items') && r.request().method() === 'POST'
);
await page.getByRole('button', { name: 'Save' }).click();
expect((await saved).ok()).toBe(true);
```

- Do not use `networkidle` or `waitForTimeout` as "ready". Polling, analytics and sockets keep the network busy, and silence does not mean rendered. Wait for the thing the user needs.
- `click({ force: true })` hides a real bug: something covers the button.
- Playwright dismisses `confirm()` dialogs unless you handle them, so a delete button seems dead. Register `page.on('dialog', d => d.accept())` first.
- Each test makes its own data under a unique name and can run alone. Sign in once in a setup project and reuse the saved state. That file holds live cookies: keep it out of git.
- Service workers can take requests before `page.route` sees them. Set `serviceWorkers: 'block'` when mocks are ignored.
- Traces, videos and screenshots can show tokens and personal data. Look before you upload them.

## Flaky tests

- Reproduce it: `npx playwright test path/to/file.spec.ts --repeat-each=20 --retries=0`, then again with `--workers=1`. Fails only in parallel: suspect shared data. Fails in both: suspect timing.
- Record with `npx playwright test --trace on`, open `npx playwright show-report`, and read the trace at the failing step.
- Setting a test aside needs a reason, an issue and an owner. If it covers login or payment, check that path by hand until it is back.

## Prove it

- Report per journey: what you did, what you saw, on which address, build, browser and width. Attach a screenshot of the result, not of the start page.
- List what you did not check. With no earlier screenshot to compare against, the visual result is "no baseline", not "pass".
- False pass: a test that failed and then passed on retry still gives exit code 0. Read the "flaky" count, or add `--fail-on-flaky-tests` if your version has it (`npx playwright test --help`).
- False pass: screenshot baselines that were just created or updated. Someone must look at the images. They differ per operating system, so make them where CI runs.
- False pass: the success message appears but nothing was saved. Reload, or read the record back.
- Break the feature on purpose once. The test for it must go red.
- False pass: it was already so before you clicked. Check the state first, and expect it to change.
