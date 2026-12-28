---
name: typescript
description: Use when writing or reviewing TypeScript or JavaScript, setting up tsconfig, fixing type errors or "cannot find module", publishing an npm package, working in a monorepo, or using Node, Bun or NestJS. Covers type checks that silently check nothing, ESM and CommonJS, runtime validation, async traps, Turborepo and pnpm workspaces.
from: ecc/typescript-patterns, ecc/bun-runtime, ecc/nestjs-patterns, ecc/typescript-reviewer, agent-studio/typescript-expert, agent-studio/monorepo-and-tooling
---

# TypeScript

Two false beliefs cause most trouble: that the tests or the build check the types, and that a type says something about data that arrives at runtime.

## Look first

- Read the lockfile, the `packageManager` field and the `scripts`. Use that package manager and the project's own typecheck script.
- `npx tsc --version` and `npx tsc --showConfig -p <config>` show what is really in force. Defaults such as `strict`, `types` and `module` have changed between major versions. A sudden "cannot find name 'process'" after an upgrade usually means `types` must be listed.
- Follow the house style on semicolons, `interface` or `type`, and enums. Do not convert as a side effect.

## Does anything check the types?

- Vite, esbuild, swc, Bun, tsx, Vitest and Node's own `.ts` support remove types without checking them. Green tests say nothing about types.
- A root `tsconfig.json` with `"files": []` and `references` checks nothing under `tsc --noEmit`, and exits 0. Use `tsc -b`.
- Tests, scripts and config files are often outside `include`. Check with `npx tsc --listFilesOnly -p <config>`.
- `skipLibCheck` also skips your own `.d.ts` files. Put hand-written types in `.ts`.

## Config choices

- New project: `strict`, `noUncheckedIndexedAccess`, `noImplicitOverride`, `verbatimModuleSyntax`. Add `exactOptionalPropertyTypes` only at the start. It fights many libraries later.
- Existing project: one flag per change, with no behaviour edits in the same commit.
- Code run by Node, or a published library: `module` and `moduleResolution` `NodeNext`, and write `./file.js` in imports. Bundled app: `module: ESNext`, `moduleResolution: bundler`. Do not use `bundler` for a library: it passes here and breaks for Node users.
- `paths` aliases are not rewritten by `tsc`. The types pass, then Node says "Cannot find module '@/...'". Use `imports` with `#` names in `package.json`, or let a bundler do it.
- Recent Node runs `.ts` directly (22.18+ and 23.6+). It ignores `tsconfig.json` and rejects enums, namespaces with values and constructor parameter properties. Set `erasableSyntaxOnly` so the compiler tells you first.

## Types that hold

- Parse at every edge: request, response, env, queue message, `JSON.parse`, database JSON. Infer the type from the schema, so there is only one definition.
- A type predicate (`x is User`) is a cast. The compiler does not check that its body is right.
- `z.coerce.boolean()` and `Boolean()` turn the string `"false"` into `true`. Compare env flags and query values to exact strings.
- `z.object` drops unknown keys silently. Use the strict variant when a misspelled option must be an error.
- `filter(Boolean)` does not narrow. Write `filter((x) => x !== undefined)`, inferred since 5.5.
- States with different fields: a union with a literal `kind`, and a `never` check in the default branch. Not one type with ten optional fields.
- `satisfies` for config objects and lookup tables, so keys and literals stay exact.
- Brand ids or units only where mixing them up is likely and costly, such as cents and euros.
- When an error resists, fix the type at its source. If you must cast, do it once, beside the check that justifies it. Use `@ts-expect-error` with a reason, never `@ts-ignore`.

## Runtime and async traps

- Turn on `no-floating-promises` and `no-misused-promises` from typescript-eslint. They need type-aware linting, and without it they are not running.
- `const a = f(); const b = await g(); await a;` crashes the process if `f` rejects while `g` is pending. Start both inside `Promise.all`.
- `Promise.all` rejects early but cancels nothing. Pass an `AbortSignal` down. Racing against a timer leaves the work running. For fetch use `AbortSignal.timeout(ms)`.
- `Promise.allSettled` never rejects. Count the failures and decide, or a total is quietly too low.
- `setTimeout` above 2147483647 ms (about 24.8 days) fires at once.
- Rethrow with `new Error(message, { cause: err })`.

## ESM, CommonJS and publishing

- ESM can `import` a CommonJS package directly. CommonJS can `require` an ES module in Node 20.19+ or 22.12+ if it has no top-level `await`. In older versions use `await import()`.
- In `exports`, put `types` first in each condition. Shipping both formats can load two copies, which breaks `instanceof` and singletons. Prefer ESM only when your users' Node versions allow it.
- Before publishing, run `npm pack --dry-run`, `npx publint` and `npx @arethetypeswrong/cli --pack .`, then install the tarball into an empty project and import it.

## Monorepos

- Declare each dependency in the package that imports it. Otherwise it works by hoisting and fails in Docker or after a clean install. Link internal ones with `workspace:*`.
- "Types have separate declarations of a private property", or two Reacts: two versions are installed. Look with `pnpm why <pkg>` or `npm ls <pkg>`.
- Turborepo: list every build-time variable in `env` and every output folder in `outputs`. A missing one gives a cache hit with yesterday's values, or an empty `dist`.
- Decide once whether internal packages export source or built files. Mixed, the editor and the build disagree.

## Bun

- `bun test` runs Bun's own runner. `bun run test` runs the script in `package.json`. In a Vitest or Jest project the first gives strange failures or false passes.
- Install scripts of dependencies are blocked unless listed in `trustedDependencies` or, if you set none, on Bun's built-in list. Symptom: a native module is missing after install.
- In CI use `bun install --frozen-lockfile`. Check native add-ons before moving a server from Node.

## NestJS

- `ValidationPipe` with `enableImplicitConversion` makes `?active=false` true. Leave it off and use explicit `@Type` or `@Transform`.
- `whitelist` strips fields without a decorator. Nested objects need both `@ValidateNested()` and `@Type(() => Child)`, or they pass unchecked.
- "Nest can't resolve dependencies" with an `import type` on the injected class, or under a transpiler such as esbuild (Vitest before Vite 8): the decorator metadata is gone. Use a normal import and a compiler that emits it, such as swc.
- `app.useGlobalPipes()` in `main.ts` does not exist in the test app. Register with `APP_PIPE`, `APP_GUARD` and `APP_FILTER`, so tests get the same behaviour.
- `onModuleDestroy` does not run on `SIGTERM` until you call `app.enableShutdownHooks()`.

## Prove it

- Put `const x: number = "a"` in a file you changed, and in a test file. The typecheck must fail for both. Remove it.
- Run typecheck, lint, tests and the production build from a clean install (`npm ci` or the `--frozen-lockfile` form).
- Start the built output the way production does. A dev server hides alias, extension and ESM errors.
- Count new `any`, `as`, `!` and `@ts-` comments in the diff. Each needs a reason.
