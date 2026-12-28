---
name: backend
description: Use when building or fixing a server, API, background job, queue, cache, webhook, chat, notification or live update, or when requests run twice, hang, time out or lose work. Covers retries, timeouts, idempotency, outbox, workers, Redis, Kafka, cache invalidation, WebSocket and SSE, errors, and clean shutdown.
from: ecc/backend-patterns, ecc/error-handling, ecc/redis-patterns, ecc/content-hash-cache-pattern, ecc/django-celery, ecc/latency-critical-systems, agent-studio/kafka-development-practices, agent-studio/websocket-engineer
---

# Backend

Code that is right once is often wrong twice. Requests are retried, workers die halfway, and deploys kill processes. For every write, ask what happens if it runs twice or stops in the middle.

## Choose the smallest thing

- Work under about a second that the user needs now: do it in the request.
- Slower work, or work that must survive a crash: a durable queue. An in-memory array, a floating promise, or a framework "background task" loses jobs on every deploy, and serverless may freeze it right after the response.
- Already on Postgres and below some hundreds of jobs a second: a jobs table with `FOR UPDATE SKIP LOCKED`. Add a broker only for throughput, fan-out or replay.
- Server pushes to browser only: SSE. Both sides talk often: WebSocket. Fresh within 10 seconds is fine: poll.

## Timeouts and retries

- Every outbound call gets a timeout, shorter than the caller's own. Many clients default to none.
- Retry in one layer only. Three layers with 3 tries each make 27 calls to a service that is already down.
- Retry connection errors, 408, 429, 502, 503, 504. Honour `Retry-After`. Use exponential backoff with full jitter and a cap on total time.
- `fetch` does not reject on 500. A retry wrapper around `fetch(...).then(r => r.json())` never retries unless you throw on `!res.ok`.
- A timeout means "unknown", not "failed". Retry a write only if it carries an idempotency key.

## Idempotency

1. The caller makes one key per user intent and reuses it on every retry. A new UUID or timestamp per attempt is the same as no key.
2. Insert the key first, under a unique constraint, scoped to the account. "Check, do, then record" lets two parallel copies through.
3. Store a hash of the request. Same key with a different body: 422. Same key still running: 409. Finished: replay the stored response.
4. Commit the key and the database effect in one transaction. If the effect is an external call, pass the key on to that service too.
5. Do not derive the key from the payload alone. Two real orders for the same item and amount would collapse into one.

Keep keys longer than the longest retry window, dead-letter replays included. A key only in a cache that can evict is not a guarantee.

## Queues and workers

- Publishing inside a transaction: the worker can run before the commit and find nothing, or run after a rollback. Publish after commit. If losing the message is not acceptable, write an outbox row in the same transaction and let a relay send it.
- Send ids, not objects. Reload the row and check its state in the worker.
- Acknowledge after the work. That means at-least-once, so handlers must tolerate duplicates.
- Lease longer than the longest job, or renew it. Symptom: slow jobs run twice at a fixed interval. With Celery on Redis the visibility timeout defaults to 1 hour, so late-acked tasks or an `eta` beyond that get delivered again.
- A jobs table needs `locked_until` and a reaper. Without them a crashed worker leaves rows in `processing` for ever.
- Cap attempts, then move to a dead-letter place that somebody is alerted about. A task that catches its error and returns is recorded as success.
- Scheduled jobs overlap when one run is slow, and run once per instance if the scheduler lives in the web process. Take a lease.
- Redis Streams: a dead consumer's entries stay pending until another consumer claims them (`XAUTOCLAIM`). `MAXLEN` trims unread entries.
- Kafka: commit offsets after processing. Keep batch time below `max.poll.interval.ms`, or the group rebalances and repeats the batch. `auto.offset.reset` applies only when no valid offset exists: `latest` then skips messages silently, so prefer `earliest` with idempotent handlers.

## Caching

- Before adding a cache, name who may see stale data, for how long, and which write clears it. If nobody can answer, fix the query.
- The key must contain everything that changes the answer: tenant, user or role, locale, version of the shape. A missing user id shows one person's data to another.
- Delete the key after the commit, do not write the new value. Two writers can store in the wrong order. Keep a TTL as the safety net.
- Stampede: one caller refills behind a short lock, others get the stale value. Add jitter to TTLs. An in-process lock does not help across instances.
- Cache "not found" briefly. Never cache errors.
- Expensive file processing: key on the content hash plus the version and options of the processor. A content hash alone keeps old results after you fix the parser.
- Do not put cache and queue in one Redis instance. Memory limit and eviction policy are per instance, so separate database numbers do not isolate them. Queues need `noeviction`.
- A Redis lock can expire while its holder still works. Use it to save effort, never as the only guard for money or stock. Release it with a compare-and-delete script.

## Realtime

- Browsers cannot set headers on a WebSocket or `EventSource`. With cookies, check `Origin` on the upgrade, since CORS does not cover WebSockets. Otherwise use a one-time ticket valid for seconds. A long-lived token in the URL ends up in logs.
- Authorise every join and message, not only the connection. Close the socket when access is revoked.
- Attach the message handler before any `await` in the connection handler, or early messages vanish.
- Ping about every 25 to 30 seconds. Many proxies cut idle connections at 60.
- Reconnect with jitter, or a deploy makes all clients return at once.
- Messages sent while a client was away are gone, and Redis pub/sub does not keep them either. Store events with a sequence number and let the client ask for everything after the last one it saw.
- Set a maximum message size and drop or disconnect clients whose send buffer keeps growing.
- SSE that arrives in one lump: a proxy buffers or compresses it. Send `X-Accel-Buffering: no` for nginx. On HTTP/1.1 a browser allows about 6 connections per host, across tabs.

## Errors and shutdown

- One error shape with a stable `code`, plus a request id that is also in the logs. Unknown errors return a generic 500.
- `.catch(() => [])` turns an outage into "you have no orders". Return empty only when it is empty.
- Express 4 does not catch rejected async handlers, so the request hangs. Express 5 does.
- A SQL function that catches all exceptions and returns `{success: false}` looks like success to a caller that checks only `error`.
- Random 502s behind a load balancer: Node closed an idle connection first. Set `server.keepAliveTimeout` above the balancer's idle timeout.
- On `SIGTERM`: fail readiness, stop taking work, finish what is running, close pools, exit before the platform's kill timer. A shell-form Docker `CMD` may never pass the signal on.

## Prove it

- Send the same write 50 times in parallel with one key against the real database: one effect, 49 replays. Sequential duplicates pass even when the code is wrong.
- Kill the worker with `SIGKILL` in the middle of a job, restart it, and count the effects.
- Point a dependency at a port that accepts and never answers. The request must fail within your timeout.
- Log in as two users and compare the same cached endpoint.
- Run two app instances and check that realtime messages, rate limits and schedules still hold. One instance hides all three faults.
- Eager or in-memory queue modes in tests prove nothing about delivery, serialisation or commit order.
