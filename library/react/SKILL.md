---
name: react
description: Use when writing, reviewing or debugging React components, hooks, forms, state or data fetching, or when a screen re-renders too much, shows old data, loses typed input, loops forever or gives hydration errors. Covers where state belongs, effects, React 19 actions and compiler traps, Zustand and TanStack Query traps, and tests that prove behaviour.
from: ecc/react-patterns, ecc/react-performance, ecc/react-testing, ecc/react-reviewer, agent-studio/react-expert, agent-studio/react-best-practices-vercel
---

# React

Most React bugs are one fact stored in two places and kept equal by an effect. Decide who owns each fact before writing the component.

## First look

- Read `package.json`: the React major version, whether the React Compiler plugin is in the build, and which router, data and form libraries exist. Use those. The compiler is a separate build plugin, not something React 19 turns on.
- Check that `eslint-plugin-react-hooks` runs and that `exhaustive-deps` is on. Read every place that silences it. That is where the stale-value bugs are.

## Where state belongs

| The fact                                                   | Its home                                                           |
| ---------------------------------------------------------- | ------------------------------------------------------------------ |
| Can be computed from props or other state                  | nowhere, compute it while rendering                                |
| Comes from the server                                      | the query library or a Server Component, never copied into a store |
| Should survive reload or be shareable (filters, tab, page) | the URL                                                            |
| One component or a small branch                            | `useState` there, lifted only to the nearest shared parent         |
| Rarely changes, read everywhere (theme, user)              | context                                                            |
| Changes often, read in distant places                      | a store with selectors                                             |

- Context has no selectors: each consumer renders on each change. Split it by how often the values change.
- To reset a form when the record changes, give it `key={record.id}`. Do not copy props into state with an effect.

## Effects

- An effect connects to something outside React. If it only sets state from other state, delete it. If it reacts to a click, move the code into the handler.
- Each effect must survive running twice, because Strict Mode does that in development. If that breaks it, the cleanup is wrong. Do not remove Strict Mode.
- Fetching in an effect needs an `AbortController` or an ignore flag, or a slow old answer replaces the new one. Prefer the query library.
- Objects, arrays and functions created in render are new each time. As a dependency they rerun the effect on every render, and with a state update inside they loop.
- `useEffectEvent` (19.2) reads the latest value without a dependency. Do not list it as one. Do not write `ref.current` during render to get the same result, because the compiler skips such components.

## React 19 traps

- `<form action={fn}>` clears uncontrolled fields when the action finishes, also when it returns a validation error. Return the submitted values and use them as `defaultValue`.
- `useActionState`: return expected errors as state. Throw only for the error boundary. If you call its dispatch outside a form action, wrap it in `startTransition`, or `isPending` does not update correctly.
- `useOptimistic` falls back to the real value when the action ends. If the real data was not refreshed inside the same action, the new row flashes and vanishes.
- `use(promise)` needs the same promise on each render. Create it in a Server Component, a loader or a cache. Created in a client render it suspends again and again.
- `useFormStatus` reads the parent form, so it must be called in a child component inside that form.
- `<Activity mode="hidden">` (19.2) keeps state and DOM but cleans up effects. Subscriptions stop, and a playing video goes on until your cleanup pauses it.
- An inline `"use server"` function is not allowed in a `"use client"` file. Import it from a file that starts with `"use server"`.

## Library traps

- Zustand 5: a selector that returns a new object or array causes "Maximum update depth exceeded". Select single values or wrap it in `useShallow`.
- TanStack Query: every variable the fetcher uses belongs in `queryKey`. `fetch` does not reject on 404 or 500, so throw when `!res.ok`, or the error state never shows.
- With server rendering, create the `QueryClient` per request. One at module level shares users' data. Set `staleTime` above 0, or the browser fetches everything again on load.

## Hydration mismatch

- Usual causes: dates and locale, random ids (use `useId`), `localStorage` or `window` read in render, invalid nesting such as `div` inside `p`, and browser extensions. Reproduce in a clean browser profile first.
- For values only the browser knows use `useSyncExternalStore` with a server snapshot. For the theme, set a class in a small inline script before React loads.
- `suppressHydrationWarning` works one level deep and does not correct the text. Use it for a timestamp, never to silence a subtree.

## Speed

Work in this order and measure before each step:

1. Requests that wait for each other: start them together.
2. JavaScript sent: load heavy editors, charts and maps on demand. Look at the bundle report before guessing.
3. State placed too high: move it down, or pass the expensive part as `children` so that it does not render again.
4. Long lists: virtualize, or use `content-visibility: auto` with `contain-intrinsic-size`.
5. Memoization last. With the compiler on, do not add `useMemo` or `useCallback` by hand. Without it, `memo` works only if every prop is stable.

- The compiler silently skips code that breaks its rules. Check for the Memo badge in React DevTools. To exclude one component use the `"use no memo"` directive.
- A component defined inside another is a new type on each render: inputs lose focus and state is lost.
- "Invalid hook call" after an install usually means two copies of React. Check with `npm ls react`.

## Security

- `dangerouslySetInnerHTML` needs an allowlist sanitizer at that same line. Check the scheme of links that users supply. React 19 blocks `javascript:`, older versions only warn.
- Variables with a public prefix (`VITE_`, `NEXT_PUBLIC_`) are in the bundle for everyone. Hiding a button is not access control.

## Prove it

- Test through roles and labels with `user-event`. Mock the network (for example MSW with `onUnhandledRequest: "error"`), not your own hooks. Cover error, empty and slow answers.
- Set `retry: false` in the test `QueryClient`, or error tests time out. With fake timers pass `advanceTimers` to `userEvent.setup`, or the test hangs.
- "Found multiple elements" across Vitest tests: without `globals: true`, Testing Library does not clean up by itself. Call `cleanup` in `afterEach`.
- jsdom has no layout. Overflow, sticky, drag and real focus need a browser test. Async Server Components need one too.
- In the browser: type fast on a slow network, press submit twice, go back and forward, reload with filters set. The console must be free of warnings.
- Profile a production build. Development mode is slow and renders twice, so its numbers mislead in both directions.
- False passes: a snapshot that was simply updated, a missing `await` before `findBy` or `user.click`, and a test that still passes when you break the component. Break it once and see it fail.
