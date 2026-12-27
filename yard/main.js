import { createLine } from './line.js';
import { createWorld, still } from './world.js';

const $ = selector => document.querySelector(selector);

function start() {
  const world = createWorld($('#stage'));
  const line = createLine(world, $);

  const small = matchMedia('(max-width: 760px)');
  const panel = $('#panel');
  const fit = () => {
    const { width, height } = panel.getBoundingClientRect();
    world.setInset(small.matches ? { left: 0, bottom: height } : { left: width + 24, bottom: 0 });
  };
  new ResizeObserver(fit).observe(panel);
  small.addEventListener('change', fit);

  const toggle = (button, on, change) => {
    const set = value => {
      button.setAttribute('aria-pressed', value);
      change(value);
    };
    set(on);
    button.addEventListener('click', () => set(button.getAttribute('aria-pressed') !== 'true'));
  };
  toggle($('#evening'), true, on => world.setEvening(on));
  toggle($('#run'), !still, on => line.run(on));
  world.start();
}

try {
  start();
} catch (error) {
  console.error(error);
  $('#link').textContent =
    `The railway needs WebGL, and this browser did not provide it (${error.message}).`;
}
