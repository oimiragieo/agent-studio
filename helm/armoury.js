// The Armoury: every skill you own is a cell in the wheel, and a goal draws out the few that fit.
import { pick } from '../src/pick.js';
import { add, bake, brass, copper, hoop, iron, lit, rod } from './forge.js';
import * as THREE from './vendor/three.js';
import { still } from './world.js';

const LIMIT = 6;
const MOST = 1200; // shortcut: the wheel holds this many cells, widen it if a library outgrows it
const GOLDEN = 2.399963;
const [USED, OURS, IDLE] = ['#ffd23c', '#2dffa0', '#2a7f94'];

const text = (tag, textContent) => Object.assign(document.createElement(tag), { textContent });

export function createArmoury({ world, sound, $ }) {
  const station = world.stations.armoury;
  const wheel = new THREE.Group();
  wheel.position.y = 0.8;
  station.add(wheel);
  const frame = new THREE.Group();
  add(frame, hoop(10.9, 0.34), brass, [0, 0, 0.6]);
  add(frame, hoop(11.5, 0.14), copper, [0, 0, 0.9]);
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    add(frame, rod(0.24, 0.5, 0.24, 6), i % 2 ? iron : copper, [Math.cos(a) * 10.9, Math.sin(a) * 10.9, 1], [Math.PI / 2, 0, 0]); // prettier-ignore
  }
  wheel.add(bake(frame));
  add(wheel, hoop(11.2, 0.05), lit(OURS, 2), [0, 0, 1.05]);

  let shelf = [];
  let cells;
  let loaded = [];
  let busy = false;
  let shown = false;
  const dummy = new THREE.Object3D();
  const seat = new THREE.Vector3();
  const height = skill => 0.35 + Math.min(skill.cost, 420) / 150;
  let gap = 0.36;

  /** Seat cell `i`, or part of it while it rises. The library is in the middle. */
  function sit(i, grown = 1) {
    const r = Math.sqrt(i + 0.6) * gap;
    const a = i * GOLDEN;
    const h = height(shelf[i]) * grown;
    dummy.position.set(Math.cos(a) * r, Math.sin(a) * r, r * r * 0.028 - 1.6 + h / 2);
    dummy.rotation.set(Math.PI / 2, 0, 0);
    dummy.scale.set(gap * 1.55, Math.max(h, 0.0001), gap * 1.55);
    dummy.updateMatrix();
    cells.setMatrixAt(i, dummy.matrix);
    cells.instanceMatrix.needsUpdate = true;
    return seat.copy(dummy.position);
  }

  const colorOf = s => (s.used ? USED : s.shelf === 'library' ? OURS : IDLE);
  async function load() {
    const response = await fetch('/api/shelf');
    if (!response.ok) throw new Error(`the server answered ${response.status}`);
    const all = (await response.json()).map(s => ({ ...s, used: 0 }));
    const ours = skill => Number(skill.shelf === 'library');
    all.sort((a, b) => ours(b) - ours(a) || a.name.localeCompare(b.name));
    shelf = all.slice(0, MOST);
    gap = Math.min(0.7, 10.2 / Math.sqrt(shelf.length));
    cells = new THREE.InstancedMesh(
      new THREE.CylinderGeometry(0.42, 0.5, 1, 6),
      new THREE.MeshStandardMaterial({ roughness: 0.24, metalness: 0.55, emissive: 0xffffff }),
      shelf.length
    );
    // Lit from within, in its own colour, brightest at the tip.
    cells.material.onBeforeCompile = shader => {
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nvarying float tip;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\ntip = position.y + 0.5;');
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying float tip;')
        .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance = diffuseColor.rgb * (0.05 + pow(tip, 5.0) * 1.15);'); // prettier-ignore
    };
    color();
    wheel.add(cells);

    const tokens = all.reduce((n, s) => n + s.cost, 0).toLocaleString('en');
    const about = lately => {
      $('#stock').textContent =
        `${all.length} skills in the wheel, ${tokens} tokens to list in full. Taller cells cost more. ` +
        `Green ones are the library, which costs nothing until it is opened. ${lately}`;
    };
    about('Looking for the ones you use.');
    const rise = (t, i) => Math.min(1, Math.max(0, t * 2 - i / shelf.length));
    await world.tween(2, t => shelf.forEach((_, i) => sit(i, rise(t, i))));
    cells.computeBoundingSphere();
    use(all, about);
  }

  const paint = new THREE.Color();
  function color() {
    shelf.forEach((s, i) => cells.setColorAt(i, paint.set(colorOf(s))));
    cells.instanceColor.needsUpdate = true;
  }
  /** Which ones were opened takes far longer to find, so they turn to gold when it is known. */
  async function use(all, about) {
    const used = await fetch('/api/used').then(r => (r.ok ? r.json() : undefined));
    if (!used) return about('');
    for (const s of all) s.used = used[s.name] ?? 0;
    color();
    about(`Gold ones (${all.filter(s => s.used).length}) were opened in your last 20 sessions.`);
    if (shown) sound.play('star', 5);
  }
  // Read when somebody comes to look, because it takes a few seconds of work.
  let ready;
  const open = () => {
    ready ??= load();
    ready.catch(error => {
      $('#stock').textContent =
        `Your skills could not be read: ${error.message}. The armoury needs “studio helm” to be running.`;
    });
    return ready;
  };

  function putBack() {
    for (const { i, cell, plate } of loaded) {
      cell.removeFromParent();
      plate.remove();
      sit(i);
    }
    loaded = [];
  }

  async function draw(skill, slot, of) {
    const i = shelf.findIndex(s => s.name === skill.name);
    if (i < 0) return;
    const from = station.worldToLocal(wheel.localToWorld(sit(i).clone()));
    sit(i, 0);
    const color = colorOf(skill);
    const cell = new THREE.Group();
    add(cell, new THREE.OctahedronGeometry(0.75), lit(color, 1.25));
    add(cell, hoop(1.15, 0.07, Math.PI * 2, 6), brass);
    add(cell, hoop(1.4, 0.035, Math.PI * 2, 40), copper, [0, 0, 0], [Math.PI / 2.4, 0, 0]);
    station.add(cell);
    const plate = document.createElement('div');
    plate.className = 'tag cell';
    plate.style.setProperty('--load', color === IDLE ? '#a5ecff' : color);
    plate.append(text('b', skill.name), text('span', `${skill.cost} tokens`));
    plate.hidden = true;
    $('#plates').append(plate);
    loaded.push({ i, cell, plate });
    // They settle in an arc between you and the wheel.
    const spread = slot - (of - 1) / 2;
    const to = new THREE.Vector3(spread * 3.3, -2.6 + Math.abs(spread) * 0.75, 13 - Math.abs(spread) * 0.7); // prettier-ignore
    await world.tween(0.9 + slot * 0.3, (_, linear) => {
      const t = THREE.MathUtils.smootherstep(linear, 0, 1);
      cell.position.lerpVectors(from, to, t);
      cell.position.y += Math.sin(linear * Math.PI) * 4;
      cell.rotation.y = (1 - t) * 9;
      cell.scale.setScalar(0.2 + t * 0.8);
    });
    if (!shown) return;
    world.ripple(station.localToWorld(to.clone()), color, 2.6);
    world.burst(station.localToWorld(to.clone()), color, 24, 4);
    sound.play('load', slot);
  }

  async function make(goal) {
    busy = true;
    putBack();
    const picks = pick(goal, shelf, { limit: LIMIT });
    $('#picks').replaceChildren(
      ...picks.map(p => {
        const li = document.createElement('li');
        const cost = text('small', `${p.cost} tokens, from ${p.shelf}`);
        li.append(text('b', p.name), text('p', p.description), cost);
        return li;
      })
    );
    $('#sum').textContent = picks.length
      ? `${picks.length} drawn, ${picks.reduce((n, p) => n + p.cost, 0)} tokens. ` +
        'They share words with your goal, so some may only sound right. The pick skill has Claude weed those out.'
      : 'Nothing in the wheel fits. Try naming what it is made of, such as “website” or “database”.';
    $('#drawn').hidden = false;
    await Promise.all(picks.map((p, i) => draw(p, i, picks.length)));
    busy = false;
  }

  $('#goal').addEventListener('submit', async event => {
    event.preventDefault();
    const goal = $('#making').value.trim();
    if (!goal || busy) return;
    try {
      await open();
    } catch {
      return; // The panel already says what is wrong.
    }
    make(goal);
  });
  $('#examples').addEventListener('click', event => {
    if (event.target.tagName !== 'BUTTON') return;
    $('#making').value = event.target.textContent;
    $('#goal').requestSubmit();
  });

  world.onTick((dt, clock) => {
    if (!shown) return;
    if (!still) wheel.rotation.z += dt * (busy ? 0.35 : 0.035);
    loaded.forEach(({ cell, plate }, n) => {
      if (!still) cell.children[0].rotation.y = clock * 0.8 + n;
      if (!still) cell.children[2].rotation.z = clock * 1.2;
      const at = world.project(cell.getWorldPosition(seat).setY(seat.y - 1.7));
      plate.hidden = !at || cell.scale.x < 0.95;
      if (at) plate.style.translate = `${at.x.toFixed(1)}px ${at.y.toFixed(1)}px`;
    });
  });

  return {
    show(on) {
      shown = on;
      $('#plates').hidden = !on;
      if (on) open().catch(() => {});
    },
    /** The skill under the pointer, for the tooltip. */
    at(event) {
      const hit = cells && world.pick(event, [cells]);
      return hit && shelf[hit.instanceId];
    },
  };
}
