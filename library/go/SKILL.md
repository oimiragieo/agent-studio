---
name: go
description: Use when writing, reviewing, testing or fixing Go (golang) code, such as an HTTP API, gRPC service, worker or command line tool, a go.mod or build error, a goroutine leak, a data race or a server that hangs under load. Covers unsafe defaults in net/http and database/sql, shutdown order, version-dependent advice, and test runs that pass without testing.
from: ecc/golang-patterns, ecc/golang-testing, ecc/go-reviewer, ecc/go-build-resolver, agent-studio/go-expert
---

# Go

Most Go trouble in production comes from zero values that mean "no limit": no timeout, no maximum, no cancellation. The compiler and the tests say nothing about them.

## Read `go.mod` first

The `go` line, not the installed toolchain, decides language behaviour.

| `go` line      | What changes                                                                                                                           |
| -------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| 1.22 and later | Loop variables are new per iteration: delete `x := x`. `http.ServeMux` routes `"GET /users/{id}"`: a small API needs no router package |
| 1.24 and later | `b.Loop()`, `t.Context()`, `os.Root`, JSON `omitzero`, `tool` lines in `go.mod`                                                        |
| 1.25 and later | `testing/synctest` for time and goroutines, `sync.WaitGroup.Go`, `GOMAXPROCS` follows the container's CPU limit                        |

Below 1.22 the old loop capture bug is real: check before removing the copy. Do not raise the line to get one helper without asking, because it raises the minimum for everyone who imports the module.

## HTTP servers and clients

- `http.ListenAndServe` and an empty `http.Server` have no timeouts. Set at least `ReadHeaderTimeout` and `IdleTimeout`. A `WriteTimeout` cuts off streaming and server-sent events: lift it for those handlers with `http.NewResponseController(w).SetWriteDeadline`.
- `http.DefaultClient` waits forever. Build one client with a `Timeout` and share it. A new `Transport` per call leaks connections.
- Close the response body on every path, and read it to the end, or the connection is not reused. A 500 is not an `err`.
- Bound request bodies with `http.MaxBytesReader`. `json.Decoder` accepts unknown fields and stops after the first value: use `DisallowUnknownFields` where a typo should be an error.
- The pattern `/` matches every path. For the home page only, write `/{$}`.
- `return` after `http.Error`. It does not stop the handler.
- A nil slice encodes as `null` and breaks clients that loop over it. Return `[]T{}` at the API edge. `omitempty` does nothing for a `time.Time` or a struct.

Shutdown is wrong in most examples: `ListenAndServe` returns `http.ErrServerClosed` the moment `Shutdown` starts, so if `main` returns there, open requests die. Order:

1. `signal.NotifyContext`, and run the server in a goroutine.
2. On the signal, call `Shutdown` with a fresh context, shorter than the platform's kill delay.
3. Wait for `Shutdown` to return, then stop workers, then close the database.

`Shutdown` does not wait for WebSockets or other hijacked connections. Close those yourself.

## Goroutines and context

- Before you write `go`, name what ends it and who waits for it. If you cannot, do the work inline.
- Bound the fan-out: `errgroup.WithContext` plus `g.SetLimit(n)`. One goroutine per input falls over at the first large list.
- A producer that sends on an unbuffered channel leaks when the reader leaves early. Select on `ctx.Done()` around each send.
- A worker pool that calls `wg.Wait()` and then `close(results)` deadlocks unless it runs beside the code that reads the results.
- A panic in a goroutine you started kills the whole process. The recovery in the HTTP server does not cover it.
- Work that must outlive the request: `context.WithoutCancel(ctx)` with its own timeout. The request's context is cancelled when the handler returns, so an "async" email silently never sends.
- `sync.Map` is for keys written once or disjoint sets of keys. Otherwise use a map and a mutex. Never copy a struct that holds a mutex.

## Errors and interfaces

- `%w` makes the inner error part of your API: callers will match on it. Use it inside a module, use `%v` at a border where you may swap the library. "Always wrap" is wrong there.
- Handle an error once: log it or return it, not both.
- A nil `*MyErr` returned as `error` is not `nil`. Declare the return type as `error` and return a literal `nil`.
- `defer f.Close()` on a file you wrote hides a failed write. Return the error from `Close`.
- `defer` in a loop runs at function end. Move the body to a function.
- Declare the interface in the package that uses it, when a second implementation or a test needs it. Do not mirror each struct with one.
- Skip the `pkg/` folder and four empty layers. Start flat, move private code under `internal/`, split a package when its name stops fitting.

## Database

- `sql.Open` does not connect: `PingContext` at start. Open connections are unlimited by default, so set `SetMaxOpenConns` below the server's limit divided by the number of instances, and set `SetConnMaxLifetime`.
- Check `rows.Err()` after the loop. Without it a dropped connection looks like a short list.
- Inside a transaction, one call to `db` instead of `tx` runs outside it, and can deadlock when the pool is small.
- SQLite `:memory:` gives each pooled connection its own empty database. Symptom: "no such table" now and then. Use `SetMaxOpenConns(1)` or a file in `t.TempDir()`.

## Paths and commands

- `filepath.Clean` plus a prefix check still allows `/data-old` for `/data`, and follows symlinks. Use `os.Root` (1.24), or `filepath.IsLocal` when links are not a risk.
- `exec.Command` runs no shell. Do not add `sh -c` around input. A value that starts with `-` is still read as a flag: put `--` before it.

## Build and modules

- Import cycle: move the interface to the consumer before you make a `common` package.
- Checksum mismatch: find out why the module changed (moved tag, proxy, private repository). Do not delete `go.sum` or set `GONOSUMDB` to get past it. Private modules need `GOPRIVATE`.
- Run `go mod tidy` after the code builds, and read the `go.mod` diff: it can change versions.
- golangci-lint 2 needs `version: "2"` in its config, moved formatters to their own section and folded `gosimple` into `staticcheck`. Older configs fail to load. Run the version the project pins.

## Prove it

```text
gofmt -l .
go vet ./...
go test -race -shuffle=on -count=1 ./...
govulncheck ./...
```

- `gofmt -l` exits 0 even when it lists files. Any output is a failure.
- `(cached)` means the test did not run. `-count=1` forces it. "no test files" and "no tests to run" also exit 0.
- `-race` only sees races on lines that ran, and needs cgo and, except on macOS, a C compiler, often missing on Windows. Then run it in CI or a container, and say that you did not run it here.
- Files with build tags are skipped silently. Look for `//go:build integration` and run those with `-tags`.
- Time and goroutine tests: `synctest` or an injected clock, never `time.Sleep`. For leaks, compare `runtime.NumGoroutine()` before and after with a retry, or use the project's leak checker.
- Fuzz parsers with a round trip or a "never panics" property for 30 seconds, and commit the inputs it finds under `testdata/fuzz`.
- Server: start it, send a slow request, send the stop signal, and see the request complete.
