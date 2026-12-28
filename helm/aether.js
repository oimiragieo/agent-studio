// What is outside the ship: a sky that has a colour for every bearing, a sea of cloud and embers.
import { NOISE, seeded } from './forge.js';
import * as THREE from './vendor/three.js';

/** Glow and depth of the sky ahead of each station, clockwise from the bow. */
export const PALETTE = {
  bridge: { bearing: 0, glow: 0xff8a1f, deep: 0x065a66, spark: 0x25f0dc },
  shield: { bearing: 90, glow: 0xff3a3a, deep: 0x2b0b5c, spark: 0xffb02e },
  memory: { bearing: 180, glow: 0x7a5cff, deep: 0x0b2a7a, spark: 0xff5ad1 },
  armoury: { bearing: 270, glow: 0x3dff9e, deep: 0x05504a, spark: 0xffe45c },
};

export function createAether(scene) {
  const colors = key => Object.values(PALETTE).map(p => new THREE.Color(p[key]));
  const uniforms = {
    time: { value: 0 },
    glow: { value: colors('glow') },
    deep: { value: colors('deep') },
    beat: { value: 0 },
  };
  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(180, 48, 32),
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms,
      vertexShader: `
        varying vec3 ray;
        void main() {
          ray = position;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }`,
      fragmentShader: `
        uniform float time, beat;
        uniform vec3 glow[4], deep[4];
        varying vec3 ray;
        ${NOISE}
        vec3 around(vec3 c[4], vec4 w) { return c[0]*w.x + c[1]*w.y + c[2]*w.z + c[3]*w.w; }
        void main() {
          vec3 d = normalize(ray);
          // How far we look towards each bearing: bow, starboard, stern, port.
          vec4 w = pow(max(vec4(-d.z, d.x, d.z, -d.x), 0.0), vec4(1.6));
          w /= w.x + w.y + w.z + w.w + 1e-4;
          vec3 hot = around(glow, w), cold = around(deep, w);
          float h = d.y;
          vec3 color = mix(cold * 1.35, cold * 0.22, smoothstep(0.0, 0.8, h));

          // A bank of light on the horizon, torn by cloud.
          float cloud = fbm(vec3(d.x * 3.2, h * 7.0, d.z * 3.2) + vec3(time * 0.02, 0.0, time * 0.013));
          float curl = fbm(vec3(d.xz * 5.0, h * 11.0 - time * 0.03) + cloud * 2.2);
          float bank = exp(-abs(h - 0.02) * 8.5);
          color += hot * bank * (0.12 + 2.1 * pow(curl, 2.2));
          color = mix(color, cold * 0.5, smoothstep(0.45, 0.75, cloud) * smoothstep(0.5, 0.05, abs(h)) * 0.7);

          // Curtains of light overhead.
          float fold = fbm(vec3(d.x * 2.4, d.z * 2.4, time * 0.045));
          float curtain = pow(max(0.0, 1.0 - abs(fract(fold * 3.2 + h * 0.5) - 0.5) * 4.6), 2.0);
          curtain *= smoothstep(0.1, 0.35, h) * smoothstep(0.95, 0.45, h);
          color += mix(hot, cold * 2.6, 0.45) * curtain * (0.3 + beat * 0.35);

          // Stars, where there is no cloud.
          vec3 cell = floor(d * 130.0);
          float star = hash(cell);
          vec3 middle = fract(d * 130.0) - 0.5;
          star = step(0.9972, star) * smoothstep(0.42, 0.0, length(middle)) * (0.6 + 0.4 * sin(time * 2.0 + star * 9e3));
          color += star * smoothstep(0.08, 0.5, h) * 1.7;

          // Below us, a sea of cloud with lightning in it.
          if (h < 0.0) {
            vec2 p = d.xz / max(0.06, -h) * 1.1;
            float sea = fbm(vec3(p, time * 0.05));
            float swell = fbm(vec3(p * 2.1 + sea * 2.0, time * 0.08));
            vec3 water = mix(cold * 0.3, hot * 0.95, pow(swell, 3.2) * 2.0);
            float bolt = pow(noise(vec3(p * 0.35, time * 1.7)), 14.0) * step(0.72, noise(vec3(time * 5.0)));
            water += (hot + 0.4) * bolt * 6.0;
            color = mix(color, water, smoothstep(0.0, -0.16, h));
          }
          gl_FragColor = vec4(color, 1.0);
        }`,
    })
  );
  dome.renderOrder = -1;
  dome.frustumCulled = false;
  scene.add(dome);

  // Embers and motes that drift past the glass.
  const count = 900;
  const random = seeded(7);
  const place = new Float32Array(count * 3);
  const seed = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    const a = random() * Math.PI * 2;
    const r = 7 + random() * 42;
    place.set([Math.cos(a) * r, random() * 34, Math.sin(a) * r], i * 3);
    seed[i] = random();
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(place, 3));
  geometry.setAttribute('seed', new THREE.BufferAttribute(seed, 1));
  const motes = new THREE.Points(
    geometry,
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: { time: uniforms.time, glow: uniforms.glow, tall: { value: 1000 } },
      vertexShader: `
        attribute float seed;
        uniform float time, tall;
        uniform vec3 glow[4];
        varying vec3 shine;
        void main() {
          vec3 p = position;
          p.y = mod(p.y + time * (0.35 + seed * 0.9), 34.0) - 13.0;
          p.x += sin(time * 0.4 + seed * 40.0) * 1.3;
          p.z += cos(time * 0.33 + seed * 60.0) * 1.3;
          vec4 seen = modelViewMatrix * vec4(p, 1.0);
          gl_Position = projectionMatrix * seen;
          vec2 d = normalize(position.xz);
          vec4 w = max(vec4(-d.y, d.x, d.y, -d.x), 0.0);
          shine = (glow[0]*w.x + glow[1]*w.y + glow[2]*w.z + glow[3]*w.w) * (0.5 + 0.9 * seed)
            * (0.55 + 0.45 * sin(time * (1.0 + seed * 3.0) + seed * 90.0));
          gl_PointSize = (0.05 + seed * 0.1) * tall / -seen.z;
        }`,
      fragmentShader: `
        varying vec3 shine;
        void main() {
          float d = length(gl_PointCoord - 0.5) * 2.0;
          gl_FragColor = vec4(shine * pow(max(0.0, 1.0 - d), 2.0) * 1.6, 1.0);
        }`,
    })
  );
  motes.frustumCulled = false;
  scene.add(motes);

  return {
    update(clock, tall, beat) {
      uniforms.time.value = clock;
      uniforms.beat.value = beat;
      motes.material.uniforms.tall.value = tall;
    },
  };
}
