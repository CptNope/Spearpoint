// Terrain from a map's data (ADR 0050): heights, water, cliffs and bridges, the queries on them, and the meshes that
// draw them. The game builds one at load (world.js); the map editor keeps one live and edits its arrays in place.
import { THREE, clamp, lerp, smooth, sun } from './engine.js';
import { merge as mergeParts } from './models.js';
import { unpackHeights, unpackBits, packHeights, packBits } from './mapdata.js';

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
  // water: a surface at one level over the marked vertices, shown wherever the ground is below it; cliffs: impassable
  // cells at nav resolution (ridges, rock faces)
  T.level = map.water ? map.water.level : null;
  T.WET = unpackBits(map.water ? map.water.wet : '', N1 * N1);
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
  const wetAt = T.wetAt = (x, z) => {
    if (T.level === null) return false;
    const W = T.WET, fx = clamp((x + HALF) / CELL, 0, SEG), fz = clamp((z + HALF) / CELL, 0, SEG), i = Math.min(fx | 0, SEG - 1), j = Math.min(fz | 0, SEG - 1);
    return !!(W[j * N1 + i] | W[j * N1 + i + 1] | W[(j + 1) * N1 + i] | W[(j + 1) * N1 + i + 1]);
  };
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
  T.terrainBlocked = (x, z) => cliffAt(x, z) || (T.level !== null && wetAt(x, z) && hgt(x, z) < T.level - 0.6 && !onBridge(x, z));   // deep water can't be crossed
  // the surface sight travels over: ground, water, or a bridge deck (fog, ADR 0041/0043)
  T.sightY = (x, z) => { const b = onBridge(x, z); return Math.max(hgt(x, z), T.level !== null && wetAt(x, z) ? T.level : -Infinity, b ? deckY(b, x, z) : -Infinity); };
  T.groundY = (x, z) => {
    if (T.BRIDGES.length) { const b = onBridge(x, z); if (b) return Math.max(deckY(b, x, z), terrainY(x, z)); }   // walk on the deck (ADR 0043)
    return terrainY(x, z);
  };
  // colours follow the ground, not the map: grass to dry by height, sand and gravel by water, rock on cliffs and steep
  // slopes, snow on high peaks, dirt on base pads and points, ore stains
  const cliffNear = (x, z) => { let n = 0; for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) if (cliffAt(x + i * 2, z + j * 2)) n++; return n / 25; };
  T.groundColor = (x, z, h, out) => {
    const n = Math.sin(x * 0.3) * Math.cos(z * 0.27) * 0.5 + Math.sin(x * 0.07 + z * 0.05) * 0.5, W = T.level;
    out.copy(cGrass).lerp(cDry, clamp((h + 5) / 14 + n * 0.22, 0, 1));
    if (h > 7) out.lerp(cHigh, clamp((h - 7) / 7, 0, 1));
    // water: a teal bed, pale gravel in the shallows (shallow enough to see through), sand on the banks
    if (W !== null && h < W + 1.2 && wetAt(x, z)) out.lerp(h < W - 0.6 ? cBed : h < W ? cFord : cSand, h < W - 0.6 ? clamp((W - h) / 2, 0.5, 1) : 0.75);
    const slope = Math.hypot(hgt(x + 2, z) - hgt(x - 2, z), hgt(x, z + 2) - hgt(x, z - 2)) / 4, rock = Math.max(cliffNear(x, z) * 1.4, (slope - 0.55) / 0.6);
    if (rock > 0) out.lerp(cRock, clamp(rock, 0, 0.9));
    if (h > 24) out.lerp(cSnow, clamp((h - 24) / 5, 0, 1));
    for (const f of T.PADS) { const d = Math.hypot(x - f.x, z - f.z), rr = f.r * (f.r > 50 ? 0.5 : 0.6); if (d < rr) out.lerp(cDirt, 0.7 * (1 - d / rr)); }
    for (const o of T.ore) { const d = Math.hypot(x - o.x, z - o.z); if (d < 16) out.lerp(cOre, 0.8 * (1 - d / 16)); }
    const e = Math.max(Math.abs(x), Math.abs(z));
    if (e > EDGE) out.lerp(cHigh, clamp((e - EDGE) / 12, 0, 1));
    return out;
  };
  // the arrays back into the map's packed fields
  T.pack = () => ({ heights: packHeights(G), water: T.level === null ? null : { level: T.level, wet: packBits(T.WET) }, cliff: packBits(T.CLIFF) });
  for (const b of extraBases) levelPad(T, b.x, b.z, 40, BASE_PAD);   // 1v2's extra bases aren't part of a map's own terrain
  return T;
}
const cGrass = new THREE.Color(0x6f8045), cDry = new THREE.Color(0x98914f), cHigh = new THREE.Color(0xbc9c69), cDirt = new THREE.Color(0xa7875a), cOre = new THREE.Color(0x8a6a3a);
const cBed = new THREE.Color(0x2b5a66), cFord = new THREE.Color(0xcbb98a), cSand = new THREE.Color(0xb7a57a), cRock = new THREE.Color(0x7d7468), cSnow = new THREE.Color(0xe9ecef);

/* ---------- meshes ---------- */
// the ground: one vertex per grid point, flat-shaded, coloured by groundColor
export function terrainMesh(T) {
  const geo = new THREE.PlaneGeometry(T.SIZE, T.SIZE, T.SEG, T.SEG); geo.rotateX(-Math.PI / 2);
  geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(geo.attributes.position.count * 3), 3));
  const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 1, metalness: 0 }));
  mesh.receiveShadow = true;
  refreshTerrain(T, mesh);
  return mesh;
}
// redraw the ground's heights and colours (all of it, or the vertices in [i0, i1] × [j0, j1])
const tc = new THREE.Color();
export function refreshTerrain(T, mesh, i0 = 0, j0 = 0, i1 = T.SEG, j1 = T.SEG) {
  const geo = mesh.geometry, tp = geo.attributes.position, col = geo.attributes.color, N1 = T.N1;
  i0 = Math.max(0, i0); j0 = Math.max(0, j0); i1 = Math.min(T.SEG, i1); j1 = Math.min(T.SEG, j1);
  for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
    const k = j * N1 + i, x = tp.getX(k), z = tp.getZ(k), h = T.G[k];
    tp.setY(k, h); T.groundColor(x, z, h, tc); col.setXYZ(k, tc.r, tc.g, tc.b);
  }
  tp.needsUpdate = true; col.needsUpdate = true; geo.computeVertexNormals(); geo.computeBoundingSphere();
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
  const n = T.SEG * 2, n1 = n + 1, st = T.SIZE / n, pos = new Float32Array(n1 * n1 * 3), depth = new Float32Array(n1 * n1), idx = [], L = T.level === null ? 0 : T.level;
  for (let j = 0; j < n1; j++) for (let i = 0; i < n1; i++) {
    const x = i * st - T.HALF, z = j * st - T.HALF, k = j * n1 + i; pos[k * 3] = x; pos[k * 3 + 1] = L; pos[k * 3 + 2] = z;
    depth[k] = T.wetAt(x, z) ? L - T.hgt(x, z) : -1;   // only the water's area: hollows beyond it stay dry
  }
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const a0 = j * n1 + i, a1 = a0 + 1, b0 = a0 + n1, b1 = b0 + 1;
    if (Math.max(depth[a0], depth[a1], depth[b0], depth[b1]) > 0) idx.push(a0, b0, a1, a1, b0, b1);
  }
  const g = water.geometry; g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('depth', new THREE.BufferAttribute(depth, 1)); g.setIndex(idx);
  water.visible = T.level !== null && idx.length > 0;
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
