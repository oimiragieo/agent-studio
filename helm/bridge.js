// The Bridge: every session is a pod around the heart, and every tool call a beam into it.
import { createBeams, createHeart, KINDS, kindOf, pod, TROUBLE } from './core.js';
import { add, lit } from './forge.js';
import { dial, trace, tubes } from './instruments.js';
import { practice } from './practice.js';
import { createStatus, STATES } from './status.js';
import { decode } from './type.js';
import * as THREE from './vendor/three.js';
import { still } from './world.js';

const COLORS = ['#ff9a14', '#23e5f5', '#ff3fa4', '#4dff91', '#a06bff', '#ffe9bd'];
const ROWS = 7;
const TRAIL = 12;
const RECENT = 10 * 60_000;
const small = matchMedia('(max-width: 760px)');
const HEART = new THREE.Vector3();

/** Where something is on the orbit, tipped towards you so that nothing hides behind the heart. */
function orbit(angle, out = new THREE.Vector3(), wide = 1) {
  const [x, z] = [Math.cos(angle) * 12.6 * wide, Math.sin(angle) * 8.4 * wide];
  return out.set(x, -z * 0.42 + 0.6, z * 0.92);
}

export function createBridge({ world, sound, $ }) {
  const station = world.stations.bridge;
  const heart = createHeart(station);
  const beams = createBeams(station, 36);
  const beads = new THREE.InstancedMesh(
    new THREE.OctahedronGeometry(0.17, 1),
    new THREE.MeshBasicMaterial(),
    COLORS.length * TRAIL
  );
  beads.frustumCulled = false;
  station.add(beads);

  const pods = new Map();
  const board = $('#board');
  const invitation = $('#rides').textContent;
  const log = trace($('#trace'));
  const setRate = dial($('#rate'), { max: 60, danger: 45, marks: 6 });
  const setStrain = dial($('#strain'), { max: 50, danger: 20, unit: '%' });
  const setCalls = tubes($('#calls'), 4);
  const setStopped = tubes($('#stopped'), 3);
  const recent = []; // whether each of the last fifty calls went wrong
  let [total, stopped] = [0, 0];
  let locked;
  let filter = false;
  let turn = 0;
  let running = true;
  let shown = true;

  $('#legend').append(
    ...Object.entries(KINDS).map(([kind, { name }]) => {
      const li = document.createElement('li');
      li.dataset.kind = kind;
      li.textContent = name;
      return li;
    })
  );

  function leave(id) {
    const p = pods.get(id);
    p.body.removeFromParent();
    p.button.remove();
    p.tag.remove();
    for (const beam of p.beams.values()) beam.stop();
    for (const drone of p.drones.values()) drone.body.removeFromParent();
    pods.delete(id);
  }

  /** The pod of a session, which arrives when it is first heard of. */
  function podFor(id, called) {
    let p = pods.get(id);
    if (p) return p;
    if (pods.size === COLORS.length) {
      const [quietest] = [...pods].filter(([k]) => k !== locked).sort((a, b) => a[1].heard - b[1].heard)[0]; // prettier-ignore
      leave(quietest);
    }
    const slot = COLORS.findIndex((_, i) => ![...pods.values()].some(q => q.slot === i));
    let name = called;
    // Sessions in one folder share its name.
    for (let n = 2; [...pods.values()].some(q => q.name === name); n++) name = `${called} ${n}`;
    const color = COLORS[slot];
    p = { slot, name, color, calls: [], beams: new Map(), drones: new Map(), kick: 0 };
    p.status = createStatus();
    p.at = new THREE.Vector3();
    p.body = pod(color);
    p.body.target = { session: id, name };
    station.add(p.body);

    p.button = document.createElement('button');
    p.button.type = 'button';
    p.button.style.setProperty('--load', color);
    p.button.setAttribute('aria-pressed', false);
    p.button.innerHTML = '<b></b><span></span>';
    p.button.children[0].textContent = name;
    p.button.addEventListener('click', () => lock(id));
    $('#crew').append(p.button);

    p.tag = document.createElement('div');
    p.tag.className = 'tag';
    p.tag.style.setProperty('--load', color);
    p.tag.innerHTML = '<b></b><span></span>';
    p.tag.children[0].textContent = name;
    $('#tags').append(p.tag);
    pods.set(id, p);
    tidy();
    return p;
  }

  /** An agent that a session started flies beside its pod, for as long as it works. */
  function droneFor(p, agent) {
    let drone = p.drones.get(agent);
    if (!drone) {
      const body = new THREE.Group();
      add(body, new THREE.OctahedronGeometry(0.3), lit(p.color, 1.8));
      add(body, new THREE.TorusGeometry(0.46, 0.035, 6, 28), lit(p.color, 0.8));
      station.add(body);
      drone = { body, n: p.drones.size, at: new THREE.Vector3() };
      p.drones.set(agent, drone);
    }
    drone.heard = performance.now();
    return drone;
  }

  small.addEventListener('change', tidy);
  const rows = new Map();
  // A forked session copies the calls of the first one, ids and all.
  const keyOf = event => `${event.session} ${event.id}`;
  /** Show the newest rows: of one session while it is locked on, or only the trouble. */
  function tidy() {
    const counts = new Map();
    let visible = 0;
    for (const row of [...board.children]) {
      // Trouble is rarer than the rest and worth keeping for longer.
      const group = `${row.session} ${row.trouble}`;
      const n = (counts.get(group) ?? 0) + 1;
      counts.set(group, n);
      if (n > ROWS || !pods.has(row.session)) {
        rows.delete(row.call);
        row.remove();
      } else
        row.hidden =
          (locked && row.session !== locked) ||
          (filter && !row.trouble) ||
          ++visible > (small.matches ? 3 : ROWS);
    }
    $('#quiet').hidden = !filter || visible > 0;
  }

  function announce(event, status, tone) {
    let row = rows.get(keyOf(event));
    if (!row) {
      row = document.createElement('li');
      row.innerHTML = '<span class="what"></span><span class="status"></span><small></small>';
      row.dataset.kind = kindOf(event.tool);
      Object.assign(row, { session: event.session, call: keyOf(event) });
      board.prepend(row);
      rows.set(keyOf(event), row);
      const what = event.label || event.tool.replace(/^mcp__/, '').replaceAll('_', ' ');
      // Paths are whole ones, and their end is what tells them apart.
      const path = /^(Read|Write|(Multi|Notebook)?Edit)$/.test(event.tool);
      decode(row.children[0], path ? what.split(/[\\/]/).slice(-2).join('/') : what);
      row.title = `${event.tool}: ${what}`;
      row.lastElementChild.textContent = event.agent ? `${event.name}, by an agent` : event.name;
    }
    row.trouble = tone === 'stopped' || tone === 'failed';
    row.dataset.tone = tone;
    decode(row.children[1], status);
    tidy();
  }

  /** Keep one session in the crosshairs, or let go when it is already there. */
  function lock(session) {
    // Its beads can be clicked a moment after a pod has left.
    if (session && !pods.has(session)) return;
    locked = session === locked ? undefined : session;
    const p = pods.get(locked);
    if (shown) {
      if (p) {
        // Beside and behind the pod, with the heart ahead.
        const from = () => {
          const { x, y, z } = p.at;
          const away = Math.hypot(x, z) || 1;
          return [x + (x / away) * 4.5, y + 2.4, z + (z / away) * 4.5 + 4.5];
        };
        world.look('bridge', { from, to: () => p.at.clone().lerp(HEART, 0.25).toArray(), pace: 2 });
      } else world.look('bridge');
    }
    $('#rides').textContent = p ? `Locked on ${p.name}. Choose it again to let go:` : invitation;
    for (const [id, q] of pods) q.button.setAttribute('aria-pressed', id === locked);
    tidy();
  }

  const toWorld = at => station.localToWorld(at.clone());
  const kinds = Object.keys(KINDS);

  function hear(event) {
    const live = !event.past;
    const p = podFor(event.session, event.name);
    p.heard = performance.now();
    event = { ...event, name: p.name };
    if (!event.agent) p.status.hear(event);
    const source = event.agent ? droneFor(p, event.agent) : p;
    const time = Date.parse(event.time) || Date.now();
    if (event.kind === 'user' && live && shown) world.ripple(toWorld(p.at), p.color, 3);
    if (event.kind === 'call') {
      const kind = kindOf(event.tool);
      const { color } = KINDS[kind];
      const call = { event, color: event.verdict ? TROUBLE : color };
      p.calls.unshift(call);
      p.calls.length = Math.min(p.calls.length, TRAIL);
      total++;
      log.add(time, kind, event.verdict);
      if (event.verdict) {
        stopped++;
        announce(event, `Stopped: ${event.verdict.gate}`, 'stopped');
      } else announce(event, 'Running', 'running');
      if (live || Date.now() - time < RECENT) {
        const beam = beams.start(call.color, { reach: event.verdict ? 0.55 : 1, grown: !live });
        if (beam) {
          Object.assign(beam, { source, kind });
          p.beams.set(event.id, beam);
          beam.aim(source.at, HEART);
        }
        if (event.verdict && beam && live) deflect(event, beam);
      }
      if (live && shown && !event.verdict) sound.play('launch', kinds.indexOf(kind));
      p.kick = live ? 1 : 0;
    }
    if (event.kind === 'result') {
      const call = p.calls.find(c => c.event.id === event.id);
      const verdict = call?.event.verdict;
      if (event.failed && call) call.color = TROUBLE;
      recent.push(Boolean(event.failed || verdict));
      if (recent.length > 50) recent.shift();
      const beam = p.beams.get(event.id);
      p.beams.delete(event.id);
      if (beam && !verdict) {
        beam.stop(event.failed ? TROUBLE : undefined);
        if (live) land(beam, event.failed);
      }
      if (call && !verdict && rows.has(keyOf(event)))
        announce(call.event, event.failed ? 'Failed' : '', event.failed ? 'failed' : 'arrived');
    }
    setCalls(total);
    setStopped(stopped);
  }

  /** A gate stops a call half way: the beam breaks on a shield. */
  function deflect(event, beam) {
    setTimeout(() => {
      beam.stop(TROUBLE);
      if (!shown) return;
      const at = toWorld(beam.point(0.55));
      world.ripple(at, TROUBLE, 4.5);
      world.burst(at, TROUBLE, 90, 9, { fall: 5 });
      world.alarm(0.35);
      sound.play('shield');
    }, 260);
  }
  function land(beam, failed) {
    if (!shown) return;
    const color = failed ? TROUBLE : KINDS[beam.kind].color;
    heart.flash(color, failed ? 1.6 : 0.9);
    const at = toWorld(beam.point(0.84));
    world.burst(at, color, failed ? 60 : 26, failed ? 8 : 5);
    if (!failed) world.ripple(toWorld(HEART), color, 9);
    sound.play(failed ? 'fail' : 'arrive', kinds.indexOf(beam.kind));
  }

  const dummy = new THREE.Object3D();
  const tint = new THREE.Color();
  const look = new THREE.Vector3();
  function fly(dt, clock) {
    if (running) turn += dt * 0.055;
    for (const p of pods.values()) {
      p.kick *= Math.exp(-dt * 3);
      const angle = turn + (p.slot / COLORS.length) * TAU + 0.35;
      orbit(angle, p.at);
      p.at.y += Math.sin(clock * 0.9 + p.slot * 2) * 0.22;
      p.body.position.copy(p.at);
      orbit(angle + 0.05, look);
      p.body.rotation.y = -Math.atan2(look.z - p.at.z, look.x - p.at.x);
      p.body.rotation.x += dt * (0.25 + p.kick * 5);
      p.body.scale.setScalar(1.1 + p.kick * 0.18);
      for (const [agent, d] of p.drones) {
        const a = clock * 1.1 + (d.n * TAU) / 5;
        const r = 2.1 + (d.n % 3) * 0.35;
        d.at.set(Math.cos(a) * r, Math.sin(a) * r, Math.sin(a * 0.7) * 0.9).add(p.at);
        d.body.position.copy(d.at);
        d.body.rotation.set(clock, clock * 1.3, 0);
        if (performance.now() - d.heard < 90_000) continue;
        d.body.removeFromParent();
        p.drones.delete(agent);
      }
      for (let i = 0; i < TRAIL; i++) {
        const call = p.calls[i];
        orbit(angle - 0.17 - i * 0.055, dummy.position, 1 + 0.02 * Math.sin(i * 1.3));
        dummy.rotation.set(clock + i, clock * 0.7, 0);
        dummy.scale.setScalar(call ? (call.event.verdict ? 1.7 : 1.15 - i * 0.05) : 0);
        dummy.updateMatrix();
        const n = p.slot * TRAIL + i;
        beads.setMatrixAt(n, dummy.matrix);
        beads.setColorAt(n, tint.set(call?.color ?? '#000').multiplyScalar(1.25));
      }
      for (const beam of p.beams.values()) beam.aim(beam.source.at, HEART);
    }
    for (let slot = 0; slot < COLORS.length; slot++) {
      if ([...pods.values()].some(p => p.slot === slot)) continue;
      dummy.scale.setScalar(0);
      dummy.updateMatrix();
      for (let i = 0; i < TRAIL; i++) beads.setMatrixAt(slot * TRAIL + i, dummy.matrix);
    }
    beads.instanceMatrix.needsUpdate = true;
    if (beads.instanceColor) beads.instanceColor.needsUpdate = true;
  }

  /** Name plates follow their pods across the glass. */
  function label() {
    for (const p of pods.values()) {
      const at = shown && world.project(toWorld(p.at));
      p.tag.hidden = !at;
      if (at) p.tag.style.translate = `${at.x.toFixed(1)}px ${at.y.toFixed(1)}px`;
    }
  }

  let since = 1;
  function read() {
    const rate = log.since(60_000);
    setRate(rate);
    setStrain(recent.length ? (recent.filter(Boolean).length / recent.length) * 100 : 0);
    log.draw();
    sound.setDrive(Math.min(1, rate / 30));
    for (const [id, p] of pods) {
      const { state, tool } = p.status.now();
      const { mark, says } = STATES[state];
      const crew = p.drones.size
        ? `, ${p.drones.size} ${p.drones.size > 1 ? 'agents' : 'agent'}`
        : '';
      const text = `${mark} ${says}${state === 'running' ? ` ${tool.replace(/^mcp__.*__/, '')}` : ''}${crew}`;
      for (const node of [p.button, p.tag]) {
        node.dataset.state = state;
        if (node.children[1].textContent !== text) node.children[1].textContent = text;
      }
      p.tag.classList.toggle('locked', id === locked);
      if (state === 'asking' && p.state !== 'asking' && shown) sound.play('star', 4);
      p.state = state;
    }
    return rate;
  }

  let heat = 0.2;
  world.onTick((dt, clock, beat) => {
    if ((since += dt) > 0.5) {
      since = 0;
      heat = 0.15 + Math.min(1, read() / 30);
    }
    if (!shown) return;
    heart.update(dt, clock, beat, heat, still);
    beams.update(dt, still ? 0 : clock);
    fly(dt, still ? 0 : clock);
    label();
  });

  const status = $('#link');
  let stopPractice;
  const source = new EventSource('/api/live');
  source.onopen = () => {
    status.textContent = 'Following your sessions';
    stopPractice?.();
  };
  source.onmessage = message => hear(JSON.parse(message.data));
  source.onerror = () => {
    if (pods.size) {
      status.textContent = 'Lost the helm server. Trying again';
      return;
    }
    status.textContent = 'A practice flight. Run “studio helm” to follow your own sessions';
    source.close();
    stopPractice = practice(hear);
  };
  $('#trouble').addEventListener('click', event => {
    filter = !filter;
    event.currentTarget.setAttribute('aria-pressed', filter);
    tidy();
  });

  return {
    show(on) {
      shown = on;
      $('#tags').hidden = !on;
      if (on) return lock();
      for (const p of pods.values()) p.tag.hidden = true;
    },
    lock,
    /** The call or the pod under the pointer. */
    at(event) {
      const hit = world.pick(event, [...[...pods.values()].map(p => p.body), beads]);
      if (!hit) return;
      if (hit.object === beads) {
        const p = [...pods.values()].find(q => q.slot === Math.floor(hit.instanceId / TRAIL));
        return p?.calls[hit.instanceId % TRAIL]?.event;
      }
      let node = hit.object;
      while (node && !node.target) node = node.parent;
      return node?.target;
    },
    run: on => (running = on),
  };
}
const TAU = Math.PI * 2;
