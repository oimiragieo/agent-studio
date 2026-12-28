# Agent Studio

A small plugin for Claude Code. It stops real mistakes, learns from past sessions, finds the few skills a job needs, and lets you watch it all from the helm of a steampunk ship.

![The Bridge: sessions circle a plasma heart in brass rings, their tool calls strike it as lightning, and one of them says it needs you](docs/helm.jpg)

```
/plugin marketplace add oimiragieo/agent-studio
/plugin install agent-studio@agent-studio
```

It needs Node 22 or later and installs nothing else.

## Gates

Twelve checks run before a tool does something, or when Claude says it is finished. They are silent until they stop something, and then they say why and what to do instead.

| Gate         | What it stops                                                                                  |
| ------------ | ---------------------------------------------------------------------------------------------- |
| `wipe`       | Deleting a home, system or drive root, `.git`, or the shared trunk                             |
| `secrets`    | A live credential written to a file or put in a command                                        |
| `skipchecks` | `--no-verify`                                                                                  |
| `sweep`      | `git add -A`, which also stages scratch files and other agents' half-finished work             |
| `namespace`  | On Windows, a path the tool cannot open, or a file name such as `nul` that Windows cannot hold |
| `escapes`    | An inline script whose `\b` or `C:\new` would reach the disk as something else                 |
| `mute`       | Switching off a lint rule, a type check or a test without saying why                           |
| `repeat`     | A call that has just failed three times, unchanged                                             |
| `resend`     | Opening a pull request, publishing or posting again when the first try got no answer           |
| `unproven`   | "All tests pass" when nothing ran them since the code last changed                             |
| `walkpast`   | A defect that was noticed and left                                                             |
| `stall`      | Ending a turn by asking to do what was already asked for                                       |

They read a command the way a shell does, so `echo "rm -rf /"` is fine and `cd / && rm -rf *` is not. They catch accidents, not someone determined to get around them.

Switch any off in the plugin's settings, under `gates_off`. To see what they would have stopped in your recent sessions, run `studio replay`.

When a long conversation is summarised, the same hook hands Claude what a summary tends to lose: your own words, including what you typed while it was working, the files it changed, and the calls that are still failing. That takes no model call.

## Skills

| Say                                    | What happens                                                                                                         |
| -------------------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| `/agent-studio:helm`                   | Opens the heads-up display: live sessions, a game against the gates, all of Claude's memory, and every skill you own |
| `/agent-studio:build a booking page`   | Makes it from start to finish: sized, sliced, tested, reviewed                                                       |
| `/agent-studio:pick an online shop`    | Finds the few skills that fit, in the library, in your own skills or in ECC                                          |
| `/agent-studio:dream`                  | Reads recent sessions and writes down lessons, each checked against its evidence                                     |
| `/agent-studio:play how B-trees split` | Builds a small working model you can push and break                                                                  |
| `/agent-studio:inspect`                | Independent agents use, look at and attack your work until a fresh one finds nothing                                 |

Behind them is [the library](library/README.md): one short playbook per topic, merged from the best of [ECC](https://github.com/affaan-m/ECC), NVIDIA's [NOCA](https://github.com/NVIDIA/NOCA) and the previous Agent Studio. It takes up no room in your sessions. `pick` and `build` open the few that a job needs, so nothing has to be installed.

## The helm

![The Shield, the Memory and the Armoury](docs/stations.jpg)

Turn the ship with the arrow keys, or drag.

- **Bridge.** Each session is a pod and each tool call a beam into the heart. The agents a session starts fly beside it. Every pod says whether it is running, waiting for an answer, done, or needs you.
- **Shield.** Claude is about to run a command: let it through, or raise the shield? The real gates decide who was right. You can also try to get one past them.
- **Memory.** Everything Claude wrote down, as stars. Ask it something and follow the threads.
- **Armoury.** Every skill you own in one wheel. Say what you want to make, and the few that fit are drawn out.

Three tunes play while you work, and they pick up as your sessions do. Music and sound effects have their own switches (`M` and `E`), and it all works in silence. Everything you hear is synthesised in the page: there are no recordings.

## Agents

Claude calls these when they fit, or you can ask for one by name.

| Agent       | Its job                                                                      |
| ----------- | ---------------------------------------------------------------------------- |
| `skeptic`   | Attacks a claim it did not make                                              |
| `scout`     | Finds things cheaply                                                         |
| `detective` | Finds why something fails, proves it both ways, and leaves the fixing to you |
| `historian` | Digs up what was decided in past sessions, and why, with the exact words     |
| `newcomer`  | Tries your work as a first-time user, without reading the code               |
| `eye`       | Judges how something looks from real screenshots                             |

## The command line

From a clone, `node cli/studio.js` lists every command: `pick`, `census`, `search`, `replay`, `harvest`, `learn`, `drop`, `forget`, `stale` and `helm`. All but `helm` take `--json`.

`census` is a good first one. It shows what your installed skills cost and which of them you ever open. `search "sqlite postgres"` finds what you and Claude said about something in past sessions. `stale` finds memory notes that point at files which are gone.

## Privacy

Everything runs on your machine and nothing is sent anywhere. The gates log which one fired and when, never the command. The helm listens on `127.0.0.1` only. What Agent Studio keeps is in `~/.claude/agent-studio`, and you can delete it at any time.

## Working on it

```
pnpm install
pnpm check
```

Load a checkout with `claude --plugin-dir .`. Before you change a gate, run `studio replay` before and after: a false alarm costs more trust than a miss.

| Folder              | What is in it                                                                                |
| ------------------- | -------------------------------------------------------------------------------------------- |
| `src/`              | The gates, shell parser, picker and dreaming. The first three do no I/O and run in a browser |
| `cli/`              | The hook process and the `studio` command                                                    |
| `helm/`             | The heads-up display. No build step                                                          |
| `skills/` `agents/` | What Claude lists                                                                            |
| `library/`          | Playbooks that Claude opens when a job needs them                                            |
| `scripts/channels/` | The Telegram daemon from the previous version, on its own                                    |

The previous version is at the tag [`v3-legacy`](https://github.com/oimiragieo/agent-studio/tree/v3-legacy).
