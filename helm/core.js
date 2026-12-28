// The engine room: a plasma heart in brass gimbals, the pods around it and the beams between them.
import { add, bake, brass, copper, hoop, iron, lit, NOISE, patina, rod, scale } from './forge.js';
import * as THREE from './vendor/three.js';

const TAU = Math.PI * 2;

/** What each kind of tool call looks like. Red is kept for trouble. */
export const KINDS = {
  shell: { name: 'Commands', color: '#ff9a14' },
  read: { name: 'Reading', color: '#23e5f5' },
  write: { name: 'Writing files', color: '#ff3fa4' },
  web: { name: 'Web and tools', color: '#4dff91' },
  crew: { name: 'Other agents', color: '#a06bff' },
  other: { name: 'Everything else', color: '#ffe9bd' },
};
export const TROUBLE = '#ff3224';
export function kindOf(tool = '') {
  if (/^(Bash|PowerShell)/.test(tool)) return 'shell';
  if (/^(Read|Grep|Glob|LSP|ToolSearch)$/.test(tool)) return 'read';
  if (/^(Multi|Notebook)?Edit$|^Write$/.test(tool)) return 'write';
  if (/^(Web|mcp__)/.test(tool)) return 'web';
  if (/^(Agent|Task|Workflow|SendMessage)$/.test(tool)) return 'crew';
  return 'other';
}

export function createHeart(parent) {
  const heart = new THREE.Group();
  parent.add(heart);
  const uniforms = {
    time: { value: 0 },
    heat: { value: 0.2 },
    beat: { value: 0 },
    flash: { value: new THREE.Color(0) },
  };
  add(
    heart,
    new THREE.IcosahedronGeometry(2.7, 24),
    new THREE.ShaderMaterial({
      uniforms,
      vertexShader: `
        uniform float time, heat, beat; varying vec3 at, facing, toEye;
        ${NOISE}
        void main() {
          at = position;
          float swell = fbm(position * 0.7 + vec3(0.0, time * 0.35, 0.0)) - 0.45;
          vec3 p = position * (1.0 + swell * (0.16 + heat * 0.22) + beat * 0.09);
          vec4 seen = modelViewMatrix * vec4(p, 1.0);
          facing = normalMatrix * normal;
          toEye = -seen.xyz;
          gl_Position = projectionMatrix * seen;
        }`,
      fragmentShader: `
        uniform float time, heat, beat; uniform vec3 flash; varying vec3 at, facing, toEye;
        ${NOISE}
        void main() {
          vec3 p = at * 0.85;
          float a = fbm(p + time * 0.16);
          float b = fbm(p * 1.8 + a * 3.0 - vec3(0.0, time * 0.42, 0.0));
          float vein = pow(1.0 - abs(b - 0.5) * 2.0, 14.0);
          float rim = pow(1.0 - max(0.0, dot(normalize(facing), normalize(toEye))), 2.2);
          vec3 cold = vec3(0.0, 0.1, 0.16), warm = vec3(1.0, 0.2, 0.01), wild = vec3(0.75, 0.02, 0.34);
          vec3 color = mix(cold, wild, smoothstep(0.4, 0.66, a)) * 0.6;
          color = mix(color, warm * 1.15, smoothstep(0.42, 0.66, b) * (0.55 + heat * 0.35));
          color += vec3(1.0, 0.55, 0.14) * vein * (0.7 + heat * 0.9 + beat * 0.9);
          color += vec3(0.03, 0.8, 0.85) * rim * (0.8 + beat * 0.6);
          color += flash * (0.15 + vein * 0.6 + rim);
          gl_FragColor = vec4(color, 1.0);
        }`,
    })
  );

  // Four gimbals, one inside the other, each on its own axis.
  const gimbal = (r, width, notches, material, glow) => {
    const outer = new THREE.Group();
    const ring = new THREE.Group();
    add(ring, scale(r, width, 0.34, notches), material);
    for (const side of [-1, 1])
      add(ring, hoop(r - 0.16, 0.035), lit(glow, 2.1), [0, 0, side * 0.24]);
    for (const side of [-1, 1]) {
      add(ring, rod(0.24, 0.8, 0.24, 8), iron, [side * (r + 0.2), 0, 0], [0, 0, Math.PI / 2]);
      add(ring, new THREE.SphereGeometry(0.26, 16, 12), copper, [side * (r + 0.62), 0, 0]);
    }
    outer.add(bake(ring));
    outer.ring = ring;
    heart.add(outer);
    return outer;
  };
  const gimbals = [
    gimbal(3.75, 0.5, 60, copper, 0xff3fa4),
    gimbal(4.85, 0.5, 72, brass, 0x23e5f5),
    gimbal(6.05, 0.55, 96, patina, 0xffae1f),
    gimbal(7.4, 0.62, 120, brass, 0x23e5f5),
  ];

  // What holds it up, and the current that feeds it.
  const stand = new THREE.Group();
  const profile = [[2.9, 0], [2.9, 0.5], [2.3, 0.7], [1.5, 1.2], [1.1, 2.1], [1.25, 2.3], [0.8, 2.5], [0.62, 0.9 + 2.4], [0.95, 3.6], [0.3, 3.7]]; // prettier-ignore
  add(stand, new THREE.LatheGeometry(profile.map(p => new THREE.Vector2(...p)), 40), brass, [0, -9, 0]); // prettier-ignore
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU;
    const pipe = new THREE.QuadraticBezierCurve3(
      new THREE.Vector3(Math.cos(a) * 6.5, -9, Math.sin(a) * 6.5),
      new THREE.Vector3(Math.cos(a) * 5.5, -5.6, Math.sin(a) * 5.5),
      new THREE.Vector3(Math.cos(a) * 0.9, -6.4, Math.sin(a) * 0.9)
    );
    add(stand, new THREE.TubeGeometry(pipe, 24, 0.17, 8), i % 2 ? copper : patina);
  }
  parent.add(bake(stand));
  const current = add(
    parent,
    new THREE.CylinderGeometry(0.34, 0.34, 3.2, 20, 1, true),
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      uniforms,
      vertexShader: 'varying vec2 at; void main() { at = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', // prettier-ignore
      fragmentShader: `
        varying vec2 at; uniform float time, heat;
        ${NOISE}
        void main() {
          float n = noise(vec3(at.x * 9.0, at.y * 5.0 - time * 5.0, time));
          gl_FragColor = vec4(mix(vec3(0.1, 0.9, 0.85), vec3(1.0, 0.5, 0.1), n) * pow(n, 2.0) * (2.0 + heat * 4.0), 1.0);
        }`,
    }),
    [0, -3.9, 0]
  );

  return {
    current,
    uniforms,
    flash: (hex, power = 1) => uniforms.flash.value.set(hex).multiplyScalar(power),
    update(dt, clock, beat, heat, still) {
      uniforms.time.value = still ? 3 : clock;
      uniforms.beat.value = beat;
      uniforms.heat.value += (heat - uniforms.heat.value) * Math.min(1, dt * 1.5);
      uniforms.flash.value.multiplyScalar(Math.exp(-dt * 4));
      const t = still ? 0.6 : clock;
      const pace = 1 + uniforms.heat.value * 1.4;
      gimbals.forEach((g, i) => {
        const way = i % 2 ? -1 : 1;
        g.rotation.set(0.9 + way * t * (0.21 - i * 0.03), i * 0.7 + way * t * 0.13, 0);
        // Turned a little each frame, so that a change of pace does not make it jump.
        g.ring.rotation.z += still ? 0 : way * dt * (0.34 - i * 0.05) * pace;
      });
    },
  };
}

const bodies = new Map();
/** A pod faces +x. The glass is the colour of its session. */
export function pod(color) {
  if (!bodies.has(color)) {
    const body = new THREE.Group();
    const turn = [0, 0, -Math.PI / 2];
    const hull = [[0, -1.3], [0.22, -1.25], [0.34, -1], [0.3, -0.72], [0.52, -0.5], [0.6, 0], [0.5, 0.42], [0.56, 0.46], [0.56, 0.62], [0.42, 0.66]]; // prettier-ignore
    add(body, new THREE.LatheGeometry(hull.map(p => new THREE.Vector2(...p)), 24), brass, [0, 0, 0], turn); // prettier-ignore
    add(body, new THREE.SphereGeometry(0.42, 20, 14), lit(color, 1.6), [0.72, 0, 0]);
    for (const x of [-0.36, 0.1]) add(body, hoop(0.6, 0.05, TAU, 32), copper, [x, 0, 0], [0, Math.PI / 2, 0]); // prettier-ignore
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2 + Math.PI / 4;
      add(body, new THREE.BoxGeometry(0.62, 0.5, 0.05), copper, [-0.95, Math.sin(a) * 0.45, Math.cos(a) * 0.45], [-a + Math.PI / 2, 0, 0]); // prettier-ignore
    }
    for (const side of [-1, 1]) {
      add(body, rod(0.05, 0.8, 0.05, 8), iron, [0, side * 0.85, 0]);
      add(body, hoop(0.34, 0.07, TAU, 28), brass, [0, side * 1.35, 0], [Math.PI / 2, 0, 0]);
      add(body, rod(0.27, 0.05, 0.27, 24), lit(color, 1.1), [0, side * 1.35, 0]);
    }
    bodies.set(color, bake(body));
  }
  return bodies.get(color).clone();
}

/** Streams of light. Each bends from one place to another and lasts as long as its call. */
export function createBeams(parent, count) {
  const steps = 48;
  const strip = new THREE.PlaneGeometry(1, 2, steps, 1).translate(0.5, 0, 0);
  const time = { value: 0 };
  const pool = Array.from({ length: count }, () => {
    const material = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      uniforms: {
        time,
        a: { value: new THREE.Vector3() },
        b: { value: new THREE.Vector3() },
        c: { value: new THREE.Vector3() },
        tint: { value: new THREE.Color() },
        head: { value: 0 },
        life: { value: 0 },
        seed: { value: Math.random() * 50 },
      },
      vertexShader: `
        uniform vec3 a, b, c; uniform float time, seed; varying vec2 at;
        vec3 bend(float t) {
          vec3 p = mix(mix(a, b, t), mix(b, c, t), t);
          float loose = sin(t * 3.14159) * 0.22;
          return p + loose * vec3(sin(t * 19.0 + time * 9.0 + seed), cos(t * 23.0 - time * 8.0 + seed), sin(t * 17.0 + time * 7.0));
        }
        void main() {
          at = position.xy;
          vec4 here = modelViewMatrix * vec4(bend(at.x), 1.0);
          vec4 next = modelViewMatrix * vec4(bend(at.x + 0.02), 1.0);
          vec2 along = normalize(next.xy - here.xy + 1e-5);
          here.xy += vec2(-along.y, along.x) * at.y * 0.42;
          gl_Position = projectionMatrix * here;
        }`,
      fragmentShader: `
        uniform vec3 tint; uniform float time, head, life, seed; varying vec2 at;
        ${NOISE}
        void main() {
          float d = abs(at.y);
          float pulse = noise(vec3(at.x * 13.0 - time * 7.0, seed, time));
          float glow = pow(1.0 - d, 3.0) * (0.35 + pulse) + smoothstep(0.14, 0.0, d) * (0.8 + pulse * 1.6);
          glow *= step(at.x, head) * (1.0 + 3.0 * smoothstep(0.06, 0.0, head - at.x) * step(head, 0.99));
          gl_FragColor = vec4((tint * 1.25 + 0.03) * glow * life, 1.0);
        }`,
    });
    const mesh = new THREE.Mesh(strip, material);
    mesh.frustumCulled = false;
    mesh.visible = false;
    parent.add(mesh);
    return mesh;
  });
  return {
    /** @returns a beam to move with `aim` and end with `stop`, or undefined when all are busy */
    start(color, { reach = 1, grown = false } = {}) {
      const mesh = pool.find(m => !m.visible);
      if (!mesh) return;
      const u = mesh.material.uniforms;
      mesh.visible = true;
      u.tint.value.set(color);
      u.head.value = grown ? reach : 0;
      u.life.value = 1;
      const beam = {
        reach,
        ending: false,
        aim(from, to, lift = 2.5) {
          u.a.value.copy(from);
          u.c.value.copy(to);
          u.b.value.addVectors(from, to).multiplyScalar(0.5);
          u.b.value.y += lift;
        },
        /** Where the beam is, `t` of the way along. */
        point(t) {
          const [a, b, c] = [u.a.value, u.b.value, u.c.value];
          return a.clone().lerp(b, t).lerp(b.clone().lerp(c, t), t);
        },
        stop(tint) {
          if (tint) u.tint.value.set(tint);
          beam.ending = true;
        },
      };
      mesh.beam = beam;
      return beam;
    },
    update(dt, clock) {
      time.value = clock;
      for (const mesh of pool) {
        if (!mesh.visible) continue;
        const u = mesh.material.uniforms;
        u.head.value = Math.min(mesh.beam.reach, u.head.value + dt * 3.2);
        if (mesh.beam.ending && u.head.value >= mesh.beam.reach) u.life.value -= dt * 2.6;
        if (u.life.value <= 0) mesh.visible = false;
      }
    },
  };
}
