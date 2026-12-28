---
name: rust
description: Use when writing, reviewing, testing or fixing Rust, such as a command line tool, an async web service with tokio or axum, a library crate, a borrow checker or Cargo error, unsafe code, or a Tauri desktop app. Covers clone versus redesign, async bugs that compile, debug and release differences, Tauri 2 permissions, and test runs that skip code.
from: ecc/rust-patterns, ecc/rust-testing, ecc/rust-reviewer, ecc/rust-build-resolver, agent-studio/rust-expert, agent-studio/tauri-native-api-integration, agent-studio/tauri-security-rules, agent-studio/tauri-desktop-developer
---

# Rust

"It compiles, so it works" fails in four places: panics, integer arithmetic, cancelled futures and locks. Spend review time there, not on style that clippy already checks.

## Before you write

- Read `rust-version`, `edition`, the workspace lints and the async runtime. Do not raise the edition or minimum version to fix one error without asking.
- Library or program? A library returns a typed error enum and never panics on input. A program uses `anyhow` with context. Do not leak another crate's error type through a public enum by accident: its major version becomes yours.
- Avoid a blanket `#[from] io::Error` on a variant with a specific name such as `Connection`. Every file error in the module then reports a connection failure.

## Borrow errors

Ask who owns the value, then pick the first that fits:

1. Shorten the borrow: a smaller block, or read the needed value out first.
2. Use the API made for it: `entry()`, `mem::take`, `Option::take`, `split_at_mut`, `retain`. The common "get, clone, then insert if missing" on a map is `entry().or_insert_with()`.
3. Borrow separate fields instead of calling a `&mut self` method.
4. Store an index or ID instead of a reference. Best for graphs and trees.
5. Clone. Fine for an `Arc`, a small value, or code that runs once. Wrong inside a hot loop.

`Rc<RefCell<_>>` moves the error to run time, and `unsafe` hides it. Neither is a fix for a borrow error.

## Panics and wrong numbers

- Integer overflow panics in debug and wraps silently in release. For sizes, money and anything from outside use `checked_` or `saturating_` operations.
- `as` truncates without a word: `300_i32 as u8` is 44. Use `try_from`.
- `&text[..10]` panics when byte 10 is inside a character. Use `chars()`, `get(..10)` or `char_indices`.
- `unwrap` is right for a fact you can prove. Write the proof in `expect("...")`. "Never unwrap" only moves the panic into a vague error.
- `debug_assert!` is gone in release. Do not put a safety check there.
- `base.join(user_path)` drops `base` when the input is absolute. Canonicalize, then compare with `Path::starts_with`, which compares whole components.

## Async

- A future can be dropped at any `.await`: by `timeout`, `select!`, or a client that disconnects. State half changed before that `.await` stays half changed. In `select!` loops use only calls documented as cancel safe: `mpsc::Receiver::recv` is, `read_exact` is not.
- Dropping a `JoinHandle` detaches the task. Dropping a `JoinSet` aborts its tasks. A panic inside a spawned task reaches your code only when someone awaits the handle.
- Never block a worker thread: `std::fs`, a database driver without async, heavy CPU work, `thread::sleep`. Symptom: unrelated requests stall together. Use `spawn_blocking`, and a limited pool for long CPU work.
- "Future is not `Send`": some value lives across an `.await`, often a `std::sync::MutexGuard`. Copy the data out and drop the guard in its own block. Reach for `tokio::sync::Mutex` only when the lock must be held during the wait.
- `if let Some(x) = m.lock().unwrap().get(..) { .. }` and `match` hold the lock for the whole body. Bind the value first.
- `async fn` in a trait works from Rust 1.75, but not behind `dyn`, and callers cannot assume the future is `Send`. For `Box<dyn Trait>` keep `async-trait` or return a boxed future.
- `reqwest` has no overall timeout by default. Set one on the client, and reuse the client.
- Bounded channels, and a semaphore or `buffer_unordered(n)` for fan-out. One `spawn` per item is not a plan.
- axum 0.8 writes path parameters as `/users/{id}`. The old `/users/:id` panics when the router is built, so construct the router in a test.
- `sqlx::query!` needs a database at build time. For CI run `cargo sqlx prepare`, commit `.sqlx`, and set `SQLX_OFFLINE=true`.

## Unsafe and C code

- Each block gets a `// SAFETY:` comment that says why the rule holds here, not what the call does.
- Do not let a panic cross into C, do not free C memory with Rust's allocator, and test with `cargo +nightly miri test` where no foreign call is involved.

## Cargo

- Commit `Cargo.lock` for programs. Update one crate with `cargo update -p name`, not everything.
- Two versions of a crate give "expected `X`, found `X`". Look with `cargo tree -d`, then `cargo tree -i name`.
- Features add up across a workspace, so a crate can build only because its neighbour enabled something. Check it alone with `cargo check -p name`.
- Windows: "linker `link.exe` not found" needs the Visual Studio C++ build tools. "Access is denied (os error 5)" on build means the old program is still running.
- Edition 2024: run `cargo fix --edition` first and read the diff. It makes `std::env::set_var` unsafe and changes when temporaries drop.

## Desktop apps with Tauri 2

- The "allowlist" in many guides is version 1. Version 2 uses files in `src-tauri/capabilities/`. Core permissions carry the `core:` prefix, for example `core:path:default`.
- A plugin command and its scope are separate. `fs:allow-read-file` alone still fails with a forbidden path until a scope names the folder.
- Your own commands in `invoke_handler` can be called from every window that has IPC unless you declare them in the build script's app manifest. Validate each argument in Rust. Checks in the web page are for comfort, not safety. Never load remote pages in a window with permissions.
- A plain `fn` command runs on the main thread and freezes the window. Use `async fn`, and no `std::fs` for large files inside it.
- Rust `file_path` is `filePath` in the JavaScript call. Send large data through a channel or a custom protocol, not one JSON reply.
- Updater signing is separate from Windows and macOS code signing. Back up that private key: if it is lost, installed apps can never update. Ask who keeps it before the first release.
- The page runs in WebView2, WebKit or WebKitGTK depending on the system. Test on each one. A pass in Chrome says little about Linux and macOS.

## Prove it

```text
cargo fmt --check
cargo clippy --workspace --all-targets --all-features -- -D warnings
cargo test --workspace --all-features
cargo test --workspace --doc
```

- If features exclude each other, `--all-features` is wrong: run the sets CI uses. Without `--all-targets` clippy skips tests and benches.
- `cargo nextest` does not run doc tests. A `no_run` doc example is compiled but never run.
- "0 passed; 12 filtered out" is green. Read the count, and look for `ignored`.
- Tests share one process: environment variables and the current folder leak between them.
- Test numeric and unsafe code in release too (`cargo test --release`). Overflow behaves differently there.
- For parsers and encoders add a round-trip property test, and commit the failing seeds.
- Run `cargo audit` or `cargo deny check` if the project has it. For Tauri, build and install the real package: permissions and paths differ from dev mode.
