// Terrain from a map's data (ADR 0050): heights, water, cliffs and bridges, the queries on them, and the meshes that
// draw them. The game builds one at load (world.js); the map editor keeps one live and edits its arrays in place.
import { THREE, clamp, lerp, smooth, sun } from './engine.js';
import { groundMaterial } from './ground.js';
import { merge as mergeParts } from './models.js';
import { unpackHeights, unpackBits, packHeights, packBits, b64enc, b64dec } from './mapdata.js';

export const BASE_PAD = 72, POINT_PAD = 24;   // the level ground around bases and capture points

// level the ground around (x, z): flat within r0, blending back to the terrain by r1
export function levelPad(T, x, z, r0, r1, h0 = T.hgt(x, z)) {
  const { G, N1, CELL, HALF } = T;
  for (let j = 0; j < N1; j++) for (let i = 0; i < N1; i++) {
    const d = Math.hypot(i * CELL - HALF - x, j * CELL - HALF - z);
    if (d < r1) G[j * N1 + i] = lerp(h0, G[j * N1 + i], smooth(clamp((d - r0) / (r1 - r0), 0, 1)));
  }
}

export function makeTerrain(map, { extraBases = [] } = {}) {
  const SIZE = map.size, HALF = SIZE / 2, SEG = map.seg, CELL = SIZE / SEG, N1 = SEG + 1, EDGE = HALF - 24, CNN = Math.round(SIZE / 2);
  const T = { SIZE, HALF, SEG, CELL, N1, EDGE, CNN };
  // the terrain grid's vertex heights, exactly as drawn
  const G = T.G = unpackHeights(map.heights, N1 * N1);
  // water: each vertex is dry (0) or belongs to one of up to eight water levels (1..8, into T.levels); the surface shows
  // wherever the ground is below its level. A map with one level keeps the older form, { level, wet }. Cliffs: impassable
  // cells at nav resolution (ridges, rock faces). Paint: what each vertex looks like (roads, sand, rock, meadow), for looks
  const W = map.water;
  T.levels = W ? (Array.isArray(W.levels) ? W.levels.slice() : [W.level]) : [];
  T.WET = W && W.at !== undefined ? Uint8Array.from(b64dec(W.at).subarray(0, N1 * N1)) : unpackBits(W ? W.wet : '', N1 * N1);
  if (T.WET.length < N1 * N1) { const w = new Uint8Array(N1 * N1); w.set(T.WET); T.WET = w; }
  T.PAINT = new Uint8Array(N1 * N1); if (map.paint) T.PAINT.set(b64dec(map.paint).subarray(0, N1 * N1));
  Object.defineProperty(T, 'level', { get: () => T.levels.length && T.WET.some(v => v) ? T.levels[0] : null });   // "is there water at all" (and the first level)
  T.CLIFF = unpackBits(map.cliff, CNN * CNN);
  T.BRIDGES = [];
  T.PADS = [];
  T.ore = [];
  // bridges, pads and ore stains can change in the editor
  T.setBridges = list => { T.BRIDGES.length = 0; for (const b of list) { const dx = b.x1 - b.x0, dz = b.z1 - b.z0, L = Math.hypot(dx, dz) || 1; T.BRIDGES.push({ ...b, L, ux: dx / L, uz: dz / L }); } };
  T.setPads = (bases, points) => { T.PADS = bases.map(b => ({ x: b.x, z: b.z, r: BASE_PAD })).concat(points.map(p => ({ x: p.x, z: p.z, r: POINT_PAD }))); };
  T.setOre = ore => { T.ore = ore; };
  T.setBridges(map.bridges || []); T.setPads([...map.bases, ...extraBases], map.points); T.setOre(map.ore);

  const terrainY = T.terrainY = (x, z) => {
    const fx = clamp((x + HALF) / CELL, 0, SEG - 1e-4), fz = clamp((z + HALF) / CELL, 0, SEG - 1e-4), ix = fx | 0, iz = fz | 0, u = fx - ix, v = fz - iz;
    const ha = G[iz * N1 + ix], hb = G[(iz + 1) * N1 + ix], hd = G[iz * N1 + ix + 1], hc = G[(iz + 1) * N1 + ix + 1];
    return u + v <= 1 ? ha + (hd - ha) * u + (hb - ha) * v : hc + (hb - hc) * (1 - u) + (hd - hc) * (1 - v);
  };
  const hgt = T.hgt = terrainY;
  // the water level at a spot (from the corners of its grid cell: the highest of any that are wet), or null
  const levelAt = T.levelAt = (x, z) => {
    if (!T.levels.length) return null;
    const W = T.WET, fx = clamp((x + HALF) / CELL, 0, SEG), fz = clamp((z + HALF) / CELL, 0, SEG), i = Math.min(fx | 0, SEG - 1), j = Math.min(fz | 0, SEG - 1);
    const a = W[j * N1 + i], b = W[j * N1 + i + 1], c = W[(j + 1) * N1 + i], d = W[(j + 1) * N1 + i + 1];
    if (!(a | b | c | d)) return null;
    let L = -Infinity; for (const k of [a, b, c, d]) if (k && T.levels[k - 1] > L) L = T.levels[k - 1];
    return L;
  };
  const wetAt = T.wetAt = (x, z) => levelAt(x, z) !== null;
  const cliffAt = T.cliffAt = (x, z) => { const i = Math.floor((x + HALF) / 2), j = Math.floor((z + HALF) / 2); return i >= 0 && j >= 0 && i < CNN && j < CNN && T.CLIFF[j * CNN + i] === 1; };
  // on a bridge deck? (with a little margin past the rails, so nobody steps off the side into the river)
  const onBridge = T.onBridge = (x, z, m = 0) => {
    for (const b of T.BRIDGES) { const px = x - b.x0, pz = z - b.z0, t = px * b.ux + pz * b.uz, d = Math.abs(px * b.uz - pz * b.ux); if (d < b.w + m && t > -m && t < b.L + m) return b; }
    return null;
  };
  // the deck's height: a gentle arch from bank to bank, between the ground heights at its two ends
  const deckY = T.deckY = (b, x, z) => {
    if (b.y0 === undefined) { b.y0 = hgt(b.x0, b.z0); b.y1 = hgt(b.x1, b.z1); }
    const t = clamp(((x - b.x0) * b.ux + (z - b.z0) * b.uz) / b.L, 0, 1);
    return lerp(b.y0, b.y1, t) + Math.sin(t * Math.PI) * 1.4;
  };
  T.resetDecks = () => { for (const b of T.BRIDGES) b.y0 = b.y1 = undefined; };
  T.terrainBlocked = (x, z) => { if (cliffAt(x, z)) return true; const L = levelAt(x, z); return L !== null && hgt(x, z) < L - 0.6 && !onBridge(x, z); };   // deep water can't be crossed
  // the surface sight travels over: ground, water, or a bridge deck (fog, ADR 0041/0043)
  T.sightY = (x, z) => { const b = onBridge(x, z), L = levelAt(x, z); return Math.max(hgt(x, z), L !== null ? L : -Infinity, b ? deckY(b, x, z) : -Infinity); };
  T.groundY = (x, z) => {
    if (T.BRIDGES.length) { const b = onBridge(x, z); if (b) return Math.max(deckY(b, x, z), terrainY(x, z)); }   // walk on the deck (ADR 0043)
    return terrainY(x, z);
  };
  // colours follow the ground, not the map: grass to dry by height, sand and gravel by water, rock on cliffs and steep
  // slopes, snow on high peaks, dirt on base pads and points, ore stains. Given mix, it also fills in what each spot is made
  // of, as shares of grass, dirt, rock and sand, for the ground's textures (ground.js, ADR 0061)
  const cliffNear = (x, z) => { let n = 0; for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) if (cliffAt(x + i * 2, z + j * 2)) n++; return n / 25; };
  T.groundColor = (x, z, h, out, mix = null) => {
    const add = (k, a) => { if (!mix) return; a = clamp(a, 0, 1); for (let i = 0; i < 4; i++) mix[i] *= 1 - a; mix[k] += a; };
    if (mix) { mix[0] = 1; mix[1] = mix[2] = mix[3] = 0; }
    const n = Math.sin(x * 0.3) * Math.cos(z * 0.27) * 0.5 + Math.sin(x * 0.07 + z * 0.05) * 0.5, W = levelAt(x, z);
    out.copy(cGrass).lerp(cDry, clamp((h + 5) / 14 + n * 0.22, 0, 1));
    if (h > 7) { out.lerp(cHigh, clamp((h - 7) / 7, 0, 1)); add(DIRT, (h - 7) / 10 + n * 0.25); }
    // water: a teal bed, pale gravel in the shallows (shallow enough to see through), sand on the banks
    if (W !== null && h < W + 1.2) out.lerp(h < W - 0.6 ? cBed : h < W ? cFord : cSand, h < W - 0.6 ? clamp((W - h) / 2, 0.5, 1) : 0.75), add(SAND, 0.95);
    const slope = Math.hypot(hgt(x + 2, z) - hgt(x - 2, z), hgt(x, z + 2) - hgt(x, z - 2)) / 4, rock = Math.max(cliffNear(x, z) * 1.4, (slope - 0.55) / 0.6);
    if (rock > 0) { out.lerp(cRock, clamp(rock, 0, 0.9)); add(ROCK, rock * 1.3); }
    if (h > 24) { out.lerp(cSnow, clamp((h - 24) / 5, 0, 1)); add(SAND, (h - 24) / 5); }
    // paint, from the nearest vertex: roads are a worn track, the rest take over the ground's colour
    const p = T.PAINT[clamp(Math.round((z + HALF) / CELL), 0, SEG) * N1 + clamp(Math.round((x + HALF) / CELL), 0, SEG)];
    if (p) { out.lerp(PAINTS[p].col, PAINTS[p].k + n * 0.06); add(PAINTS[p].of, 0.95); }
    for (const f of T.PADS) { const d = Math.hypot(x - f.x, z - f.z), rr = f.r * (f.r > 50 ? 0.5 : 0.6); if (d < rr) { out.lerp(cDirt, 0.7 * (1 - d / rr)); add(DIRT, 2.4 * (1 - d / rr)); } }
    for (const o of T.ore) { const d = Math.hypot(x - o.x, z - o.z); if (d < 16) { out.lerp(cOre, 0.8 * (1 - d / 16)); add(DIRT, 1.8 * (1 - d / 16)); } }
    const e = Math.max(Math.abs(x), Math.abs(z));
    if (e > EDGE) { out.lerp(cHigh, clamp((e - EDGE) / 12, 0, 1)); add(DIRT, (e - EDGE) / 18); }
    return out;
  };
  // the arrays back into the map's packed fields
  // (levels nothing uses are dropped; one level keeps the older { level, wet } form; no paint, no paint field)
  T.compactLevels = () => {
    // levels at the same height are one level
    const used = [...new Set(T.WET)].filter(Boolean).sort((a, b) => a - b), map = new Uint8Array(256), out = [];
    for (const k of used) { const v = T.levels[k - 1], at = out.findIndex(l => Math.abs(l - v) < 0.01); if (at >= 0) map[k] = at + 1; else { out.push(v); map[k] = out.length; } }
    T.levels = out; for (let k = 0; k < T.WET.length; k++) T.WET[k] = map[T.WET[k]];
  };
  T.pack = () => {
    T.compactLevels();
    const water = !T.levels.length ? null : T.levels.length === 1 ? { level: T.levels[0], wet: packBits(T.WET) } : { levels: T.levels.slice(), at: b64enc(T.WET) };
    const out = { heights: packHeights(G), water, cliff: packBits(T.CLIFF) };
    if (T.PAINT.some(v => v)) out.paint = b64enc(T.PAINT);
    return out;
  };
  for (const b of extraBases) levelPad(T, b.x, b.z, 40, BASE_PAD);   // 1v2's extra bases aren't part of a map's own terrain
  return T;
}
const cGrass = new THREE.Color(0x6f8045), cDry = new THREE.Color(0x98914f), cHigh = new THREE.Color(0xbc9c69), cDirt = new THREE.Color(0xa7875a), cOre = new THREE.Color(0x8a6a3a);
const DIRT = 1, ROCK = 2, SAND = 3;   // grass is 0
// ground paint (ADR 0055): looks only. k is how much the paint takes over the ground's own colour, of: what it's made of
export const PAINTS = [null,
  { name: 'Road', col: new THREE.Color(0x8d7656), k: 0.82, of: DIRT }, { name: 'Sand', col: new THREE.Color(0xcdb888), k: 0.78, of: SAND },
  { name: 'Rock', col: new THREE.Color(0x7a746c), k: 0.85, of: ROCK }, { name: 'Meadow', col: new THREE.Color(0x56772f), k: 0.7, of: 0 }];
const cBed = new THREE.Color(0x2b5a66), cFord = new THREE.Color(0xcbb98a), cSand = new THREE.Color(0xb7a57a), cRock = new THREE.Color(0x7d7468), cSnow = new THREE.Color(0xe9ecef);

/* ---------- meshes ---------- */
// the ground: one vertex per grid point, coloured by groundColor and textured by what it's made of (ground.js)
export function terrainMesh(T) {
  const geo = new THREE.PlaneGeometry(T.SIZE, T.SIZE, T.SEG, T.SEG); geo.rotateX(-Math.PI / 2);
  geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(geo.attributes.position.count * 3), 3));
  geo.setAttribute('mix4', new THREE.BufferAttribute(new Uint8Array(geo.attributes.position.count * 4), 4, true));
  const mesh = new THREE.Mesh(geo, groundMaterial());
  mesh.receiveShadow = true;
  refreshTerrain(T, mesh);
  return mesh;
}
// redraw the ground's heights and colours (all of it, or the vertices in [i0, i1] × [j0, j1])
const tc = new THREE.Color(), tm = [1, 0, 0, 0];
export function refreshTerrain(T, mesh, i0 = 0, j0 = 0, i1 = T.SEG, j1 = T.SEG) {
  const geo = mesh.geometry, tp = geo.attributes.position, col = geo.attributes.color, mx = geo.attributes.mix4, N1 = T.N1;
  i0 = Math.max(0, i0); j0 = Math.max(0, j0); i1 = Math.min(T.SEG, i1); j1 = Math.min(T.SEG, j1);
  for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
    const k = j * N1 + i, x = tp.getX(k), z = tp.getZ(k), h = T.G[k];
    tp.setY(k, h); T.groundColor(x, z, h, tc, tm); col.setXYZ(k, tc.r, tc.g, tc.b); mx.setXYZW(k, tm[0], tm[1], tm[2], tm[3]);
  }
  tp.needsUpdate = col.needsUpdate = mx.needsUpdate = true; geo.computeVertexNormals(); geo.computeBoundingSphere();
}

// the land beyond the map: rings of ground that start on the map's own edge, vertex for vertex, and settle into low
// hills towards the horizon, so there's no seam where the two meet. Units never go there
const OUT = [0, 10, 24, 44, 72, 110, 170, 280, 480, 1100];
export function outerMesh(T) {
  const n = T.SEG * 4, geo = new THREE.BufferGeometry(), count = n * OUT.length, idx = [];
  for (const [name, a] of [['position', new THREE.BufferAttribute(new Float32Array(count * 3), 3)], ['color', new THREE.BufferAttribute(new Float32Array(count * 3), 3)], ['mix4', new THREE.BufferAttribute(new Uint8Array(count * 4), 4, true)]]) geo.setAttribute(name, a);
  for (let r = 0; r + 1 < OUT.length; r++) for (let i = 0; i < n; i++) { const a = r * n + i, b = r * n + (i + 1) % n; idx.push(a, b, a + n, b, b + n, a + n); }
  geo.setIndex(idx);
  const mesh = new THREE.Mesh(geo, groundMaterial()); mesh.receiveShadow = true; refreshOuter(T, mesh); return mesh;
}
export function refreshOuter(T, mesh) {
  const { SEG, N1, CELL, HALF, G } = T, n = SEG * 4, g = mesh.geometry, p = g.attributes.position, c = g.attributes.color, m = g.attributes.mix4;
  for (let i = 0; i < n; i++) {
    const s = (i / SEG) | 0, t = i % SEG, [gi, gj] = s === 0 ? [t, 0] : s === 1 ? [SEG, t] : s === 2 ? [SEG - t, SEG] : [0, SEG - t], x0 = gi * CELL - HALF, z0 = gj * CELL - HALF, h0 = G[gj * N1 + gi];
    T.groundColor(x0, z0, h0, tc, tm);
    for (let r = 0; r < OUT.length; r++) {
      const k = r * n + i, d = 1 + OUT[r] / HALF, x = x0 * d, z = z0 * d, far = smooth(clamp(OUT[r] / 110, 0, 1));
      const hills = 9 + (Math.sin(x * 0.021 + 1.3) * Math.cos(z * 0.017) + Math.sin(x * 0.009 - z * 0.013)) * 4 * clamp(OUT[r] / 60, 0, 1);
      p.setXYZ(k, x, lerp(h0, hills, far), z);
      c.setXYZ(k, lerp(tc.r, cHigh.r, far), lerp(tc.g, cHigh.g, far), lerp(tc.b, cHigh.b, far));
      m.setXYZW(k, tm[0], tm[1], tm[2], tm[3]);
    }
  }
  p.needsUpdate = c.needsUpdate = m.needsUpdate = true; g.computeVertexNormals(); g.computeBoundingSphere();
}

// the water's surface (ADR 0043, 0050): a grid 2 m apart over the wet area, each vertex knowing the water's depth there
// (only quads with water in them are drawn). The shader colours by depth (pale and clear in the shallows, deep teal in
// the channel), rims every shore with foam, drifts small ripples across it, mirrors more sky at grazing angles, catches
// the sun, and can be darkened by the fog of war like the ground (fog.js hands it the fog texture)
export function waterMesh(T) {
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, fog: true,
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { time: { value: 0 }, sunDir: { value: sun.position.clone().normalize() }, fogTex: { value: null }, fogAmt: { value: 0 }, fogHalf: { value: T.HALF }, fogSize: { value: T.SIZE } }]),
    vertexShader: `attribute float depth; varying float vDepth; varying vec3 vWorld; varying vec2 vFogUV; uniform float fogHalf, fogSize;
      #include <fog_pars_vertex>
      void main() { vDepth = depth; vec4 wp = modelMatrix * vec4(position, 1.0); vWorld = wp.xyz; vFogUV = (wp.xz + fogHalf) / fogSize;
        vec4 mvPosition = viewMatrix * wp; gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: `uniform float time, fogAmt; uniform vec3 sunDir; uniform sampler2D fogTex; varying float vDepth; varying vec3 vWorld; varying vec2 vFogUV;
      #include <fog_pars_fragment>
      float wave(vec2 p) { return sin(p.x * 0.9 + time * 1.3) * 0.5 + sin(p.y * 1.3 - time * 0.9 + p.x * 0.4) * 0.35 + sin((p.x + p.y) * 2.1 + time * 2.2) * 0.15; }
      void main() {
        if (vDepth < 0.0) discard;
        vec2 p = vWorld.xz; float e = 0.4, h0 = wave(p), hx = wave(p + vec2(e, 0.0)), hz = wave(p + vec2(0.0, e));
        vec3 n = normalize(vec3(-(hx - h0) / e * 0.14, 1.0, -(hz - h0) / e * 0.14)), V = normalize(cameraPosition - vWorld);
        float fres = pow(1.0 - max(dot(n, V), 0.0), 3.0), d = clamp(vDepth / 4.0, 0.0, 1.0);
        vec3 col = mix(vec3(0.45, 0.64, 0.58), vec3(0.06, 0.22, 0.29), d);
        col = mix(col, vec3(0.72, 0.82, 0.88), fres * 0.6);
        col += vec3(1.0, 0.95, 0.8) * pow(max(dot(reflect(-sunDir, n), V), 0.0), 160.0) * 0.45;
        float foam = smoothstep(0.4, 0.0, vDepth) * (0.65 + 0.35 * sin(time * 2.0 + p.x * 0.7 + p.y * 0.5));
        col = mix(col, vec3(0.94, 0.96, 0.93), foam * 0.75);
        float a = clamp(mix(0.3, 0.9, d) + foam * 0.35 + fres * 0.2, 0.0, 0.95);
        if (fogAmt > 0.0) col *= mix(1.0, mix(0.22, 1.0, texture2D(fogTex, vFogUV).r), fogAmt);
        gl_FragColor = vec4(col, a);
        #include <fog_fragment>
      }`,
  });
  const water = new THREE.Mesh(new THREE.BufferGeometry(), mat); water.renderOrder = 1; water.frustumCulled = false;
  water.onBeforeRender = () => { mat.uniforms.time.value = performance.now() / 1000; };
  refreshWater(T, water);
  return water;
}
export function refreshWater(T, water) {
  const n = T.SEG * 2, n1 = n + 1, st = T.SIZE / n, pos = new Float32Array(n1 * n1 * 3), depth = new Float32Array(n1 * n1), idx = [];
  for (let j = 0; j < n1; j++) for (let i = 0; i < n1; i++) {
    // each vertex at its own water's level (pools at different heights); dry ones only mark the edge
    const x = i * st - T.HALF, z = j * st - T.HALF, k = j * n1 + i, L = T.levelAt(x, z); pos[k * 3] = x; pos[k * 3 + 1] = L === null ? T.hgt(x, z) : L; pos[k * 3 + 2] = z;
    depth[k] = L === null ? -1 : L - T.hgt(x, z);   // only the water's area: hollows beyond it stay dry
  }
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const a0 = j * n1 + i, a1 = a0 + 1, b0 = a0 + n1, b1 = b0 + 1;
    if (Math.max(depth[a0], depth[a1], depth[b0], depth[b1]) > 0) idx.push(a0, b0, a1, a1, b0, b1);
  }
  const g = water.geometry; g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('depth', new THREE.BufferAttribute(depth, 1)); g.setIndex(idx);
  water.visible = idx.length > 0;
}

// bridges (ADR 0043): plank decks with kerbs, rails and posts, on stone piers; one merged mesh for them all
export function bridgesMesh(T) {
  if (!T.BRIDGES.length) return null;
  const parts = [];
  for (const b of T.BRIDGES) {
    // build along the bridge's own axis (local x across, local z along), then turn it onto its heading
    const n = Math.max(4, Math.round(b.L / 2.4)), seg = b.L / n, head = Math.atan2(b.ux, b.uz);
    const at = (lx, lz) => [b.x0 + lx * b.uz + lz * b.ux, b.z0 - lx * b.ux + lz * b.uz];
    const piece = (w, h, d, col, lx, y, lz, rx = 0) => { const [x, z] = at(lx, lz); parts.push({ geo: new THREE.BoxGeometry(w, h, d), col, m: new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, head, 0, 'YXZ')), new THREE.Vector3(1, 1, 1)) }); };
    const dy = lz => { const [x, z] = at(0, lz); return T.deckY(b, x, z); };
    for (let i = 0; i < n; i++) {
      const za = i * seg, zb = za + seg, ya = dy(za), yb = dy(zb), zm = (za + zb) / 2, ym = (ya + yb) / 2, tilt = -Math.atan2(yb - ya, seg), len = Math.hypot(seg, yb - ya) + 0.05;
      piece(b.w * 2, 0.35, len, 0x7a5c3e, 0, ym - 0.18, zm, tilt);                                   // planks
      for (const sx of [-1, 1]) {
        piece(0.35, 0.3, len, 0x8f8a80, sx * (b.w - 0.1), ym + 0.1, zm, tilt);                       // stone kerb
        piece(0.12, 0.12, len, 0x5b4632, sx * (b.w - 0.1), ym + 1.0, zm, tilt);                      // hand rail
        piece(0.16, 0.9, 0.16, 0x5b4632, sx * (b.w - 0.1), ym + 0.55, za + 0.1);                     // post
      }
    }
    for (const t of b.L > 20 ? [0.3, 0.62] : [0.5]) {                                                // piers down to the bed
      const lz = t * b.L, top = dy(lz) - 0.35, [x1, z1] = at(-2.5, lz), [x2, z2] = at(2.5, lz), bed = Math.min(T.terrainY(x1, z1), T.terrainY(x2, z2)) - 0.5;
      piece(b.w * 2 + 0.8, 0.5, 1.6, 0x8f8a80, 0, top - 0.25, lz);
      for (const sx of [-1, 1]) piece(1.3, Math.max(0.2, top - bed), 1.3, 0x7e796f, sx * (b.w - 1), (top + bed) / 2, lz);
    }
  }
  const mesh = new THREE.Mesh(mergeParts(parts), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, flatShading: true }));
  mesh.castShadow = true; mesh.receiveShadow = true;
  return mesh;
}
