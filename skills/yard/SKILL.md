---
name: yard
description: Use when someone wants to watch their Claude Code sessions live, see what agents are doing right now, play the signal box game to learn which commands are dangerous, or browse their skills as crates. Opens a 3D model railway in the browser.
---

# Yard

1. Start it in the background, so the session stays free:

   ```bash
   node "${CLAUDE_PLUGIN_ROOT}/cli/studio.js" yard
   ```

   If the port is taken, a yard may be open already: try the address first, then add `--port 4176`.

2. Give the person the address it prints, with the place that suits what they asked for:

   | Place    | What is there                                                                |
   | -------- | ---------------------------------------------------------------------------- |
   | `#line`  | Each session on this machine is a train, each tool call a wagon              |
   | `#box`   | A game: judge commands before the real gates do, or try to get one past them |
   | `#depot` | Every skill they own as a crate. A goal loads the few that fit               |

3. Leave it running until they are done with it, then stop the background task.

It listens on this machine only. It shows tool names and short labels, never what anyone said.

If someone gets a harmful command past the gates in the signal box, that is a finding: ask for the exact command, then add it to `test/gates.test.js` in Agent Studio as a failing case.
