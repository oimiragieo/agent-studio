---
name: incident
description: 'Use when a live site or app is down, crashing, slow, losing data, charging wrongly or hacked, when it broke after a release, a key leaked, or a rollback is needed. Also for preparing before launch, handing over mid-incident and writing the review afterwards. Covers what to do first, rollback traps, database emergencies, evidence, messages to users, and proof that it is over.'
from: ecc/production-audit, ecc/canary-watch, agent-studio/incident-runbook-templates, agent-studio/postmortem-writing, agent-studio/on-call-handoff-patterns, agent-studio/smart-revert, agent-studio/incident-responder, agent-studio/sre-engineer
---

# Incident

First make it stop hurting people, then find out why. The common mistakes are debugging while users suffer, changing three things at once, and a quick fix that destroys data or evidence.

## The first ten minutes

1. **What do users see, since when, how many?** Try the real path yourself. A dashboard can be wrong in both directions.
2. **Is data being damaged, or money taken wrongly?** Then stop the writes first: switch the feature off, pause the job, go read-only. Being down is better than being wrong.
3. **Could it be an attack?** Go to "Hacked or leaked" before you restart or delete anything.
4. **What changed just before?** Deploys, settings, feature flags, migrations, expired certificates or keys, a full disk, a bill not paid, a provider's status page, a traffic jump.
5. Open one running note with times: seen, tried, result. It feeds every message and the review.

Ask the person before anything that cannot be undone: deleting, restoring over live data, failing over, mass emails, refunds. Rolling back to the last version is usually fine to propose at once.

## Stop the damage

Cheapest first: turn off the flag, roll back, shed load, add capacity, repair forward. Change one thing, wait for the effect, write it down.

**Before a rollback, check:**

- **Did the release change the database?** The old code must work with the new schema. If a column was dropped or renamed, rolling back the code breaks more. Repair forward.
- Rolling back code does not roll back settings, flags, secrets, queued jobs or data that the bad version wrote.
- Old pages, scripts and service workers stay in browsers and CDN caches. Purge what is needed.
- Some hosts stop publishing new pushes after a rollback until you promote a version again. Check it, or your fix will never go live.
- Undoing a merge commit with git needs `git revert -m 1 <sha>`. Later the same branch will not merge its old changes again until you revert that revert.
- Do not roll back past a security fix.

**Before a restart:** save logs, and a memory or thread dump if it takes a minute. A restart often cures the symptom and deletes the cause. If it helps, expect it to come back and set a reminder.

**Before adding servers:** each opens more database connections. If the database is the limit, more servers make it worse. Endless client retries do the same. Limit or slow the retries first.

## Database trouble

- Connections used up: look for sessions "idle in transaction" and for who holds locks. End those. Killing all idle sessions only empties the pools, and they fill again.
- Disk full: do not run `VACUUM FULL`. It needs room for a second copy of the table and locks it. Grow the disk, or remove files that are safe to remove. Never delete the database's own log files by hand.
- Clearing the whole cache sends all traffic to the database at once. Remove single keys.
- **Lost or damaged data:** stop writes, take a snapshot of the state as it is, restore the backup into a new database next to it, compare, and copy back only what is missing. Never restore over the live one. That also erases everything good since the backup.

## Hacked or leaked

- Keep evidence before cleaning: copy logs (they expire), snapshot the disk, note times. Cut the machine off the network instead of wiping it.
- **Leaked key:** revoke it now, even if something breaks for a while. Then read the provider's log for its use since the leak. Then find where it was exposed. Removing it from git comes last and changes nothing about the risk.
- Assume the attacker made a way back: new users, keys, deploy hooks, mail forwarding rules, scheduled jobs, connected apps.
- End all sessions if session data or signing keys may be out.
- Close the hole before you bring it back. A clean restore with the same hole lasts hours.
- Do not discuss it in a channel the attacker may read.
- If personal data may be involved, the person needs a lawyer the same day. Legal deadlines can be 24 hours or less (GDPR gives 72 to notify the regulator). Write what you know, and do not guess in writing.

## Money

Do not resend payments blindly. "Timeout" does not mean "not charged". Compare with the payment provider's list first and use the same idempotency key (providers drop old keys, Stripe after about 24 hours). After an outage, missed webhooks may arrive late, twice and in the wrong order.

## Tell people

- One person decides and one writes, even if both are the same person wearing two hats. More than one person typing commands causes the second incident.
- First message early, without a cause: what is affected, what still works, what users should do, when the next update comes. Then keep that time, even with "no news". About every 30 minutes for a serious outage.
- No promised end time, no blame on a provider, no "no data was affected" before you have checked.
- Get help when: data loss or attack is suspected, 30 minutes passed without a theory, or the next step cannot be undone.

**Handing over mid-incident:** current state, what was tried and ruled out, temporary changes in place (limits raised, flags off, jobs paused), next step, who has been told. The temporary changes are what gets forgotten.

## The review, within two days

- Facts with times: start, noticed, understood, stopped, over. The largest gap shows what to improve.
- "Human error" and "be more careful" are not findings. Ask what made the mistake easy and what let it through. Usually there are several causes, not one chain of whys.
- Say where you were lucky.
- Three to five actions at most, each with an owner and a date. Include at least one that would notice it sooner or limit the damage, not only one that prevents this exact case.

## Before launch, so this stays short

- Practise once: roll back, restore a backup into a new database, replace a key. Write down the exact commands and the time taken. A backup that was never restored is a hope.
- Alert on what users feel: failed logins, failed checkouts, error share, and **no traffic at all**. A dead site has no errors.
- Keep the off switch for risky features outside the deploy. Store logins for host, domain, DNS and email where a second person can reach them.

## Prove it

- Over means: the real user path works from outside, with a real write, and the numbers match the same hour of a normal day. Watch at least 30 minutes and through the next peak or scheduled job.
- Queues have drained, paused jobs run again, damaged records are counted and repaired, temporary changes are undone or have a date.
- Make the original failure happen in a safe place and show that the fix holds and the new alert fires.
- False passes: the health check answers 200 without touching the database, the home page comes from cache, errors fell because users left, or it was tested only on a warm session of your own.
