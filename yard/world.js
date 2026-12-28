// The room the railway stands in: camera, light, smoke, sparks and the clock that moves them.
import * as THREE from './vendor/three.js';
import { windows } from './paint.js';
import { BOARD, buildScenery, underHill } from './scenery.js';

export const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const ease = t => 1 - (1 - t) ** 4;

const VIEWS = {
  line: { at: [0.6, 0.5, 1.5], far: 70, turn: -0.12, tilt: 0.95 },
  box: { at: [6.6, 1.6, 10.8], far: 25, turn: -0.2, tilt: 1.22 },
  depot: { at: [-11.8, 0.2, 1], far: 35, turn: 0.12, tilt: 0.74 },
  // From the edge of the board, up over the roofs.
  sky: { at: [0, 18.5, -60], far: 95, turn: 0, tilt: 1.73, low: 1.95 },
};

/** Small things that fly: smoke that grows and thins, or splinters that fall. */
function particles(scene, count, geometry, material, step) {
  const mesh = new THREE.InstancedMesh(geometry, material, count);
  mesh.frustumCulled = false;
  mesh.castShadow = true;
  const bits = Array.from({ length: count }, () => ({
    age: 1,
    life: 1,
    at: new THREE.Vector3(),
    go: new THREE.Vector3(),
  }));
  const dummy = new THREE.Object3D();
  let next = 0;
  scene.add(mesh);
  return {
    emit(at, go, life) {
      const bit = bits[next++ % count];
      bit.at.copy(at);
      bit.go.copy(go);
      bit.life = life;
      bit.age = 0;
    },
    update(dt) {
      bits.forEach((bit, i) => {
        bit.age += dt;
        const t = Math.min(bit.age / bit.life, 1);
        if (t < 1) step(bit, dt);
        dummy.position.copy(bit.at);
        dummy.rotation.set(i + bit.age * 5, i * 2, bit.age * 4);
        dummy.scale.setScalar(t < 1 ? (bit.size?.(t) ?? size(t)) : 0);
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);
      });
      mesh.instanceMatrix.needsUpdate = true;
    },
  };
}
const size = t => (t < 0.35 ? 0.35 + t * 1.9 : 1.02 * (1 - (t - 0.35) / 0.65));

export function createWorld(canvas) {
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    powerPreference: 'high-performance',
  });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color();
  const camera = new THREE.PerspectiveCamera(26, 1, 1, 220);

  // Two lamps in an empty room: enough to put a highlight on paint and brass.
  const room = new THREE.Scene();
  const panel = (color, power, x, y, z, w, h) => {
    const lit = new THREE.MeshBasicMaterial({
      color: new THREE.Color(color).multiplyScalar(power),
      side: THREE.DoubleSide,
    });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), lit);
    mesh.position.set(x, y, z);
    mesh.lookAt(0, 0, 0);
    room.add(mesh);
  };
  room.background = new THREE.Color(0x30363c);
  panel(0xfff0d8, 7, 4, 9, 3, 7, 4);
  panel(0xbfd8ff, 3, -9, 4, -5, 8, 5);
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(room, 0.03).texture;
  pmrem.dispose();

  const sky = new THREE.HemisphereLight(0xdfeaf2, 0x5c5140, 1);
  const lamp = new THREE.DirectionalLight(0xffffff, 1);
  lamp.position.set(-20, 34, 22);
  lamp.castShadow = true;
  lamp.shadow.mapSize.set(2048, 2048);
  Object.assign(lamp.shadow.camera, {
    left: -34,
    right: 34,
    top: 26,
    bottom: -26,
    near: 5,
    far: 90,
  });
  lamp.shadow.bias = -0.0006;
  lamp.shadow.normalBias = 0.04;
  scene.add(sky, lamp);
  const lanterns = [
    [-8.5, 3, 10.6],
    [1.4, 3.4, 10.4],
    [10.4, 3.6, 2.8],
    [-12, 4.5, -1],
  ].map(at => {
    const light = new THREE.PointLight(0xffa650, 0, 15, 1.7);
    light.position.set(...at);
    scene.add(light);
    return light;
  });

  const { signal } = buildScenery(scene);
  const smoke = particles(
    scene,
    110,
    new THREE.IcosahedronGeometry(0.42, 1),
    new THREE.MeshStandardMaterial({
      color: 0xe9e6e0,
      roughness: 1,
      transparent: true,
      opacity: 0.62,
    }),
    (bit, dt) => bit.at.addScaledVector(bit.go, dt)
  );
  const splinters = particles(
    scene,
    70,
    new THREE.BoxGeometry(0.4, 0.14, 0.2),
    new THREE.MeshStandardMaterial({ color: 0x6b4a30, roughness: 0.9 }),
    (bit, dt) => {
      bit.go.y -= 17 * dt;
      bit.at.addScaledVector(bit.go, dt);
      if (bit.at.y < 0.15) {
        bit.at.y = 0.15;
        bit.go.set(bit.go.x * 0.5, -bit.go.y * 0.3, bit.go.z * 0.5);
      }
    }
  );

  // Light -----------------------------------------------------------------------------------
  const DAY = {
    sky: 1.25,
    lamp: 3,
    room: 0xbccdd4,
    lampColor: 0xfff3df,
    env: 0.55,
    glow: 0,
    lantern: 0,
  };
  const EVENING = {
    sky: 0.34,
    lamp: 0.95,
    room: 0x131a26,
    lampColor: 0x9db8ff,
    env: 0.28,
    glow: 2.1,
    lantern: 27,
  };
  let evening = 1;
  let eveningGoal = 1;
  const mix = key => THREE.MathUtils.lerp(DAY[key], EVENING[key], evening);
  const [c1, c2] = [new THREE.Color(), new THREE.Color()];
  function shine() {
    sky.intensity = mix('sky');
    lamp.intensity = mix('lamp');
    scene.environmentIntensity = mix('env');
    windows.emissiveIntensity = mix('glow');
    for (const l of lanterns) l.intensity = mix('lantern');
    lamp.color.copy(c1.setHex(DAY.lampColor)).lerp(c2.setHex(EVENING.lampColor), evening);
    scene.background.copy(c1.setHex(DAY.room)).lerp(c2.setHex(EVENING.room), evening);
  }

  // Camera ----------------------------------------------------------------------------------
  const eye = { ...VIEWS.line, at: new THREE.Vector3(...VIEWS.line.at) };
  let view = VIEWS.line;
  let ridden;
  const nudge = { turn: 0, tilt: 0, zoom: 1 };
  let shake = 0;
  let inset = { left: 0, bottom: 0 };
  /** Behind the train's shoulder, and higher while it is inside the hill. */
  function rideView({ position, rotation }) {
    const behind = Math.atan2(-Math.cos(rotation.y), Math.sin(rotation.y));
    const tilt = underHill(position) ? 0.62 : 1.16;
    return { at: [position.x, 1, position.z], far: 17, turn: behind + 0.55, tilt };
  }
  function aim(dt) {
    const k = still ? 1 : 1 - Math.exp(-dt * 2.6);
    const to = ridden ? rideView(ridden) : view;
    eye.at.lerp(c3.set(...to.at), k);
    // A narrow window has to stand further back. The Line needs all of it, or trains are cut off.
    const wide = Math.max(1, 1.62 / camera.aspect);
    const back = to === VIEWS.line ? wide : Math.min(wide, 1.35);
    eye.far += (to.far * back - eye.far) * k;
    eye.tilt += (to.tilt - eye.tilt) * k;
    // The short way round, or the camera would spin once for every lap ridden.
    eye.turn += Math.atan2(Math.sin(to.turn - eye.turn), Math.cos(to.turn - eye.turn)) * k;
    const far = eye.far * nudge.zoom;
    const tilt = THREE.MathUtils.clamp(eye.tilt + nudge.tilt, 0.25, view.low ?? 1.42);
    camera.position.setFromSphericalCoords(far, tilt, eye.turn + nudge.turn).add(eye.at);
    camera.position.y = Math.max(camera.position.y, 1);
    if (shake > 0.01) {
      camera.position.x += Math.sin(clock * 71) * shake;
      camera.position.y += Math.sin(clock * 83) * shake;
      shake *= Math.exp(-dt * 6);
    }
    camera.lookAt(eye.at);
  }
  const c3 = new THREE.Vector3();

  function resize() {
    const { clientWidth: w, clientHeight: h } = canvas;
    renderer.setPixelRatio(sharp ? Math.min(devicePixelRatio, 1.75) : 1);
    renderer.setSize(w, h, false);
    // Panels cover part of the canvas, so centre the view on what is left.
    const [free, tall] = [w - inset.left, h - inset.bottom];
    camera.aspect = free / tall;
    camera.setViewOffset(free, tall, -inset.left, 0, w, h);
  }
  new ResizeObserver(resize).observe(canvas);

  canvas.addEventListener('pointerdown', down => {
    canvas.setPointerCapture(down.pointerId);
    const from = { ...nudge };
    const move = e => {
      nudge.turn = from.turn - (e.clientX - down.clientX) * 0.005;
      nudge.tilt = from.tilt - (e.clientY - down.clientY) * 0.004;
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
      nudge.zoom = THREE.MathUtils.clamp(nudge.zoom * Math.exp(e.deltaY * 0.0009), 0.35, 1.5);
    },
    { passive: false }
  );

  // Time ------------------------------------------------------------------------------------
  const tickers = new Set();
  const tweens = new Set();
  let clock = 0;
  let last = performance.now();
  let pace = 1 / 60;
  let sharp = true;
  function frame(now) {
    pace += (Math.min((now - last) / 1000, 0.25) - pace) * 0.02;
    if (sharp && clock > 3 && pace > 1 / 25) {
      // A machine that is struggling, or busy with other work, gets a plainer picture.
      sharp = false;
      document.documentElement.classList.add('plain');
      resize();
    }
    const dt = Math.min((now - last) / 1000, 0.05);
    last = now;
    clock += dt;
    for (const tick of tickers) tick(dt, clock);
    for (const tween of tweens) {
      tween.t = Math.min(tween.t + dt / tween.seconds, 1);
      tween.step(tween.t);
      if (tween.t === 1) {
        tweens.delete(tween);
        tween.done();
      }
    }
    signal.update(dt);
    smoke.update(dt);
    splinters.update(dt);
    if (Math.abs(evening - eveningGoal) > 0.001)
      evening += (eveningGoal - evening) * (still ? 1 : 1 - Math.exp(-dt * 2.2));
    shine();
    aim(dt);
    renderer.render(scene, camera);
  }

  const ray = new THREE.Raycaster();
  ray.params.Points.threshold = 0.45;
  return {
    scene,
    signal,
    onTick: tick => tickers.add(tick),
    /** Resolves when the tween is over. */
    tween: (seconds, step) =>
      new Promise(done =>
        tweens.add({ t: 0, seconds: still ? 0.01 : seconds, step: t => step(ease(t), t), done })
      ),
    /** Follow a vehicle, or go back to the view of this place. */
    ride(vehicle) {
      ridden = vehicle;
      Object.assign(nudge, { turn: 0, tilt: 0, zoom: 1 });
    },
    /** The view of a place, or of something in it. */
    look(name, closer) {
      view = closer ? { ...VIEWS[name], ...closer } : VIEWS[name];
      Object.assign(nudge, { turn: 0, tilt: 0, zoom: 1 });
    },
    setInset(next) {
      inset = next;
      resize();
    },
    setEvening(on) {
      eveningGoal = Number(on);
    },
    puff(at, strength = 1) {
      if (still) return;
      const drift = new THREE.Vector3(
        -0.5 + Math.sin(clock * 9) * 0.25,
        1.3 + strength,
        Math.cos(clock * 7) * 0.25
      );
      smoke.emit(at, drift, 1.5 + strength * 0.5);
    },
    wreck(at) {
      for (let i = 0; i < 46; i++) {
        const go = new THREE.Vector3(
          Math.sin(i * 2.4) * (2 + (i % 5)),
          5 + (i % 7),
          Math.cos(i * 2.4) * (2 + (i % 4))
        );
        splinters.emit(at, go, 2.4 + (i % 5) * 0.2);
        if (i % 3 === 0) smoke.emit(at, go.multiplyScalar(0.28), 2.4);
      }
      if (!still) shake = 0.35;
    },
    /** The first of these objects under the pointer. Of several stars, the closest to it. */
    pick(event, objects) {
      const r = canvas.getBoundingClientRect();
      const point = new THREE.Vector2(
        ((event.clientX - r.left) / r.width) * 2 - 1,
        1 - ((event.clientY - r.top) / r.height) * 2
      );
      ray.setFromCamera(point, camera);
      const hits = ray.intersectObjects(objects, true);
      return hits.sort((a, b) => (a.distanceToRay ?? 0) - (b.distanceToRay ?? 0))[0];
    },
    /** Call once everything is on the board. */
    start: () => renderer.setAnimationLoop(frame),
    board: BOARD,
  };
}
