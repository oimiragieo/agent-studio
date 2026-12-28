// The Sky: every memory note is a star, every project a constellation, every link a line.
import { pick } from '../src/pick.js';
import { play } from './sound.js';
import { constellations } from './stars.js';
import * as THREE from './vendor/three.js';
import { still } from './world.js';

const SKY = new THREE.Vector3(0, 19.5, -60);
const [WIDTH, HEIGHT] = [70, 31];
const NAMED = 9; // constellations large enough to carry a name
const [PLAIN, LOST] = [0xdfe8ff, 0xff5a48].map(c => new THREE.Color(c));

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
        gl_PointSize = max(3.0, size * (0.8 + lit * 0.2) * projectionMatrix[1][1] * tall * 0.5 / gl_Position.w);
      }`,
    fragmentShader: `
      varying vec3 shine;
      void main() {
        float d = length(gl_PointCoord - 0.5) * 2.0;
        float glow = smoothstep(0.34, 0.12, d) + 0.32 * pow(max(0.0, 1.0 - d), 2.5);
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

export function createSky(world, $) {
  const group = new THREE.Group();
  group.position.copy(SKY);
  group.visible = false;
  world.scene.add(group);
  const material = starlight();
  const lines = threads(0x86a8e8, 0);
  const bright = threads(0xf7c331, 0.75);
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
    const at = pairs.flat().flatMap(i => [map.stars[i].x, map.stars[i].y, 0]);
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
    lines.material.opacity = strong ? 0.06 : 0.2;
  }

  function sign({ name, x, y, radius }) {
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    const font = '600 44px Cabin, sans-serif';
    ctx.font = font;
    canvas.width = ctx.measureText(name).width + 16;
    canvas.height = 60;
    ctx.font = font;
    ctx.fillStyle = '#c9d6f5';
    ctx.fillText(name, 8, 44);
    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    const sprite = new THREE.Sprite(
      new THREE.SpriteMaterial({ map, transparent: true, depthWrite: false })
    );
    sprite.scale.set((canvas.width / canvas.height) * 0.95, 0.95, 1);
    sprite.position.set(x, y - radius - 0.3, 0.1);
    return sprite;
  }

  async function load() {
    const response = await fetch('/api/notes');
    if (!response.ok) throw new Error(`the server answered ${response.status}`);
    notes = (await response.json()).map((note, i) => ({ ...note, i, title: plain(note.name) }));
    if (!notes.length) {
      $('#memory').textContent =
        'The sky is empty: Claude has not written down anything to remember on this machine yet.';
      $('#ask').hidden = true;
      return;
    }
    map = constellations(notes, WIDTH, HEIGHT);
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
      notes.map((_, i) => 0.5 + Math.sqrt(near[i].size) * 0.2)
    );
    attribute('lit', 1, new Float32Array(notes.length));
    attribute(
      'color',
      3,
      notes.flatMap(n => (n.missing.length ? LOST : PLAIN).toArray())
    );
    points = new THREE.Points(geometry, material);
    points.frustumCulled = false;
    group.add(points, ...map.groups.slice(0, NAMED).map(sign));
    const pairs = notes.flatMap(({ i }) => [...near[i]].filter(j => j > i).map(j => [i, j]));
    string(lines, pairs);

    const lost = notes.filter(n => n.missing.length).length;
    $('#memory').textContent =
      `${notes.length.toLocaleString('en')} memory notes from ${map.groups.length} projects. ` +
      'Each star is something Claude wrote down to remember, and lines join notes that mention each other.' +
      (lost ? ` The ${lost.toLocaleString('en')} red ones name a file that is gone.` : '');
    $('#projects').replaceChildren(
      ...map.groups.map(g => button(`${g.name} ${g.members.length}`, () => visit(g)))
    );

    // They rise from the village like sparks from a chimney.
    const { position } = geometry.attributes;
    light();
    lines.material.opacity = 0;
    await world.tween(3.2, (_, linear) => {
      notes.forEach((_, i) => {
        const late = (i * 0.618034) % 1;
        const t = THREE.MathUtils.smootherstep(linear * 1.9 - late * 0.9, 0, 1);
        const { x, y } = map.stars[i];
        const sway = Math.sin(t * Math.PI) * Math.sin(i) * 5;
        position.setXYZ(i, x * t + sway, -SKY.y + 1 + (y + SKY.y - 1) * t, 34 * (1 - t));
      });
      position.needsUpdate = true;
      lines.material.opacity = Math.max(0, linear * 5 - 4) * 0.2;
    });
    geometry.computeBoundingSphere();
  }

  const look = (star, far) =>
    world.look('sky', { at: [star.x + SKY.x, star.y + SKY.y, SKY.z], far });

  function whole() {
    if (!points) return;
    $('#note').hidden = true;
    $('#seen').textContent = '';
    $('#found').replaceChildren();
    string(bright, []);
    light();
    world.look('sky');
  }

  function visit(g) {
    whole();
    light([], g.members);
    look(g, 14 + g.radius * 5.4);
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
    look(map.stars[i], 34);
    $('#note h2').textContent = title;
    $('#from').textContent = `From ${project}`;
    $('#about-it').textContent = description || 'This note has no description.';
    $('#lost').hidden = !missing.length;
    $('#lost').textContent = `Gone since it was written: ${missing.join(', ')}`;
    $('#leads').hidden = !others.length;
    $('#near').replaceChildren(...others.map(j => button(notes[j].title, () => open(j))));
    $('#note').hidden = false;
    $('#note h2').focus();
    play('lever');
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
    material.uniforms.tall.value = $('#stage').height;
  });

  return {
    show(on) {
      group.visible = on;
      if (!on) return;
      // There are no stars by day.
      if ($('#evening').getAttribute('aria-pressed') === 'false') $('#evening').click();
      if (ready) return whole();
      ready = load();
      ready.catch(error => {
        $('#memory').textContent =
          `Your notes could not be read: ${error.message}. The sky needs “studio yard” to be running.`;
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
