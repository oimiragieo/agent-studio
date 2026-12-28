import { createBox } from './box.js';
import { createDepot } from './depot.js';
import { createLine } from './line.js';
import { createSky } from './sky.js';
import { setSound } from './sound.js';
import { createWorld, still } from './world.js';

const $ = selector => document.querySelector(selector);

function start() {
  const world = createWorld($('#stage'));
  const line = createLine(world, $);
  const depot = createDepot(world, $);
  const sky = createSky(world, $);
  const places = { line, box: createBox(world, $), depot, sky };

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
    document.body.dataset.place = here;
    world.look(here);
    places[here].show(true);
  };
  addEventListener('hashchange', visit);
  // The address does not change when you are already there.
  $('nav a[href="#line"]').addEventListener('click', () => line.ride());

  const tip = $('#tip');
  const stage = $('#stage');
  function point(event) {
    const found = places[here].at?.(event);
    tip.hidden = !found;
    stage.classList.toggle('over', Boolean(found));
    if (!found) return;
    const part = (tag, textContent) => Object.assign(document.createElement(tag), { textContent });
    if (here === 'line') {
      const { name, tool, label, verdict } = found;
      if (tool) tip.replaceChildren(part('b', `${tool} in ${name}`), part('code', label));
      else tip.replaceChildren(part('b', name), part('p', 'Click to climb on or off'));
      if (verdict) tip.append(part('p', verdict.why));
    } else if (here === 'sky') {
      tip.replaceChildren(part('b', found.title), part('p', found.project));
    } else {
      const lately = found.used ? `opened ${found.used}× lately` : 'not opened lately';
      tip.replaceChildren(part('b', found.name), part('p', `${found.cost} tokens, ${lately}`));
    }
    const { offsetWidth: w, offsetHeight: h } = tip;
    const x = Math.min(event.clientX + 16, innerWidth - w - 12);
    const y = Math.min(event.clientY + 16, innerHeight - h - 12);
    tip.style.translate = `${x}px ${y}px`;
    return found;
  }
  let pressed;
  let dragged = false;
  // Without a mouse to leave, a tip lasts until the next press or key, or a change of place.
  for (const next of ['pointerdown', 'keydown', 'hashchange'])
    addEventListener(next, () => (tip.hidden = true), true);
  stage.addEventListener('pointerdown', event => {
    pressed = event;
    dragged = false;
  });
  stage.addEventListener('pointermove', event => {
    if (event.buttons) {
      tip.hidden = true;
      // A drag from the panel has no press here.
      dragged ||=
        pressed && Math.hypot(event.clientX - pressed.clientX, event.clientY - pressed.clientY) > 6;
    } else if (event.pointerType === 'mouse') point(event);
  });
  stage.addEventListener('click', event => {
    // A drag turns the camera and also ends in a click.
    if (dragged) return;
    const found = point(event);
    if (here === 'sky') {
      tip.hidden = true;
      return sky.choose(found);
    }
    if (!found?.session || here !== 'line') return;
    line.ride(found.session);
    // The camera moves off, but why a wagon was stopped is still worth reading.
    if (!found.verdict) tip.hidden = true;
  });
  stage.addEventListener('pointerleave', event => {
    if (event.pointerType === 'mouse') tip.hidden = true;
  });
  addEventListener('keydown', event => {
    if (event.key !== 'Escape') return;
    if (here === 'line') line.ride();
    if (here === 'sky') sky.choose();
  });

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
