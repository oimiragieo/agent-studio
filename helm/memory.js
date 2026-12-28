// Memory: every note is a star, every project a cluster of one colour, every link a thread.
import { pick } from '../src/pick.js';
import { seeded } from './forge.js';
import { constellations } from './stars.js';
import * as THREE from './vendor/three.js';
import { still } from './world.js';

const [WIDTH, HEIGHT] = [44, 18];
const NAMED = 9; // clusters large enough to carry a name
const LOST = new THREE.Color('#ff3224');
const HUES = [
  '#25f0ff',
  '#ff5ad1',
  '#ffb02e',
  '#8f7bff',
  '#4dff91',
  '#ff7a4d',
  '#5aa0ff',
  '#f6ff7a',
];

const starlight = () =>
  new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: { time: { value: 0 }, tall: { value: 1000 } },
    vertexShader: `
      attribute float size, lit;
      attribute vec3 color;
      uniform float time, tall;
      varying vec3 shine;
      void main() {
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        float twinkle = 0.86 + 0.14 * sin(time * 1.7 + position.x * 9.0 + position.y * 7.0);
        shine = color * lit * twinkle;
        gl_PointSize = max(3.0, size * (0.8 + lit * 0.2) * tall / gl_Position.w);
        // Far off, on a phone, stars overlap, so each has to shine less.
        shine *= mix(1.0, clamp(gl_PointSize / 14.0, 0.3, 1.0), step(lit, 1.0));
      }`,
    fragmentShader: `
      varying vec3 shine;
      void main() {
        float d = length(gl_PointCoord - 0.5) * 2.0;
        float glow = smoothstep(0.32, 0.05, d) * 1.6 + 0.3 * pow(max(0.0, 1.0 - d), 2.5);
        // A star has four points when you look at it through glass.
        vec2 p = abs(gl_PointCoord - 0.5) * 2.0;
        glow += 0.5 * smoothstep(0.07, 0.0, min(p.x, p.y)) * pow(max(0.0, 1.0 - d), 2.0);
        gl_FragColor = vec4(shine * glow, 1.0);
      }`,
  });

const threads = (color, opacity) =>
  new THREE.LineSegments(
    new THREE.BufferGeometry(),
    new THREE.LineBasicMaterial({
      color,
      opacity,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    })
  );

/** `feedback_say-why-first` reads better as `say why first`. */
const plain = name =>
  name.replace(/^(feedback|project|reference|user)_/, '').replace(/[-_]+/g, ' ');

export function createMemory({ world, sound, $ }) {
  const group = new THREE.Group();
  group.position.set(2.6, 3, 0);
  group.visible = false;
  world.stations.memory.add(group);
  const material = starlight();
  const lines = threads(0x9a86ff, 0);
  const bright = threads(0xffd23c, 0.9);
  group.add(lines, bright);

  let notes = [];
  let map;
  let points;
  let near = [];
  let ready;

  const text = (tag, textContent) => Object.assign(document.createElement(tag), { textContent });
  const button = (label, act) => {
    const b = Object.assign(text('button', label), { type: 'button' });
    b.addEventListener('click', act);
    return b;
  };

  function string(mesh, pairs) {
    const at = pairs.flat().flatMap(i => [map.stars[i].x, map.stars[i].y, map.stars[i].z]);
    mesh.geometry.dispose();
    mesh.geometry = new THREE.BufferGeometry().setAttribute(
      'position',
      new THREE.Float32BufferAttribute(at, 3)
    );
  }

  /** Brighten these stars and dim the rest, or show all of them alike. */
  function light(strong, soft = []) {
    const { lit } = points.geometry.attributes;
    lit.array.fill(strong ? 0.22 : 1);
    for (const i of soft) lit.array[i] = 1.3;
    for (const i of strong ?? []) lit.array[i] = 2.2;
    lit.needsUpdate = true;
    lines.material.opacity = strong ? 0.05 : 0.24;
  }

  /** A soft cloud behind a cluster, in its colour. */
  function cloud({ x, y, radius, hue }, i) {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 128;
    const ctx = canvas.getContext('2d');
    const random = seeded(i + 1);
    for (let k = 0; k < 14; k++) {
      const [px, py, r] = [64 + (random() - 0.5) * 56, 64 + (random() - 0.5) * 56, 14 + random() * 22]; // prettier-ignore
      const fade = ctx.createRadialGradient(px, py, 0, px, py, r);
      fade.addColorStop(0, 'rgb(255 255 255 / 0.2)');
      fade.addColorStop(1, 'rgb(255 255 255 / 0)');
      ctx.fillStyle = fade;
      ctx.fillRect(0, 0, 128, 128);
    }
    const sprite = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: new THREE.CanvasTexture(canvas),
        color: hue,
        opacity: 0.34,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })
    );
    sprite.scale.setScalar(radius * 4.6);
    sprite.position.set(x, y, -3.5);
    return sprite;
  }

  function sign({ name, x, y, radius, hue }) {
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    const font = '500 44px Tektur, sans-serif';
    ctx.font = font;
    canvas.width = ctx.measureText(name).width + 16;
    canvas.height = 60;
    ctx.font = font;
    ctx.fillStyle = hue;
    // A dark edge, because the clouds are often its own colour.
    ctx.lineWidth = 9;
    ctx.lineJoin = 'round';
    ctx.strokeStyle = 'rgb(2 6 24 / 0.85)';
    ctx.strokeText(name, 8, 44);
    ctx.fillText(name, 8, 44);
    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    const sprite = new THREE.Sprite(
      new THREE.SpriteMaterial({ map, transparent: true, depthWrite: false })
    );
    sprite.scale.set((canvas.width / canvas.height) * 0.8, 0.8, 1);
    sprite.position.set(x, y - radius - 0.5, 1);
    return sprite;
  }

  async function load() {
    const response = await fetch('/api/notes');
    if (!response.ok) throw new Error(`the server answered ${response.status}`);
    notes = (await response.json()).map((note, i) => ({ ...note, i, title: plain(note.name) }));
    if (!notes.length) {
      $('#notes').textContent =
        'Nothing here yet: Claude has not written down anything to remember on this machine.';
      $('#ask').hidden = true;
      return;
    }
    map = constellations(notes, WIDTH, HEIGHT);
    map.groups.forEach((g, i) => (g.hue = HUES[i % HUES.length]));
    const hueOf = new Map(map.groups.map(g => [g.name, new THREE.Color(g.hue)]));
    // The edges curve towards you, and no two stars are at quite the same depth.
    const random = seeded(3);
    for (const star of map.stars)
      star.z = (star.x ** 2 + star.y ** 2) * 0.012 + (random() - 0.5) * 4;
    near = notes.map(() => new Set());
    for (const { i, links } of notes)
      for (const j of links) {
        near[i].add(j);
        near[j].add(i);
      }
    const geometry = new THREE.BufferGeometry();
    const attribute = (name, size, values) =>
      geometry.setAttribute(name, new THREE.Float32BufferAttribute(values, size));
    attribute('position', 3, new Float32Array(notes.length * 3));
    attribute(
      'size',
      1,
      notes.map((_, i) => 0.3 + Math.sqrt(near[i].size) * 0.13)
    );
    attribute('lit', 1, new Float32Array(notes.length));
    attribute(
      'color',
      3,
      notes.flatMap(n => (n.missing.length ? LOST : hueOf.get(n.project)).toArray())
    );
    points = new THREE.Points(geometry, material);
    points.frustumCulled = false;
    group.add(
      points,
      ...map.groups.slice(0, 16).map(cloud),
      ...map.groups.slice(0, NAMED).map(sign)
    );
    const pairs = notes.flatMap(({ i }) => [...near[i]].filter(j => j > i).map(j => [i, j]));
    string(lines, pairs);

    const lost = notes.filter(n => n.missing.length).length;
    $('#notes').textContent =
      `${notes.length.toLocaleString('en')} memory notes from ${map.groups.length} projects. ` +
      'Each star is something Claude wrote down to remember, and lines join notes that mention each other.' +
      (lost ? ` The ${lost.toLocaleString('en')} red ones name a file that is gone.` : '');
    $('#projects').replaceChildren(...map.groups.map(g => project(g)));

    // They pour in from behind the ship and find their places.
    const { position } = geometry.attributes;
    light();
    lines.material.opacity = 0;
    await world.tween(3.2, (_, linear) => {
      notes.forEach((_, i) => {
        const late = (i * 0.618034) % 1;
        const t = THREE.MathUtils.smootherstep(linear * 1.9 - late * 0.9, 0, 1);
        const { x, y, z } = map.stars[i];
        const [a, r] = [i * 2.4 + (1 - t) * 5, (1 - t) * 26];
        position.setXYZ(i, x * t + Math.cos(a) * r, y * t + Math.sin(a) * r, z * t + 30 * (1 - t));
      });
      position.needsUpdate = true;
      lines.material.opacity = Math.max(0, linear * 5 - 4) * 0.24;
    });
    geometry.computeBoundingSphere();
  }

  /** Fly to a star, a little to one side, so that what is behind it moves. */
  function look({ x, y, z = 0 }, far) {
    const high = y + 3;
    world.look('memory', { from: [x + 2.6 + far * 0.18, high + 0.6, z + far],
      to: [x + 2.6, high, z], pace: 1.8 }); // prettier-ignore
  }
  function project(g) {
    const b = button(`${g.name} ${g.members.length}`, () => visit(g));
    b.style.setProperty('--load', g.hue);
    return b;
  }

  function whole() {
    if (!points) return;
    $('#note').hidden = true;
    $('#seen').textContent = '';
    $('#found').replaceChildren();
    string(bright, []);
    light();
    world.look('memory');
  }

  function visit(g) {
    whole();
    light([], g.members);
    look(g, 4 + g.radius * 3.4);
    sound.play('star');
  }

  /** Fly to a note and show where it leads. */
  function open(i) {
    const { title, project, description, missing } = notes[i];
    const others = [...near[i]].sort((a, b) => near[b].size - near[a].size);
    light([i], others);
    string(
      bright,
      others.map(j => [i, j])
    );
    look(map.stars[i], 10);
    $('#note h2').textContent = title;
    $('#from').textContent = `From ${project}`;
    $('#about-it').textContent = description || 'This note has no description.';
    $('#lost').hidden = !missing.length;
    $('#lost').textContent = `Gone since it was written: ${missing.join(', ')}`;
    $('#leads').hidden = !others.length;
    $('#near').replaceChildren(...others.map(j => button(notes[j].title, () => open(j))));
    $('#note').hidden = false;
    $('#note h2').focus();
    sound.play('star', near[i].size);
    world.ripple(
      points.localToWorld(new THREE.Vector3(...Object.values(map.stars[i]))),
      '#ffd23c',
      2
    );
  }

  $('#whole').addEventListener('click', whole);
  $('#ask').addEventListener('submit', async event => {
    event.preventDefault();
    const about = $('#asked').value.trim();
    if (!about) return;
    try {
      await ready;
    } catch {
      return; // The panel already says what is wrong.
    }
    whole();
    // The title is what the picker calls a name.
    const found = pick(
      about,
      notes.map(n => ({ ...n, name: n.title })),
      { limit: 8 }
    );
    if (!found.length) {
      $('#seen').textContent = 'No note shares a word with that. Try naming a tool or a file.';
      return;
    }
    light(found.map(n => n.i));
    $('#seen').textContent =
      `The ${found.length} closest ${found.length === 1 ? 'note' : 'notes'}:`;
    $('#found').replaceChildren(
      ...found.map(({ i, title, description, project }) => {
        const li = document.createElement('li');
        li.append(
          button(title, () => open(i)),
          text('p', description),
          text('small', project)
        );
        return li;
      })
    );
  });

  world.onTick((_, clock) => {
    if (!group.visible) return;
    material.uniforms.time.value = still ? 0 : clock;
    material.uniforms.tall.value = world.size();
  });

  return {
    show(on) {
      group.visible = on;
      if (!on) return;
      if (ready) return whole();
      ready = load();
      ready.catch(error => {
        $('#notes').textContent =
          `Your notes could not be read: ${error.message}. They need “studio helm” to be running.`;
      });
    },
    /** The note under the pointer. */
    at(event) {
      const hit = points && world.pick(event, [points]);
      return hit && notes[hit.index];
    },
    choose: note => (note ? open(note.i) : whole()),
  };
}
