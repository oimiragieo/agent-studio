---
name: postgres
description: Use when designing database tables, writing SQL, fixing a slow query or page, adding a column or index, or changing a live database without downtime or data loss. Covers Postgres schema choices, indexes, row level security, connection pools, locks, zero-downtime migrations, backfills, and Prisma, Drizzle, Django and Supabase traps.
from: ecc/postgres-patterns, ecc/database-migrations, ecc/prisma-patterns, ecc/mysql-patterns, ecc/database-reviewer, agent-studio/database-architect, agent-studio/drizzle-orm-rules, agent-studio/postgres-pro
---

# Postgres

Most damage comes from migrations that worked on an empty table: a lock that queues all traffic, a rename that drops data, a backfill that never ends. Start with `SELECT version();` and the size of the tables you will touch.

## Ask the person

- Is there real data in it, and when was a backup last restored, not just taken?
- Can old and new versions of the app run at the same time during a deploy? If unknown, assume yes.
- Get a clear yes before any `DROP`, `TRUNCATE`, or bulk `UPDATE` or `DELETE` on real data. Show the row count first.

## Schema choices

- Ids: `bigint generated always as identity`. Use UUIDv7 when ids are public or made by clients. Random v4 keys as primary key hurt inserts on big tables.
- `timestamptz`, never `timestamp`. ORMs often default to the wrong one: Drizzle needs `withTimezone: true`, Prisma needs `@db.Timestamptz`.
- `text` plus a `CHECK` beats an enum type when the values will change.
- Put the rule in the database when two requests can race: `UNIQUE`, `CHECK`, foreign key. A "does it exist" query before an insert does not protect anything.
- Bookings that must not overlap: `EXCLUDE USING gist (room_id WITH =, tstzrange(starts_at, ends_at) WITH &&)` with the `btree_gist` extension.
- Soft delete breaks uniqueness. Use a unique index with `WHERE deleted_at IS NULL`.
- `NULL`s do not collide in a unique constraint. On 15+ add `NULLS NOT DISTINCT` if they should.

## Queries and races

- Read, compute in the app, write back: loses updates under load. Use one statement, `SET stock = stock - 1 WHERE id = $1 AND stock >= 1`, and check the affected row count.
- Lock several rows in one fixed order (`ORDER BY id FOR UPDATE`). Retry the whole transaction on `40P01` (deadlock) and `40001` (serialization).
- No HTTP call inside a transaction.
- `ON CONFLICT DO NOTHING RETURNING id` returns no row when the row already existed. Select it afterwards.
- Keyset pages need a unique tie-breaker: `WHERE (created_at, id) < ($1, $2) ORDER BY created_at DESC, id DESC`.

## Indexes and slow queries

- Column order: equality columns, then the sort or range column. Not "most selective first".
- Foreign keys get no index automatically. Symptom: deleting a parent row is slow. An index only helps if the key is its leading column.
- `EXPLAIN (ANALYZE, BUFFERS)` runs the statement. Wrap writes in `BEGIN; ... ROLLBACK;`.
- Read `rows` times `loops`, and look for estimates that are far off. If so, run `ANALYZE` before adding an index.
- A sequential scan on a small table is correct. Judge plans only on production-sized data.
- `lower(email) = ...` needs an index on `lower(email)`. `LIKE '%x%'` needs `pg_trgm`. A GIN index on `jsonb` serves `@>`, not `->>` equality.
- pgvector: build IVFFlat after loading data, HNSW any time. A `WHERE` filter is applied after the approximate scan, so a selective filter returns too few rows. Raise `hnsw.ef_search` or use iterative scans.

## Pools and row level security

- Total connections = app instances x pool size. Serverless needs an external pooler in transaction mode.
- Transaction mode breaks `LISTEN`, session advisory locks, temp tables, plain `SET`, and named prepared statements unless the pooler supports them. Run migrations over the direct connection.
- Tenant id for RLS: `set_config('app.tenant_id', $1, true)` inside the transaction. A plain `SET` leaks one tenant's id into the next request on that connection.
- RLS does not apply to superusers or, by default, the table owner. Tests run as owner prove nothing. Connect as the app role, or add `FORCE ROW LEVEL SECURITY`.
- A missing policy makes reads return zero rows, not an error. Views skip the caller's policies unless created `WITH (security_invoker = true)` (15+).
- Write `(select auth.uid()) = user_id` so the function runs once, not per row, and index `user_id`.

## Changing a live table

An `ALTER` that waits for a lock makes every later query on that table wait behind it. So first, always:

```sql
SET lock_timeout = '2s';  -- on failure, wait and retry; never raise it to force through
```

| Change                          | Safe way                                                                                                                                      |
| ------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| Add column                      | Nullable, or `NOT NULL` with a constant default (11+). A volatile default rewrites the table. `NOT NULL` with no default fails if rows exist. |
| Make existing column `NOT NULL` | `CHECK (c IS NOT NULL) NOT VALID`, backfill, `VALIDATE CONSTRAINT`, `SET NOT NULL` (12+ skips the scan), drop the check.                      |
| Foreign key                     | Add `NOT VALID`, then `VALIDATE CONSTRAINT` in a later transaction.                                                                           |
| Index                           | `CREATE INDEX CONCURRENTLY`, alone, outside a transaction, `statement_timeout = 0`.                                                           |
| Unique constraint               | Unique index concurrently, then `ADD CONSTRAINT ... UNIQUE USING INDEX`.                                                                      |
| Rename or change type           | Add new column, write both, backfill, compare, switch reads, stop old writes, drop in a later release.                                        |
| Drop column                     | Deploy code that never mentions it, then drop. ORMs that select every column still mention it.                                                |

- A failed concurrent build leaves an invalid index. `IF NOT EXISTS` then skips it and reports success. Drop it and rebuild.
- Backfill by primary key ranges, committing each range. Stop at the maximum id. A loop on `WHERE new_col IS NULL` never ends if the computed value can be null, and with `SKIP LOCKED` it ends early.
- Drain old app versions that write only the old column before the backfill starts.
- Once the new code stops writing the old column, rolling back to old code loses data. Say so before that step.

## Migration tool traps

- Prisma: renaming a field generates drop plus add. Run `prisma migrate dev --create-only` and edit it to `RENAME`, or keep the column name with `@map`.
- Prisma: `migrate dev` can offer to reset the database. Only `migrate deploy` touches shared databases. A `CONCURRENTLY` migration must be the only statement in its file.
- Prisma: inside `$transaction(async (tx) => ...)`, a call on `prisma` instead of `tx` runs outside it. The default limit is 5 seconds.
- Drizzle: `push` never on shared data. Its migrator wraps files in a transaction, so concurrent indexes must be run separately.
- Django: use `AddIndexConcurrently` with `atomic = False`. A batched `RunPython` also needs `atomic = False`, or all batches are one transaction.
- Read the generated SQL every time. Never edit a migration that has already run somewhere shared.
- MySQL: DDL commits by itself, so a failed migration stays half applied. Add `ALGORITHM=INPLACE, LOCK=NONE` so an unsafe change is refused instead of blocking.

## Prove it

- Run the migration on a restored copy of production, with a script reading and writing the table meanwhile. A pass on an empty database is a false pass.
- These must return nothing:

```sql
SELECT indexrelid::regclass FROM pg_index WHERE NOT indisvalid;
SELECT conrelid::regclass, conname FROM pg_constraint WHERE NOT convalidated;
```

- After a backfill: `SELECT count(*) FROM t WHERE new_col IS DISTINCT FROM <expression on old_col>` is 0.
- After an index: the plan of the real query, with real parameters, names it.
- Tenancy: as the app role, tenant A reads, updates and inserts with tenant B's id. All three must fail or touch 0 rows.
