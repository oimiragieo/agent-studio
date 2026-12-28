// The glass between you and the world: light spills, edges split into colour, corners fall dark.
import * as THREE from './vendor/three.js';

const LEVELS = 5;
const pass = (fragmentShader, uniforms) =>
  new THREE.ShaderMaterial({
    depthTest: false,
    depthWrite: false,
    uniforms,
    vertexShader: 'varying vec2 at; void main() { at = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }', // prettier-ignore
    fragmentShader: `varying vec2 at; ${fragmentShader}`,
  });

export function createLens(renderer) {
  const target = (depthBuffer = false, samples = 0) =>
    new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer, samples });
  const picture = target(true, 4);
  const down = Array.from({ length: LEVELS }, () => target());
  const up = Array.from({ length: LEVELS - 1 }, () => target());

  const shrink = pass(
    `uniform sampler2D from; uniform vec2 texel; uniform float cut;
    vec3 tap(vec2 o) {
      vec3 c = min(texture2D(from, at + o * texel).rgb, vec3(24.0));
      float bright = max(c.r, max(c.g, c.b));
      return c * max(0.0, bright - cut) / max(bright, 1e-4);
    }
    void main() {
      vec3 c = tap(vec2(0.0)) * 4.0;
      c += tap(vec2(-1.0)) + tap(vec2(1.0)) + tap(vec2(-1.0, 1.0)) + tap(vec2(1.0, -1.0));
      gl_FragColor = vec4(c / 8.0, 1.0);
    }`,
    { from: { value: null }, texel: { value: new THREE.Vector2() }, cut: { value: 0 } }
  );
  const spread = pass(
    `uniform sampler2D from, finer; uniform vec2 texel;
    void main() {
      vec3 c = vec3(0.0);
      for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++)
        c += texture2D(from, at + vec2(x, y) * texel).rgb * (x == 0 ? 2.0 : 1.0) * (y == 0 ? 2.0 : 1.0);
      gl_FragColor = vec4(c / 16.0 + texture2D(finer, at).rgb, 1.0);
    }`,
    { from: { value: null }, finer: { value: null }, texel: { value: new THREE.Vector2() } }
  );
  const finish = pass(
    `uniform sampler2D picture, spill; uniform float time, alarm, aspect;
    vec3 film(vec3 x) { return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0); }
    void main() {
      vec2 c = at - 0.5;
      float edge = dot(c, c);
      // An alarm tears the picture sideways.
      float tear = alarm * step(0.86, fract(sin(floor(at.y * 60.0) + floor(time * 24.0)) * 4375.5)) * 0.03;
      vec2 p = at + vec2(tear, 0.0);
      vec2 split = c * edge * (0.010 + alarm * 0.05);
      vec3 color = vec3(texture2D(picture, p + split).r, texture2D(picture, p).g, texture2D(picture, p - split).b);
      color += texture2D(spill, p).rgb * 0.2;
      color = film(color * 1.05);
      color = max(vec3(0.0), mix(vec3(dot(color, vec3(0.3, 0.59, 0.11))), color, 1.2));
      color *= 1.0 - smoothstep(0.1, 0.62, edge) * 0.72;
      color = mix(color, color * vec3(1.35, 0.4, 0.4) + vec3(0.12, 0.0, 0.0), alarm * smoothstep(0.02, 0.4, edge));
      color += (fract(sin(dot(at * 917.0 + time, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) * 0.01;
      gl_FragColor = sRGBTransferOETF(vec4(color, 1.0));
    }`,
    {
      picture: { value: picture.texture },
      spill: { value: up[0].texture },
      time: { value: 0 },
      alarm: { value: 0 },
      aspect: { value: 1 },
    }
  );

  const sheet = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
  sheet.frustumCulled = false;
  const stage = new THREE.Scene().add(sheet);
  const flat = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const draw = (material, to) => {
    sheet.material = material;
    renderer.setRenderTarget(to);
    renderer.render(stage, flat);
  };

  return {
    resize(width, height) {
      picture.setSize(width, height);
      down.forEach((t, i) => t.setSize(Math.max(1, width >> (i + 1)), Math.max(1, height >> (i + 1)))); // prettier-ignore
      up.forEach((t, i) => t.setSize(down[i].width, down[i].height));
    },
    render(scene, camera, time, alarm) {
      renderer.setRenderTarget(picture);
      renderer.render(scene, camera);
      let from = picture;
      down.forEach((to, i) => {
        shrink.uniforms.from.value = from.texture;
        shrink.uniforms.texel.value.set(1 / from.width, 1 / from.height);
        shrink.uniforms.cut.value = i ? 0 : 0.95;
        draw(shrink, to);
        from = to;
      });
      for (let i = LEVELS - 2; i >= 0; i--) {
        spread.uniforms.from.value = from.texture;
        spread.uniforms.finer.value = down[i].texture;
        spread.uniforms.texel.value.set(1 / from.width, 1 / from.height);
        draw(spread, up[i]);
        from = up[i];
      }
      finish.uniforms.time.value = time % 100;
      finish.uniforms.alarm.value = alarm;
      draw(finish, null);
    },
  };
}
