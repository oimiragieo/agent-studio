---
name: observability
description: Use when adding logging, error tracking (Sentry), uptime checks, metrics, tracing, dashboards or alerts, when users find problems before you do, or when a live service is slow or failing and you need to know why. Covers what a small site needs, what never to log, alerts that do not cry wolf, latency, stale data, and first steps in an incident.
from: ecc/latency-critical-systems, ecc/dashboard-builder, agent-studio/sentry-monitoring, agent-studio/sre-engineer, agent-studio/devops-troubleshooter, agent-studio/incident-runbook-templates, agent-studio/logging-module-usage
---

# Observability

Most setups record a lot and still miss the outage, because nobody tested that a real failure reaches a person.

## How much is enough

1. **Any live site**: error tracking in browser and server, an outside uptime check on a page that uses the database, and a heartbeat for each scheduled job.
2. **People depend on it**: add structured logs with a request id, plus request rate, error rate and p95 latency per route.
3. **Several services or queues**: add tracing.
4. **An on-call person**: add service targets and burn-rate alerts. Earlier than that they are paperwork.

Ask who gets the alert, on which device, at what hours, and which user action must never fail silently (pay, sign in, send).

## Error tracking

- Start the SDK before any other import. In Node with ES modules that means `node --import ./instrument.mjs app.mjs`. Started late, errors still arrive but database and HTTP spans are missing.
- Set `release` to the commit id, and set `environment`. Without a release you cannot tell a new fault from an old one.
- Upload source maps in the build, under the same release or debug id as the shipped files. Then remove them from the public folder. An unreadable stack trace means these do not match.
- A caught error that is only printed may never reach the tracker. Report it in the catch, or let it rise to one boundary.
- Current Sentry Node SDKs set up OpenTelemetry themselves. A second `NodeSDK` beside it gives lost or doubled spans.
- Keep trace sampling low in production. A rate of `1.0` burns the tracing quota on a busy site.
- Serverless: flush before the function returns, or the event is lost.
- The DSN may be public. The auth token may not: keep it in CI only.
- Filter browser extension noise and known network aborts in the first week, or people stop reading.

## Logs

- One JSON object per line on stdout. Let the platform collect it. In Python containers set `PYTHONUNBUFFERED=1`, or the last lines before a crash may be missing.
- Fixed fields: time, level, message, request or trace id, route pattern, user id (opaque), duration, release. Keep the message constant and put values in fields: `"payment failed"` plus `order_id`, not one sentence with the number inside.
- Never log passwords, tokens, cookies, `Authorization` headers, full bodies, card or health data, or connection strings. Redact in the logger's settings, not at each call.
- Log an error once, where it is handled. Logging and rethrowing at each layer makes one fault look like five.
- `error` means someone should look. A user typing a wrong password is `info`.
- Python: libraries call `logging.getLogger(__name__)` and never configure. The entry point configures, with `disable_existing_loggers: False`, because the default silences loggers that were created on import.
- Set retention and a daily volume limit on day one. Logs are often the largest part of the monitoring bill.

## Metrics

- Never use a user id, email, raw URL or error text as a label. Each distinct value is a new time series: the bill and the memory explode. Use the route pattern.
- Look at p95 and p99, not the average. Percentiles from several servers cannot be averaged: add up histogram buckets first, then compute.
- Put a histogram bucket edge exactly at your target, such as 0.5 s. Otherwise the number is a guess between two edges.
- Success rate: 5xx and timeouts are failures. Redirects and most 4xx are not. A formula that counts only 2xx as good reports a healthy site as broken. Leave out health-check traffic.
- Measure at the load balancer or from outside as well. A dead server reports no errors.

## Alerts

- Page a person only if they must act now. Everything else is a ticket or a dashboard.
- Alert on what the user feels (errors, slowness, nothing processed), not on CPU or a single restart.
- Missing data must alert too. Most rules stay silent when the metric disappears. Add an absent-data rule, and an outside heartbeat for the monitoring itself.
- Targets: 99.9 percent over 30 days allows 43 minutes, 99.5 percent 3.6 hours.
- For a target you page on, use burn rate with two windows. The short window makes the alert stop when the fault stops:

| Burn rate | Long window | Short window | Action |
| --------- | ----------- | ------------ | ------ |
| 14.4      | 1 hour      | 5 minutes    | Page   |
| 6         | 6 hours     | 30 minutes   | Page   |
| 1         | 3 days      | 6 hours      | Ticket |

- Low traffic breaks percentages: one failure in three requests is 33 percent. Use an absolute count or a scripted check every minute.
- Every page links to what to check first and how to roll back. If nobody acted on it the last three times, delete it or change it.

## Slow or stale

- Write the path from event to screen: source, provider, worker, queue, cache, server, network, browser. Time each step. Do not optimise before you know which one.
- Freshness is its own number. A cache answers in 2 ms with data from yesterday. Send the data's own timestamp to the client, and show or alert on its age.
- Watch queue depth together with the age of the oldest message. Depth alone can look steady while everything is late.
- Fix in this order: remove round trips, batch, cache with an age limit, move work off the request, limit intake before the queue grows. Never skip validation to gain speed.

## Tracing

- Pass `traceparent` through queues and background jobs by hand if the library does not. Broken traces usually end at a queue.
- Put the trace id in each log line and in the error message shown to the user.
- Keep all error and slow traces and sample the rest. That needs sampling after the trace ends, in a collector.

## Dashboard

One page: is it healthy, where is it slow, what changed. Mark deployments on the charts. Remove any panel that would not change what someone does.

## During an incident

1. Note the start time and what users see. Check what was deployed or switched just before.
2. If a release is suspect, propose the rollback first and investigate after. Check whether it ran a migration.
3. Save evidence before you restart: recent logs, a thread or heap dump, database activity. A restart erases it.
4. Change one thing at a time and write down when.
5. Afterwards: what would have caught this sooner? Add that one check.

For Postgres, find long queries with the expression spelled out, because a `SELECT` alias does not work in `WHERE`:

```sql
SELECT pid, now() - query_start AS age, state, left(query, 80) AS query
FROM pg_stat_activity
WHERE state <> 'idle' AND now() - query_start > interval '5 seconds'
ORDER BY age DESC;
```

## Prove it

- In the production build, throw a test error in the browser and on the server. Both arrive with readable traces, the right release and no private data.
- Make the service fail on purpose in a test environment. The alert reaches the real phone. Note how long it took.
- Stop the metrics exporter and skip one scheduled job in that test environment. Both must alert.
- Follow one request id from the browser through every service in the logs.
- Search the logs for a test password, a token and an email you just used. Expect no match.
- False pass: a quiet dashboard. Quiet is also what a broken collector looks like.
