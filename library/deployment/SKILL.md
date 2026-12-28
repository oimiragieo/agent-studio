---
name: deployment
description: 'Use when putting a website, shop, API or app online, choosing where to host it, connecting a domain, setting up CI/CD with GitHub Actions, or releasing and rolling back safely. Covers small-site hosting choices, CI cost and minutes, database changes during a release, canary and feature flags, platform traps, and checks after going live.'
from: ecc/deployment-patterns, ecc/canary-watch, ecc/uncloud, agent-studio/vercel-deploy, agent-studio/cloudflare-workers, agent-studio/cloud-run, agent-studio/gitops-workflow, agent-studio/feature-flag-management
---

# Deployment

A release is finished when the new version is seen working at the public address and you know the exact command that brings the old one back.

## Ask first

- Is it commercial? Some free plans forbid that.
- Does it need a server that is always on, a database, scheduled jobs, file uploads or websockets?
- Who owns the domain and the hosting account? It should be the person, not you or a contractor.
- What does an hour offline cost? That decides how much machinery is worth it.

## Where to host something small

| Needs                                        | Choose                                                 | Watch out                                                                                     |
| -------------------------------------------- | ------------------------------------------------------ | --------------------------------------------------------------------------------------------- |
| Static pages, portfolio, docs                | Cloudflare or Netlify                                  | A contact form needs a form service or one function                                           |
| Static, open source, code on GitHub          | GitHub Pages                                           | No server code or custom headers, not meant for a shop. Private repositories need a paid plan |
| Next.js with server features                 | Vercel                                                 | The free plan is for non-commercial use                                                       |
| API or site with a normal server process     | A container platform (Cloud Run, Fly, Render, Railway) | Free tiers often sleep, so the first visit is slow. The disk is usually wiped on each deploy  |
| Several small apps, SQLite, jobs, websockets | One small server with Compose and Caddy                | You own updates and backups                                                                   |
| A few servers, no wish for Kubernetes        | Uncloud or similar                                     | Young tooling. Pin the version                                                                |
| Shop                                         | A hosted shop product first                            | Custom checkout means payment, tax and refund work                                            |

Prices, limits and terms change: read the current page before you promise a cost. SQLite or uploads on a wiped disk look fine until the second deploy. Serverless functions with Postgres run out of connections, so use the provider's pooler address.

## Pipeline

- Build once, tag with the commit, and move that same artifact from staging to production. A rebuild for production is an untested version. On Vercel, promoting a preview rebuilds it with production settings. To test the exact build, use `vercel --prod --skip-domain`, then `vercel promote`.
- Order: checks, build, migrate (additive only), deploy, smoke test, then shift traffic.
- Put production behind a protected environment with an approval if a bad release hurts.
- Deploy jobs need a `concurrency` group with `cancel-in-progress: false`. Cancelling half a deploy is worse than waiting.
- Expose the commit id at a `/version` address or in a meta tag. Without it you cannot tell an old cached page from a failed release.
- Validate environment variables at start and refuse to boot if one is missing.

## GitHub Actions cost and traps

- Standard runners are free for public repositories. Private ones use up minutes: every job is rounded up to a full minute, Windows costs more than Linux, and macOS far more. Ten 20-second jobs cost ten minutes, so merge small jobs.
- `on: [push, pull_request]` runs everything twice for a branch with a pull request. Use `pull_request`, plus `push` on `main` only.
- For test workflows set `concurrency: { group: "${{ github.workflow }}-${{ github.ref }}", cancel-in-progress: true }`.
- Set `timeout-minutes`. The default is 360, so one hung job can eat six hours.
- Run other operating systems on main or nightly, not on each push, unless the product is a desktop or command-line tool.
- Artifacts are kept 90 days by default and storage is billed. Set `retention-days: 7`.
- A required check whose workflow is skipped by `paths` stays pending and blocks the merge forever. Filter inside the workflow, and require one final job with `if: always()` that fails unless every needed job succeeded or was skipped on purpose. A job skipped by `if` counts as passed.
- Set `permissions: contents: read` and add more per job. Pin third-party actions to a full commit id.
- Never check out a fork's code in a `pull_request_target` workflow. It has your secrets.
- A push made with the built-in `GITHUB_TOKEN` starts no other workflow. That is why a tag or release job "does nothing". Start it with `workflow_dispatch`, or push with a GitHub App token.

## Database changes

- Old and new code run together during a release, and the old one returns on rollback. So: add the column, write both, backfill, switch reads, and drop the old one in a later release.
- Rolling back code does not roll back data. `prisma migrate resolve --rolled-back` only edits the migration history. It undoes nothing in the database.
- Take a backup or snapshot before a migration that deletes or rewrites, and know how long a restore takes.

## Choosing how to roll out

- Default: rolling, or an instant switch with a fast rollback.
- A canary needs traffic. One percent of 2,000 requests a day is 20 requests, which proves nothing. With little traffic, release to yourself, then everyone, and watch.
- With enough traffic: 1, 5, 25, 100 percent. Write down the stop rule before you start, such as error rate twice the baseline for 5 minutes.
- Feature flags: a missing flag means the old behaviour. Give each flag an owner and a removal date, and remove it within 30 days of full rollout. Test both states of each flag, not every combination. Keep a user in the same group on every visit.

## Rolling back

| Platform            | Command                                                                    | Then                                                                               |
| ------------------- | -------------------------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| Vercel              | `vercel rollback`                                                          | Later pushes to main do not go live until you promote one again. Tell the team     |
| Cloudflare Workers  | `npx wrangler rollback`                                                    | Stored data does not go back. If a secret changed since, check which value you get |
| Cloud Run           | `gcloud run services update-traffic SVC --region R --to-revisions REV=100` | New deploys get no traffic until `--to-latest`                                     |
| Flux, Argo CD       | `git revert` and push                                                      | A manual `kubectl rollout undo` is overwritten                                     |
| Compose on a server | Set the old image tag, `docker compose up -d`                              | Keep the last few images                                                           |

## Platform traps

- Vercel: changed environment variables apply only to new deployments. Build errors are in `vercel inspect URL --logs`. `vercel logs` shows runtime.
- Cloudflare: `wrangler d1 execute` changes your local copy unless you add `--remote`. New Durable Objects should use `new_sqlite_classes`. KV changes take up to about a minute to appear everywhere, so do not use it for stock or balances.
- Cloud Run: `--set-env-vars` replaces the whole list, `--update-env-vars` merges. The app must listen on `$PORT`. Work after the response stalls by default because CPU is taken away. `gcr.io` Container Registry is closed: use Artifact Registry.
- Single-page apps: the rule that serves `index.html` for unknown paths also answers 200 for a missing script. Symptom: "Unexpected token '<'". Exclude the assets folder.
- After a release, open tabs ask for script files that no longer exist. Keep the previous assets for a while, and send HTML with `no-cache` and hashed files as immutable.
- Domain move: lower the DNS time-to-live a day before, keep the mail records, and test both the bare domain and `www`.

## Prove it

- The public address, not the deployment address, reports the new commit id.
- In a private window: the main user journey works, the console has no new errors, every script and style returns 200 with the right content type, and mail and payment callbacks arrive.
- Compare with before the release. Look again at 10 minutes and one hour. Investigate when loading is more than 500 ms slower or responses take twice as long.
- Roll back once on purpose before you need it, and time it.
- False pass: a green pipeline, or 200 from a health address that a cache or the old version answered.
