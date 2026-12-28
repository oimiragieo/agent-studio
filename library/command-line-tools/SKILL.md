---
name: command-line-tools
description: Use when writing a script, a tool people run in the terminal (CLI) or a small desktop app, automating a chore, or packaging something people install or double-click on Windows, Mac or Linux. Covers which language and packaging to pick, Bash and PowerShell traps, output and exit codes, Electron and Tauri, installers, signing warnings and testing on a clean machine.
from: ecc/generating-python-installer, ecc/windows-desktop-e2e, ecc/terminal-opener, agent-studio/powershell-expert, agent-studio/windows-terminal, agent-studio/electron-pro, agent-studio/tauri-desktop-developer, noca/terminal-controller, noca/log-viewer, noca/install-script
---

# Command-line tools and small apps

It works in your terminal, in your folder, with your tools installed. The user has none of the three.

## Choose

Ask who runs it, on which systems, how often, and whether they can open a terminal.

| Who                | Build                                                                                    |
| ------------------ | ---------------------------------------------------------------------------------------- |
| Only this project  | A script in the language the project already uses                                        |
| Developers         | An npm package run with `npx`, or a Python package run with `uvx` or `pipx`              |
| Anyone, no runtime | One binary: Go or Rust, or `bun build --compile` / `deno compile` for JavaScript         |
| People who click   | A web page first. A desktop app only if it needs files, devices, the tray or offline use |

- Bash is fine for up to about 50 lines on Unix. If it must run on Windows, or parses data, write Python or Node.
- **Tauri**: small download, needs Rust, uses each system's own web engine, so test layout on all three. **Electron**: the same Chromium everywhere, but a far larger download. Choose Electron when the team knows only JavaScript or the rendering must match.

## Behaviour people rely on

- Results go to stdout. Progress, prompts and errors go to stderr. Otherwise `tool | other` breaks.
- Exit 0 for success, 1 for failure, 2 for wrong usage. If one of ten items failed, the exit code is not 0.
- Offer `--json` for programs. Turn off colour when stdout is not a terminal or `NO_COLOR` is set.
- Ask questions only when stdin is a terminal. Otherwise fail and name the missing flag. A prompt in CI can hang until the job times out.
- Anything that deletes or overwrites: `--dry-run`, a list of what will change, and `--yes` to skip the question. Write to a temporary file in the same folder, then rename.
- Do not take secrets as arguments: they show in process lists and shell history. Use an environment variable, stdin or the system's key store.
- Put settings in `%APPDATA%` on Windows, `~/Library/Application Support` on Mac, and `$XDG_CONFIG_HOME` or `~/.config` on Linux. Never next to the program: that folder is often read-only or replaced on update.
- Error text says what failed, with which file, and what to do next. Show the stack trace only with `--verbose`.
- Text from outside (logs, file names, model output) can move the cursor, fill the clipboard or fake a line. Strip escape sequences, control characters and direction marks before printing. Then hide secrets, and cut last.
- A status gets a word and a shape, not only a colour, looked up by the whole word: "disconnected" contains "connected". Show an unknown status as unknown, never as good.
- A live list stops following when the reader scrolls up, and starts again at the end. Keep the selection by id, not by row.

## Traps across systems

- **Starting programs**: pass a list of arguments, never a built string. On Windows, Node refuses to start `.cmd` files such as `npm.cmd` without a shell (`EINVAL`). With `shell: true`, arguments are not escaped. Run the tool's JavaScript file with `process.execPath`, or use `cross-spawn`.
- **npm scripts** run in `cmd.exe` on Windows: `FOO=1 cmd`, `rm -rf` and single quotes fail there. Put the logic in a Node file.
- **Text**: Python before 3.15 uses the old system encoding on Windows. Pass `encoding="utf-8"` to each `open`. An emoji printed into a pipe can crash with `UnicodeEncodeError`: call `sys.stdout.reconfigure(encoding="utf-8")`.
- **Files**: Windows usually cannot delete or replace an open file, ignores case, and forbids names such as `con` and `aux` and characters such as `:`. Use the language's temp folder, not `/tmp`.
- **Node**: `process.exit()` right after a large write can cut off piped output. Set `process.exitCode` and let it end.
- **Signals**: Windows has no real SIGTERM. A killed process gets no chance to clean up, so tidy leftovers at the next start.
- **One shell for many commands**: end each with a random marker that carries the exit code, let one command run at a time, and throw the shell away after a timeout. Otherwise late output lands in the next answer.
- **Mac**: the system Bash is 3.2, without associative arrays or `mapfile`. `sed -i` needs `''`, and `date -d` and `grep -P` are missing.

## Bash

- `set -euo pipefail`, quote every variable, and `trap cleanup EXIT`.
- `-e` does not fire inside `if`, `&&` or `||`, and `local x=$(cmd)` hides the failure of `cmd`. Declare first, assign on the next line.
- Guard deletions: `rm -rf -- "${dir:?}/build"`.

## PowerShell

- `$ErrorActionPreference = 'Stop'` does not cover the exit code of programs such as `git` or `npm`. Check `$LASTEXITCODE` after each, or set `$PSNativeCommandUseErrorActionPreference = $true` in 7.4 or newer. `robocopy` returns 1 to 7 on success.
- Windows ships 5.1: no `&&`, no `? :`, `>` writes UTF-16, and a script without a byte order mark is read in the old encoding, so accents break. Write for 5.1 if people double-click it, or put `#Requires -Version 7` at the top.
- `ConvertTo-Json` cuts off at depth 2 by default. Pass `-Depth`. One result comes back as a single object, not a list: wrap it in `@(...)`.
- Use `-LiteralPath` for file names that may contain `[ ]`. Never pass input to `Invoke-Expression`.
- Windows client machines block scripts by default. Give users the full line: `powershell -ExecutionPolicy Bypass -File tool.ps1`.
- To open a new window from a program, use `cmd /c start "" wt ...`. `wt` is an alias that some programs cannot start directly, and the empty title is required.

## Desktop apps

- **Electron**: keep `contextIsolation` and `sandbox` on and `nodeIntegration` off. Expose one function per task in the preload, never `ipcRenderer` itself. Check every argument in the main process.
- Check a path with `path.relative`. `startsWith("/data/files")` also accepts `/data/files-evil`.
- Open outside links only after checking for `https:`.
- A link such as `myapp://` arrives through `open-url` on Mac. On Windows and Linux it is in `process.argv` on first start and in `second-instance` later. Handling only the second loses the first click.
- **Tauri 2** uses capability files. Advice about an `allowlist` is for version 1. Your own commands are open to every window by default: restrict them in `build.rs` when a window shows outside content. Commands that are not `async` run on the main thread and freeze the window.
- Back up the update-signing key. Without it, installed Tauri apps can no longer update themselves.

## Package and ship

- Build on each target system in CI. PyInstaller cannot cross-build, and signing for Mac is simplest on a Mac runner. On Linux, build on the oldest system you support, or users see a `GLIBC` error.
- Python apps: folder mode starts faster and tends to trigger fewer virus warnings than one-file mode, so put the folder in an installer. If the app uses `multiprocessing`, call `freeze_support()` first or it starts itself again and again. In windowed mode `sys.stdout` is `None`, so log to a file. Avoid UPX.
- Do not pick 32-bit Python to save space: many current packages have no 32-bit build.
- Installer: per user without administrator rights when possible, the same app id in every version, and uninstall removes only what was installed. A rule that wipes the whole install folder deletes user files if they chose a shared folder.
- Unsigned apps show a warning on Windows (Smart App Control may block them outright) and are blocked on Mac until the user overrides it. Tell the person before release, with cost and waiting time. A costly EV certificate no longer removes the Windows warning at once: reputation still has to grow.
- Update in place only through a signed channel. Electron's portable Windows build does not update itself.

## Test the interface

- Electron: Playwright's Electron support. Tauri: its WebDriver covers Windows and Linux; check Mac support first.
- Native Windows: `pywinauto` with the `uia` backend, finding controls by automation id. WPF takes it from `x:Name`. WinForms takes it from the control's `Name`, not from `AccessibleName`. Wait for a state, never sleep.

## Prove it

- Install the packed file, not the source: `npm pack`, then install the `.tgz` in an empty folder. Missing files show up only here.
- Run it on a clean machine without your tools: Windows Sandbox, a new virtual machine or a plain container. A Linux container says nothing about Windows or Mac.
- Try a path with spaces and an accent, a read-only folder, no network, output into a pipe, empty input and Ctrl+C.
- Check the exit code after a forced failure: `echo $?` in Bash, `$LASTEXITCODE` in PowerShell.
- Run it twice, then upgrade over the previous version. Settings survive and nothing doubles.
- Give the installer a changed download, a missing checksum and two checksums for one file, with a working version already there. It must refuse each and leave the old version running.
- False pass: it runs from the repository. There it finds your `node_modules`, your `PATH` and your login.
