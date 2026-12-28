---
name: performance
description: "Use when something is slow or must get faster: slow page, slow API or query, high memory or CPU, poor Lighthouse or Core Web Vitals score, large bundle, load test, benchmark, or 'make it 10x faster'. Covers setting a target, measuring without fooling yourself, finding the real bottleneck, order of fixes, traps with caches, indexes and preload, and proving the gain."
from: ecc/benchmark, ecc/benchmark-optimization-loop, ecc/latency-critical-systems, ecc/performance-optimizer, ecc/react-performance, agent-studio/web-perf, agent-studio/performance-engineer
---

# Performance

Most speed work fails before the first edit: the wrong thing gets measured, or the "gain" is noise. Measure what the user waits for, find the largest part, and change only that.

## Agree on the goal

Ask, or propose and get a yes:

- Which action is slow, for whom, on what device and with how much data? "The site is slow" is often one page for one large account.
- The number to reach and how it is measured, for example "p95 of search under 300 ms at 50 requests per second".
- What must not get worse: correct results, freshness, memory, cost.
- When to stop: a limit on time or on attempts.

Load tests need permission, a target that is not production, and stubs for paid or outside services.

## Measure honestly

- Use a production build and realistic data. Dev servers and a table with 50 rows answer other questions.
- Report p50, p95 and p99, never only the average. A p99 needs 1,000 samples or more; from 100 requests it is a single sample. You cannot average percentiles across servers or time windows.
- Find the noise first: measure the same version twice. A gain smaller than that difference is not a gain.
- Alternate old and new runs (A, B, A, B) on the same machine. Warm up, then measure. Report cold start apart.
- Count errors and timeouts next to latency. A failing service often answers fast.
- A load tool that waits for each answer before it sends the next request slows down together with the server and hides the worst delays. Use a fixed arrival rate (in k6, `constant-arrival-rate`).
- Save the command, commit, data size and machine with the numbers.

## Find the part that matters

Write the path from the action to the visible result, and time each step: browser, network, server, queue, database, outside calls, rendering. Work on the largest. If a step is 10% of the time, removing it completely saves 10%.

- **Database:** count queries per request before you study any one of them. Many fast queries are as common a cause as one slow one.
- **One slow query:** `EXPLAIN (ANALYZE, BUFFERS)` in Postgres, with production-like size and real parameters. `ANALYZE` executes the statement: wrap writes in a transaction and roll back.
- **CPU in Node:** `node --cpu-prof app.js`, then open the `.cpuprofile` file in browser dev tools. It is written when the process exits normally, not when it is killed.
- **Low CPU, slow answers:** it is waiting. Look at the time spent getting a connection from the pool, at locks, and at awaits in a row.
- **Memory:** repeat one action 20 times, force garbage collection, take a heap snapshot before and after, and look for objects that grew by a multiple of 20. Growth that levels off is a cache, not a leak.

## Fix in this order

1. Do not do the work: drop unused fields, calls and scripts. Return early before the slow call.
2. Do it once, or in one batch: join or batch queries, share one request between components.
3. Do independent things at the same time, with a limit. `Promise.all` over 1,000 rows empties the connection pool and slows everyone.
4. Do it cheaper: an index, a better algorithm, less data over the wire.
5. Do it later, in a job, if the user does not need to wait for it.
6. Cache it. This comes late because it adds a new kind of failure: wrong answers.
7. Buy more hardware or raise pool sizes, once you know which limit you hit.

One change, one measurement, keep or revert. Keep a small table: change, command, result, still correct, decision. Compare with the best accepted version, not just the previous try.

## Traps on the server

- **Index:** Postgres does not index foreign keys for you. A plain `CREATE INDEX` blocks writes to the table; use `CREATE INDEX CONCURRENTLY`, outside a transaction. An index that no plan uses only slows down writes.
- **Cache key** without user, tenant, language or permission serves one person's data to another. Check this before anything else.
- **Cache expiry:** many requests rebuild the same entry at once. Let one rebuild while the others get the old value. `if (cached)` never hits for `0`, `""` or `false`.
- **Fast but stale:** show or log the age of the data next to its latency.
- **Bigger pool:** more connections can make a busy database slower. Watch the waiting time, not the count.
- **Queues:** delay climbs steeply as use nears 100%. Limit the length and refuse early.

## Traps in the browser

Google's "good" limits: LCP 2.5 s, INP 200 ms, CLS 0.1, each at the 75th percentile of real visits, mobile and desktop apart.

- A page-load run in Lighthouse does not measure INP, because nobody clicks. Use real-user data, or record the slow interaction in the performance panel. Blocking time in the lab is only a hint.
- Lighthouse scores jump between runs. Take the median of five. Use them to find causes, not as the goal.
- **LCP:** first see which element it is. If the server answer is late, no image work helps. The main image must be in the HTML, not added by script, with `fetchpriority="high"` and never `loading="lazy"`.
- **Preload** must match what the browser picks. Preloading a WebP while `<picture>` chooses AVIF downloads both. Check that the image appears once in the network list.
- **CLS:** give images, ads and late content their space in advance. A skeleton with another height still shifts.
- **INP:** split long work and yield by elapsed time, about every 50 ms, not after every item. Check browser support for `scheduler.yield()` and keep a `setTimeout` fallback.
- **React:** a stable callback or object prop skips re-renders only if the child is memoized. Check whether React Compiler is on before adding any by hand. Use the profiler to see what really renders again.
- **Bundle:** read the bundle report before splitting. One date, icon or editor package, or one import that pulls in a whole index file, is often most of it. Splitting off what the first screen needs adds a round trip.

## Prove it

- Rerun the original measurement, old against new, the same way. Give both numbers, the spread and the sample count.
- The tests pass and results are identical. Skipped rows and dropped errors make any program faster.
- Check the thing the person complained about, on their page and data size. A better proxy number is not that.
- After release, compare real-user numbers over the same weekday and hours. Google's public field data covers a trailing 28 days, so it moves late.
- Keep the gain: one budget check in CI on something stable, such as bundle size or query count. Timings on shared CI machines are too noisy to block a merge.
- If the target was not reached, say so, with what is left and what it would cost.
