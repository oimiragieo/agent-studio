---
name: security-review
description: "Use when asked to check code, a change or a live site for security holes: 'is this safe', 'can this be hacked', before launch, before merging work on login, payments, uploads, webhooks or an API. Covers what to read first, which findings are real, other users' records, leaked keys, public files, and scans that pass without looking."
from: ecc/security-review, ecc/web-perimeter-owasp-2025-audit, ecc/security-bounty-hunter, ecc/security-reviewer, ecc/rails-security, ecc/nuxt, agent-studio/security-architect, agent-studio/medusa-security
---

# Security review

Two things go wrong most: a long list of theoretical issues that hides the one hole that matters, and a clean scanner run reported as "secure". A finding is a path: who sends what, through which code, to what damage.

## Settle first

- Review only what the person owns or is allowed to test. On a live site, read and look. No destructive payloads, no password guessing, no load.
- Ask, if the repo does not say: what would hurt most if it leaked or changed (money, health data, other customers' files), and whether real users are on it now.
- Decide the scope: a diff, one feature, or the whole app. State it in the report, with what you did not look at.

## Read in this order

1. List every way in: routes, server actions, webhooks, uploads, queue consumers, cron, websocket channels, admin tools, old API versions. Get the list from the router or build output, not from the docs.
2. For each one, write who may call it and where the code checks that. An empty cell is the first finding.
3. Follow input to the dangerous calls: SQL strings, shell, file paths, HTML output, outbound URLs, redirects, deserializers, templates.
4. Then configuration and dependencies.

## Where the real holes are

- **Another user's record.** Logged in is not allowed. `find(id)` without the owner or tenant in the query is the most common serious bug. Check lists, search, exports, file links and counts too, not only the detail page.
- **Extra fields.** The request body goes straight into create or update, so a caller sets `role`, `price`, `user_id` or `verified`. Accept a named list of fields. Return a named list too, or the next column added leaks by itself.
- **Checks that give up.** Ask of each check: if the user lookup times out, or the signing secret is not set on this server, does the request still get through? It must be refused.
- **Raw fragments in a safe query builder.** Sort column, sort direction and table name cannot be passed as parameters. Map them through a fixed list. `%` and `_` in a `LIKE` search need their own escaping.
- **Server fetches a URL from the user.** Checking the hostname text is not enough: DNS can point to a private address, and a redirect can go there later. Check the address actually connected to, on every hop, and block private, link-local and cloud metadata ranges.
- **Webhooks.** Verify the signature over the raw bytes, before JSON parsing, with a constant-time compare. Then make the handler safe to run twice. Senders do repeat.
- **Uploads.** The file type and name come from the attacker. Detect the type from content, decode and re-encode images with a pixel limit, pick the stored name yourself, and serve from another origin or with `nosniff`. SVG and HTML can run scripts.
- **Money and stock.** Read, check, write in separate steps lets two requests both pass. Use one conditional update or a row lock. Take prices from the server.
- **Links from users.** Escaping does not stop `javascript:` in an `href`. Allow `http` and `https` only.
- **Jobs and sockets.** They run without the request's login. Pass ids and check ownership again inside.
- **Cached private pages.** A CDN that stores a logged-in response hands it to the next visitor. Send `Cache-Control: private, no-store` on personal responses and test with two accounts.

## Keys and secrets

- Any variable with a public prefix (`NEXT_PUBLIC_`, `VITE_`, `runtimeConfig.public` and similar) ends up in the browser. So does anything passed from a server component or loader as page data. Search the built output, not only the source.
- `git log --all --full-history -- .env` shows whether the file was ever committed. A key that was ever pushed must be revoked. Rewriting history does not un-leak it.
- Report a found secret by file, line and kind. Never print the value, not even part of it.
- Some browser keys are meant to be public. The question is then what the key allows, for example whether database row rules are on.

## A look from outside

This needs only plain requests to the person's own site.

- Fetch `/.git/HEAD`, `/.git/config`, `/.env`, `/.npmrc` and one `.js.map`. A 403 on `/.git/` proves nothing if `/.git/HEAD` answers. A 200 also proves nothing: many apps return the home page for every path, so look at the body.
- Send a made-up `Origin`. If it comes back in `Access-Control-Allow-Origin` together with `Access-Control-Allow-Credentials: true`, any site can read the data of a logged-in user, wherever cookies are sent cross-site. A plain `*` on public data is fine.
- `'unsafe-eval'` in the content policy stays dangerous even when nonces are used. `includeSubDomains` in HSTS breaks every subdomain without HTTPS, and preload takes months to undo, so ask before adding either.
- Do not test cache poisoning on a live shared cache. Use staging.
- This view cannot judge access rules, sessions or injection. Say so.

## Decide what counts

Report it if you can name the attacker, the request and the damage. Drop or downgrade: fixture keys, `eval` in a local tool, fixed shell commands, MD5 used as a checksum, a missing header with no consequence.

- **Stop the release:** someone outside can get data, money, code execution or another account.
- **Fix soon:** needs a second condition that is likely to happen.
- **Note:** hardening. Keep to a few lines.

Each finding: place, how it is abused, what is lost, the smallest fix, how to check the fix. Put the fix in the code that all callers share, and look at what else calls it. Lead with the worst one in plain words.

## Prove it

- For every serious finding, a test or request that succeeds before the fix and is refused after it. Keep it in the test suite. Also run the normal use, so the fix did not lock out real users.
- Do the access checks with two ordinary accounts. Testing as admin hides everything.
- Scanners that pass without looking: `semgrep scan` exits 0 with findings unless you add `--error`, and it skips ignored files and test folders by default. `eslint-plugin-security` does nothing until its rules are enabled. A tool that is not installed can look like "no findings". Plant one known-bad line and see it caught, then remove it.
- "No findings" is only true with the scope next to it: what was read, what was run, what was not checked.
