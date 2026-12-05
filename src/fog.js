// Grid fog of war (ADR 0032). Each side has a 4 m grid: `vis` (seen right now) and `explored` (ever seen).
// Spotting stamps every unit's and structure's sight radius into its side's grid every 0.3 s; everything that asks
// "can this side see that spot?" is then one array lookup. Your side's grid also darkens the ground and the minimap.
import { THREE, scene } from './engine.js';
import { G } from './state.js';
import { SIZE, HALF, terrain } from './world.js';
import { VISION } from './config.js';

export const FC = 4, NF = Math.round(SIZE / FC);   // 110 × 110 cells
const vis = [new Uint8Array(NF * NF), new Uint8Array(NF * NF)], explored = [new Uint8Array(NF * NF), new Uint8Array(NF * NF)];
const fIdx = (x, z) => { const i = Math.floor((x + HALF) / FC), j = Math.floor((z + HALF) / FC); return i < 0 || j < 0 || i >= NF || j >= NF ? -1 : j * NF + i; };

// can `team` see the point (x, z) right now? r: also true if anywhere within r of it is visible (a structure's footprint)
export function visibleTo(team, x, z, r = 0) {
  const V = vis[team], k = fIdx(x, z); if (k >= 0 && V[k]) return true;
  if (r > 0) for (const [dx, dz] of [[r, 0], [-r, 0], [0, r], [0, -r]]) { const q = fIdx(x + dx * 0.8, z + dz * 0.8); if (q >= 0 && V[q]) return true; }
  return false;
}
export const exploredBy = (team, x, z) => { const k = fIdx(x, z); return k >= 0 && explored[team][k] > 0; };

// how far a unit or structure sees
export function sightOf(e) {
  if (e.isBuilding) return e.B.weapon ? VISION.tower : VISION.building;
  if (e.kind === 'veh') return VISION[e.type] || VISION.vehicle;
  return VISION.infantry;
}
const DISCS = new Map();
function disc(r) {   // cell offsets inside a circle of radius r metres
  const c = Math.ceil(r / FC); if (DISCS.has(c)) return DISCS.get(c);
  const out = []; for (let j = -c; j <= c; j++) for (let i = -c; i <= c; i++) if ((i * i + j * j) * FC * FC <= r * r) out.push(j * NF + i, i, j);
  DISCS.set(c, out); return out;
}
export function stamp(team) {
  const V = vis[team], E = explored[team]; V.fill(0);
  const eye = (x, z, r) => {
    const ci = Math.floor((x + HALF) / FC), cj = Math.floor((z + HALF) / FC), d = disc(r);
    for (let n = 0; n < d.length; n += 3) { const i = ci + d[n + 1], j = cj + d[n + 2]; if (i >= 0 && j >= 0 && i < NF && j < NF) { const k = j * NF + i; V[k] = 1; E[k] = 1; } }
  };
  for (const u of G.units) if (u.alive && u.team === team) eye(u.p.x, u.p.z, sightOf(u));
  for (const b of G.buildings) if (b.alive && b.team === team && b.built >= 1) eye(b.x, b.z, sightOf(b) + b.r);
}

/* ---------- drawing your side's fog: the ground and the minimap ---------- */
const data = new Uint8Array(NF * NF * 4);
export const fogTex = new THREE.DataTexture(data, NF, NF, THREE.RGBAFormat);
fogTex.magFilter = THREE.LinearFilter; fogTex.minFilter = THREE.LinearFilter; fogTex.needsUpdate = true;
const U = { fogTex: { value: fogTex }, fogAmt: { value: 1 }, fogHalf: { value: HALF }, fogSize: { value: SIZE } };
const raw = new Float32Array(NF * NF);
export function refreshFogTexture() {
  const V = vis[0], E = explored[0], off = G.auto;   // watching AI vs AI: no fog
  for (let k = 0; k < NF * NF; k++) raw[k] = off || V[k] ? 255 : E[k] ? 115 : 0;
  // a 3 × 3 blur softens the 4 m cell edges into a smooth boundary
  for (let j = 0; j < NF; j++) for (let i = 0; i < NF; i++) {
    let sum = 0, n = 0;
    for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { const x = i + a, y = j + b; if (x >= 0 && y >= 0 && x < NF && y < NF) { sum += raw[y * NF + x]; n++; } }
    data[(j * NF + i) * 4] = sum / n;
  }
  fogTex.needsUpdate = true;
}
// darken the terrain where you can't see: unexplored ground almost black, explored-but-not-visible dimmed
function fogMaterial(m) {
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vFogUV;\nuniform float fogHalf, fogSize;')
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvec4 fogWP = vec4(transformed, 1.0);\n#ifdef USE_INSTANCING\nfogWP = instanceMatrix * fogWP;\n#endif\nvFogUV = ((modelMatrix * fogWP).xz + fogHalf) / fogSize;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vFogUV;\nuniform sampler2D fogTex;\nuniform float fogAmt;')
      .replace('#include <dithering_fragment>', 'float fogV = texture2D(fogTex, vFogUV).r;\ngl_FragColor.rgb *= mix(1.0, mix(0.22, 1.0, fogV), fogAmt);\n#include <dithering_fragment>');
  };
  m.needsUpdate = true;
}
// the scenery that exists before any unit or structure: terrain, trees, rocks, ore
export function initFog() {
  const mats = new Set();
  scene.traverse(o => { if (o.isMesh && o.material && (o.material.isMeshStandardMaterial || o.material.isMeshLambertMaterial)) mats.add(o.material); });
  mats.add(terrain.material);
  for (const m of mats) fogMaterial(m);
  refreshFogTexture();
}
// full strength in the command view; light in first and third person, where the soldier's eyes matter more
export function setFogStrength(a) { U.fogAmt.value = a; }

// minimap shroud: a 110 × 110 canvas, black over unexplored cells and grey over explored ones out of sight
const mcv = document.createElement('canvas'); mcv.width = mcv.height = NF;
const mctx = mcv.getContext('2d'), mimg = mctx.createImageData(NF, NF);
export function fogMinimap() {
  if (G.auto) return null;
  const V = vis[0], E = explored[0], d = mimg.data;
  for (let j = 0; j < NF; j++) for (let i = 0; i < NF; i++) {
    const k = j * NF + i, o = ((NF - 1 - j) * NF + i) * 4;   // minimap rows run north to south
    d[o] = 8; d[o + 1] = 11; d[o + 2] = 16; d[o + 3] = V[k] ? 0 : E[k] ? 115 : 205;
  }
  mctx.putImageData(mimg, 0, 0); return mcv;
}
