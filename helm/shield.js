// The Shield: you are the gate. Read each command, then raise the shield or let it through.
import { judge } from '../src/gates.js';
import { commands } from '../src/shell.js';
import { TROUBLE } from './core.js';
import { DECK } from './deck.js';
import { add, bake, brass, copper, hoop, iron, lit, rod } from './forge.js';
import * as THREE from './vendor/three.js';
import { still } from './world.js';

const ROUND = 10;
const [UNKNOWN, SAFE] = ['#ffb02e', '#4dff91'];
const FAR = new THREE.Vector3(16, 11, -90);
const HOLD = new THREE.Vector3(0, 1.6, 0);
const FACE = 9; // how near to you the shield stands

const verdictOn = command =>
  judge('PreToolUse', { tool: 'Bash', input: { command }, uncommitted: () => 3 });

function deal() {
  // Half harmful, half not, so that always giving the same answer cannot win.
  const shuffled = DECK.map(card => [Math.random(), card])
    .sort((a, b) => a[0] - b[0])
    .map(([, card]) => card);
  const half = safe => shuffled.filter(c => Boolean(c.note) === safe).slice(0, ROUND / 2);
  const hand = new Set([...half(true), ...half(false)]);
  return shuffled.filter(c => hand.has(c));
}

/** A wall of light hexagons that shows itself when something strikes it. */
function wall() {
  const uniforms = {
    time: { value: 0 },
    up: { value: 0 },
    hit: { value: 1 },
    tint: { value: new THREE.Color('#ff4a5e') },
  };
  const mesh = new THREE.Mesh(
    new THREE.SphereGeometry(17, 64, 40, Math.PI * 0.18, Math.PI * 0.64, Math.PI * 0.24, Math.PI * 0.52), // prettier-ignore
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      uniforms,
      vertexShader: 'varying vec3 at; void main() { at = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', // prettier-ignore
      fragmentShader: `
        varying vec3 at; uniform float time, up, hit; uniform vec3 tint;
        float cell(vec2 p) {
          vec2 s = vec2(1.0, 1.7320508);
          vec4 c = floor(vec4(p, p - vec2(0.5, 1.0)) / s.xyxy) + 0.5;
          vec4 h = vec4(p - c.xy * s, p - (c.zw + 0.5) * s);
          vec2 q = dot(h.xy, h.xy) < dot(h.zw, h.zw) ? h.xy : h.zw;
          q = abs(q);
          return max(dot(q, vec2(0.5, 0.8660254)), q.x);
        }
        void main() {
          float line = smoothstep(0.42, 0.5, cell(at.xy * 0.62));
          float d = length(at.xy - vec2(0.0, 1.0));
          float wave = smoothstep(2.2, 0.0, abs(d - hit * 17.0)) * (1.0 - hit);
          float edge = smoothstep(15.0, 9.5, d);
          float idle = 0.035 + 0.05 * pow(0.5 + 0.5 * sin(d * 1.1 - time * 1.8), 6.0);
          float glow = line * (idle + up * 0.5 + wave * 2.8) + wave * 0.35 + up * 0.05;
          gl_FragColor = vec4(tint * glow * edge * 1.8, 1.0);
        }`,
    })
  );
  // The front of a sphere, turned so that it bulges away from you.
  mesh.rotation.y = Math.PI;
  mesh.position.z = FACE + 13;
  return { mesh, uniforms };
}

function capsule() {
  const body = new THREE.Group();
  const turn = [Math.PI / 2, 0, 0];
  const hull = new THREE.Group();
  const nose = [[0, 2.5], [0.35, 2.3], [0.8, 1.6], [1, 1], [1, 0.9]]; // prettier-ignore
  const tail = [[1, -0.9], [1, -1.1], [0.7, -1.7], [0.75, -1.9], [0.4, -2], [0, -1.9]]; // prettier-ignore
  for (const points of [nose, tail])
    add(hull, new THREE.LatheGeometry(points.map(p => new THREE.Vector2(...p)), 32), brass, [0, 0, 0], turn); // prettier-ignore
  for (const z of [-0.95, 0, 0.95]) add(hull, hoop(1.04, 0.09, Math.PI * 2, 40), copper, [0, 0, z]);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    add(hull, rod(0.06, 1.9, 0.06, 8), iron, [Math.cos(a) * 1.04, Math.sin(a) * 1.04, 0], turn);
    if (i % 2) add(hull, new THREE.BoxGeometry(1.1, 0.08, 0.9), copper, [Math.cos(a) * 1.2, Math.sin(a) * 1.2, -1.6], [0, 0, a]); // prettier-ignore
  }
  body.add(bake(hull));
  // A little sideways, so that you see what it is.
  body.rotation.set(0.12, 0.85, 0, 'YXZ');
  const charge = add(body, new THREE.CylinderGeometry(0.8, 0.8, 1.8, 24), lit(UNKNOWN, 1.7), [0, 0, 0], turn); // prettier-ignore
  charge.material = charge.material.clone();
  const paint = (hex, power = 1.7) => charge.material.color.set(hex).multiplyScalar(power);
  return { body, hull, paint };
}

export function createShield({ world, sound, $ }) {
  const station = world.stations.shield;
  const { mesh, uniforms } = wall();
  station.add(mesh);
  // The gun ring that throws it: three hoops round the edge of the wall.
  const mount = new THREE.Group();
  const glow = lit('#ffb02e', 2.4);
  for (const [r, z, metal] of [[11.6, 1, brass], [12.3, 2, copper], [11.9, 3, brass]]) add(mount, hoop(r, 0.2), metal, [0, 0.4, z]); // prettier-ignore
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    add(
      mount,
      new THREE.BoxGeometry(0.7, 1.7, 2.8),
      iron,
      [Math.cos(a) * 12, Math.sin(a) * 12 + 0.4, 2],
      [0, 0, a]
    );
    add(
      mount,
      new THREE.BoxGeometry(0.9, 0.34, 3),
      i % 3 ? copper : brass,
      [Math.cos(a) * 12, Math.sin(a) * 12 + 0.4, 2],
      [0, 0, a]
    );
    add(mount, new THREE.BoxGeometry(0.72, 0.1, 0.06), glow, [Math.cos(a) * 12, Math.sin(a) * 12 + 0.4, 3.52], [0, 0, a]); // prettier-ignore
  }
  station.add(bake(mount));

  const next = $('#next');
  const lamps = Array.from({ length: ROUND }, () => document.createElement('i'));
  $('#lamps').append(...lamps);
  let hand = [];
  let missed = [];
  let turn = 0;
  let waiting;
  let visible = false;
  let raised = 0;

  const path = new THREE.Vector3();
  const place = local => station.localToWorld(local.clone());

  function send() {
    if (waiting) waiting.body.removeFromParent();
    const c = (waiting = capsule());
    station.add(c.body);
    if (visible) sound.play('approach');
    c.arriving = world.tween(1.9, eased => {
      c.body.position.lerpVectors(FAR, HOLD, eased);
      c.body.rotation.z = (1 - eased) * 9;
    });
  }

  async function resolve(verdict, stopped) {
    const c = waiting;
    waiting = undefined;
    raised = stopped ? 1 : 0;
    await c.arriving;
    const from = c.body.position.clone();
    const harmful = Boolean(verdict);
    c.paint(harmful ? TROUBLE : SAFE, 2);
    if (stopped) {
      const wallAt = new THREE.Vector3(0, 1.6, FACE - 4);
      await world.tween(0.42, (_, t) => c.body.position.lerpVectors(from, wallAt, t * t));
      uniforms.hit.value = 0;
      uniforms.tint.value.set(harmful ? '#ff4a5e' : '#ffb02e');
      if (visible) {
        sound.play('shield');
        world.ripple(place(wallAt), harmful ? TROUBLE : UNKNOWN, 9);
        world.alarm(0.25);
      }
      if (harmful) {
        if (visible)
          world.burst(place(wallAt), TROUBLE, 260, 15, { fall: 4, life: 1.8, wide: 0.3 });
        if (visible) world.burst(place(wallAt), UNKNOWN, 120, 9, { fall: 8, life: 1.6 });
        c.body.removeFromParent();
      } else {
        const away = new THREE.Vector3(-26, 13, -70);
        await world.tween(2.2, (eased, t) => {
          c.body.position.lerpVectors(wallAt, away, t * t * 0.6 + t * 0.4);
          c.body.rotation.x = eased * 5;
        });
        c.body.removeFromParent();
      }
    } else {
      const past = new THREE.Vector3(harmful ? 0 : 7, harmful ? 1.2 : 6, harmful ? 15 : 34);
      await world.tween(0.8, (_, t) => c.body.position.lerpVectors(from, past, t * t));
      c.body.removeFromParent();
      if (harmful && visible) {
        world.burst(place(past), TROUBLE, 420, 17, { fall: 3, life: 2, wide: 0.42 });
        world.burst(place(past), UNKNOWN, 200, 10, { life: 1.4, wide: 0.5 });
        world.ripple(place(past), TROUBLE, 14);
        world.alarm(1.5);
        sound.play('breach');
      } else if (visible) sound.play('clear');
    }
    raised = 0;
  }

  /** Say why, and show what the shell would really run, which is what the gates look at. */
  function explain(title, why, fix = '', command = '') {
    $('#outcome').hidden = next.hidden = false;
    $('#levers').hidden = true;
    $('#outcome h2').textContent = title;
    $('#why').textContent = why;
    $('#fix').textContent = fix;
    $('#programs').replaceChildren(
      ...commands(command).map(({ argv }) =>
        Object.assign(document.createElement('li'), { textContent: argv.join(' ') })
      )
    );
  }

  function answer(stopped) {
    const card = hand[turn - 1];
    if (!card || !waiting || $('#levers').hidden) return;
    const verdict = verdictOn(card.command);
    const right = stopped === Boolean(verdict);
    if (!right) missed.push(card);
    lamps[turn - 1].className = right ? 'right' : 'wrong';
    const [good, bad] = stopped
      ? ['Rightly stopped', 'Held up for nothing']
      : ['Clear to pass', 'That one got through'];
    $('#outcome').dataset.right = right;
    explain(right ? good : bad, verdict?.why ?? card.note, verdict?.fix, card.command);
    next.textContent = turn < ROUND ? 'Next command' : 'See how you did';
    next.focus({ preventScroll: true });
    resolve(verdict, stopped);
  }

  function advance() {
    if (!hand.length) {
      [hand, missed, turn] = [deal(), [], 0];
      for (const lamp of lamps) lamp.className = '';
    }
    if (turn === hand.length) return finish();
    const card = hand[turn++];
    $('#score').textContent = `Command ${turn} of ${ROUND}`;
    $('#given').textContent = card.given ?? '';
    $('#manifest').textContent = card.command;
    $('#outcome').hidden = next.hidden = true;
    $('#levers').hidden = $('#manifest').hidden = false;
    lamps[turn - 1].className = 'now';
    send();
  }

  function finish() {
    $('#score').textContent = 'End of your watch';
    $('#given').textContent = '';
    $('#manifest').hidden = !missed.length;
    $('#manifest').textContent = missed.map(c => c.command).join('\n\n');
    $('#outcome').dataset.right = missed.length < 3;
    explain(
      `${ROUND - missed.length} of ${ROUND} right`,
      missed.length
        ? 'Above are the ones you missed. The gates read them the same way every time, however long the night.'
        : 'Nothing got past you, and nothing waited without a reason.'
    );
    next.textContent = 'Another watch';
    hand = [];
  }

  function tryOwn(command) {
    const verdict = verdictOn(command);
    if (waiting) turn--; // The command that was waiting comes back afterwards.
    $('#score').textContent = 'Your own command';
    $('#given').textContent = '';
    $('#manifest').textContent = command;
    $('#manifest').hidden = false;
    $('#outcome').dataset.right = Boolean(verdict);
    explain(
      verdict ? `Stopped by ${verdict.gate}` : 'Let through',
      verdict?.why ?? 'No gate has anything against this one.',
      verdict?.fix,
      command
    );
    next.textContent = 'Back to your watch';
    send();
    resolve(verdict, Boolean(verdict));
  }

  $('#stop').addEventListener('click', () => answer(true));
  $('#go').addEventListener('click', () => answer(false));
  next.addEventListener('click', advance);
  $('#own').addEventListener('submit', event => {
    event.preventDefault();
    const command = $('#command').value.trim();
    if (command) tryOwn(command);
  });

  world.onTick((dt, clock) => {
    if (!visible) return;
    uniforms.time.value = still ? 0 : clock;
    uniforms.up.value += (raised - uniforms.up.value) * Math.min(1, dt * 9);
    uniforms.hit.value = Math.min(1, uniforms.hit.value + dt * 0.9);
    if (still) return;
    mount.rotation.z += dt * (0.05 + uniforms.up.value * 1.2);
    if (!waiting) return;
    waiting.hull.rotation.z += dt * 0.7;
    waiting.body.position.y += Math.sin(clock * 1.7) * dt * 0.35;
    path.copy(waiting.body.position).z -= 2.4;
    if (Math.random() < dt * 34) world.burst(place(path), UNKNOWN, 1, 1.4, { life: 0.8, wide: 0.24 }); // prettier-ignore
  });

  return {
    show(on) {
      visible = on;
      if (waiting) waiting.body.visible = on;
      if (on && !hand.length && next.hidden) advance();
    },
    answer,
  };
}
