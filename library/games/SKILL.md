---
name: games
description: 'Use when making a game: a browser game, a 2D or 3D game, a Phaser, Three.js, Godot, Unity or Unreal project, a game loop, GDScript, collisions, a leaderboard, game feel, or publishing on itch.io. Covers choosing an engine, speed that changes with the screen, browser sound and input traps, Godot traps, and testing a game without a human.'
from: ecc/godot-patterns, ecc/godot-testing, ecc/gdscript-reviewer, agent-studio/gamedev-expert, agent-studio/gamedev-pro
---

# Games

Two things go wrong most: weeks of systems before anyone checked that the core action is fun, and a game that runs at a different speed on another screen.

## Ask first

- Where is it played: a link, a phone, Steam, a console? This decides the engine more than the genre does.
- One sentence: what does the player do every second? Build only that first, with plain shapes, and hand it over to play. Art, menus and levels come after a "yes, again".
- Alone or together online? Real-time multiplayer is a different project: server authority and prediction have to be there from day one. Offer turn-based or a shared leaderboard first.

## Choose the engine

| Situation                                                 | Take                                                                  |
| --------------------------------------------------------- | --------------------------------------------------------------------- |
| Share by link, one mechanic                               | Plain canvas and TypeScript, no engine                                |
| Share by link, 2D with sprites, tilemaps, physics         | Phaser                                                                |
| Share by link, 3D                                         | Three.js for a scene you control, Babylon.js for more engine built in |
| Download, Steam or phone, 2D or modest 3D                 | Godot with GDScript                                                   |
| Console, large asset store needs, or a team that knows C# | Unity                                                                 |
| High-end 3D with a team                                   | Unreal. Not for the web                                               |

- Godot web export: works for small games, but ships tens of megabytes before compression and uses the Compatibility renderer. C# projects could not export to the web in Godot 4: check the installed version's docs first. Threads need the `Cross-Origin-Opener-Policy` and `Cross-Origin-Embedder-Policy` headers, so leave them off unless you control the host.
- Agents edit text formats well (TypeScript, `.gd`, `.tscn`) and editor-made binary assets badly. For Unity and Unreal, plan which steps the person does in the editor.

## The loop

Step the rules at a fixed rate and draw as often as the screen asks. One step per frame runs twice as fast on a 120 Hz screen.

```js
const STEP = 1 / 60;
let last = performance.now(),
  bank = 0;
function frame(now) {
  bank += Math.min((now - last) / 1000, 0.25); // a hidden tab returns with minutes of time
  last = now;
  while (bank >= STEP) {
    update(STEP);
    bank -= STEP;
  }
  draw(bank / STEP); // blend previous and current positions
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
```

- Keep `update` free of drawing, wall-clock time and `Math.random()`. Pass in a seeded generator. That makes tests, replays and bug reports possible.
- One explicit state for the mode (title, playing, paused, over) and one per enemy. Pairs of booleans produce "dead but still jumping".
- Fast objects pass through thin walls. Sweep the path or use the engine's continuous collision. Thicker walls only hide it.
- Reuse bullets and particles in the browser and Unity, where garbage collection causes hitches. Reset every field when you reuse one. In Godot, pool only when the profiler says so.

## Browser traps

- Sound is silent until the player clicks or presses a key. Start or resume the `AudioContext` inside that handler. A "Click to play" screen solves it.
- Read keys with `event.code`, not `event.key`, so WASD is in the right place on other layouts. Clear held keys on `blur`, or the player walks forever after Alt+Tab.
- `preventDefault` for arrows and space, or the page scrolls. `touch-action: none` on the canvas, and real touch controls if a phone may open the link.
- Blurry canvas: size it by `devicePixelRatio`, capped at 2 to protect phones.
- Phaser: `create` runs again on every restart. Listeners on the game, window or registry pile up unless removed on the scene's `shutdown` event. Symptom: each retry doubles the damage or the sound.
- Inside React, create the game in an effect and destroy it in the cleanup. Two canvases means that is missing.
- Three.js: removing a mesh does not free the GPU. Call `dispose()` on geometry, material and textures, and watch `renderer.info.memory` across level loads.
- itch.io: a zip with `index.html` at its root, relative asset paths (Vite `base: './'`), and exact filename case, which Windows forgives and the host does not. Storage can throw inside an iframe: wrap `localStorage`.
- Any score sent by the browser can be forged. The server should at least check it against play time and the possible maximum, and limit the rate.

## Godot traps

- An `@export` value from the scene is set after the script's variables. `var current := maximum` keeps the default, not the inspector value. Set it in `_ready`. `@onready` variables are null in `_init`.
- Let `died` fire once. Several hits in one frame emit it several times.
- After every `await`, check `is_instance_valid()` on what you kept, and that you are still in the tree. `get_tree().create_timer(1.0)` keeps running while the game is paused. Pass `false` as the second argument.
- `move_and_slide()` already applies delta to `velocity`. Gravity and acceleration added to `velocity` still need it.
- A shared `.tres` changed at run time changes every user of it. `duplicate()` first.
- Never load a player's save or mod as `.tres` or `.res`: they can carry scripts. Use JSON and check types and ranges.
- Call down, signal up. Use `%UniqueName` or an exported reference, not `../../`. Keep per-level state out of autoloads, or it survives a restart.
- Put rules in `RefCounted` classes so they run without a scene.
- Commit `.uid` files (4.4 and later), ignore `.godot/`. Use InputMap actions, not `KEY_*`.

## Feel

- Start values for a jump game: about 0.1 s of coyote time, 0.1 s of jump buffer, and faster falling than rising. A hit wants sound, a flash and a pause of 0.05 to 0.1 s.
- Put these numbers in one file or resource so the person can tune them without you.
- Restart in under a second. Include pause, mute, and a switch for screen shake and flashing.

## Prove it

- Browser: test `update` in plain Node, including that one second of steps moves the player the same distance whatever the frame split. Then open the real page, send keys, take two screenshots seconds apart, and read the console. A title screen that renders proves nothing.
- Frame rate in a headless browser is software drawing. Measure on the weakest device you mean to support.
- Godot, in this order:

```text
godot --headless --path . --import
godot --headless --path . --check-only --script res://path/file.gd
godot --headless --path . --quit-after 5
godot --headless --path . res://tests/verify.tscn
```

- False alarm: `--check-only` reports "Identifier not found" for autoload names. The boot run is the judge.
- False pass: Godot can exit 0 after printing `SCRIPT ERROR`. Search the output for it. A script error also aborts just that test function, so have the test scene compare the number of checks run with the expected number, call `quit(1)` on failure, and run under a time limit.
- Simulated mouse and UI input often fails headless in Godot. Use a virtual display (`xvfb-run` on Linux) or test the rules layer.
- Machines cannot judge fun. End by asking the person to play for two minutes, and ask where they got bored.
