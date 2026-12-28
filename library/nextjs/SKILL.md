---
name: nextjs
description: Use when building, debugging, deploying or upgrading a Next.js app, or when pages show old data, one user sees another's data, a build fails that worked in dev, login redirects misbehave, or images are slow. Covers App Router boundaries, server action security, caching with 'use cache' and tags, version 15 and 16 breaking changes, and checks on a production build.
from: ecc/nextjs-turbopack, ecc/react-performance, ecc/react-reviewer, agent-studio/nextjs-expert, agent-studio/next-cache-components, agent-studio/next-upgrade, agent-studio/react-best-practices-vercel
---

# Next.js

Advice for one major version is often wrong for the next, above all on caching. Read the installed version and `next.config` first, and use the docs for that version.

## First look

- Run `npx next --version`, then look for `cacheComponents`, `output`, a `webpack` function, and `app/` or `pages/`.
- Security patch level: React Server Components had a critical remote code execution hole, fixed in December 2025, and earlier middleware could be bypassed. Before other work take the latest patch in the installed release line, and run `npm audit`.
- Stay with the router the project uses. Moving from `pages/` to `app/` is its own project.

## Server and client

- `"use client"` marks an entry point: everything that file imports goes to the browser too. Put it on the small interactive part and pass server content in as `children`.
- Every prop passed to a client component is readable in the page source. Pass the fields it shows, never the whole user record. Put `import "server-only"` in modules that touch secrets or the database.
- In server code call the data function directly. Do not fetch your own `/api` route: it adds a round trip, needs an absolute URL and fails during the build.
- Two awaits in one component run one after the other. Start both and use `Promise.all`, or give each to its own async component inside `Suspense`. Wrap repeated lookups in React `cache()` with plain values as arguments, since a new object each time never hits.
- `next/dynamic` with `ssr: false` is allowed only inside a client component.
- Mutable variables at module level are shared by all users of that server process.

## Actions, auth and errors

- A server action is a public endpoint, even if no visible button calls it. Inside each one: check the session, check the right to this record, validate the input.
- Do not protect data only in `proxy.ts`, `middleware.ts` or a layout. Layouts do not run again on client navigation. Check where the data is read. The proxy is good for quick redirects.
- `redirect()` and `notFound()` work by throwing. Inside `try/catch` they get swallowed, so call them after the block.
- Actions from one client run one at a time. Use them to change data, not to load it.
- `error.tsx` must be a client component and does not catch errors from the layout beside it. `loading.tsx` does not cover a slow await in that layout either.
- Once streaming has started the status is already 200. A `notFound()` under `loading.tsx` then sends 200 with a `noindex` tag, not 404. With `cacheComponents` a request-time `notFound()` does so even without it.

## Caching

First find out which model is active.

- Without `cacheComponents`: from version 15 on, `fetch` and GET route handlers are not cached unless you ask, but a page that reads no request data is still built once and served as a static file. That is why data is fresh in dev and frozen in production. Look at the route table that `next build` prints.
- With `cacheComponents: true` (version 16): data is read on each request unless marked `'use cache'`. The directive needs this flag. `ppr`, `dynamicIO` and the route options `dynamic`, `revalidate` and `fetchCache` are replaced by it.
- "Uncached data was accessed outside of Suspense" means: wrap the part in `Suspense` or cache it. That includes `await params` for paths not listed in `generateStaticParams`.
- Inside `'use cache'` you cannot read `cookies()` or `headers()`. Read them outside and pass in a value. Arguments and captured values become the cache key, so a user id gives one entry per user. Never cache personal data without that id in the key.
- Give each cached read a `cacheLife` and a `cacheTag`. Call `cacheLife` inside the cached function, not at the top of the file.
- After a change, in version 16: `updateTag(tag)` in a server action when the user must see their own change at once, `revalidateTag(tag, 'max')` when slightly old data is fine. `revalidateTag` with one argument is deprecated.
- With several self-hosted instances the default cache lives in each one, and clearing a tag reaches only one. Configure a shared cache handler.

## Upgrading

1. Go one major version at a time, on a branch, with a commit for each step.
2. Run `npx @next/codemod@latest upgrade <target major>` before editing by hand (with no target it upgrades only within the current major). Then search for the comments it leaves where it gave up.
3. Fix by hand, build, test, go on.

- 15: `cookies()`, `headers()`, `params` and `searchParams` are promises. Version 16 removed the temporary synchronous access.
- 16: needs Node 20.9 or later. Turbopack is the default for `dev` and `build`, and a custom `webpack` config stops the build. Port it, or run with `--webpack` for now.
- 16: `middleware.ts` becomes `proxy.ts` with an exported `proxy` function, beside `app/` (inside `src/` if you use that). It runs on Node only. The old name still works but is deprecated, so do not report `proxy.ts` as a mistake.
- 16: `next lint` is gone and `next build` no longer lints. Add an ESLint step to CI, or linting stops without a word.
- 16: every parallel route slot needs a `default.tsx`, or the build fails.
- 16: `images.qualities` defaults to `[75]`. Another `quality` value is moved to the nearest listed one.

## Images, build and hosting

- `next/image` with `fill` needs `sizes`, or phones download the full-width file. Known `width` and `height` prevent layout shift, also on fluid images. Load only the main image early.
- `NEXT_PUBLIC_` values are fixed when the build runs. One Docker image moved from staging to production keeps the staging values.
- `output: "standalone"`: start `node .next/standalone/server.js`, not `next start`, and copy `public` and `.next/static` into it. Missing styles after a deploy mean the copy step was skipped.
- "Failed to find Server Action" after a deploy comes from an old tab or from instances with different keys. Set the same `NEXT_SERVER_ACTIONS_ENCRYPTION_KEY` for all builds.
- Work after the response, such as logs or mail, goes in `after()`. A promise you do not await may be cut off on serverless hosts.

## Prove it

- `npx next build` and then `npx next start`. Caching, prerendering and prefetching differ in dev, so a check in dev proves little.
- Read the route table: is each route static or dynamic as you meant?
- Change a record through the app and through the database. Reload, use a link, and use the back button. Note how long each shows old data.
- Log in as two users in two browser profiles, open the same pages, and search the page source of each for the other's data and for fields that should stay private.
- Call a server action or route logged out, for example by replaying the request from the network panel. It must refuse.
- Check the status of a missing page: `curl -I` (use `curl.exe` in Windows PowerShell) must say 404 (a streamed not-found page says 200, see above).
- False passes: `ignoreBuildErrors` set in the config, a green build with no lint step, and a cache test done by the one user who filled the cache.
