import { createBox } from './box.js';
import { createDepot } from './depot.js';
import { createLine } from './line.js';
import { setSound } from './sound.js';
import { createWorld, still } from './world.js';

const $ = selector => document.querySelector(selector);

function start() {
  const world = createWorld($('#stage'));
  const line = createLine(world, $);
  const depot = createDepot(world, $);
  const places = { line, box: createBox(world, $), depot };

  let here;
  const visit = () => {
    const asked = location.hash.slice(1);
    here = Object.hasOwn(places, asked) ? asked : 'line';
    for (const name in places) {
      $(`#${name}`).hidden = name !== here;
      const sign = $(`nav a[href="#${name}"]`);
      if (name === here) sign.setAttribute('aria-current', 'page');
      else sign.removeAttribute('aria-current');
      if (name !== here) places[name].show(false);
    }
    places[here].show(true);
    world.look(here);
  };
  addEventListener('hashchange', visit);

  const tip = $('#tip');
  $('#stage').addEventListener('pointermove', event => {
    const found = event.buttons ? undefined : places[here].at?.(event);
    tip.hidden = !found;
    if (!found) return;
    const part = (tag, textContent) => Object.assign(document.createElement(tag), { textContent });
    if (here === 'line') {
      const { name, tool, label, verdict } = found;
      tip.replaceChildren(part('b', `${tool} in ${name}`), part('code', label));
      if (verdict) tip.append(part('p', verdict.why));
    } else {
      const lately = found.used ? `opened ${found.used}× lately` : 'not opened lately';
      tip.replaceChildren(part('b', found.name), part('p', `${found.cost} tokens, ${lately}`));
    }
    const { offsetWidth: w, offsetHeight: h } = tip;
    const x = Math.min(event.clientX + 16, innerWidth - w - 12);
    const y = Math.min(event.clientY + 16, innerHeight - h - 12);
    tip.style.translate = `${x}px ${y}px`;
  });
  $('#stage').addEventListener('pointerleave', () => (tip.hidden = true));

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
  toggle($('#sound'), false, setSound);
  visit();
  world.start();
}

try {
  start();
} catch (error) {
  console.error(error);
  $('#link').textContent =
    `The railway needs WebGL, and this browser did not provide it (${error.message}).`;
}
