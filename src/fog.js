// Grid fog of war (ADR 0032). Each side has a 4 m grid: `vis` (seen right now) and `explored` (ever seen).
// Spotting stamps every unit's and structure's sight radius into its side's grid every 0.3 s; everything that asks
// "can this side see that spot?" is then one array lookup. Your side's grid also darkens the ground and the minimap.
import { THREE, scene } from './engine.js';
import { G } from './state.js';
import { SIZE, HALF, terrain, sightY, trees } from './world.js';
import { VISION, side } from './config.js';

export const FC = 4, NF = Math.round(SIZE / FC);   // 110 × 110 cells
const vis = [new Uint8Array(NF * NF), new Uint8Array(NF * NF)], explored = [new Uint8Array(NF * NF), new Uint8Array(NF * NF)];
const fIdx = (x, z) => { const i = Math.floor((x + HALF) / FC), j = Math.floor((z + HALF) / FC); return i < 0 || j < 0 || i >= NF || j >= NF ? -1 : j * NF + i; };

// can `team` see the point (x, z) right now? r: also true if anywhere within r of it is visible (a structure's footprint)
export function visibleTo(team, x, z, r = 0) {
  const V = vis[side(team)], k = fIdx(x, z); if (k >= 0 && V[k]) return true;
  if (r > 0) for (const [dx, dz] of [[r, 0], [-r, 0], [0, r], [0, -r]]) { const q = fIdx(x + dx * 0.8, z + dz * 0.8); if (q >= 0 && V[q]) return true; }
  return false;
}
export const fogArrays = () => ({ vis, explored });   // for save and load (ADR 0044)
export const exploredBy = (team, x, z) => { const k = fIdx(x, z); return k >= 0 && explored[side(team)][k] > 0; };

// how far a unit or structure sees
export function sightOf(e) {
  if (e.isBuilding) return e.B.weapon ? VISION.tower : VISION.building;
  if (e.kind === 'veh') return VISION[e.type] || VISION.vehicle;
  return VISION.infantry;
}
// how high each kind of eye sits above the ground: soldiers see from head height, structures from their roof (ADR 0041)
export function eyeOf(e) {
  if (e.isBuilding) return Math.max(3, e.B.h * 0.9) + (e.B.weapon ? 2 : 0);
  return e.kind === 'veh' ? 2.6 : 1.7;
}
/* ---------- sight over terrain (ADR 0041) ----------
   Each eye casts rays outward over the grid, keeping the steepest angle to the ground seen so far along each ray. A cell
   is seen if something standing in it (TARGET metres tall: a soldier's head and shoulders) rises above that angle; ground behind a crest is hidden.
   Woods thin sight out (#59): each cell holds how much of it the tree crowns cover, and a ray loses that much of its
   reach crossing it, so you see a lone tree's far side, and a few metres into a wood but not through it, nor anyone
   standing deep inside. An eye well above the canopy (on a hill or a tall structure) looks over it. Structures don't block
   sight. Ground heights and trees are fixed, so both are sampled once. */
const FH = new Float32Array(NF * NF);
// over the river, sight skims the water, not the riverbed
for (let j = 0; j < NF; j++) for (let i = 0; i < NF; i++) FH[j * NF + i] = sightY(-HALF + (i + 0.5) * FC, -HALF + (j + 0.5) * FC);   // and over bridge decks (ADR 0043)
const TARGET = 1.5, STEP = FC * 0.7, RAYS = new Map();
// foliage: the share of each cell under tree crowns (a crown is about 1.6 m × the tree's scale across its middle), filled
// the first time sight is stamped, after the world has placed its trees
const LEAF = new Float32Array(NF * NF), THIN = 0.55, SEEN = 0.3, CANOPY = 9;
let leafy = false;
function growLeaves() {
  leafy = true;
  for (const t of trees) { const i = Math.floor((t.x + HALF) / FC), j = Math.floor((t.z + HALF) / FC); if (i >= 0 && j >= 0 && i < NF && j < NF) LEAF[j * NF + i] += Math.PI * (1.6 * t.s) ** 2 / (FC * FC); }
  for (let k = 0; k < LEAF.length; k++) LEAF[k] = Math.min(1, LEAF[k]);
}
export const leafAt = (x, z) => { if (!leafy) growLeaves(); const k = fIdx(x, z); return k < 0 ? 0 : LEAF[k]; };
function rays(r) {   // unit directions, spaced so neighbouring rays are under a cell apart at the edge of sight
  const n = Math.max(24, Math.ceil(2 * Math.PI * r / (FC * 0.8))); if (RAYS.has(n)) return RAYS.get(n);
  const out = new Float32Array(n * 2); for (let a = 0; a < n; a++) { out[a * 2] = Math.cos(a / n * 2 * Math.PI); out[a * 2 + 1] = Math.sin(a / n * 2 * Math.PI); }
  RAYS.set(n, out); return out;
}
export const stats = { rays: 0, samples: 0, ms: 0 };
// stamp(sd): everything on side sd (allies share sight, ADR 0042)
export function stamp(sd) {
  if (!leafy) growLeaves();
  const t0 = performance.now(), V = vis[sd], E = explored[sd]; V.fill(0);
  const mark = (i, j) => { if (i >= 0 && j >= 0 && i < NF && j < NF) { const k = j * NF + i; V[k] = 1; E[k] = 1; } };
  const eye = (x, z, r, h) => {
    const gi = Math.floor((x + HALF) / FC), gj = Math.floor((z + HALF) / FC);
    const k0 = gi >= 0 && gj >= 0 && gi < NF && gj < NF ? gj * NF + gi : -1, ey = (k0 >= 0 ? FH[k0] : 0) + h;
    for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) mark(gi + a, gj + b);   // always: the ground at your feet
    const R = rays(r);
    for (let n = 0; n < R.length; n += 2) {
      const dx = R[n], dz = R[n + 1]; let best = -Infinity, clear = 1, last = k0;
      for (let d = STEP; d <= r; d += STEP) {
        const i = Math.floor((x + dx * d + HALF) / FC), j = Math.floor((z + dz * d + HALF) / FC);
        if (i < 0 || j < 0 || i >= NF || j >= NF) break;
        const k = j * NF + i, g = FH[k];
        if ((g + TARGET - ey) / d >= best && clear >= SEEN) { V[k] = 1; E[k] = 1; }
        const s = (g - ey) / d; if (s > best) best = s;
        // leaving a wooded cell at eye level thins what's beyond it (once per cell, however many steps fall in it)
        if (k !== last) { last = k; if (LEAF[k] && ey - g < CANOPY) { clear *= 1 - THIN * LEAF[k]; if (clear < SEEN) break; } }   // nothing further along is visible through the wood
        stats.samples++;
      }
      stats.rays++;
    }
  };
  for (const u of G.units) if (u.alive && side(u.team) === sd) eye(u.p.x, u.p.z, sightOf(u), eyeOf(u));
  for (const b of G.buildings) if (b.alive && side(b.team) === sd && b.built >= 1) eye(b.x, b.z, sightOf(b) + b.r, eyeOf(b));
  stats.ms += performance.now() - t0;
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
// (a material with a shader change of its own keeps it in userData.shader, so the two can live together)
export function fogMaterial(m) {
  const own = m.userData.shader;
  m.onBeforeCompile = sh => {
    if (own) own(sh);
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
  // custom shaders that darken themselves (the river, ADR 0043) get the same fog texture and strength
  scene.traverse(o => { if (o.isMesh && o.material && o.material.userData.fogOfWar) Object.assign(o.material.uniforms, { fogTex: U.fogTex, fogAmt: U.fogAmt }); });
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
