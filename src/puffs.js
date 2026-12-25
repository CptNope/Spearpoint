// Smoke, fire, dust and flashes (ADR 0059): soft sprites that always face the camera, sorted back to front and drawn in
// one draw call. The sheet (assets/fx/puffs.webp, made by tools/fx/puffs.py) stores which way each billow's surface
// faces, so the sun lights smoke from the right side wherever the camera is. How a puff moves is decided here; what an
// explosion is made of is in fx.js. Only for show: nothing here touches the simulation or its random numbers.
import { THREE, scene, camera, SUN } from './engine.js';
import { groundY } from './world.js';

export const PMAX = 640;   // at the limit, the puff nearest its end makes room
const FLASH = 12, GLOW = 13, SPRAY = 14, FLAME = 15;
const pick = (a, n) => a + Math.floor(Math.random() * n), r1 = () => Math.random() * 2 - 1;

// until the sheet has loaded (or if it can't): plain soft balls, shaded the same way
function plainSheet() {
  const S = 32, W = S * 4, d = new Uint8Array(W * W * 4);
  for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) {
    const u = ((x % S) + 0.5) / S * 2 - 1, v = 1 - ((y % S) + 0.5) / S * 2, r = Math.hypot(u, v), a = Math.max(0, 1 - r);
    d.set([128 + u * 110, 128 + v * 110, 220, 255 * Math.min(1, a * 1.6)], (y * W + x) * 4);
  }
  const t = new THREE.DataTexture(d, W, W); t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true; return t;
}
const U = { sheet: { value: plainSheet() }, sunView: { value: new THREE.Vector3() }, upView: { value: new THREE.Vector3() }, haze: { value: scene.fog.color }, hazeAt: { value: new THREE.Vector2(scene.fog.near, scene.fog.far) } };
export const sheetReady = (async () => {
  const res = await fetch(new URL('../assets/fx/puffs.webp', import.meta.url)); if (!res.ok) throw new Error(`puffs.webp: ${res.status}`);
  const t = new THREE.Texture(await createImageBitmap(await res.blob(), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }));
  t.flipY = false; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.needsUpdate = true; U.sheet.value = t; return true;
})().catch(e => { console.warn('Smoke sheet not loaded, using plain puffs:', e.message); return false; });

const geo = new THREE.InstancedBufferGeometry(), quad = new THREE.PlaneGeometry(2, 2); geo.index = quad.index; geo.setAttribute('position', quad.attributes.position);
const [A, B, C] = ['aAt', 'aLook', 'aTint'].map(n => { const a = new THREE.InstancedBufferAttribute(new Float32Array(PMAX * 4), 4); a.setUsage(THREE.DynamicDrawUsage); geo.setAttribute(n, a); return a; });
geo.instanceCount = 0;
const mat = new THREE.ShaderMaterial({
  uniforms: U, transparent: true, depthWrite: false, premultipliedAlpha: true,
  blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,   // light and smoke in one draw: flashes add colour and cover nothing
  vertexShader: `
    attribute vec4 aAt, aLook, aTint;   // where and how big; turn, tile, heat, strength; colour and ground height
    uniform vec3 upView; varying vec2 vUv; varying vec2 vTurn; varying vec4 vTint; varying vec3 vLook; varying float vUp, vFar, vTile;
    void main() {
      vec4 mv = viewMatrix * vec4(aAt.xyz, 1.0); vec2 p = position.xy; float s = sin(aLook.x), c = cos(aLook.x);
      vTile = aLook.y; vTurn = vec2(c, s); vLook = vec3(aLook.zw, aAt.w); vTint = aTint;
      vec3 off = vec3(c * p.x - s * p.y, s * p.x + c * p.y, 0.0);
      if (vTile > 13.5) { vec3 side = normalize(cross(upView, normalize(-mv.xyz) + vec3(0.0, 0.0001, 0.0))); off = side * p.x + upView * (p.y + 0.92); vTurn = vec2(1.0, 0.0); }   // dirt and flames stand up from their foot
      vUp = (vec4(off, 0.0) * viewMatrix).y * aAt.w + aAt.y - aTint.w;
      mv.xyz += off * aAt.w; vFar = -mv.z;
      vUv = (vec2(mod(vTile, 4.0), floor(vTile / 4.0)) + vec2(p.x, -p.y) * 0.496 + 0.5) / 4.0;
      gl_Position = projectionMatrix * mv;
      vec4 nearer = projectionMatrix * vec4(mv.xyz + normalize(-mv.xyz) * min(aAt.w * 0.6, vFar * 0.5), 1.0);   // tested a little closer than it is, so walls and hulls don't slice it
      gl_Position.z = nearer.z / nearer.w * gl_Position.w;
    }`,
  fragmentShader: `
    uniform sampler2D sheet; uniform vec3 sunView, upView, haze; uniform vec2 hazeAt;
    varying vec2 vUv; varying vec2 vTurn; varying vec4 vTint; varying vec3 vLook; varying float vUp, vFar, vTile;
    vec3 glow(float t) { return mix(vec3(1.0, 0.09, 0.008), vec3(1.0, 0.48, 0.10), smoothstep(0.2, 0.95, t)) * t * t * 4.2; }
    void main() {
      vec4 t = texture2D(sheet, vUv); float heat = vLook.x, near = smoothstep(0.25, 1.6 + vLook.z * 0.5, vFar), a, cover = 1.0; vec3 col;
      if (vTile > 11.5 && vTile < 13.5 || vTile > 14.5) { a = t.a * vLook.y; col = vTint.rgb * (0.25 + 1.6 * t.b * t.b) * heat; cover = vTile > 14.5 ? 0.75 : 0.0; }
      else {
        a = 1.0 - pow(1.0 - min(t.a, 0.995), 1.0 + vLook.y * 0.6); a *= vLook.y;
        vec2 q = t.rg * 2.0 - 1.0; q = vec2(vTurn.x * q.x - vTurn.y * q.y, vTurn.y * q.x + vTurn.x * q.y);
        vec3 n = normalize(vec3(q, sqrt(max(0.04, 1.0 - dot(q, q))))); float open = t.b;
        float lit = clamp(dot(n, sunView) * 0.62 + 0.38, 0.0, 1.0) * (0.35 + 0.65 * open) + pow(max(0.0, -sunView.z), 3.0) * (1.0 - t.a) * 0.8;   // light wraps round, and thin edges glow against the sun
        vec3 sky = mix(vec3(0.147, 0.09, 0.037), vec3(0.62, 0.745, 1.0), dot(n, upView) * 0.5 + 0.5) * 0.6 * (0.45 + 0.55 * open);
        col = vTint.rgb * (vec3(1.0, 0.716, 0.434) * 0.92 * lit + sky);
        float ember = clamp(heat * 1.55 - (1.0 - t.a) * 0.5 - open * (1.25 - heat) * 0.85 - (dot(n, upView) * 0.5 + 0.5) * (1.0 - heat) * 0.5, 0.0, 1.0); col = mix(col, vec3(0.0), min(1.0, ember * 1.5)) + glow(ember);   // the folds stay hot longest
      }
      if (vTile < 11.5 || vTile > 13.5) a *= near; a *= smoothstep(-0.05, 0.12 + vLook.z * 0.35, vUp + (vTile > 13.5 ? 1.0 : 0.0));   // sinks softly into the ground
      if (a < 0.004) discard;
      float fog = smoothstep(hazeAt.x, hazeAt.y, vFar);
      gl_FragColor = vec4(col * (1.0 - fog) + haze * fog * cover, 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      gl_FragColor = vec4(gl_FragColor.rgb * a, a * cover);
    }`,
});
const mesh = new THREE.Mesh(geo, mat); mesh.frustumCulled = false; mesh.renderOrder = 3; scene.add(mesh);

/* ---------- the puffs themselves ---------- */
const on = [], spare = [];
// o: from, to (radius), life, v (velocity), drag (how fast it stops), rise (m/s it settles into), alpha, fadeIn (part of its life), heat, cool (part of its life the heat lasts), tint, wind
export function puff(tile, pos, o) {
  if (on.length >= PMAX) { let k = 0; for (let i = 1; i < on.length; i++) if (on[i].life - on[i].t < on[k].life - on[k].t) k = i; spare.push(on[k]); on[k] = on[on.length - 1]; on.pop(); }
  const p = spare.pop() || { p: new THREE.Vector3(), v: new THREE.Vector3(), d: 0 };
  p.p.copy(pos); if (o.v) p.v.copy(o.v); else p.v.set(0, 0, 0);
  p.t = -(o.wait || 0); p.life = o.life; p.from = o.from; p.to = o.to; p.drag = o.drag ?? 1.5; p.rise = o.rise || 0; p.alpha = o.alpha ?? 0.8; p.fadeIn = o.fadeIn ?? 0.06;
  p.heat = o.heat || 0; p.cool = o.cool || 1; p.tint = o.tint; p.wind = o.wind ?? 0.6; p.tile = tile; p.lit = tile < 12 || tile === SPRAY;
  p.rot = o.rot ?? Math.random() * 6.283; p.spin = p.lit ? r1() * (o.spin ?? 0.35) : 0; p.ground = groundY(pos.x, pos.z);
  on.push(p); return p;
}
export const puffsOn = () => on.length;
const _f = new THREE.Vector3();
export function updatePuffs(dt) {
  for (let i = on.length - 1; i >= 0; i--) {
    const p = on[i]; p.t += dt; if (p.t < 0) continue;
    if (p.t >= p.life) { spare.push(p); on[i] = on[on.length - 1]; on.pop(); continue; }
    const k = Math.exp(-p.drag * dt); p.v.x *= k; p.v.z *= k; p.v.y = p.rise + (p.v.y - p.rise) * k;
    const w = p.wind * Math.min(1, p.t); p.p.x += (p.v.x + w) * dt; p.p.y += p.v.y * dt; p.p.z += (p.v.z + w * 0.45) * dt; p.rot += p.spin * dt;
  }
  if (!on.length) { geo.instanceCount = 0; mesh.visible = false; return; }
  camera.updateMatrixWorld(); camera.getWorldDirection(_f); const eye = camera.position;
  for (const p of on) p.d = (p.p.x - eye.x) * _f.x + (p.p.y - eye.y) * _f.y + (p.p.z - eye.z) * _f.z - (p.lit ? 0 : p.to * 0.5);
  on.sort((a, b) => b.d - a.d);
  let n = 0;
  for (const p of on) {
    if (p.t < 0 || p.d < -p.to) continue;   // not started, or behind the camera
    const q = p.t / p.life, grow = 1 - (1 - q) ** 3, size = p.from + (p.to - p.from) * grow;
    const fade = p.lit ? Math.min(1, q / p.fadeIn) * Math.min(1, (1 - q) / 0.65) : 1 - q;
    A.setXYZW(n, p.p.x, p.p.y, p.p.z, size); B.setXYZW(n, p.rot, p.tile, p.lit ? p.heat * Math.max(0, 1 - q / p.cool) : p.heat, p.alpha * fade);
    C.setXYZW(n, p.tint[0], p.tint[1], p.tint[2], p.ground); n++;
  }
  for (const a of [A, B, C]) { a.clearUpdateRanges(); a.addUpdateRange(0, n * 4); a.needsUpdate = true; }
  geo.instanceCount = n; mesh.visible = n > 0;
  U.sunView.value.copy(SUN).transformDirection(camera.matrixWorldInverse); U.upView.value.set(0, 1, 0).transformDirection(camera.matrixWorldInverse);
}

/* ---------- what they're used for ---------- */
const SOOT = [0.05, 0.045, 0.042], DARK = [0.13, 0.12, 0.115], GREY = [0.42, 0.41, 0.4], PALE = [0.72, 0.71, 0.69], EARTH = [0.46, 0.34, 0.21], DIRT = [0.2, 0.145, 0.09], CEMENT = [0.55, 0.51, 0.45];
export const TINTS = { SOOT, DARK, GREY, PALE, EARTH, DIRT, CEMENT };
const _p = new THREE.Vector3(), _v = new THREE.Vector3();
const near = (p, r, h = 1) => _p.set(p.x + r1() * r, p.y + r1() * r * h, p.z + r1() * r);
export const thick = () => pick(0, 6), thin = () => pick(6, 2), boil = () => pick(8, 4);
export const flash = (pos, size, life = 0.07, heat = 5) => { puff(FLASH, pos, { from: size * 0.7, to: size, life, heat, alpha: 1, tint: [1, 0.72, 0.36], wind: 0 }); puff(GLOW, pos, { from: size * 1.6, to: size * 2.2, life: life * 1.8, heat: heat * 0.05, alpha: 0.8, tint: [1, 0.4, 0.12], wind: 0 }); };
export const glow = (pos, size, life, heat = 0.5) => puff(GLOW, pos, { from: size, to: size * 0.8, life, heat, alpha: 1, tint: [1, 0.34, 0.08], wind: 0 });
export const fireball = (pos, size, n) => { for (let i = 0; i < n; i++) puff(boil(), near(pos, size * 0.42), { from: size * 0.35, to: size * (0.75 + Math.random() * 0.4), life: 0.9 + Math.random() * 0.5 + size * 0.12, v: _v.set(r1() * size * 2.6, (0.4 + Math.random()) * size * 2.2, r1() * size * 2.6), drag: 4, rise: 1.4, alpha: 0.95, fadeIn: 0.02, heat: 1, cool: 0.3 + Math.random() * 0.3, tint: DARK, spin: 0.9 }); };
export const column = (pos, size, n, tint, life) => { for (let i = 0; i < n; i++) puff(thick(), near(pos, size * 0.4, 0.6), { from: size * 0.4, to: size * (1 + Math.random() * 0.7), life: life * (0.7 + Math.random() * 0.6), v: _v.set(r1() * size, (0.1 + 2.4 * i / n) * size, r1() * size), drag: 1.6, rise: 0.05 + (i + Math.random()) / n * 1.5, alpha: 0.8, fadeIn: 0.12, tint }); };   // the last ones climb, the first stay low: a stem and a head
// dust pushed out along the ground, all the way round
export const ring = (pos, size, n, tint) => { const a0 = Math.random() * 6.283; for (let i = 0; i < n; i++) { const a = a0 + (i + Math.random() * 0.6) / n * 6.283, x = Math.sin(a), z = Math.cos(a); puff(i % 3 ? thin() : thick(), _p.set(pos.x + x * size * 0.4, groundY(pos.x + x * size * 0.4, pos.z + z * size * 0.4) + size * 0.16, pos.z + z * size * 0.4), { from: size * 0.3, to: size * (0.75 + Math.random() * 0.4), life: 1.1 + Math.random() * 0.9, v: _v.set(x * size * 4.5, 0.3, z * size * 4.5), drag: 3.4, rise: 0.25, alpha: 0.5, tint }); } };
export const spray = (pos, size, tint = DIRT, life = 0.7) => puff(SPRAY, pos, { from: size * 0.4, to: size, life, v: _v.set(0, size * 0.6, 0), drag: 2.2, rise: -size * 2.2, alpha: 0.95, fadeIn: 0.02, tint, wind: 0, spin: 0 });
export const flame = (pos, size) => puff(Math.random() < 0.55 ? boil() : FLAME, near(pos, size * 0.45, 0.2), Math.random() < 0.5 ? { from: size * 0.6, to: size * 0.35, life: 0.45 + Math.random() * 0.3, rise: 2.4, drag: 3, heat: 1, cool: 1.3, alpha: 0.85, tint: DARK, wind: 0.8 } : { from: size * 0.45, to: size * 0.9, life: 0.35 + Math.random() * 0.3, rise: 1.6, drag: 3, heat: 1.3, alpha: 0.9, tint: [1, 0.3, 0.05], wind: 0.8 });
