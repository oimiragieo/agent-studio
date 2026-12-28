// The ship's cupola: you stand in the middle, and every station has its own bearing.
import { createAether, PALETTE } from './aether.js';
import { add, bake, brass, copper, gear, hoop, iron, lit, patina, rod } from './forge.js';
import { createLens } from './lens.js';
import * as THREE from './vendor/three.js';

export const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const ease = t => 1 - (1 - t) ** 4;
const RADIUS = 30; // from the helm to a station
const DECK = -9.5;
const TAU = Math.PI * 2;

/** Where you stand at each station and what you look at, in the station's own space: +z is you. */
const VIEWS = {
  bridge: { from: [0, 2.6, 29], to: [0, -0.4, 0] },
  shield: { from: [0, 1.5, 28], to: [0, 0.4, 0] },
  memory: { from: [0, 0.5, 28], to: [0, 1.4, 0] },
  armoury: { from: [0, 2.5, 28], to: [0, 0.6, 0] },
};

/** A pool of glowing sparks, for everything that bursts. */
function sparks(scene, count) {
  const at = new Float32Array(count * 3);
  const color = new Float32Array(count * 3);
  const size = new Float32Array(count);
  const bits = Array.from({ length: count }, () => ({ age: 1, life: 1, go: new THREE.Vector3() }));
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(at, 3));
  geometry.setAttribute('color', new THREE.BufferAttribute(color, 3));
  geometry.setAttribute('size', new THREE.BufferAttribute(size, 1));
  const material = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: { tall: { value: 1000 } },
    vertexShader: `
      attribute float size; attribute vec3 color; uniform float tall; varying vec3 shine;
      void main() {
        vec4 seen = modelViewMatrix * vec4(position, 1.0);
        shine = color;
        gl_Position = projectionMatrix * seen;
        gl_PointSize = size * tall / max(1.0, -seen.z);
      }`,
    fragmentShader: `
      varying vec3 shine;
      void main() {
        float d = length(gl_PointCoord - 0.5) * 2.0;
        gl_FragColor = vec4(shine * (smoothstep(0.5, 0.0, d) * 2.5 + pow(max(0.0, 1.0 - d), 2.0)), 1.0);
      }`,
  });
  const points = new THREE.Points(geometry, material);
  points.frustumCulled = false;
  scene.add(points);
  const tint = new THREE.Color();
  let next = 0;
  return {
    material,
    /** @param {number} [fall] gravity; sparks from metal fall, plasma does not */
    burst(from, hex, amount, speed, { life = 1.1, fall = 0, wide = 0.16 } = {}) {
      for (let k = 0; k < (still ? amount / 4 : amount); k++) {
        const i = next++ % count;
        const bit = bits[i];
        // Even in all directions, with some much faster than others.
        const [up, a] = [1 - 2 * Math.random(), Math.random() * TAU];
        const flat = Math.sqrt(1 - up * up);
        bit.go.set(Math.cos(a) * flat, up, Math.sin(a) * flat);
        bit.go.multiplyScalar(speed * (0.25 + Math.random() ** 3 * 1.6));
        Object.assign(bit, { age: 0, life: life * (0.4 + Math.random()), fall, wide });
        bit.tint = tint.set(hex).toArray();
        at.set(from.toArray(), i * 3);
      }
    },
    update(dt) {
      bits.forEach((bit, i) => {
        if (bit.age >= bit.life) return void (size[i] = 0);
        bit.age += dt;
        bit.go.multiplyScalar(Math.exp(-dt * 1.3));
        bit.go.y -= bit.fall * dt;
        at[i * 3] += bit.go.x * dt;
        at[i * 3 + 1] += bit.go.y * dt;
        at[i * 3 + 2] += bit.go.z * dt;
        const left = Math.max(0, 1 - bit.age / bit.life);
        size[i] = bit.wide * left;
        for (const c of [0, 1, 2]) color[i * 3 + c] = bit.tint[c] * left * 2.4;
      });
      for (const name of ['position', 'color', 'size'])
        geometry.attributes[name].needsUpdate = true;
    },
  };
}

/** Rings that open out from a point and fade. */
function ripples(scene, count) {
  const pool = Array.from({ length: count }, () => {
    const mesh = new THREE.Mesh(
      new THREE.PlaneGeometry(2, 2),
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        uniforms: { t: { value: 1 }, tint: { value: new THREE.Color() } },
        vertexShader: 'varying vec2 at; void main() { at = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', // prettier-ignore
        fragmentShader: `
          varying vec2 at; uniform float t; uniform vec3 tint;
          void main() {
            float d = length(at);
            float edge = smoothstep(0.1, 0.0, abs(d - t * 0.9)) + 0.25 * smoothstep(0.35, 0.0, t * 0.9 - d) * step(d, t * 0.9);
            float dash = 0.55 + 0.45 * step(0.35, fract(atan(at.y, at.x) * 11.459));
            gl_FragColor = vec4(tint * edge * dash * (1.0 - t) * 2.4, 1.0);
          }`,
      })
    );
    mesh.visible = false;
    scene.add(mesh);
    return mesh;
  });
  let next = 0;
  return {
    open(from, hex, size, facing) {
      const mesh = pool[next++ % count];
      mesh.position.copy(from);
      if (facing) mesh.quaternion.copy(facing);
      mesh.material.uniforms.tint.value.set(hex);
      Object.assign(mesh, { visible: true, size, age: 0 });
    },
    update(dt) {
      for (const mesh of pool) {
        if (!mesh.visible) continue;
        mesh.age += dt * 1.25;
        mesh.visible = mesh.age < 1;
        mesh.material.uniforms.t.value = ease(Math.min(1, mesh.age));
        mesh.scale.setScalar(mesh.size);
      }
    },
  };
}

/** Ribs, rails and the great gears underfoot, which turn when you do. */
function buildShip(scene) {
  const ship = new THREE.Group();
  for (let i = 0; i < 4; i++) {
    const rib = new THREE.Group();
    const arc = hoop(15, 0.34, Math.PI * 0.78, 60);
    add(rib, arc, brass, [0, 0, 0], [0, 0, -0.55]);
    add(rib, hoop(14.55, 0.09, Math.PI * 0.78, 60), copper, [0, 0, 0.42], [0, 0, -0.55]);
    add(rib, hoop(14.55, 0.09, Math.PI * 0.78, 60), copper, [0, 0, -0.42], [0, 0, -0.55]);
    for (let k = 0; k < 13; k++) {
      const a = -0.5 + k * 0.19;
      add(rib, rod(0.62, 0.5, 0.62, 6), k % 3 ? iron : brass, [Math.cos(a) * 15, Math.sin(a) * 15, 0], [0, 0, a - Math.PI / 2]); // prettier-ignore
    }
    rib.rotation.y = Math.PI / 4 + (i * Math.PI) / 2;
    ship.add(rib);
  }
  add(ship, hoop(11.2, 0.3), brass, [0, 10.2, 0], [Math.PI / 2, 0, 0]);
  add(ship, hoop(15.1, 0.22), patina, [0, -4.6, 0], [Math.PI / 2, 0, 0]);
  add(ship, hoop(15.1, 0.13), copper, [0, -5.5, 0], [Math.PI / 2, 0, 0]);
  for (let i = 0; i < 32; i++) {
    const a = ((i + 0.5) / 32) * TAU;
    add(ship, rod(0.07, 0.9), brass, [Math.cos(a) * 15.1, -5.05, Math.sin(a) * 15.1]);
  }
  bake(ship);
  scene.add(ship);

  // One pair of teeth sizes, so they mesh: 70 teeth in the middle, 50 under each station.
  const flat = [-Math.PI / 2, 0, 0];
  const wheel = (geometry, material, x, z) => {
    const turning = new THREE.Group();
    turning.position.set(x, DECK, z);
    add(turning, geometry, material, [0, 0, 0], flat);
    scene.add(turning);
    return turning;
  };
  const module = (RADIUS * 2) / 120;
  const hub = wheel(gear({ teeth: 70, module, depth: 1.3, spokes: 8 }), brass, 0, 0);
  const small = gear({ teeth: 50, module, depth: 1.3, spokes: 6 });
  const wheels = Object.values(PALETTE).map(({ bearing, spark }, i) => {
    const a = (bearing * Math.PI) / 180;
    const w = wheel(small, i % 2 ? copper : brass, Math.sin(a) * RADIUS, -Math.cos(a) * RADIUS);
    add(w, hoop(small.pitch * 0.9, 0.09), lit(spark, 1.7), [0, 0.74, 0], [Math.PI / 2, 0, 0]);
    add(w, hoop(small.pitch * 0.22, 0.12), lit(spark, 2.4), [0, 0.74, 0], [Math.PI / 2, 0, 0]);
    return w;
  });
  return {
    turn(yaw) {
      hub.rotation.y = yaw;
      wheels.forEach((w, i) => {
        const a = (i * Math.PI) / 2;
        // Rolling around a gear that is itself turning, offset half a tooth so that teeth meet gaps.
        w.rotation.y = -(yaw - a) * (70 / 50) + a + Math.PI / 50;
      });
    },
  };
}

export function createWorld(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, powerPreference: 'high-performance' });
  renderer.info.autoReset = false;
  const lens = createLens(renderer);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(50, 1, 0.3, 400);

  // Coloured lamps in a dark room, for the metal to reflect.
  const room = new THREE.Scene();
  room.background = new THREE.Color(0x05090c);
  for (const [hex, power, x, y, z, w, h] of [
    [0xffb765, 9, 3, 8, 2, 8, 2.4],
    [0x1fe5d4, 6, -8, 1, 3, 2, 9],
    [0xff3d8f, 5, 8, 0, 3, 2, 8],
    [0x7a5cff, 5, 0, -2, -9, 9, 3],
    [0xff8a1f, 4, 0, -7, 0, 7, 7],
  ]) {
    const panel = add(room, new THREE.PlaneGeometry(w, h), lit(hex, power), [x, y, z]);
    panel.material.side = THREE.DoubleSide;
    panel.lookAt(0, 0, 0);
  }
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(room, 0.035).texture;
  pmrem.dispose();
  const sun = new THREE.DirectionalLight(0xffd9a0, 1.6);
  sun.position.set(6, 20, 10);
  scene.add(sun);

  const aether = createAether(scene);
  const ship = buildShip(scene);
  const stations = {};
  for (const [name, { bearing, spark }] of Object.entries(PALETTE)) {
    const a = (bearing * Math.PI) / 180;
    const group = new THREE.Group();
    group.position.set(Math.sin(a) * RADIUS, 0, -Math.cos(a) * RADIUS);
    group.rotation.y = -a;
    group.updateMatrixWorld(true);
    const lamp = new THREE.PointLight(spark, 160, 34, 1.7);
    lamp.position.set(0, 4, 9);
    group.add(lamp);
    scene.add(group);
    stations[name] = group;
  }
  const bits = sparks(scene, 1600);
  const rings = ripples(scene, 14);

  // Camera ----------------------------------------------------------------------------------
  const seen = new THREE.Vector3();
  const aimed = new THREE.Vector3();
  const goal = { at: new THREE.Vector3(), yaw: 0, pitch: 0 };
  const eye = { at: new THREE.Vector3(0, 9, 14), yaw: 0.9, pitch: 0.5 };
  const nudge = { yaw: 0, pitch: 0, push: 0 };
  const mouse = { x: 0, y: 0 };
  let place = 'bridge';
  let view = VIEWS.bridge;
  let [shake, alarm] = [0, 0];
  let inset = 0;
  const short = a => Math.atan2(Math.sin(a), Math.cos(a));

  function steer(dt) {
    const station = stations[place];
    const from = typeof view.from === 'function' ? view.from() : view.from;
    const to = typeof view.to === 'function' ? view.to() : view.to;
    station.localToWorld(goal.at.set(...from));
    station.localToWorld(aimed.set(...to)).sub(goal.at);
    // A tall window sees less to the sides, so stand further back.
    const back = Math.max(0, 1.5 / camera.aspect - 1) * 12 + nudge.push;
    goal.at.addScaledVector(seen.copy(aimed).normalize(), -back);
    goal.yaw = Math.atan2(-aimed.x, -aimed.z);
    goal.pitch = Math.atan2(aimed.y, Math.hypot(aimed.x, aimed.z));
    const k = still ? 1 : 1 - Math.exp(-dt * (view.pace ?? 2.7));
    eye.at.lerp(goal.at, k);
    eye.yaw += short(goal.yaw - eye.yaw) * k;
    eye.pitch += (goal.pitch - eye.pitch) * k;

    camera.position.copy(eye.at);
    const sway = still ? 0 : 1;
    camera.position.y += Math.sin(clock * 0.5) * 0.16 * sway;
    if (shake > 0.004) {
      camera.position.x += Math.sin(clock * 71) * shake;
      camera.position.y += Math.sin(clock * 83) * shake;
      shake *= Math.exp(-dt * 5);
    }
    camera.rotation.set(
      eye.pitch + nudge.pitch - mouse.y * 0.035 * sway,
      eye.yaw + nudge.yaw - mouse.x * 0.05 * sway,
      Math.sin(clock * 0.37) * 0.007 * sway - short(goal.yaw - eye.yaw) * 0.12,
      'YXZ'
    );
    ship.turn(eye.yaw + nudge.yaw);
  }

  let sharp = true;
  let tall = 1000;
  function resize() {
    const { clientWidth: w, clientHeight: h } = canvas;
    if (!w || !h) return;
    renderer.setPixelRatio(sharp ? Math.min(devicePixelRatio, 1.5) : 0.7);
    renderer.setSize(w, h, false);
    const { width, height } = renderer.domElement;
    lens.resize(width, height);
    // On a phone a sheet covers the bottom, so centre the view on what is left.
    const free = h - inset;
    camera.aspect = w / free;
    camera.setViewOffset(w, free, 0, 0, w, h);
    tall = (height * (h / free)) / (2 * Math.tan((camera.fov * Math.PI) / 360));
  }
  new ResizeObserver(resize).observe(canvas);

  addEventListener('pointermove', e => {
    if (e.pointerType !== 'mouse') return;
    mouse.x = (e.clientX / innerWidth) * 2 - 1;
    mouse.y = (e.clientY / innerHeight) * 2 - 1;
  });
  const clamp = THREE.MathUtils.clamp;
  canvas.addEventListener('pointerdown', down => {
    canvas.setPointerCapture(down.pointerId);
    const from = { ...nudge };
    const move = e => {
      nudge.yaw = from.yaw + (e.clientX - down.clientX) * 0.0022;
      nudge.pitch = clamp(from.pitch + (e.clientY - down.clientY) * 0.0018, -0.75, 0.9);
    };
    canvas.addEventListener('pointermove', move);
    const end = () => canvas.removeEventListener('pointermove', move);
    canvas.addEventListener('pointerup', end, { once: true });
    canvas.addEventListener('pointercancel', end, { once: true });
  });
  canvas.addEventListener(
    'wheel',
    e => {
      e.preventDefault();
      nudge.push = clamp(nudge.push + e.deltaY * 0.01, -15, 5);
    },
    { passive: false }
  );

  // Time ------------------------------------------------------------------------------------
  const tickers = new Set();
  const tweens = new Set();
  let clock = 0;
  let last = performance.now();
  let pace = 1 / 60;
  let beat = 0;
  let listen = () => {};
  function frame(now) {
    pace += (Math.min((now - last) / 1000, 0.25) - pace) * 0.02;
    if (sharp && clock > 4 && pace > 1 / 24) {
      // A machine that is struggling, or busy with other work, gets a plainer picture.
      sharp = false;
      document.documentElement.classList.add('plain');
      resize();
    }
    const dt = Math.min((now - last) / 1000, 0.05);
    last = now;
    clock += dt;
    const heard = listen();
    const low = heard ? (heard[1] + heard[2] + heard[3]) / 765 : 0;
    beat += (low - beat) * (low > beat ? 0.6 : 0.12);
    for (const tick of tickers) tick(dt, clock, beat);
    for (const tween of tweens) {
      tween.t = Math.min(tween.t + dt / tween.seconds, 1);
      tween.step(tween.t);
      if (tween.t === 1) {
        tweens.delete(tween);
        tween.done();
      }
    }
    bits.update(dt);
    rings.update(dt);
    alarm *= Math.exp(-dt * 1.6);
    bits.material.uniforms.tall.value = tall;
    steer(dt);
    aether.update(still ? 40 : clock, tall, beat);
    lens.render(scene, camera, clock, still ? 0 : alarm);
  }

  const ray = new THREE.Raycaster();
  ray.params.Points.threshold = 0.32;
  const spot = new THREE.Vector3();
  const facing = new THREE.Quaternion();
  return {
    scene,
    stations,
    camera,
    size: () => tall,
    onTick: tick => tickers.add(tick),
    /** Resolves when the tween is over. */
    tween: (seconds, step) =>
      new Promise(done =>
        tweens.add({ t: 0, seconds: still ? 0.01 : seconds, step: t => step(ease(t), t), done })
      ),
    /** Turn to a station, or to something in it: `from` and `to` are places or functions. */
    look(name, closer) {
      place = name;
      view = { ...VIEWS[name], ...closer };
      Object.assign(nudge, { yaw: 0, pitch: 0, push: 0 });
    },
    /** Which way the glass is pointing, in degrees clockwise from the bow. */
    heading: () => ((-(eye.yaw + nudge.yaw) * 180) / Math.PI + 720) % 360,
    setInset(bottom) {
      inset = bottom;
      resize();
    },
    /** Give it a function that returns the loudness of each band. */
    hear: source => (listen = source),
    burst: (at, hex, amount = 40, speed = 6, more) => bits.burst(at, hex, amount, speed, more),
    /** A ring that opens from a point, facing you unless told otherwise. */
    ripple(at, hex, size = 4, turned) {
      rings.open(at, hex, size, turned ?? facing.copy(camera.quaternion));
    },
    alarm(strength = 1) {
      alarm = Math.max(alarm, strength);
      if (!still) shake = Math.max(shake, strength * 0.3);
    },
    /** Where a point is on the page, or undefined when it is behind you. */
    project(at) {
      spot.copy(at).project(camera);
      if (spot.z > 1) return;
      const { clientWidth: w, clientHeight: h } = canvas;
      return { x: ((spot.x + 1) / 2) * w, y: ((1 - spot.y) / 2) * h };
    },
    /** The first of these objects under the pointer. Of several stars, the closest to it. */
    pick(event, objects) {
      const r = canvas.getBoundingClientRect();
      const x = ((event.clientX - r.left) / r.width) * 2 - 1;
      const y = 1 - ((event.clientY - r.top) / r.height) * 2;
      ray.setFromCamera(new THREE.Vector2(x, y), camera);
      const hits = ray.intersectObjects(objects, true);
      return hits.sort((a, b) => (a.distanceToRay ?? 0) - (b.distanceToRay ?? 0))[0];
    },
    /** Call once everything is aboard. */
    start: () => renderer.setAnimationLoop(frame),
  };
}
