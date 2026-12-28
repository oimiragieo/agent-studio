---
name: python
description: Use when writing, fixing or testing Python, including scripts, FastAPI, Django, Celery and async code, or when a package will not import or tests need setting up. Covers environments, a blocked event loop, database sessions, Pydantic v2, background tasks, Windows traps, and tests that pass without testing anything.
from: ecc/python-patterns, ecc/python-testing, ecc/fastapi-patterns, ecc/django-celery, ecc/python-reviewer, ecc/fastapi-reviewer, ecc/django-reviewer, agent-studio/python-backend-expert
---

# Python

The common failures are not syntax. They are the wrong environment, a blocking call inside `async def`, a transaction that ends in the wrong place, and tests that never touch the real path.

## Know which Python you are running

- The lockfile or environment file in the repo names the package manager. Stay with it. Replacing it is its own job and needs a yes.
- An import fails although the package is installed: two interpreters are in play. `python -c "import sys; print(sys.executable)"` names the one you got.
- Starting from nothing, with no preference from the person: `pyproject.toml` plus uv. CI must fail when the lockfile is stale (`uv sync --locked`).
- A library's users never see your lockfile. Test it against the lowest versions it claims to support as well.
- Pick a type checker by the frameworks in use. Django and some other dynamic libraries need mypy plugins, and pyright does not run those.
- Pydantic, FastAPI and SQLAlchemy read annotations while the program runs. An import that a linter or a person moved under `if TYPE_CHECKING:` then fails with a `NameError` or a "not fully defined" model error.

## Traps that pass review

- `open()`, `read_text()` and `subprocess(text=True)` use the locale encoding on Windows before Python 3.15. Always pass `encoding="utf-8"`.
- `datetime.now()` and `utcnow()` are naive. Use `datetime.now(timezone.utc)`. `zoneinfo` on Windows and slim containers needs the `tzdata` package.
- A `@contextmanager` without `try/finally` around `yield` skips cleanup when the body raises.
- Multiprocessing does not fork on Windows or macOS, nor by default on Linux from 3.14. Child processes import the module again: guard with `if __name__ == "__main__":` and pass state as arguments, not globals.
- A template string (`t"..."`, 3.14) is safe for SQL only if the library accepts template objects. Turning it into a plain string first is an f-string again.

## Async

- One blocking call in `async def` stops every request. `requests`, `time.sleep`, a sync database driver and heavy parsing all count. Symptom: all endpoints get slow together.
- In FastAPI, a route that uses blocking libraries should be plain `def`. It then runs in a thread pool, 40 threads by default, so 40 slow calls make the 41st wait. CPU-heavy work belongs in a process or a worker, not in threads.
- `asyncio.create_task` needs a kept reference, or the task can be garbage collected midway. Prefer `asyncio.TaskGroup` (3.11+).
- `gather(..., return_exceptions=True)` mixes exceptions into the results. Check each item.
- `CancelledError` is not an `Exception`. A bare `except:` swallows it and shutdown hangs.
- Use one HTTP client per app, created in the lifespan handler, with a timeout and a concurrency limit. A client per request leaks sockets.

## FastAPI, Pydantic and SQLAlchemy

- Commit in the service or route, not in the teardown of a `yield` dependency. Depending on the version, teardown runs after the response is sent, so the client sees 200 for a commit that failed.
- One `AsyncSession` per task. Sharing it inside `gather` fails or mixes state. Set `expire_on_commit=False` and load relations explicitly. `MissingGreenlet` means a lazy load.
- Connections = processes x (`pool_size` + `max_overflow`), so 4 workers with the defaults can open 60. Compare with the database limit.
- `x: str | None` without a default is a required field in Pydantic v2.
- PATCH: use `model_dump(exclude_unset=True)`. A client can still send an explicit `null`, so reject it for columns that cannot be null.
- `IntegrityError` is not always "duplicate". Check the constraint name before saying "email already registered".
- Creating tables at startup is for demos. With several workers it races, and it never alters an existing table. Use Alembic.
- Older guides use `passlib` and `python-jose`. Check their last release first. `argon2-cffi` or `pwdlib`, and `PyJWT`, do the same jobs.
- `BackgroundTasks` run in the web process and die with it. Good for a log line, not for an order email.

## Django and Celery

- `QuerySet.update()`, `bulk_create()` and `bulk_update()` skip `save()` and its signals. `update()` also skips `auto_now`.
- `save()` writes every column and can undo a parallel change. Use `save(update_fields=[...])` or an `F()` expression.
- `bulk_create(ignore_conflicts=True)` hides rows that were not written.
- DRF allows everyone unless you set `DEFAULT_PERMISSION_CLASSES`. Set it closed, then open single views.
- Start tasks after commit: `delay_on_commit()` (Celery 5.4+) or `transaction.on_commit`. Pass ids, not model objects.
- With the Redis broker, an `eta`, `countdown` or late-acked task longer than the visibility timeout (1 hour by default) runs more than once. For later work, store a due date and let a periodic task pick it up.
- The default Celery worker pool does not work on Windows. For development use `--pool=solo`, which ignores time limits.

## Tests

- Patch the name where it is used (`app.orders.send_mail`), with `autospec=True`. A plain `Mock` accepts any method and any arguments.
- `ASGITransport` does not run startup and shutdown. Use `asgi-lifespan`, or `with TestClient(app)`.
- SQLite tests do not cover Postgres locks, JSON, constraints or time zones. Test against the engine you deploy.
- Rollback isolation breaks when the code commits. In SQLAlchemy 2, bind the session to an outer connection transaction with `join_transaction_mode="create_savepoint"`.
- Django's `TestCase` never commits, so `on_commit` callbacks do not run. Wrap the call in `captureOnCommitCallbacks(execute=True)`.
- Do not add `--disable-warnings`. Set `filterwarnings = ["error"]` with named exceptions, so deprecations show before an upgrade.

## Prove it

- Run the lint, type and test commands that the project's own CI runs, in the same environment. If there is no CI, say which ones you ran.
- Read the pytest summary for the count of passed, skipped and deselected tests. "No tests ran" and skipped async tests are not a pass.
- Break the line you fixed and see the test fail.
- For async servers: run with `PYTHONASYNCIODEBUG=1`, which logs steps over 100 ms, and send a fast request while a slow one runs.
- Django: `python manage.py makemigrations --check --dry-run` and `python manage.py check --deploy`.
