// Everything on the board that does not run on rails.
import * as THREE from './vendor/three.js';
import { add, bake, box, paint, pitched, seeded, tube, windows } from './paint.js';
import { Route, layTrack } from './track.js';

export const BOARD = { width: 58, depth: 36 };

// Trains run left to right along the front, past the station and the signal.
export const main = new Route(
  [
    [-14, 11],
    [-7, 11],
    [0, 11],
    [7, 11],
    [14, 11],
    [22, 7.5],
    [24.5, -0.5],
    [21, -9],
    [10, -12.5],
    [0, -9.5],
    [-10, -12.5],
    [-21, -9.5],
    [-24.5, -1],
    [-22, 7.5],
  ],
  true
);
export const siding = new Route([
  [8, 14],
  [15, 14],
  [22, 14],
]);
export const spur = new Route([
  [-20, 6.4],
  [-12, 6.4],
  [-4, 6.4],
]);

const HILL = { x: 14.5, z: -11.2, rx: 7.2, ry: 5.6, rz: 5 };
export const underHill = ({ x, z }, margin = 0) =>
  ((x - HILL.x) / (HILL.rx - margin)) ** 2 + ((z - HILL.z) / (HILL.rz - margin)) ** 2 < 1;

function felt() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 512;
  const ctx = canvas.getContext('2d');
  const random = seeded(4);
  ctx.fillStyle = '#6d8f4a';
  ctx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 26000; i++) {
    const g = 95 + random() * 75;
    ctx.fillStyle = `rgba(${g * 0.72}, ${g}, ${g * 0.42}, .35)`;
    ctx.fillRect(random() * 512, random() * 512, 1 + random() * 3, 1 + random() * 3);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(5, 3);
  return new THREE.MeshStandardMaterial({ map: texture, roughness: 1 });
}

function hill(scene) {
  const random = seeded(11);
  const geometry = new THREE.IcosahedronGeometry(1, 9);
  const p = geometry.attributes.position;
  const v = new THREE.Vector3();
  const bump = seededBumps(random);
  const colors = [];
  const [grass, rock] = [new THREE.Color(0x67874a), new THREE.Color(0x8d8578)];
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const n = 1 + bump(v) * 0.13;
    p.setXYZ(i, v.x * HILL.rx * n, Math.max(v.y, 0) * HILL.ry * n, v.z * HILL.rz * n);
    const c = grass.clone().lerp(rock, THREE.MathUtils.smoothstep(v.y + bump(v) * 0.3, 0.62, 0.9));
    colors.push(c.r, c.g, c.b);
  }
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  const material = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 1,
    flatShading: true,
  });
  add(scene, geometry, material, [HILL.x, 0, HILL.z]);

  // A portal wherever the line goes in or out.
  const inside = main.samples.map(s => underHill(s, 0.4));
  const pick = inside.flatMap((now, i) => (i && now !== inside[i - 1] ? [i] : []));
  for (const i of pick) {
    const portal = new THREE.Group();
    main.place(portal, (i / (inside.length - 1)) * main.length, 0.5);
    const out = inside[i] ? -1 : 1;
    const wall = new THREE.Shape(
      [
        [-1.5, 0],
        [1.5, 0],
        [1.5, 2.3],
        [0, 2.9],
        [-1.5, 2.3],
      ].map(q => new THREE.Vector2(...q))
    );
    const arch = new THREE.Path();
    arch.moveTo(-0.85, 0).lineTo(-0.85, 1.3).absarc(0, 1.3, 0.85, Math.PI, 0, true).lineTo(0.85, 0);
    wall.holes.push(arch);
    const stone = new THREE.ExtrudeGeometry(wall, { depth: 0.5, bevelEnabled: false });
    add(
      portal,
      stone,
      paint(0x7d766b, { roughness: 0.95 }),
      [out * 0.45 - 0.25, 0, 0],
      [0, Math.PI / 2, 0]
    );
    const dark = new THREE.MeshBasicMaterial({ color: 0x07080a, side: THREE.DoubleSide });
    // Set back, so a wagon is out of sight before it passes through the black.
    const hole = new THREE.Mesh(new THREE.PlaneGeometry(1.8, 2.2), dark);
    hole.position.set(-out * 0.6, 1.1, 0);
    hole.rotation.y = Math.PI / 2;
    portal.add(hole);
    scene.add(portal);
  }
}

function seededBumps(random) {
  const waves = Array.from({ length: 9 }, (_, i) => ({
    to: new THREE.Vector3(random() - 0.5, random() - 0.5, random() - 0.5).normalize(),
    f: 2 + i,
    phase: random() * 6,
  }));
  return v => waves.reduce((sum, w) => sum + Math.sin(v.dot(w.to) * w.f * 1.7 + w.phase) / w.f, 0);
}

function trees(scene, isFree) {
  const random = seeded(23);
  const spots = [];
  for (let i = 0; i < 1500 && spots.length < 190; i++) {
    const x = (random() - 0.5) * (BOARD.width - 3);
    const z = (random() - 0.5) * (BOARD.depth - 3);
    if (isFree(x, z)) spots.push([x, z, 0.7 + random() * 0.7]);
  }
  const trunk = new THREE.InstancedMesh(tube(0.08, 0.5), paint(0x5a4030), spots.length);
  const tiers = [0, 1, 2].map(
    t =>
      new THREE.InstancedMesh(
        new THREE.ConeGeometry(0.72 - t * 0.17, 0.95, 9),
        paint([0x35593a, 0x3f6a41, 0x4b7a49][t], { roughness: 0.95, flatShading: true }),
        spots.length
      )
  );
  const dummy = new THREE.Object3D();
  spots.forEach(([x, z, s], i) => {
    dummy.scale.setScalar(s);
    dummy.rotation.y = x * 7;
    dummy.position.set(x, 0.25 * s, z);
    dummy.updateMatrix();
    trunk.setMatrixAt(i, dummy.matrix);
    tiers.forEach((tier, t) => {
      dummy.position.y = (0.85 + t * 0.48) * s;
      dummy.updateMatrix();
      tier.setMatrixAt(i, dummy.matrix);
    });
  });
  for (const mesh of [trunk, ...tiers]) {
    mesh.castShadow = mesh.receiveShadow = true;
    scene.add(mesh);
  }
}

function house(scene, x, z, turn, w, h, wall, roof) {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  g.rotation.y = turn;
  add(g, box(w, h, 1.7), paint(wall, { roughness: 0.85 }), [0, h / 2, 0]);
  add(g, pitched(w + 0.24, 0.95, 2.05), paint(roof, { roughness: 0.8 }), [0, h, 0]);
  add(g, box(0.28, 0.9, 0.28), paint(0x8a4b38), [w / 3, h + 0.7, 0.25]);
  for (let i = 0; i < Math.round(w); i++)
    for (let floor = 0.75; floor < h; floor += 0.95)
      add(g, box(0.32, 0.38, 1.74), windows, [i - (Math.round(w) - 1) / 2, floor, 0]);
  scene.add(g);
}

function station(scene) {
  const g = new THREE.Group();
  g.position.set(-8.5, 0, 9.05);
  add(g, box(11, 0.5, 1.7), paint(0xa39c90, { roughness: 0.95 }), [0, 0.25, 0]);
  add(g, box(11, 0.04, 0.14), paint(0xf4f1e8), [0, 0.52, 0.74]);
  add(g, box(5, 1.5, 1.1), paint(0x9c4a35, { roughness: 0.85 }), [0, 1.25, -0.45]);
  add(g, pitched(5.3, 0.8, 1.5), paint(0x434a50), [0, 2, -0.45]);
  for (const x of [-1.8, -0.9, 0, 0.9, 1.8]) add(g, box(0.4, 0.75, 1.14), windows, [x, 1.2, -0.45]);
  add(g, box(6.2, 0.07, 1.1), paint(0x6e1423), [0, 1.85, 0.4]);
  for (const x of [-2.8, 0, 2.8]) add(g, tube(0.05, 1.35), paint(0xf4f1e8), [x, 1.17, 0.8]);
  for (const x of [-4.6, 4.6]) {
    add(g, tube(0.05, 1.9), paint(0x1b1d20), [x, 1.4, 0.2]);
    add(g, new THREE.SphereGeometry(0.17, 14, 10), windows, [x, 2.4, 0.2]);
  }
  scene.add(g);
}

function signalBox(scene) {
  const g = new THREE.Group();
  g.position.set(1.4, 0, 8.5);
  add(g, box(2.4, 1.6, 1.6), paint(0x9c4a35, { roughness: 0.85 }), [0, 0.8, 0]);
  add(g, box(2.5, 1.05, 1.7), paint(0xf0ead9), [0, 2.1, 0]);
  for (const x of [-0.8, 0, 0.8]) add(g, box(0.66, 0.7, 1.76), windows, [x, 2.15, 0]);
  add(g, pitched(2.9, 0.8, 2.2), paint(0x434a50), [0, 2.62, 0]);
  for (let i = 0; i < 6; i++)
    add(g, box(0.5, 0.08, 0.3), paint(0xf0ead9), [1.5, 0.25 + i * 0.25, 0.75 - i * 0.28]);
  scene.add(g);
}

/** A semaphore: arm level means stop, arm raised means go. */
function semaphore(scene) {
  const g = new THREE.Group();
  g.position.set(5.6, 0, 9.5);
  add(g, box(0.18, 5.2, 0.18), paint(0xf4f1e8), [0, 2.6, 0]);
  add(g, box(0.5, 0.3, 0.5), paint(0x1b1d20), [0, 0.15, 0]);
  add(g, new THREE.ConeGeometry(0.16, 0.5, 8), paint(0xc3261b), [0, 5.45, 0]);
  const arm = new THREE.Group();
  arm.position.set(0, 4.7, 0.15);
  add(arm, box(1.7, 0.36, 0.06), paint(0xc3261b, { roughness: 0.3 }), [-0.95, 0, 0]);
  add(arm, box(0.18, 0.36, 0.07), paint(0xffffff), [-1.4, 0, 0]);
  g.add(arm);
  const light = new THREE.MeshStandardMaterial({ color: 0x111111, emissiveIntensity: 3 });
  add(g, new THREE.SphereGeometry(0.17, 16, 12), light, [0.28, 4.7, 0.18]);
  scene.add(g);
  const signal = { danger: true, angle: 0, x: 5.6 };
  signal.update = dt => {
    const goal = signal.danger ? 0 : -0.85;
    signal.angle += (goal - signal.angle) * (1 - Math.exp(-dt * 11));
    arm.rotation.z = signal.angle;
    light.emissive.setHex(signal.danger ? 0xff2a12 : 0x22e08a);
  };
  signal.danger = false;
  return signal;
}

export function buildScenery(world) {
  const scene = new THREE.Group();
  world.add(scene);
  add(scene, box(BOARD.width, 0.5, BOARD.depth), felt(), [0, -0.26, 0]).castShadow = false;
  const wood = paint(0xb98552, { roughness: 0.6 });
  for (const s of [-1, 1]) {
    add(scene, box(BOARD.width + 1.2, 1.5, 0.6), wood, [0, -0.5, (s * (BOARD.depth + 0.6)) / 2]);
    add(scene, box(0.6, 1.5, BOARD.depth), wood, [(s * (BOARD.width + 0.6)) / 2, -0.5, 0]);
  }
  for (const route of [main, siding, spur]) scene.add(layTrack(route));
  for (const [x, z] of [
    [22.3, 14],
    [-3.7, 6.4],
    [-20.3, 6.4],
    [7.7, 14],
  ])
    add(scene, box(0.25, 0.8, 1.1), paint(0xc3261b), [x, 0.5, z]);

  const water = new THREE.CircleGeometry(1, 48).rotateX(-Math.PI / 2).scale(3.6, 1, 2.1);
  const pond = add(scene, water, paint(0x4b8ea3, { roughness: 0.12 }), [0.4, 0.02, -4]);
  pond.castShadow = false;

  hill(scene);
  station(scene);
  signalBox(scene);
  const homes = [
    [8.5, 4.5, 0.1, 3, 1.9, 0xe9dcc0, 0x8f3f2c],
    [12.6, 5, -0.15, 2, 1.5, 0xc9d3cf, 0x4a5259],
    [16.4, 4, 0.5, 3, 1.9, 0xd9a48a, 0x6d3327],
    [8, 0.5, 1.5, 2, 1.5, 0xf0ead9, 0x4a5259],
    [12.4, 0.8, 0.05, 3, 2.5, 0xb65f47, 0x3d454b],
    [17.6, -0.4, -1.2, 2, 1.7, 0xe9dcc0, 0x8f3f2c],
    [-15, -9, 0.3, 2, 1.5, 0xd8cdb4, 0x6d3327],
  ];
  for (const h of homes) house(scene, ...h);
  // The church, because every model village has one.
  add(scene, box(1.3, 3.4, 1.3), paint(0xaaa498, { roughness: 0.95 }), [14.7, 1.7, -3.2]);
  add(
    scene,
    new THREE.ConeGeometry(1.05, 2.4, 4),
    paint(0x4a5259),
    [14.7, 4.6, -3.2],
    [0, Math.PI / 4, 0]
  );

  const within = (x, z, x1, x2, z1, z2) => x > x1 && x < x2 && z > z1 && z < z2;
  trees(scene, (x, z) => {
    if ([main, siding, spur].some(r => r.nearest(x, z).gap < 1.75)) return false;
    if (within(x, z, -21, -3, -7, 8) || within(x, z, -15, 7.5, 6.5, 12)) return false;
    if (within(x, z, -4, 23, 12, 18) || underHill({ x, z }, -1)) return false;
    if (((x - 0.4) / 4.4) ** 2 + ((z + 4) / 3) ** 2 < 1) return false;
    return (
      homes.every(h => Math.hypot(x - h[0], z - h[1]) > 2.5) && Math.hypot(x - 14.7, z + 3.2) > 2
    );
  });
  bake(scene);
  return { signal: semaphore(world) };
}
