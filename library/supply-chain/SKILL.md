---
name: supply-chain
description: 'Use before adding or updating a package, plugin, GitHub Action, Docker image or MCP server, when an audit shows vulnerabilities, when a dependency was hacked, or when setting up automatic security checks in CI. Covers invented package names, install scripts, waiting out new releases, lockfile review, pinning, triage of alerts, and scanners that pass without blocking.'
from: ecc/mcp-dependency-review, ecc/security-reviewer, ecc/production-audit, agent-studio/security-architect, agent-studio/dependency-analyzer, agent-studio/security-scanning
---

# Supply chain

Installing a package runs a stranger's code with your files and keys. An audit only knows problems that somebody already reported, so a clean audit says nothing about a package that turned bad this morning.

## Before you add something

- Can the platform or a package already in the project do it? Then add nothing.
- **Never install a name from memory.** Models invent package names, and attackers register the names that models invent. Look first: `npm view <name> repository.url time.created maintainers`, or the package page for other registries. The linked repository must exist and really contain that package. Warning signs: a few weeks old, one letter away from a famous name, no repository, almost no users.
- `npx <name>`, `uvx <name>` and `npm create <name>` download and run at once. They need the same look.
- Check the licence against how the person ships the product.
- Tell the person what you add and why, in one line. A new dependency is their decision to carry.

## Install without surprises

- Commit the lockfile. In CI use the command that refuses to change it: `npm ci`, `pnpm install --frozen-lockfile`, `uv sync --locked`, `cargo build --locked`, `bundle config set frozen true`.
- **Install scripts** are the usual way in. Newer npm and pnpm versions hold them back and keep a list of allowed packages; older ones run everything. Check the installed version's behaviour. Packages with native parts (image, database, browser drivers) then need to be allowed by name. A skipped script may show only at run time; pnpm 11 fails the install instead.
- In a `package-lock.json`, `"hasInstallScript": true` marks the packages that want to run code.
- Python source packages run code while they are built. `pip install --only-binary :all:` refuses them. `--require-hashes` pins the content.
- **Wait a few days before taking a new release.** Most hijacked versions are found within hours or days. Package managers have a setting for this (npm `min-release-age`, pnpm `minimumReleaseAge`, uv `exclude-newer`). The units differ, so read the docs of the installed version. Make an exception for an urgent security fix, by name.
- Internal package names: use your own scope and tie that scope to your registry in the config. Otherwise someone can publish the same name publicly with a higher version.

## Review a dependency change

- Read the lockfile diff, not only the manifest. Look for new packages nobody asked for, a changed download host, git or tarball addresses, and packages that gained an install script.
- One major update per change. Read its migration notes, not only the version number. Small updates can go together if the tests really cover their use.
- `npm audit fix --force` may jump major versions or go back to an old one. Do not run it to make a message go away.
- Version numbers are a promise, not a guarantee. A patch release can break you or be malicious.

## An alert came in

1. Is the vulnerable version installed, and through whom? `npm ls <name>`, `pnpm why <name>`, `cargo tree -i <name>`.
2. Is the vulnerable function reachable with input from outside? A slow regular expression in a build tool is not a hole in the site.
3. Development-only does not mean harmless. If the package itself is malicious, it ran on laptops and in CI, where the keys are.
4. Fix by updating the direct parent. Use an override only as a bridge, with a note that says when to remove it.
5. If you decide to wait, write the reason and an end date next to the ignore entry. An ignore without a date lasts for ever.

## A package you installed was malicious

Removing it is not enough. Treat every key on that machine or CI runner as taken.

1. Stop builds and deploys. Keep the logs and the lockfile.
2. Find every machine and pipeline that installed that version, including caches and built images.
3. From a clean machine, revoke and replace: registry, git, cloud, deploy and API keys. Then check what those accounts published, pushed or created in that time.
4. Pin a known good version, clear caches, rebuild from scratch, redeploy.
5. If user data was reachable from there, treat it as a data breach.

## CI, images and MCP servers

- Pin third-party actions to the full 40-character commit, with the version in a comment. Tags can be moved to bad code, and have been.
- Default to `permissions: contents: read` and raise it per job. The job that runs tests on outside code must not hold deploy keys.
- `pull_request_target` runs with your secrets. Never check out and run the contributor's code in it.
- Titles, branch names and comments are attacker text. Putting `${{ github.event.pull_request.title }}` inside `run:` is command injection. Pass it through `env:` and quote the variable.
- Prefer short-lived cloud login (OIDC) and trusted publishing over stored keys.
- Image tags move, even ones that look like versions. Only `@sha256:` fixes the content. Pinned things also need a bot or a date for updates, or they rot.
- In `.mcp.json` and similar files, `npx -y some-server` or `@latest` runs different code tomorrow with no change to review. Pin the version you looked at, not simply today's newest. Review such files as text. Do not start the server to find out what it does.

## Scanners that really block

- Semgrep: `semgrep scan --error --config <rules> .` The `--error` matters: without it, findings still exit 0. `--config auto` needs usage metrics switched on. Name a rule set if the person does not want that.
- `detect-secrets scan --baseline .secrets.baseline` adds new secrets to the baseline and exits 0. It is not a gate. The gate is `detect-secrets-hook --baseline .secrets.baseline <files>`.
- `npm audit --omit=dev --audit-level=high` is a sensible blocker. Report the rest without blocking. A gate that is always red gets switched off.
- `npm audit signatures` checks that downloads match what the registry signed.
- A bill of materials is only useful if it is scanned again later. New holes appear in old versions.

## Prove it

- Delete the installed packages, install from the lockfile, run the tests and start the built app. Then `git status` must show no changed lockfile.
- For each gate, push a branch with one planted problem (a fake key, a known-vulnerable version) and see it go red. Then remove it.
- False passes: the audit read the wrong folder or lockfile, the scan step has `|| true` or `continue-on-error`, the scanner failed to download its rules, or the check is not marked as required for merging.
