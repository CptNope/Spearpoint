// Visual and audio effects: tracers, projectiles, explosions, smoke, order pings, synthesised sound.
import { THREE, scene, camera, lerp } from './engine.js';
import { G } from './state.js';
import { groundY } from './world.js';

/* ---------- tracers ---------- */
const TMAX = 400, tpos = new Float32Array(TMAX * 6), tcol = new Float32Array(TMAX * 6), tgeo = new THREE.BufferGeometry();
tgeo.setAttribute('position', new THREE.BufferAttribute(tpos, 3));
tgeo.setAttribute('color', new THREE.BufferAttribute(tcol, 3));
const tline = new THREE.LineSegments(tgeo, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
tline.frustumCulled = false; scene.add(tline);
const tracers = [], TC = [[1, 0.95, 0.65], [1, 0.55, 0.3]];
export function tracer(a, b, team) { tracers.push({ a, b, life: 0.09, team }); if (tracers.length > TMAX) tracers.shift(); }

/* ---------- pooled sprites-as-meshes for explosions and smoke ---------- */
const SPH = new THREE.SphereGeometry(1, 10, 8);
const pool = [];
function puff(kind, pos, size, life, vel) {
  let p = pool.find(q => !q.on && q.kind === kind);
  if (!p) {
    const mat = kind === 'fire'
      ? new THREE.MeshBasicMaterial({ color: 0xffb347, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false })
      : new THREE.MeshStandardMaterial({ color: kind === 'dust' ? 0xb09870 : 0x55504a, transparent: true, depthWrite: false, roughness: 1, flatShading: true });
    p = { kind, mesh: new THREE.Mesh(SPH, mat) }; scene.add(p.mesh); pool.push(p);
  }
  Object.assign(p, { on: true, t: 0, life, size, vel: vel || new THREE.Vector3() });
  p.mesh.position.copy(pos); p.mesh.visible = true; p.mesh.scale.setScalar(size * 0.3);
  return p;
}
export function explosion(pos, size = 1) {
  puff('fire', pos, 2.2 * size, 0.35);
  puff('fire', pos.clone().add(new THREE.Vector3(0, 0.6 * size, 0)), 1.5 * size, 0.25);
  for (let i = 0; i < 3 + size * 2; i++) puff('smoke', pos.clone().add(new THREE.Vector3((Math.random() - 0.5) * size * 2, Math.random() * size, (Math.random() - 0.5) * size * 2)), (1.2 + Math.random()) * size, 1.6 + Math.random(), new THREE.Vector3((Math.random() - 0.5) * 0.8, 1.2 + Math.random(), (Math.random() - 0.5) * 0.8));
  puff('dust', new THREE.Vector3(pos.x, groundY(pos.x, pos.z) + 0.3, pos.z), 1.8 * size, 0.9, new THREE.Vector3(0, 0.4, 0));
  sound(pos, 'boom', size);
}
export function smoke(pos, size = 1) { puff('smoke', pos, size, 2.2, new THREE.Vector3((Math.random() - 0.5) * 0.5, 1.6, (Math.random() - 0.5) * 0.5)); }
export function dust(pos) { puff('dust', pos, 0.5, 0.5, new THREE.Vector3(0, 0.5, 0)); }

/* ---------- projectiles (visual part; sim owns damage) ---------- */
const ROCKET = new THREE.CylinderGeometry(0.08, 0.08, 0.7, 6).rotateX(Math.PI / 2), SHELL = new THREE.SphereGeometry(0.18, 6, 4);
const PROJM = new THREE.MeshBasicMaterial({ color: 0xfff0b0, toneMapped: false });
export function projMesh(kind) { const m = new THREE.Mesh(kind === 'rocket' ? ROCKET : SHELL, PROJM); scene.add(m); return m; }
export function dropMesh(m) { scene.remove(m); }

/* ---------- order ping ---------- */
const ping = new THREE.Mesh(new THREE.TorusGeometry(1, 0.08, 4, 40).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x8dffb0, transparent: true, depthWrite: false, toneMapped: false }));
ping.visible = false; scene.add(ping); let pingT = 0;
export function doPing(x, z, col = 0x8dffb0) { ping.position.set(x, groundY(x, z) + 0.3, z); ping.material.color.setHex(col); pingT = 1; ping.visible = true; }

export function updateFx(dt) {
  // tracers
  for (let i = tracers.length - 1; i >= 0; i--) { tracers[i].life -= dt; if (tracers[i].life <= 0) tracers.splice(i, 1); }
  let n = 0;
  for (const t of tracers) {
    const k = 1 - t.life / 0.09, s = Math.max(0, k - 0.4), e = Math.min(1, k + 0.15), c = TC[t.team], o = n * 6;
    tpos[o] = lerp(t.a.x, t.b.x, s); tpos[o + 1] = lerp(t.a.y, t.b.y, s); tpos[o + 2] = lerp(t.a.z, t.b.z, s);
    tpos[o + 3] = lerp(t.a.x, t.b.x, e); tpos[o + 4] = lerp(t.a.y, t.b.y, e); tpos[o + 5] = lerp(t.a.z, t.b.z, e);
    for (let j = 0; j < 3; j++) { tcol[o + j] = c[j] * 0.5; tcol[o + 3 + j] = c[j]; }
    n++;
  }
  tgeo.setDrawRange(0, n * 2); tgeo.attributes.position.needsUpdate = tgeo.attributes.color.needsUpdate = true;
  // puffs
  for (const p of pool) {
    if (!p.on) continue;
    p.t += dt; const k = p.t / p.life;
    if (k >= 1) { p.on = false; p.mesh.visible = false; continue; }
    p.mesh.position.addScaledVector(p.vel, dt);
    p.mesh.scale.setScalar(p.size * (p.kind === 'fire' ? 0.4 + k * 0.8 : 0.4 + k * 1.1));
    p.mesh.material.opacity = p.kind === 'fire' ? (1 - k) : (1 - k) * 0.55;
  }
  if (pingT > 0) { pingT -= dt * 1.4; ping.scale.setScalar(1 + (1 - pingT) * 3); ping.material.opacity = Math.max(0, pingT); if (pingT <= 0) ping.visible = false; }
}

/* ---------- audio ---------- */
let AC = null, NB = null, sndN = 0;
export function initAudio() {
  try {
    AC = new (window.AudioContext || window.webkitAudioContext)();
    const n = AC.sampleRate * 0.9 | 0; NB = AC.createBuffer(1, n, AC.sampleRate); const d = NB.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 6);
  } catch (e) { AC = null; }
}
export function resetSoundBudget() { sndN = 0; }
// kind: rifle | gunner | marksman | mg | rocket | cannon | boom
export function sound(pos, kind, mine) {
  if (!AC || G.muted || sndN > 5) return;
  const d = pos.distanceTo(camera.position), maxD = kind === 'boom' || kind === 'cannon' ? 260 : 150;
  if (d > maxD) return; sndN++;
  try {
    const s = AC.createBufferSource(); s.buffer = NB;
    const rate = { marksman: 0.55, gunner: 1.15, mg: 1.2, rocket: 0.45, cannon: 0.32, boom: 0.22 }[kind] || 0.85;
    s.playbackRate.value = rate;
    const f = AC.createBiquadFilter(); f.type = 'lowpass';
    f.frequency.value = (mine === true ? 5200 : 600 + 2800 * Math.max(0, 1 - d / maxD)) * (kind === 'boom' ? 0.5 : 1);
    const g = AC.createGain(); const base = kind === 'boom' ? 0.9 : kind === 'cannon' ? 0.8 : 0.42;
    g.gain.value = base * (mine === true ? 0.75 : 1) * Math.pow(Math.max(0, 1 - d / maxD), 2);
    s.connect(f); f.connect(g); g.connect(AC.destination);
    s.start(0, 0, kind === 'boom' || kind === 'cannon' ? 0.9 : 0.3);
  } catch (e) { /* audio is optional */ }
}
