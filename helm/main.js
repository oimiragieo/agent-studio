import { createArmoury } from './armoury.js';
import { createBridge } from './bridge.js';
import { createMemory } from './memory.js';
import { createShield } from './shield.js';
import { createSound } from './sound.js';
import { createWorld, still } from './world.js';

const $ = selector => document.querySelector(selector);
const KEY = 'helm';
const settings = {
  music: true,
  effects: true,
  volume: 70,
  track: 0,
  ...JSON.parse(localStorage.getItem(KEY) ?? '{}'),
};
const returning = localStorage.getItem(KEY) !== null;
const save = change => localStorage.setItem(KEY, JSON.stringify(Object.assign(settings, change)));

function start() {
  const world = createWorld($('#stage'));
  const sound = createSound();
  world.hear(sound.listen);
  const helm = { world, sound, $ };
  const places = {
    bridge: createBridge(helm),
    shield: createShield(helm),
    memory: createMemory(helm),
    armoury: createArmoury(helm),
  };

  // Places ----------------------------------------------------------------------------------
  let here;
  const visit = () => {
    const asked = location.hash.slice(1);
    const next = Object.hasOwn(places, asked) ? asked : 'bridge';
    if (here && here !== next) sound.play('turn');
    here = next;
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
    fit();
  };
  addEventListener('hashchange', visit);
  // The address does not change when you are already there.
  $('nav a[href="#bridge"]').addEventListener('click', () => here === 'bridge' && places.bridge.lock()); // prettier-ignore

  // The tape shows where the glass is really pointing, also while you drag it.
  const signs = [...document.querySelectorAll('#tape a')];
  const [tape, heading] = [$('#tape'), $('#heading')];
  world.onTick(() => {
    const now = world.heading();
    const pitch = tape.clientWidth / 300;
    tape.style.setProperty('--slide', `${(-now * pitch).toFixed(1)}px`);
    tape.style.setProperty('--pitch', `${pitch}px`);
    for (const sign of signs) {
      const off = ((sign.dataset.bearing - now + 540) % 360) - 180;
      sign.style.translate = `calc(${(off * pitch).toFixed(1)}px - 50%)`;
      sign.style.opacity = Math.min(1, Math.max(0, (165 - Math.abs(off)) / 25));
    }
    const text = String(Math.round(now) % 360).padStart(3, '0');
    if (heading.textContent !== text) heading.textContent = text;
  });

  // Pointing --------------------------------------------------------------------------------
  const tip = $('#tip');
  const stage = $('#stage');
  const part = (tag, textContent) => Object.assign(document.createElement(tag), { textContent });
  function describe(found) {
    if (here === 'bridge') {
      const { name, tool, label, verdict } = found;
      if (!tool) return [part('b', name), part('p', 'Click to lock on or let go')];
      const what = [part('b', `${tool} in ${name}`), part('code', label)];
      return verdict ? [...what, part('p', verdict.why)] : what;
    }
    if (here === 'memory') return [part('b', found.title), part('p', found.project)];
    const lately = found.used ? `opened ${found.used}× lately` : 'not opened lately';
    return [part('b', found.name), part('p', `${found.cost} tokens, ${lately}`)];
  }
  let pointed;
  function point(event) {
    const found = places[here].at?.(event);
    tip.hidden = !found;
    stage.classList.toggle('over', Boolean(found));
    if (found && found !== pointed) sound.play('hover');
    pointed = found;
    if (!found) return;
    tip.replaceChildren(...describe(found));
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
      // A drag from a panel has no press here.
      dragged ||=
        pressed && Math.hypot(event.clientX - pressed.clientX, event.clientY - pressed.clientY) > 6;
    } else if (event.pointerType === 'mouse') point(event);
  });
  stage.addEventListener('click', event => {
    // A drag turns the camera and also ends in a click.
    if (dragged) return;
    const found = point(event);
    if (here === 'memory') {
      tip.hidden = true;
      return places.memory.choose(found);
    }
    if (!found?.session || here !== 'bridge') return;
    sound.play('press');
    places.bridge.lock(found.session);
    // The camera moves off, but why a call was stopped is still worth reading.
    if (!found.verdict) tip.hidden = true;
  });
  stage.addEventListener('pointerleave', event => {
    if (event.pointerType === 'mouse') tip.hidden = true;
  });

  // Sound -----------------------------------------------------------------------------------
  // Every control answers, without each of them having to know about it.
  const CONTROL = 'button, a, summary';
  document.addEventListener('click', event => {
    if (event.target.closest(CONTROL)) sound.play('press');
  });
  document.addEventListener('pointerover', event => {
    const control = event.target.closest?.(CONTROL);
    if (control && !control.contains(event.relatedTarget)) sound.play('hover');
  });

  const toggle = (button, on, change) => {
    const set = value => {
      button.setAttribute('aria-pressed', value);
      change(value);
    };
    button.addEventListener('click', () => set(button.getAttribute('aria-pressed') !== 'true'));
    button.setAttribute('aria-pressed', on);
    return set;
  };
  const setMusic = toggle($('#music'), false, on => {
    sound.setMusic(on);
    save({ music: on });
  });
  const setEffects = toggle($('#effects'), false, on => {
    sound.setEffects(on);
    save({ effects: on });
  });
  toggle($('#run'), !still, on => places.bridge.run(on));
  places.bridge.run(!still);

  const cylinder = $('#cylinder');
  const choose = i => {
    const { name, mood } = sound.tracks[i];
    sound.choose(i);
    cylinder.replaceChildren(part('b', name), part('small', mood));
    cylinder.setAttribute('aria-label', `Playing ${name}, ${mood}. Change the music`);
    save({ track: i });
  };
  const volume = $('#volume');
  const setVolume = () => {
    sound.setVolume((volume.value / 100) ** 1.6);
    volume.style.setProperty('--full', `${volume.value}%`);
  };
  volume.value = settings.volume;
  volume.addEventListener('input', () => {
    setVolume();
    save({ volume: Number(volume.value) });
  });
  cylinder.addEventListener('click', () => choose((settings.track + 1) % sound.tracks.length));

  const spectrum = $('#spectrum').getContext('2d');
  world.onTick(() => {
    const { width, height } = spectrum.canvas;
    const heard = sound.listen();
    spectrum.clearRect(0, 0, width, height);
    const bars = 40;
    for (let i = 0; i < bars; i++) {
      // Low notes get more room than high ones, as they do on a keyboard.
      const loud = heard ? heard[Math.floor((i / bars) ** 1.7 * 96)] / 255 : 0;
      const tall = Math.max(2, loud * height);
      spectrum.fillStyle = `hsl(${34 + (i / bars) * 150} 95% ${50 + loud * 22}%)`;
      spectrum.fillRect(i * (width / bars) + 1, (height - tall) / 2, width / bars - 2, tall);
    }
  });

  // Keys ------------------------------------------------------------------------------------
  const order = ['bridge', 'shield', 'memory', 'armoury'];
  const KEYS = {
    m: () => $('#music').click(),
    e: () => $('#effects').click(),
    n: () => cylinder.click(),
    s: () => here === 'shield' && places.shield.answer(true),
    l: () => here === 'shield' && places.shield.answer(false),
    ArrowRight: () => (location.hash = order[(order.indexOf(here) + 1) % 4]),
    ArrowLeft: () => (location.hash = order[(order.indexOf(here) + 3) % 4]),
    Escape() {
      if (here === 'bridge') places.bridge.lock();
      if (here === 'memory') places.memory.choose();
    },
  };
  addEventListener('keydown', event => {
    if (event.ctrlKey || event.metaKey || event.altKey || !$('#iris').hidden) return;
    // Typing is typing. A slider and a scrolling box need the arrows for themselves.
    if (event.target.closest('input, pre') && event.key !== 'Escape') return;
    KEYS[event.key.length === 1 ? event.key.toLowerCase() : event.key]?.();
  });

  // Fitting ---------------------------------------------------------------------------------
  const small = matchMedia('(max-width: 760px)');
  function fit() {
    const sheet = small.matches && $(`#${here} .plate:not([hidden])`);
    world.setInset(sheet ? innerHeight - sheet.parentElement.getBoundingClientRect().top : 0);
  }
  const watch = new ResizeObserver(fit);
  for (const place of document.querySelectorAll('.place')) watch.observe(place);
  small.addEventListener('change', fit);

  // Ignition --------------------------------------------------------------------------------
  const iris = $('#iris');
  const BLADES = 9;
  for (let i = 0; i < BLADES; i++) {
    const blade = document.createElement('i');
    blade.style.setProperty('--at', `${(i * 360) / BLADES}deg`);
    iris.querySelector('#door').before(blade);
    if (i === BLADES - 1) {
      // Each blade lies over the one before. For that to go all the way round, the first is on top too.
      const first = iris.firstElementChild.cloneNode();
      first.className = 'again';
      blade.after(first);
    }
  }
  $('#door svg').innerHTML = cog(24, 104, 92, 80) + cog(16, 74, 66, 58);
  function ignite(music, effects) {
    setVolume();
    choose(settings.track);
    setMusic(music);
    setEffects(effects);
    // The context needs a moment after it is resumed before it will play.
    setTimeout(() => sound.play('ignite'), 60);
    iris.classList.add('open');
    const done = () => (iris.hidden = true);
    if (still) done();
    else setTimeout(done, 2300);
    visit();
  }
  $('#ignite').addEventListener('click', () => ignite(true, true));
  $('#hush').addEventListener('click', () => ignite(false, false));
  if (returning) {
    // Browsers keep a page silent until it is touched, so sound joins in at the first touch.
    ignite(settings.music, settings.effects);
    const wake = () => {
      sound.setMusic($('#music').getAttribute('aria-pressed') === 'true');
      sound.setEffects($('#effects').getAttribute('aria-pressed') === 'true');
    };
    for (const touch of ['pointerdown', 'keydown']) addEventListener(touch, wake, { once: true });
  } else {
    document.body.dataset.place = 'bridge';
    $('main').inert = true;
    for (const id of ['#ignite', '#hush'])
      $(id).addEventListener('click', () => ($('main').inert = false));
    $('#ignite').focus({ preventScroll: true });
  }
  world.start();
}

/** A gear, as an SVG path. */
function cog(teeth, tip, root, hole) {
  const points = [];
  for (let i = 0; i < teeth; i++)
    for (const [part, r] of [
      [0, root],
      [0.25, root],
      [0.35, tip],
      [0.6, tip],
      [0.7, root],
    ]) {
      // prettier-ignore
      const a = ((i + part) / teeth) * Math.PI * 2;
      points.push(`${(Math.cos(a) * r).toFixed(2)} ${(Math.sin(a) * r).toFixed(2)}`);
    }
  const ring = `M${hole} 0A${hole} ${hole} 0 1 0 ${-hole} 0A${hole} ${hole} 0 1 0 ${hole} 0`;
  return `<path d="M${points.join('L')}Z${ring}" fill-rule="evenodd"/>`;
}

try {
  start();
} catch (error) {
  console.error(error);
  $('#iris').hidden = true;
  $('#link').textContent =
    `The helm needs WebGL, and this browser did not provide it (${error.message}).`;
}
