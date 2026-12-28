---
name: accessibility
description: Use when building or checking anything people operate, such as forms, menus, dialogs, custom controls, or when asked about keyboard use, screen readers, colour contrast, blind or disabled users, WCAG, ADA or the European Accessibility Act. Covers native elements first, focus, labels and errors, WCAG 2.2 numbers often misread, and manual tests that scanners miss.
from: ecc/accessibility, ecc/frontend-a11y, ecc/a11y-architect, agent-studio/accessibility, agent-studio/accessibility-tester
---

# Accessibility

The common failure is a page that passes the scanner and cannot be used. Scanners find a minority of problems, mostly missing names and low contrast. Whether it works is decided with the keyboard and a screen reader.

## Agree on the target

- Default to WCAG 2.2 level AA. Ask whether a law or contract applies, and which version it names. Many name 2.1 AA, and 2.2 AA covers that apart from one removed criterion.
- Never claim "WCAG compliant" from a scan. Say what you tested, with which tools, on which pages.
- An overlay widget that promises compliance fixes nothing. Fix the markup.

## Use the native element

- `button` for actions, `a href` for navigation, `dialog`, `details`, `select`, `input type="date"`. Each one you rebuild costs keys, focus, name, state and forced-colours support.
- `dialog` opened with `showModal()` makes the page behind it inert, closes on Escape and returns focus. A `div` with `aria-modal="true"` does none of this. If you must use one, set `inert` on the rest of the page.
- For combobox, menu, tabs and tree use a tested headless library, or follow the ARIA Authoring Practices pattern key by key. A listbox that moves a highlight without moving focus or setting `aria-activedescendant` is silent.
- `role="menu"` is for application menus with arrow keys. Site navigation is a list of links with an `aria-expanded` button.
- Wrong ARIA is worse than none. `aria-label` on a plain `div` or `span` is not allowed and often not read. `aria-hidden="true"` on something focusable leaves a silent stop.

## Names, labels, errors

- Every field has a visible label. A placeholder is not one. Set `autocomplete` on personal data and login fields.
- When a button shows text, its accessible name must contain that text, or voice users cannot call it.
- Error: message in text beside the field, `aria-invalid`, and `aria-describedby` pointing to it. On a failed submit, move focus to the first bad field or to an error summary.
- Do not disable the submit button without saying what is missing. Let it be pressed and explain.
- Announce with a live region that is already in the page while empty, then change its text. A `role="status"` element inserted together with its message is often not read. Use `role="alert"` only for what cannot wait.
- `alt` says what the picture does here. Decorative: `alt=""`. A chart needs its data or conclusion in text nearby.

## Focus

- Tab order comes from DOM order. No positive `tabindex`. CSS `order` and grid placement change only what is seen.
- Do not remove outlines. A ring made only of `box-shadow` vanishes in Windows high contrast mode, so add `outline: 2px solid transparent` beside it.
- Sticky headers and cookie bars must not cover the focused element. Set `scroll-padding` on the scroll container.
- After deleting a row, closing a panel or changing route in a single-page app, choose where focus goes. Otherwise it falls back to the body and the reader starts from the top. On a route change update `document.title` and focus the new heading (`tabindex="-1"`).
- Skip link first, and check that it moves focus, not only the scroll position.

## Numbers people get wrong

| Rule                               | AA value                                                                           |
| ---------------------------------- | ---------------------------------------------------------------------------------- |
| Text contrast                      | 4.5:1, no rounding. `#767676` on white passes, `#777` fails                        |
| Large text, 3:1                    | from 24px, or 18.66px bold. Not 18px                                               |
| Control borders, icons, focus ring | 3:1 against what is next to them                                                   |
| Disabled controls                  | exempt                                                                             |
| Target size                        | 24 by 24 CSS px, or enough spacing. Aim for 44 on touch (Apple 44pt, Android 48dp) |
| Reflow                             | no sideways scroll at 320 CSS px, which is 1280px at 400% zoom                     |
| Text resize                        | usable at 200%. Do not disable zoom in the viewport tag                            |

New in 2.2 and often forgotten:

- Everything done by dragging also works with single clicks, for example move up and move down buttons.
- Login needs no memory test or puzzle: allow paste and password managers, including for one-time codes.
- Do not make people type the same data twice in one process; fill it in or offer it.
- Help links stay in the same order on every page.

Also:

- Tooltips shown on hover must also open on focus, close with Escape, and stay open when the pointer moves onto them.
- Colour is never the only signal. Links inside a paragraph need an underline or 3:1 against the text around them plus another cue.
- Safari with VoiceOver drops list semantics when `list-style: none` is set. Add `role="list"` where the count matters.
- Native apps: the label says what it is, the hint what happens, the state on or off. Do not put all three into the label. Test at the largest text size.

## Prove it

1. Unplug the mouse. Complete the main task with Tab, Shift+Tab, Enter, Space, arrows and Escape. You must always see where you are and never get stuck.
2. Do it again with a screen reader: NVDA with Firefox or Chrome on Windows, VoiceOver with Safari on macOS and iOS. Listen for name, role, state and errors.
3. Zoom to 400%, turn on high contrast mode and reduced motion.
4. Scan each state, not only each page: open the menu, show the errors, open the dialog, then run it. With Playwright and `@axe-core/playwright`:

```ts
const { violations, incomplete } = await new AxeBuilder({ page })
  .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
  .analyze();
```

- Name the `wcag22aa` tag. The target-size rule is off by default.
- Read `incomplete` too. Text over images and gradients lands there, not in `violations`.
- False passes: axe in jsdom (it cannot judge contrast or layout), `@axe-core/cli` in CI without `--exit` (it reports problems and still exits 0), a Lighthouse score of 100, and a scan of the login page because the real pages needed a session.
