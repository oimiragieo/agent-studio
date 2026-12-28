---
name: helm
description: Use when someone wants to watch their Claude Code sessions live, see what agents are doing right now or which session needs them, play the game that teaches which commands are dangerous, see all their skills at once, or see and search everything Claude remembers. Opens a steampunk heads-up display in the browser, with music and sound.
---

# Helm

1. Start it in the background, so the session stays free:

   ```bash
   node "${CLAUDE_PLUGIN_ROOT}/cli/studio.js" helm
   ```

   If the port is taken, a helm may be open already: try the address first, then add `--port 4176`.

2. Give the person the address it prints, with the station that suits what they asked for:

   | Station    | What is there                                                                                                                             |
   | ---------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
   | `#bridge`  | Each session on this machine is a pod, each tool call a beam into the heart, and each agent a drone beside its pod. It says who needs you |
   | `#shield`  | A game: judge commands before the real gates do, or try to get one past them                                                              |
   | `#memory`  | Every memory note as a star, one cluster per project. Ask it something, follow the threads, find the red notes whose files are gone       |
   | `#armoury` | Every skill they own in one wheel. A goal draws out the few that fit                                                                      |

3. Leave it running until they are done with it, then stop the background task.

Keys: arrows turn to the next station, `M` music, `N` next tune, `E` effects, `Esc` lets go.

It listens on this machine only. The Bridge shows tool names and short labels, never what anyone said. Memory shows the names and descriptions of notes, so mind who is watching the screen.

If someone gets a harmful command past the gates at the Shield, that is a finding: ask for the exact command, then add it to `test/gates.test.js` in Agent Studio as a failing case.
