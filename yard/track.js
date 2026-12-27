// A route is a line on the board that vehicles can be placed along, and the track laid on it.
import * as THREE from './vendor/three.js';
import { paint } from './paint.js';

export class Route {
  constructor(points, closed = false) {
    const curve = new THREE.CatmullRomCurve3(
      points.map(([x, z]) => new THREE.Vector3(x, 0, z)),
      closed,
      'centripetal'
    );
    curve.arcLengthDivisions = 1000;
    this.closed = closed;
    this.length = curve.getLength();
    this.samples = curve.getSpacedPoints(Math.ceil(this.length * 8));
  }

  /** The point `d` along the route. Loops wrap round, open routes run on straight. */
  at(d, out = new THREE.Vector3()) {
    const last = this.samples.length - 1;
    const u =
      ((this.closed ? ((d % this.length) + this.length) % this.length : d) / this.length) * last;
    const i = Math.min(Math.max(Math.floor(u), 0), last - 1);
    return out.lerpVectors(this.samples[i], this.samples[i + 1], u - i);
  }

  /** Sit a vehicle on its two axles, so it swings through curves as a real one does. */
  place(object, d, wheelbase = 1.1) {
    const front = this.at(d + wheelbase / 2, a);
    const back = this.at(d - wheelbase / 2, b);
    object.position.set((front.x + back.x) / 2, 0, (front.z + back.z) / 2);
    object.rotation.set(0, -Math.atan2(front.z - back.z, front.x - back.x), 0);
  }

  nearest(x, z) {
    let best = 0;
    let least = Infinity;
    this.samples.forEach((p, i) => {
      const gap = (p.x - x) ** 2 + (p.z - z) ** 2;
      if (gap < least) [least, best] = [gap, i];
    });
    return { d: (best / (this.samples.length - 1)) * this.length, gap: Math.sqrt(least) };
  }
}
const a = new THREE.Vector3();
const b = new THREE.Vector3();

/** Sweep a flat profile of [sideways, up] points along a route. */
function sweep(route, profile) {
  const position = [];
  const index = [];
  const n = route.samples.length;
  route.samples.forEach((p, i) => {
    const before = route.samples[i ? i - 1 : route.closed ? n - 2 : 0];
    const next = route.samples[i < n - 1 ? i + 1 : route.closed ? 1 : n - 1];
    const along = Math.atan2(next.z - before.z, next.x - before.x);
    for (const [side, up] of profile)
      position.push(p.x - Math.sin(along) * side, up, p.z + Math.cos(along) * side);
  });
  const w = profile.length;
  for (let i = 0; i < n - 1; i++)
    for (let j = 0; j < w - 1; j++) {
      const k = i * w + j;
      index.push(k, k + 1, k + w, k + 1, k + w + 1, k + w);
    }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return geometry;
}

export function layTrack(route) {
  const group = new THREE.Group();
  const mesh = (geometry, material) => {
    const m = new THREE.Mesh(geometry, material);
    m.receiveShadow = true;
    group.add(m);
    return m;
  };
  const stone = paint(0x8b8378, { roughness: 1, side: THREE.DoubleSide, flatShading: true });
  const steel = paint(0xb9bfc4, { roughness: 0.25, metalness: 0.9, side: THREE.DoubleSide });
  mesh(
    sweep(route, [
      [-0.85, 0],
      [-0.6, 0.1],
      [0.6, 0.1],
      [0.85, 0],
    ]),
    stone
  );
  for (const s of [-0.33, 0.33])
    mesh(
      sweep(route, [
        [s - 0.035, 0.14],
        [s - 0.035, 0.24],
        [s + 0.035, 0.24],
        [s + 0.035, 0.14],
      ]),
      steel
    );

  const count = Math.floor(route.length / 0.5);
  const sleepers = new THREE.InstancedMesh(
    new THREE.BoxGeometry(0.2, 0.08, 1.05),
    paint(0x4a3527, { roughness: 0.95 }),
    count
  );
  const dummy = new THREE.Object3D();
  for (let i = 0; i < count; i++) {
    route.place(dummy, ((i + 0.5) * route.length) / count, 0.3);
    dummy.position.y = 0.12;
    dummy.updateMatrix();
    sleepers.setMatrixAt(i, dummy.matrix);
  }
  sleepers.receiveShadow = true;
  group.add(sleepers);
  return group;
}
