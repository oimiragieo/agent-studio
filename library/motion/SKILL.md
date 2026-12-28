---
name: motion
description: Use when adding or fixing animation, such as page transitions, scroll effects, modals, toasts, drag and swipe, loading states, or when movement feels janky, slow or distracting, or for recording a demo video of an app. Covers when not to animate, timings, enter and exit traps in CSS and Motion (Framer Motion), reduced motion and frame checks.
from: ecc/motion-foundations, ecc/motion-patterns, ecc/motion-advanced, ecc/make-interfaces-feel-better, ecc/ui-demo
---

# Motion

Most interface animation is too slow, too frequent, and breaks when the user acts before it ends. Animate to show where something came from, what changed, or that an action was received. Otherwise leave it out.

## Decide

- The more often an action happens, the less it should move. Typing, keyboard shortcuts and table navigation: none. A first-run moment can afford some.
- Use the lightest tool that works: CSS transition, then CSS keyframes, then the Web Animations API, then a library already installed. Add a library only for springs that follow a finger, shared-element layout moves, or long timelines.
- State changes use transitions, because they can turn round halfway. Keyframes restart from the beginning, so a quickly toggled menu jumps.
- One planned entrance per page beats a fade on every section.

## Numbers

| What                       | Time                                      |
| -------------------------- | ----------------------------------------- |
| Press, hover, tooltip      | 100 to 150ms                              |
| Menu, popover, toast       | 150 to 250ms                              |
| Dialog, sheet, page change | 200 to 350ms                              |
| Exit                       | about two thirds of the entrance          |
| Stagger                    | 30 to 80ms an item, 300 to 400ms in total |

- Ease-out for things that arrive or answer a click. Ease-in-out for things that move across the screen. Linear only for spinners and progress.
- Start from scale 0.95 to 0.98, never from 0. Travel 4 to 16px. Press scale about 0.97.
- Popovers grow from their trigger: set `transform-origin`.
- Cap a stagger by group. Forty rows at 80ms means the last row arrives after three seconds.

## Traps in CSS

- Animate `transform` and `opacity`. Width, height, top and margin cause layout on every frame. Large blurs and shadows are slow to paint even though they look harmless.
- Open to unknown height: a grid row from `0fr` to `1fr` with `overflow: hidden; min-height: 0` on the child. Scaling the panel with `scaleY` squashes the text and does not move the content below.
- Exit from `display: none`, for a dialog or popover: needs `transition-behavior: allow-discrete`, with `display` and `overlay` in the transition list, and `@starting-style` for the entrance. Check support for the browsers you target. Without support it should simply appear.
- `will-change` only on an element that stutters on its first frame. Used everywhere it costs memory and blurs text.
- Scroll-linked effects: use CSS `animation-timeline` inside `@supports`, or IntersectionObserver. Do not write styles in a scroll handler.
- Content hidden until a script reveals it stays blank without JavaScript, in print and in screenshots. Hide it only after the script has started, and never hide the main headline or image, because that delays the largest paint.

## Traps in Motion (`motion/react`, formerly `framer-motion`)

- Do not mix both package names in one app. Follow the one installed.
- Exit never plays: `AnimatePresence` must stay mounted outside the condition, its direct child needs a stable `key`, and that child needs `exit`.
- `initial={{ opacity: 0 }}` is written into the server HTML, so content is invisible until hydration. This is not a hydration mismatch, and a "mounted" flag in `initial` does nothing, because `initial` is read once. For content above the fold use `initial={false}` or a CSS entrance.
- Motion writes `transform` inline, so a CSS class that centres with `transform` is overwritten and the dialog jumps. Centre with grid or flex, or pass `x: "-50%"` to Motion.
- `layout` distorts text and corners while scaling: put `layout="position"` on the text and set radius and shadow through `style`. Avoid it on long lists.
- Drag to dismiss: constrain both ends (`{ top: 0, bottom: 0 }` with elastic). With only `top: 0`, a short drag leaves the sheet where it was dropped. Decide on distance or velocity, for example 120px or 500px/s, and always offer a close button.
- Next.js App Router: wrapping `children` in `AnimatePresence` keyed by the path usually shows the new page during the old page's exit. Animate only the entrance (`template.tsx`), or use view transitions if the installed versions support them.

## Reduced motion

- Motion ignores the system setting unless you set `<MotionConfig reducedMotion="user">`. View transitions, scroll scripts, canvas and autoplay video also need their own handling.
- Reduce means replace movement with a short fade or an instant change. Keep the feedback itself.
- With `animation: none`, `animationend` never fires. If your code removes the element on that event, it stays forever. Keep a very short duration or handle both paths.
- Anything that starts by itself and lasts more than 5 seconds beside other content needs a way to pause it. Nothing may flash more than three times in a second.

## Recording a demo of an app

- Work in this order: open every page and list the real fields and buttons, run the whole script without recording, then record. Unseen selectors are the main cause of failed takes.
- Playwright video: set `recordVideo.size` equal to the viewport, or it is scaled down. By default the recording has no mouse pointer: set `recordVideo.showActions` (1.61 or later), or draw one from `page.addInitScript`, which runs again on every navigation (attach it on `DOMContentLoaded`, because the body does not exist yet). The file is complete only after `context.close()`.
- Move the pointer to a target before clicking, type at 25 to 40ms a key, hold 2 to 3 seconds on each result.
- Log in before recording with a saved session, and use invented data. No real customers, tokens or emails in the frame.
- Make a missing element stop the script with an error. A script that logs and continues saves a broken video and reports success. Watch the result.

## Prove it

- Slow it to 10% in the browser's Animations panel. Look for a jump at the start or end, squashed text and a wrong origin.
- Interrupt it: double-click, open and close fast, press Escape halfway, navigate away. Nothing may stick, and input must work during the animation.
- Record a performance trace with 4x CPU slowdown. Look for layout work on each frame. Then try a real mid-range phone for anything dragged.
- Turn on the system's reduced motion setting and use the whole flow, including closing things.
- False passes: smooth on a developer machine, reduced motion checked only on the page load, and exit animations judged from the code.
