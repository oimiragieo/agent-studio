// The Depot: every skill you own is a crate, and a goal loads the few that fit.
import { pick } from '../src/pick.js';
import { add, box, paint } from './paint.js';
import { spur } from './scenery.js';
import { play } from './sound.js';
import { engine, wagon } from './stock.js';
import * as THREE from './vendor/three.js';

const LIMIT = 6;
const PER_ROW = 34;
const ROWS = 24; // shortcut: 816 crates fit in the yard, stack them in layers if a library outgrows it

const text = (tag, textContent) => Object.assign(document.createElement(tag), { textContent });

export function createDepot(world, $) {
  let shelf = [];
  let crates;
  let loaded = [];
  let busy = false;
  const dummy = new THREE.Object3D();

  const shunter = engine(0x17407a);
  spur.place(shunter, 14.7, 1.4);
  world.scene.add(shunter);
  const flats = Array.from({ length: LIMIT }, (_, i) => {
    const flat = wagon('flat');
    spur.place(flat, 14.7 - 2.35 - i * 2.12);
    world.scene.add(flat);
    return flat;
  });

  const height = skill => 0.22 + Math.min(skill.cost, 420) / 260;

  /** Stand crate `i` in its place, or part of it while it rises. Returns where that is. */
  function stand(i, grown = 1) {
    const h = height(shelf[i]) * grown;
    const row = Math.floor(i / PER_ROW);
    dummy.position.set(-19.4 + (i % PER_ROW) * 0.45, h / 2, 4.3 - row * 0.5);
    dummy.scale.set(1, Math.max(h, 0.0001), 1);
    dummy.updateMatrix();
    crates.setMatrixAt(i, dummy.matrix);
    crates.instanceMatrix.needsUpdate = true;
    return dummy.position.clone();
  }

  async function load() {
    const response = await fetch('/api/shelf');
    if (!response.ok) throw new Error(`the server answered ${response.status}`);
    const all = await response.json();
    const ours = skill => Number(skill.shelf === 'library');
    all.sort((a, b) => b.used - a.used || ours(b) - ours(a) || a.name.localeCompare(b.name));
    shelf = all.slice(0, PER_ROW * ROWS);
    const material = new THREE.MeshStandardMaterial({ roughness: 0.7 });
    crates = new THREE.InstancedMesh(box(0.36, 1, 0.38), material, shelf.length);
    crates.castShadow = crates.receiveShadow = true;
    const [used, free, idle] = [0xf7c331, 0x3f7fc4, 0x8c8478].map(c => new THREE.Color(c));
    shelf.forEach((s, i) => crates.setColorAt(i, s.used ? used : ours(s) ? free : idle));
    world.scene.add(crates);

    const tokens = all.reduce((n, s) => n + s.cost, 0).toLocaleString('en');
    const opened = all.filter(s => s.used).length;
    $('#stock').textContent =
      `${all.length} skills are stacked here, ${tokens} tokens to list in full. ` +
      `The ${opened} yellow ones were opened in your last 20 sessions. Taller crates cost more, ` +
      'and the flat blue ones are the library, which costs nothing until it is opened.';
    const rise = (t, i) => Math.min(1, Math.max(0, t * 2 - i / shelf.length));
    await world.tween(1.4, t => shelf.forEach((_, i) => stand(i, rise(t, i))));
    crates.computeBoundingSphere();
  }
  const ready = load();
  ready.catch(error => {
    $('#stock').textContent =
      `Your skills could not be read: ${error.message}. The depot needs “studio yard” to be running.`;
  });

  function putBack() {
    for (const { i, crate } of loaded) {
      crate.removeFromParent();
      crate.geometry.dispose();
      stand(i);
    }
    loaded = [];
  }

  async function fly(skill, slot) {
    const i = shelf.findIndex(s => s.name === skill.name);
    if (i < 0) return;
    const from = stand(i);
    stand(i, 0);
    const h = height(skill);
    const color = skill.used ? 0xf7c331 : skill.shelf === 'library' ? 0x3f7fc4 : 0xb08d57;
    const crate = add(world.scene, box(1.2, h, 0.55), paint(color), from.toArray());
    loaded.push({ i, crate });
    const to = flats[slot].position.clone().setY(0.67 + h / 2);
    await world.tween(0.9 + slot * 0.28, (_, linear) => {
      const t = THREE.MathUtils.smootherstep(linear, 0, 1);
      crate.position.lerpVectors(from, to, t);
      crate.position.y += Math.sin(linear * Math.PI) * 3.4;
      crate.rotation.y = (1 - t) * 2;
      crate.scale.setScalar(0.35 + t * 0.65);
    });
    play('lever');
  }

  async function make(goal) {
    busy = true;
    $('#examples').classList.add('used');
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
      ? `${picks.length} crates, ${picks.reduce((n, p) => n + p.cost, 0)} tokens. ` +
        'They share words with your goal, so some may only sound right. The pick skill has Claude weed those out.'
      : 'Nothing on your shelves fits. Try naming what it is made of, such as “website” or “database”.';
    await Promise.all(picks.map(fly));
    busy = false;
  }

  $('#goal').addEventListener('submit', async event => {
    event.preventDefault();
    const goal = $('#making').value.trim();
    if (!goal || busy) return;
    try {
      await ready;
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

  return {
    show() {},
    /** The skill under the pointer, for the tooltip. */
    at(event) {
      const hit = crates && world.pick(event, [crates]);
      return hit && shelf[hit.instanceId];
    },
  };
}
