// The ground's textures (ADR 0061): grass, dirt, rock and sand, painted by tools/ground/ground.py. The terrain still
// decides the colour of every spot (terrain.js groundColor); a texture only makes it lighter, darker, warmer or cooler.
// Until the picture has loaded, or if it can't be, the ground is drawn in its plain colours.
import { THREE, renderer } from './engine.js';

const N = 512, LAYERS = 4, MEAN = 0.22;   // MEAN: the average of every channel, in linear light (ground.py)
const uniforms = { groundTex: { value: null }, groundOn: { value: 0 } };
export const groundReady = new URLSearchParams(location.search).get('art') === '0' || !renderer.capabilities.isWebGL2 ? Promise.resolve(false) : load();

async function load() {
  const res = await fetch(new URL('../assets/ground.webp', import.meta.url)); if (!res.ok) throw new Error(`ground.webp: ${res.status}`);
  const img = await createImageBitmap(await res.blob()), c = document.createElement('canvas'); c.width = N; c.height = N * LAYERS;
  const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(img, 0, 0);
  const t = new THREE.DataArrayTexture(new Uint8Array(g.getImageData(0, 0, N, N * LAYERS).data.buffer), N, N, LAYERS);
  t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true; t.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy()); t.needsUpdate = true;
  uniforms.groundTex.value = t; uniforms.groundOn.value = 1; return true;
}

let shared = null;
export function groundMaterial() {
  if (shared) return shared;
  const m = shared = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0 });
  if (!renderer.capabilities.isWebGL2) return m;
  // an empty texture of the right kind, so the shader has something to hold until the picture arrives
  const blank = new THREE.DataArrayTexture(new Uint8Array(4 * LAYERS).fill(128), 1, 1, LAYERS); blank.needsUpdate = true; uniforms.groundTex.value ||= blank;
  m.userData.shader = m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, uniforms);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 mix4;\nvarying vec4 vMix;\nvarying vec3 vAt, vUp;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvMix = mix4; vAt = position; vUp = normal;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
      precision highp sampler2DArray;
      uniform sampler2DArray groundTex; uniform float groundOn; varying vec4 vMix; varying vec3 vAt, vUp;
      // derivatives are taken once, outside any branch, so every layer picks the right mipmap at the edge of a patch
      vec3 layer(vec2 p, vec2 dx, vec2 dy, float k) { return textureGrad(groundTex, vec3(p, k), dx, dy).rgb; }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
      if (groundOn > 0.5) {
        vec2 p = vAt.xz / 6.0, dx = dFdx(p), dy = dFdy(p), ys = vec2(vAt.y / 6.0, 0.0), dyx = dFdx(ys), dyy = dFdy(ys);
        vec3 up = normalize(vUp); float steep = smoothstep(0.78, 0.55, up.y); vec4 w = mix(vMix, vec4(0.0, 0.0, 1.0, 0.0), steep); vec3 g = vec3(0.0), d = g, r = g, s = g;
        // a steep face is always rock, whatever its colour: the others are only painted from above, and would smear down it.
        // Then the same picture again, larger and turned, breaks up the repeats
        mat2 turn = mat2(0.13, 0.09, -0.09, 0.13);
        float broad = dot(layer(turn * p, turn * dx, turn * dy, 1.0) + layer(turn * p.yx * 0.31 + 0.4, turn * dx.yx * 0.31, turn * dy.yx * 0.31, 3.0), vec3(0.1667)) / ${MEAN};
        if (w.x > 0.01) g = layer(p, dx, dy, 0.0);
        if (w.y > 0.01) d = layer(p, dx, dy, 1.0);
        if (w.w > 0.01) s = layer(p, dx, dy, 3.0);
        if (w.z > 0.01) {   // rock wraps around slopes: seen from above on the flat, from the side on a cliff
          vec3 a = pow(abs(up), vec3(4.0)); a /= a.x + a.y + a.z;
          r = layer(p * 0.8, dx * 0.8, dy * 0.8, 2.0) * a.y;
          if (a.x > 0.02) r += layer(vec2(p.y, ys.x) * 0.8, vec2(dx.y, dyx.x) * 0.8, vec2(dy.y, dyy.x) * 0.8, 2.0) * a.x;
          if (a.z > 0.02) r += layer(vec2(p.x, ys.x) * 0.8, vec2(dx.x, dyx.x) * 0.8, vec2(dy.x, dyy.x) * 0.8, 2.0) * a.z;
        }
        // where two meet, whichever stands taller there (its lighter spots) shows through: pebbles poke out of the grass
        vec4 h = w * (0.4 + vec4(g.g, d.g, r.g, s.g) * 2.0); float top = max(max(h.x, h.y), max(h.z, h.w)) * 0.72;
        h = max(h - top, 0.0); h /= h.x + h.y + h.z + h.w;
        vec3 detail = (g * h.x + d * h.y + r * h.z + s * h.w) / ${MEAN};
        // from high up the detail settles down, so units stand out against it
        float calm = smoothstep(25.0, 110.0, distance(cameraPosition, vAt));
        diffuseColor.rgb *= mix(vec3(1.0), detail, mix(0.8, 0.5, calm)) * mix(1.0, broad, mix(0.6, 0.45, calm));
      }`);
  };
  m.customProgramCacheKey = () => 'ground';
  return m;
}
