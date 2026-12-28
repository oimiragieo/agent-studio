---
name: vue-and-svelte
description: Use when writing, reviewing or debugging Vue, Nuxt, Pinia, Svelte or SvelteKit code, or a Vite build, or when the screen does not update after data changes, a page keeps the previous item, server and browser output differ, or it works in dev but not after deploy. Covers lost reactivity, data loading, server-side leaks, auth placement, Vite traps and type checks.
from: ecc/vue-patterns, ecc/nuxt4-patterns, ecc/vite-patterns, ecc/vue-reviewer, agent-studio/svelte-expert, agent-studio/sveltekit-expert
---

# Vue and Svelte

In both, reactivity follows how a value is read. The typical bug is a value copied out once: the first render is right and later changes never arrive.

## First look

- Read the versions of `vue`, `nuxt`, `svelte`, `@sveltejs/kit` and `vite`. Vue 3.4 and 3.5, Nuxt 4, Svelte 5, SvelteKit 3 and Vite 8 each changed daily syntax or defaults.
- Match the file you are in. New Vue code: `<script setup lang="ts">`. New Svelte 5 code: runes. Do not rewrite an Options API or Svelte 4 component during a small fix.

## Vue

- `ref` by default. `reactive` loses its link when reassigned or destructured.
- Destructured props are reactive from 3.5 on, but only where the compiler sees them. Pass `() => count` to `watch` and composables. Before 3.5 use `props.count` or `toRefs`.
- Composables take `MaybeRefOrGetter` and call `toValue()` inside the `computed` or watcher. Called at the top, it takes a snapshot.
- In an async function, call composables and lifecycle hooks before the first `await`. After it the component instance is lost. The top level of `<script setup>` is the exception.
- From one item page to the next the same component is reused and `onMounted` does not run again. Watch `() => route.params.id`, or put a `key` on the page.
- `v-if` and `v-for` on one element: in Vue 3 `v-if` runs first and cannot see the item. Filter in a `computed`.
- Async watcher: cancel the old request with `onWatcherCleanup` (3.5) before the first `await`, or with the `onCleanup` argument.
- Pinia: destructure state with `storeToRefs`, actions directly. A setup store must return every ref, or devtools and server rendering miss it, and it has no `$reset`. Setting one field directly is fine. Put changes to several fields in an action.
- Vue Query: put the ref itself in `queryKey`. With `.value` the key never changes.
- Large data that you only replace: `shallowRef`. Changing it in place then shows nothing.
- Vue Router keeps the old scroll position on a new page unless you define `scrollBehavior`.

## Nuxt

- `useFetch` or `useAsyncData` for what the page shows, `$fetch` for clicks and submits. A bare `$fetch` in setup runs on the server and again in the browser. `useFetch` inside a click handler is wrong as well.
- The `useAsyncData` key must contain what varies: `` () => `user:${id.value}` ``. A fixed key shows the previous record.
- In Nuxt 4 `data` is shallow. Replace `data.value`, or pass `deep: true`.
- Shared state is `useState` or Pinia. A `ref` at module level is shared by all visitors on the server.
- Server-side `$fetch` does not send the visitor's cookies. Use `useRequestFetch()`. The symptom: logged out on reload, logged in after a click.
- Never set `swr`, `isr` or `cache` in `routeRules` on a route whose output depends on who asks. A rule for all of `/api/**` usually does.
- `runtimeConfig.public`, `app.config` and everything `useFetch` returns are in the page source. `pick` and `transform` cut the payload.
- Validate in server routes with `readValidatedBody` and `getValidatedQuery`. Route middleware protects the view, not the API.

## Svelte 5

- Compute with `$derived`, not with an `$effect` that assigns state. Effects are for things outside Svelte and do not run on the server.
- `const { post } = data` in a page keeps the first post when moving to the next one. Write `const post = $derived(data.post)`.
- Runes outside components work only in `.svelte.js` and `.svelte.ts` files. A module cannot export a `$state` variable that it reassigns. Export an object or a getter.
- `$state` tracks plain objects and arrays, not `Map`, `Set` or class instances. Use `svelte/reactivity` or `$state` class fields. Pass `$state.snapshot(x)` to outside libraries, and use `$state.raw` for large data that you only replace.
- A child can change a prop back in the parent only with `$bindable`. Prefer a callback prop.
- Events are attributes (`onclick`), and modifiers such as `|preventDefault` are gone. Call it in the handler.

## SvelteKit

- Do not check login only in `+layout.server.ts`. Page loads run in parallel with it, and it does not run again on each navigation. Check in `handle` in `hooks.server.ts`, or in every `load` and action, and pass the user in `event.locals`.
- `+page.ts` also runs in the browser. Secrets and database calls belong in `+page.server.ts`, with secrets from `$app/env/private` (SvelteKit 3, declared in `src/env.ts`) or `$env/static/private` and `$env/dynamic/private` (SvelteKit 2).
- Use the `fetch` given to `load`. It carries cookies and avoids a second request in the browser.
- State at module level on the server is shared between users. Use `locals`, or context with `setContext`.
- Form actions: return `fail(400, { values, errors })` without passwords, and fill the fields again. Without `enhance` (`{@attach enhance()}` from SvelteKit 3.7, `use:enhance` before) the page reloads fully. With your own callback, call `update()`, or nothing refreshes.
- `redirect()` and `error()` throw. Keep them out of `try`, or rethrow.
- `+error.svelte` does not catch errors from the `load` of the layout beside it. Those go one level up.
- "Cross-site POST form submissions are forbidden" behind a proxy with the Node adapter: set `ORIGIN`. Do not switch the check off.
- `{@html}` and `v-html` need a sanitizer. For JSON-LD, build the object, then `JSON.stringify(x).replace(/</g, '\\u003c')`. Joining strings breaks on quotes and lets script in.

## Vite

- `vite build` does not check types.
- `VITE_` values are public. `loadEnv(mode, root, '')` loads every variable, so never pass its result to `define`.
- After a deploy, open tabs ask for deleted chunks ("Failed to fetch dynamically imported module"). Keep old assets for a while, send `index.html` with `no-cache`, and reload once on the `vite:preloadError` event.
- Paths in the config: `fileURLToPath(new URL('./src', import.meta.url))`. `.pathname` breaks on Windows and with spaces.
- Vite 8 bundles with Rolldown, and the object form of `manualChunks` no longer works. Check the migration guide before copying old chunk settings.
- The dev proxy does not exist in production. Plan the real route or CORS.
- In a container the dev server needs `server.host: true`.

## Prove it

- Types: `npx vue-tsc --noEmit`, `npx nuxi typecheck` or `npx svelte-check`. If the root `tsconfig.json` has only `references`, `--noEmit` checks nothing and passes. Use `npx vue-tsc -b`.
- Build, then `npx vite preview` (Nuxt: `npx nuxi preview`). Go through the app there, not only in dev.
- Open item A, click to item B, go back, reload on B. Content, title and form fields must follow each time.
- Load the page with JavaScript off: main content is present and SvelteKit forms still submit. With it on, the console has no hydration warnings.
- Open the page as two users and search each page source for the other's data.
- False passes: `createTestingPinia` replaces actions with empty stubs unless `stubActions: false`, and a test that changes state without `await nextTick()` or `flushSync()` checks the old screen.
