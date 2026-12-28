// Metals, and the shapes the ship is built from.
import * as THREE from './vendor/three.js';

const metal = (color, roughness, metalness = 1) =>
  new THREE.MeshStandardMaterial({ color, roughness, metalness });
export const brass = metal(0xd99a3e, 0.27);
export const copper = metal(0xc4583a, 0.34);
export const iron = metal(0x2c3a42, 0.45, 0.85);
export const patina = metal(0x2f9484, 0.62, 0.5);

/** Something that gives off its own light. Above 1 it blooms. */
export const lit = (color, power = 2) =>
  new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(power) });

export function add(parent, geometry, material, at = [0, 0, 0], turn = [0, 0, 0]) {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(...at);
  mesh.rotation.set(...turn);
  parent.add(mesh);
  return mesh;
}

export const rod = (r, length, r2 = r, sides = 16) =>
  new THREE.CylinderGeometry(r2, r, length, sides);
export const hoop = (r, thick, arc = Math.PI * 2, sides = 96) =>
  new THREE.TorusGeometry(r, thick, 8, sides, arc);

const circle = (r, x = 0, y = 0) => new THREE.Path().absarc(x, y, r, 0, Math.PI * 2, true);

/** A flat gear that turns about z. Two gears mesh when their teeth are the same size. */
export function gear({ teeth, module = 0.6, depth = 0.8, spokes = 6, rim = 0.14, bevel = 0.06 }) {
  const pitch = (teeth * module) / 2;
  const [root, tip] = [pitch - module * 1.05, pitch + module * 0.85];
  const points = [];
  for (let i = 0; i < teeth; i++)
    for (const [part, r] of [
      [0.02, root],
      [0.22, root],
      [0.34, tip],
      [0.58, tip],
      [0.7, root],
    ]) {
      const a = ((i + part) / teeth) * Math.PI * 2;
      points.push(new THREE.Vector2(Math.cos(a) * r, Math.sin(a) * r));
    }
  const shape = new THREE.Shape(points);
  const [outer, hub] = [root * (1 - rim), root * 0.26];
  if (spokes) {
    shape.holes.push(circle(hub * 0.42));
    const half = Math.PI / spokes;
    for (let i = 0; i < spokes; i++) {
      const mid = i * half * 2;
      const [wide, thin] = [half * 0.8, half * 0.42];
      const hole = new THREE.Path();
      hole.absarc(0, 0, outer, mid - wide, mid + wide, false);
      hole.absarc(0, 0, hub, mid + thin, mid - thin, true);
      shape.holes.push(hole);
    }
  }
  const geometry = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelSize: bevel,
    bevelThickness: bevel,
    bevelSegments: 1,
    curveSegments: 10,
  });
  geometry.translate(0, 0, -depth / 2);
  geometry.pitch = pitch;
  return geometry;
}

/** A hoop with a flat face, notched like the scale of an instrument. */
export function scale(r, width, depth, notches) {
  const shape = new THREE.Shape().absarc(0, 0, r, 0, Math.PI * 2, false);
  const inner = [];
  for (let i = 0; i < notches; i++)
    for (const [part, cut] of [
      [0, 0],
      [0.55, 0],
      [0.6, i % 5 ? 0.3 : 0.62],
      [0.95, i % 5 ? 0.3 : 0.62],
    ]) {
      const a = (-(i + part) / notches) * Math.PI * 2;
      const at = r - width * (1 - cut);
      inner.push(new THREE.Vector2(Math.cos(a) * at, Math.sin(a) * at));
    }
  shape.holes.push(new THREE.Path(inner));
  return new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelSize: 0.03,
    bevelThickness: 0.03,
    bevelSegments: 1,
    curveSegments: 72,
  }).translate(0, 0, -depth / 2);
}

/** Melt a group's meshes into one per material, so that fine detail costs little to draw. */
export function bake(group) {
  group.updateMatrixWorld(true);
  const home = group.matrixWorld.clone().invert();
  const byMaterial = new Map();
  group.traverse(node => {
    if (node.isMesh)
      byMaterial.set(node.material, [...(byMaterial.get(node.material) ?? []), node]);
  });
  for (const [material, meshes] of byMaterial) {
    const parts = meshes.map(({ geometry, matrixWorld }) =>
      (geometry.index ? geometry.toNonIndexed() : geometry.clone()).applyMatrix4(
        matrixWorld.clone().premultiply(home)
      )
    );
    const melted = new THREE.BufferGeometry();
    for (const name of ['position', 'normal']) {
      const all = new Float32Array(parts.reduce((n, p) => n + p.attributes[name].array.length, 0));
      let at = 0;
      for (const { attributes } of parts) {
        all.set(attributes[name].array, at);
        at += attributes[name].array.length;
      }
      melted.setAttribute(name, new THREE.BufferAttribute(all, 3));
    }
    for (const mesh of meshes) mesh.removeFromParent();
    add(group, melted, material);
  }
  return group;
}

/** The same scatter on every visit. */
export function seeded(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Value noise for shaders, in three dimensions. */
export const NOISE = `
  float hash(vec3 p) {
    p = fract(p * vec3(0.1031, 0.1030, 0.0973));
    p += dot(p, p.yxz + 33.33);
    return fract((p.x + p.y) * p.z);
  }
  float noise(vec3 p) {
    vec3 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(mix(hash(i), hash(i + vec3(1,0,0)), f.x), mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
      mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x), mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y),
      f.z);
  }
  float fbm(vec3 p) {
    float v = 0.0, a = 0.5;
    for (int i = 0; i < 5; i++) { v += a * noise(p); p = p * 2.03 + 17.1; a *= 0.5; }
    return v;
  }`;
