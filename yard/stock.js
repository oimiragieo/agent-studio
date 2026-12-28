// Rolling stock. Everything faces +x and stands on rails at y = 0.24.
import * as THREE from './vendor/three.js';
import { add, bake, box, paint, tube, windows } from './paint.js';

const HALF = Math.PI / 2;
const black = () => paint(0x1b1d20, { roughness: 0.6 });
const brass = () => paint(0xd9a441, { roughness: 0.25, metalness: 0.85 });

function axle(parent, x, radius) {
  const group = new THREE.Group();
  for (const z of [-0.34, 0.34]) {
    add(group, tube(radius, 0.07, radius, 18), black(), [0, 0, z], [HALF, 0, 0]);
    // Spokes, or nobody would see it turn.
    for (const r of [0, HALF])
      add(group, box(radius * 1.7, 0.05, 0.09), paint(0x9aa1a6), [0, 0, z], [0, 0, r]);
  }
  group.position.set(0, 0, 0);
  bake(group);
  group.position.set(x, 0.24 + radius, 0);
  group.radius = radius;
  parent.add(group);
  return group;
}

export function engine(color) {
  const e = new THREE.Group();
  const body = paint(color, { roughness: 0.3 });
  add(e, box(2.3, 0.14, 0.74), black(), [0, 0.66, 0]);
  add(e, tube(0.33, 1.35), body, [0.28, 1.04, 0], [0, 0, HALF]);
  add(e, tube(0.35, 0.3), black(), [0.98, 1.04, 0], [0, 0, HALF]);
  for (const x of [-0.1, 0.35, 0.75])
    add(e, tube(0.342, 0.035), brass(), [x, 1.04, 0], [0, 0, HALF]);
  add(e, tube(0.1, 0.42, 0.13), black(), [0.98, 1.52, 0]);
  add(e, new THREE.SphereGeometry(0.15, 18, 12), brass(), [0.45, 1.38, 0]);
  for (const z of [-0.36, 0.36]) add(e, box(0.85, 0.34, 0.16), body, [0.2, 0.88, z]);
  add(e, box(0.72, 0.95, 0.78), body, [-0.72, 1.18, 0]);
  add(e, box(0.34, 0.3, 0.8), windows, [-0.72, 1.36, 0]);
  add(e, box(0.9, 0.08, 0.94), black(), [-0.72, 1.7, 0]);
  add(e, box(0.1, 0.22, 0.78), paint(0xc3261b), [1.18, 0.62, 0]);
  add(e, box(0.1, 0.22, 0.78), paint(0xc3261b), [-1.18, 0.62, 0]);
  e.lamp = add(e, new THREE.SphereGeometry(0.07, 12, 8), windows, [1.2, 0.86, 0]);
  e.axles = [-0.72, 0, 0.72].map(x => axle(e, x, 0.24));
  e.rods = [-0.43, 0.43].map(z =>
    add(e, box(1.5, 0.06, 0.04), paint(0xb9bfc4, { metalness: 0.8 }), [0, 0.48, z])
  );
  e.chimney = new THREE.Vector3(0.98, 1.8, 0);
  return bake(e, [...e.axles, ...e.rods]);
}

/** What each kind of tool call travels in. The names are used in the legend. */
export const KINDS = {
  coal: 'Commands',
  mail: 'Reading',
  timber: 'Writing files',
  tank: 'Web and tools',
  coach: 'Other agents',
  van: 'Everything else',
};
export function kindOf(tool = '') {
  if (/^(Bash|PowerShell)/.test(tool)) return 'coal';
  if (/^(Read|Grep|Glob|LSP|ToolSearch)$/.test(tool)) return 'mail';
  if (/^(Multi|Notebook)?Edit$|^Write$/.test(tool)) return 'timber';
  if (/^(Web|mcp__)/.test(tool)) return 'tank';
  if (/^(Agent|Task|Workflow|SendMessage)$/.test(tool)) return 'coach';
  return 'van';
}

const loads = {
  coal(w) {
    const side = paint(0x5b6167);
    for (const z of [-0.33, 0.33]) add(w, box(1.5, 0.42, 0.05), side, [0, 0.82, z]);
    for (const x of [-0.73, 0.73]) add(w, box(0.05, 0.42, 0.66), side, [x, 0.82, 0]);
    const lump = new THREE.IcosahedronGeometry(0.2, 0);
    const coal = paint(0x17181a, { roughness: 0.35, flatShading: true });
    [-0.5, -0.18, 0.15, 0.48].forEach((x, i) => {
      for (const z of [-0.14, 0.14])
        add(w, lump, coal, [x, 0.95 + (i % 2) * 0.05, z], [i, x, z * 9]);
    });
  },
  mail(w) {
    add(w, box(1.5, 0.72, 0.68), paint(0xb3261e, { roughness: 0.3 }), [0, 0.98, 0]);
    for (const x of [-0.48, 0, 0.48]) add(w, box(0.28, 0.26, 0.7), windows, [x, 1.08, 0]);
    add(w, box(1.6, 0.08, 0.76), paint(0xe8e6df), [0, 1.38, 0]);
  },
  timber(w) {
    const bark = paint(0xa8703c, { roughness: 0.85 });
    for (const [y, z] of [
      [0.75, -0.2],
      [0.75, 0.02],
      [0.75, 0.24],
      [0.94, -0.09],
      [0.94, 0.13],
      [1.12, 0.02],
    ])
      add(w, tube(0.11, 1.55, 0.11, 10), bark, [0, y, z], [0, 0, HALF]);
    for (const x of [-0.55, 0.55])
      for (const z of [-0.35, 0.35]) add(w, box(0.05, 0.62, 0.05), black(), [x, 0.88, z]);
  },
  tank(w) {
    const steel = paint(0xd9dde0, { roughness: 0.22, metalness: 0.7 });
    add(w, tube(0.34, 1.35), steel, [0, 1.0, 0], [0, 0, HALF]);
    for (const x of [-0.45, 0.45])
      add(w, tube(0.35, 0.07), paint(0x1d5a94), [x, 1.0, 0], [0, 0, HALF]);
    add(w, tube(0.12, 0.14), black(), [0, 1.38, 0]);
  },
  coach(w) {
    add(w, box(1.56, 0.4, 0.7), paint(0x0f5c46, { roughness: 0.3 }), [0, 0.82, 0]);
    add(w, box(1.56, 0.34, 0.68), paint(0xefe9d8, { roughness: 0.35 }), [0, 1.18, 0]);
    for (const x of [-0.56, -0.19, 0.19, 0.56])
      add(w, box(0.24, 0.22, 0.71), windows, [x, 1.18, 0]);
    add(w, box(1.64, 0.1, 0.76), black(), [0, 1.4, 0]);
  },
  van(w) {
    add(w, box(1.45, 0.75, 0.68), paint(0xc98a2b), [0, 1.0, 0]);
    add(w, box(0.42, 0.6, 0.71), paint(0x9b661b), [0, 0.98, 0]);
    add(w, box(1.55, 0.1, 0.74), paint(0x3f4448), [0, 1.42, 0]);
  },
};

loads.flat = w => add(w, box(1.6, 0.06, 0.66), paint(0x8a6a45), [0, 0.64, 0]);

const LAMPS = { running: 0xffb21a, failed: 0xff3b24 };

const patterns = new Map();
/** The first wagon of a kind is built and baked, the rest share its geometry. */
function pattern(kind) {
  if (!patterns.has(kind)) {
    const w = new THREE.Group();
    add(w, box(1.6, 0.12, 0.6), black(), [0, 0.56, 0]);
    add(w, box(2, 0.06, 0.08), black(), [0, 0.5, 0]);
    loads[kind](w);
    bake(w);
    for (const x of [-0.48, 0.48]) axle(w, x, 0.17);
    patterns.set(kind, w);
  }
  return patterns.get(kind);
}

export function wagon(kind) {
  const w = pattern(kind).clone();
  w.axles = w.children.filter(c => c.isGroup);
  for (const a of w.axles) a.radius = 0.17;
  const lamp = add(
    w,
    new THREE.SphereGeometry(0.1, 14, 10),
    new THREE.MeshStandardMaterial({ color: 0x222222, emissive: 0x000000, emissiveIntensity: 2.4 }),
    [-0.72, 1.62, 0]
  );
  lamp.visible = false;
  /** running, failed, or nothing at all when all is well */
  w.setState = state => {
    w.state = state;
    lamp.visible = Boolean(LAMPS[state]);
    if (LAMPS[state]) lamp.material.emissive.setHex(LAMPS[state]);
  };
  w.discard = () => {
    lamp.material.dispose();
    w.removeFromParent();
  };
  return w;
}

/** Turn the wheels by the distance travelled. */
export function roll(vehicle, distance) {
  for (const axle of vehicle.axles) axle.rotation.z = -distance / axle.radius;
  if (!vehicle.rods) return;
  const turn = -distance / 0.24;
  for (const rod of vehicle.rods) {
    rod.position.x = Math.cos(turn) * 0.13;
    rod.position.y = 0.48 + Math.sin(turn) * 0.13;
  }
}
