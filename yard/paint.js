// Shared materials and the few shapes everything on the board is built from.
import * as THREE from './vendor/three.js';

const tins = new Map();
/** One material per colour and finish, however many things are painted with it. */
export function paint(color, finish = {}) {
  const key = color + JSON.stringify(finish);
  if (!tins.has(key))
    tins.set(
      key,
      new THREE.MeshStandardMaterial({ color, roughness: 0.45, metalness: 0.05, ...finish })
    );
  return tins.get(key);
}

/** Glass that lights up in the evening. The world turns `glow` up and down. */
export const windows = new THREE.MeshStandardMaterial({
  color: 0x2b3a44,
  emissive: 0xffb45c,
  emissiveIntensity: 0,
  roughness: 0.2,
});

export function add(parent, geometry, material, [x, y, z] = [0, 0, 0], [rx, ry, rz] = [0, 0, 0]) {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(x, y, z);
  mesh.rotation.set(rx, ry, rz);
  mesh.castShadow = mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}
/**
 * Melt a group's meshes into one per material. A wagon is some thirty little shapes, and drawing
 * each of them, twice over for its shadow, is what makes a full board slow.
 */
export function bake(group, skip = []) {
  group.updateMatrixWorld(true);
  const home = group.matrixWorld.clone().invert();
  const byMaterial = new Map();
  const visit = node => {
    if (skip.includes(node)) return;
    if (node.isMesh && !node.isInstancedMesh && node.castShadow)
      byMaterial.set(node.material, [...(byMaterial.get(node.material) ?? []), node]);
    node.children.forEach(visit);
  };
  visit(group);
  for (const [material, meshes] of byMaterial) {
    const parts = meshes.map(mesh => {
      const flat = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry.clone();
      return flat.applyMatrix4(mesh.matrixWorld.clone().premultiply(home));
    });
    const geometry = new THREE.BufferGeometry();
    for (const name of ['position', 'normal', ...(material.vertexColors ? ['color'] : [])]) {
      const arrays = parts.map(p => p.attributes[name].array);
      const all = new Float32Array(arrays.reduce((n, part) => n + part.length, 0));
      let at = 0;
      for (const part of arrays) {
        all.set(part, at);
        at += part.length;
      }
      geometry.setAttribute(name, new THREE.BufferAttribute(all, 3));
    }
    for (const mesh of meshes) mesh.removeFromParent();
    add(group, geometry, material);
  }
  return group;
}

export const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
export const tube = (r, length, r2 = r, sides = 20) =>
  new THREE.CylinderGeometry(r2, r, length, sides);

/** A pitched roof: a triangle of the given span, drawn out along x. */
export function pitched(length, height, span) {
  const shape = new THREE.Shape([
    new THREE.Vector2(-span / 2, 0),
    new THREE.Vector2(span / 2, 0),
    new THREE.Vector2(0, height),
  ]);
  const roof = new THREE.ExtrudeGeometry(shape, { depth: length, bevelEnabled: false });
  return roof.translate(0, 0, -length / 2).rotateY(Math.PI / 2);
}

/** The same scatter on every visit, so the board is a place and not a pattern. */
export function seeded(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
