---
name: open-source-release
description: Use before making a private repository public, open-sourcing a project or part of one, publishing internal code on GitHub, or choosing a licence, and when something private has already been published by mistake. Covers secrets and names hidden in the git history, internal addresses, licences of what you ship, images and videos, and trying it as a stranger.
from: noca/open-source-checklist, noca/sandbox-policy, noca/controller-packaging
---

# Open source release

Publishing cannot be undone. Copies are made within minutes, and deleting the repository does not delete them. The current files are the easy part. What leaks is the history, the pictures and the defaults.

## Decide what leaves

- Who owns it? Work done for an employer or a client is usually theirs. Get a written yes from someone entitled to give it.
- The whole history, or a fresh start? **A new repository with one first commit is the safe default.** Keep the history only if it is worth reading and you have scanned all of it.
- When only a part goes out, copy that part into a new folder. Do not delete the rest from a clone: it stays in the history.

## Look for what must not leave

Search the files **and** every commit on every branch and tag:

```bash
gitleaks git .          # secrets in all commits
gitleaks dir .          # secrets in the files, ignored ones too
git log --all --format='%an <%ae>%n%cn <%ce>' | sort -u          # names and addresses in commits
git log --all --diff-filter=D --name-only --format= | sort -u    # files someone deleted
inside='\b(10|192\.168|172\.(1[6-9]|2[0-9]|3[01]))\.[0-9]+\.[0-9]+|\.(internal|corp|local|lan)\b'
git grep -nIE "$inside"                    # internal addresses in the files now
git log --all --oneline -G"$inside"        # and in any commit, also if deleted since
```

Then look by hand for what no scanner knows:

- Names of customers, colleagues, other projects and unreleased products. Make a list and search for each, in file names, branch names and commit messages too.
- Defaults that point inside: endpoints, registries, proxies, telemetry addresses, package scopes, allow-lists.
- Test data and fixtures taken from real use. Recorded API answers hold tokens and people.
- Screenshots, videos and PDFs. Watch them to the end: tabs, notifications, file paths. Photos carry a location, and documents carry an author.
- Notebooks keep their output. Large files may sit in Git LFS, where a search of the repository does not reach.
- Issues, pull requests, wiki, releases and old CI logs, if you switch an existing repository to public. They all become public with it.

**Found a key?** Replace it at its provider first. Then remove it. Rewriting history does not make a published key secret again.

## Licences

- Without a licence nobody may use it. MIT and Apache-2.0 allow almost anything, and Apache-2.0 adds a patent grant. GPL and AGPL ask others to share their changes. Pick one with the owner, and put the full text in `LICENSE`.
- List what you ship from two sides: the lockfile **and** the built artifact. Bundles, containers and vendored folders hold things that the lockfile does not name.
- Copied code keeps its licence and its notice, a single function and an icon included. So do fonts, sounds, datasets and models.
- If you cannot find a licence, write "unknown" and leave the item out. Do not guess. Two sources that disagree count as unknown.
- Put the licence and notices inside the package people download, not only in the repository.

## Make it usable by a stranger

- `README`: what it is, one picture or example, how to start, what it does not do, and whether you will answer questions.
- `SECURITY.md` with a private way to report a hole. On GitHub, switch on private vulnerability reporting.
- Protect the main branch. Outside pull requests must not run with your secrets.
- File names have to work on every system: no `aux`, `con` or `nul`, no `:` or `?`, no trailing dot, and no two names that differ only in capitals.

## Prove it

- On a machine or account that has never seen the project, signed out and without your network: open the address, follow the README word for word, and get to the first result.
- Clone the public copy and run the searches above on that clone, not on your folder.
- Plant a fake key in a test commit, delete it in the next one, and see that your scan finds it. Do that in a copy.
- Download the released package and open it: licence and notices inside, no `.env`, no source maps you did not intend, no internal address.
- False passes: a scan of the last commit only, a scan that skipped binary files, a quickstart that worked because you were signed in, and a ticked checklist without the output beside it.
