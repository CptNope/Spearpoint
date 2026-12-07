// Visual and audio effects: tracers, muzzle lights, impacts, sparks, projectiles, explosions, smoke, order pings, synthesised sound.
import { THREE, scene, camera, clamp } from './engine.js';
import { G } from './state.js';
import { groundY } from './world.js';
import { visibleTo } from './fog.js';

const ADD = c => new THREE.MeshBasicMaterial({ color: c, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _v = new THREE.Vector3(), _d = new THREE.Vector3(), Z = new THREE.Vector3(0, 0, 1), _c = new THREE.Vector3();

/* ---------- tracers: glowing streaks that fly from muzzle to impact (one instanced draw call) ---------- */
const TMAX = 320, TSPEED = 340;
const tracerMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1).translate(0, 0, -0.5), ADD(0xffffff), TMAX);
tracerMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); tracerMesh.frustumCulled = false; tracerMesh.count = 0; scene.add(tracerMesh);
const TCOL = [new THREE.Color(1, 0.92, 0.6), new THREE.Color(1, 0.5, 0.28), new THREE.Color(1, 0.5, 0.28)];   // by team: yours gold, the enemy's orange (both enemies in 1v2)
const tracers = [];
export function tracer(a, b, team, mine) {
  const len = a.distanceTo(b); if (len < 0.5) return;
  tracers.push({ a: a.clone(), dir: b.clone().sub(a).normalize(), len, t: 0, team, w: mine ? 0.045 : 0.032, streak: mine ? 3.2 : 2.4 });
  if (tracers.length > TMAX) tracers.shift();
}

/* ---------- sparks: small additive chips with gravity ---------- */
const SMAX = 240;
const sparkMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(0.05, 0.05, 0.05), ADD(0xffb050), SMAX);
sparkMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); sparkMesh.frustumCulled = false; sparkMesh.count = 0; scene.add(sparkMesh);
const sparks = [];
function spark(pos, n, speed = 6) {
  for (let i = 0; i < n; i++) {
    sparks.push({ p: pos.clone(), v: new THREE.Vector3((Math.random() - 0.5) * speed, Math.random() * speed * 0.8, (Math.random() - 0.5) * speed), t: 0, life: 0.25 + Math.random() * 0.25 });
    if (sparks.length > SMAX) sparks.shift();
  }
}

/* ---------- muzzle lights: a small fixed pool so the shader light count never changes ---------- */
const lights = [0, 1, 2].map(() => { const l = new THREE.PointLight(0xffb866, 0, 9, 2); scene.add(l); return { l, t: 0, k: 1 }; });
export function muzzleLight(pos, power = 1) {
  if (pos.distanceToSquared(camera.position) > 90 * 90) return;
  const slot = lights.reduce((a, b) => (a.t < b.t ? a : b));
  slot.l.position.copy(pos); slot.t = 0.06 * power; slot.k = power;
}

/* ---------- scorch marks (ADR 0036): dark blotches where big explosions land, one instanced draw call. Each mark's
   opacity rides in its instance colour (r), so it can fade on its own; g varies the ragged edge ---------- */
const DMAX = 120, DLIFE = 75;
const scorchMat = new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
  vertexShader: 'varying vec2 vUv; varying vec2 vC; void main(){ vUv = uv; vC = instanceColor.rg; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0); }',
  fragmentShader: 'varying vec2 vUv; varying vec2 vC; void main(){ vec2 q = vUv - 0.5; float d = length(q) * 2.0; float th = atan(q.y, q.x); float edge = 0.86 + 0.07 * sin(th * 5.0 + vC.y * 40.0) + 0.05 * sin(th * 11.0 + vC.y * 17.0); float a = smoothstep(edge, edge * 0.35, d) * vC.x * 0.78; gl_FragColor = vec4(mix(vec3(0.05, 0.045, 0.04), vec3(0.16, 0.12, 0.08), smoothstep(0.2, 0.9, d)), a); }',
});
const scorchMesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), scorchMat, DMAX);
scorchMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); scorchMesh.frustumCulled = false; scorchMesh.count = 0; scorchMesh.renderOrder = 1;
scorchMesh.setColorAt(0, new THREE.Color(0, 0, 0)); scene.add(scorchMesh);
const scorches = []; let scorchDirty = false;
// marks made where your side can't see (#53) wait, unstamped, until it does; they keep the age they'd have had, so
// they fade on schedule (and one that would have faded already never appears)
const unseen = []; let unseenT = 0;
const hideIfUnseen = (kind, x, z, r) => { if (visibleTo(0, x, z, r)) return false; unseen.push({ kind, x, z, r, age: 0 }); return true; };
function revealUnseen(dt) {
  if (!unseen.length || (unseenT += dt) < 0.5) return;
  for (let i = unseen.length - 1; i >= 0; i--) {
    const u = unseen[i]; u.age += unseenT;
    if (u.age > (u.kind === 'rubble' ? RLIFE : DLIFE)) { unseen.splice(i, 1); continue; }
    if (visibleTo(0, u.x, u.z, u.r)) { unseen.splice(i, 1); if (u.kind === 'rubble') rubble(u.x, u.z, u.r, u.age); else scorch(u.x, u.z, u.r, u.age); }
  }
  unseenT = 0;
}
export const unseenMarks = () => unseen.length;   // for tests
export function scorch(x, z, r, age = -1) {
  if (age < 0 && hideIfUnseen('scorch', x, z, r)) return;
  // lie on the ground: tilt to the slope from two height samples
  const y = groundY(x, z), nx = groundY(x - 1, z) - groundY(x + 1, z), nz = groundY(x, z - 1) - groundY(x, z + 1);
  const m = new THREE.Matrix4().compose(new THREE.Vector3(x, y + 0.06, z), new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(nx / 2, 1, nz / 2).normalize()).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.random() * 6.28)), new THREE.Vector3(r * 2, 1, r * 2));
  scorches.push({ m, t: Math.max(0, age), seed: Math.random() }); if (scorches.length > DMAX) scorches.shift();
  scorchDirty = true;
}
const _col = new THREE.Color();
function updateScorch(dt) {
  if (!scorches.length && !scorchDirty) return;
  for (let i = scorches.length - 1; i >= 0; i--) { scorches[i].t += dt; if (scorches[i].t > DLIFE) scorches.splice(i, 1); }
  scorches.forEach((d, i) => { scorchMesh.setMatrixAt(i, d.m); scorchMesh.setColorAt(i, _col.setRGB(Math.min(1, (DLIFE - d.t) / 20), d.seed, 0)); });
  scorchMesh.count = scorches.length; scorchMesh.instanceMatrix.needsUpdate = true; if (scorchMesh.instanceColor) scorchMesh.instanceColor.needsUpdate = true;
  scorchDirty = false;
}

/* ---------- rubble (ADR 0036): broken concrete where a structure stood, one instanced draw call ---------- */
const RMAX = 700, RLIFE = 150;
const rubbleMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ roughness: 1, flatShading: true }), RMAX);
rubbleMesh.castShadow = true; rubbleMesh.receiveShadow = true; rubbleMesh.frustumCulled = false; rubbleMesh.count = 0;
rubbleMesh.setColorAt(0, new THREE.Color(1, 1, 1)); scene.add(rubbleMesh);
const piles = [];
export function rubble(x, z, r, age = -1) {
  if (age < 0 && hideIfUnseen('rubble', x, z, r)) return;
  const n = Math.round(clamp(r * 3.2, 3, 28)), chunks = [];
  for (let i = 0; i < n; i++) {
    const a = Math.random() * 6.28, d = Math.sqrt(Math.random()) * r * 0.85, cx = x + Math.sin(a) * d, cz = z + Math.cos(a) * d;
    const s = (0.35 + Math.random() * 0.9) * Math.min(1.6, 0.5 + r * 0.18), hy = (1 - d / (r + 0.01)) * r * 0.18;
    chunks.push({ p: new THREE.Vector3(cx, groundY(cx, cz) + s * 0.3 + hy, cz), q: new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.random() * 3, Math.random() * 3, Math.random() * 3)),
      s: new THREE.Vector3(s, s * (0.4 + Math.random() * 0.5), s * (0.6 + Math.random() * 0.6)), c: new THREE.Color().setHSL(0.08, 0.06, 0.32 + Math.random() * 0.25) });
  }
  piles.push({ chunks, t: Math.max(0, age) }); while (piles.reduce((k, p) => k + p.chunks.length, 0) > RMAX) piles.shift();
  scorch(x, z, r * 1.3, Math.max(0, age));
}
function updateRubble(dt) {
  if (!piles.length && !rubbleMesh.count) return;
  let i = 0;
  for (let k = piles.length - 1; k >= 0; k--) { piles[k].t += dt; if (piles[k].t > RLIFE) piles.splice(k, 1); }
  for (const p of piles) {
    const sink = Math.max(0, p.t - (RLIFE - 6)) * 0.5;   // the last six seconds it settles into the ground
    for (const c of p.chunks) { _v.copy(c.p); _v.y -= sink; _m.compose(_v, c.q, c.s); rubbleMesh.setMatrixAt(i, _m); rubbleMesh.setColorAt(i, c.c); i++; }
  }
  rubbleMesh.count = i; rubbleMesh.instanceMatrix.needsUpdate = true; if (rubbleMesh.instanceColor) rubbleMesh.instanceColor.needsUpdate = true;
}

export const fxStats = () => ({ scorch: scorches.length, rubble: piles.length, chunks: rubbleMesh.count });

/* ---------- pooled puffs for explosions, smoke, dust ---------- */
const SPH = new THREE.SphereGeometry(1, 10, 8);
const pool = [];
function puff(kind, pos, size, life, vel) {
  let p = pool.find(q => !q.on && q.kind === kind);
  if (!p) {
    const mat = kind === 'fire'
      ? ADD(0xffb347)
      : new THREE.MeshStandardMaterial({ color: kind === 'dust' ? 0xb09870 : kind === 'grit' ? 0x8a8070 : 0x55504a, transparent: true, depthWrite: false, roughness: 1, flatShading: true });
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
  spark(pos, 10 + size * 8, 9 * size);
  muzzleLight(pos, 4 * size);
  if (size >= 0.85 && pos.y - groundY(pos.x, pos.z) < 3) scorch(pos.x, pos.z, 1.2 + size * 1.3 + Math.random() * 0.6);   // shells, artillery, wrecks leave a mark
  sound(pos, 'boom', size);
}
export function smoke(pos, size = 1) { puff('smoke', pos, size, 2.2, new THREE.Vector3((Math.random() - 0.5) * 0.5, 1.6, (Math.random() - 0.5) * 0.5)); }
export function dust(pos) { puff('dust', pos, 0.5, 0.5, new THREE.Vector3(0, 0.5, 0)); }
// bullet impacts, by what was hit: inf (cloth puff), veh / bld (sparks), ground (dirt kick)
export function impact(pos, kind) {
  if (pos.distanceToSquared(camera.position) > 160 * 160) return;
  if (kind === 'spark') { spark(pos, 3); return; }   // an engineer's welding
  if (kind === 'veh' || kind === 'bld' || kind === 'obs') { spark(pos, 5); puff('grit', pos, 0.22, 0.35, new THREE.Vector3(0, 0.6, 0)); }
  else if (kind === 'inf') puff('grit', pos, 0.18, 0.3, new THREE.Vector3(0, 0.4, 0));
  else { puff('dust', pos, 0.3, 0.45, new THREE.Vector3((Math.random() - 0.5) * 0.4, 1.4, (Math.random() - 0.5) * 0.4)); if (Math.random() < 0.4) spark(pos, 2, 3); }
}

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
  revealUnseen(dt); updateScorch(dt); updateRubble(dt);
  // tracers
  let n = 0;
  for (let i = tracers.length - 1; i >= 0; i--) { const t = tracers[i]; t.t += TSPEED * dt; if (t.t - t.streak > t.len) tracers.splice(i, 1); }
  for (const t of tracers) {
    const head = Math.min(t.t, t.len), tail = Math.max(0, t.t - t.streak), L = head - tail; if (L <= 0.01) continue;
    _v.copy(t.a).addScaledVector(t.dir, head);
    // cap the width at about 0.25° of view so a round passing the lens stays a thin streak, not a slab
    const along = clamp(_c.copy(camera.position).sub(_v).dot(t.dir), -L, 0), near = _c.copy(_v).addScaledVector(t.dir, along).distanceTo(camera.position);
    const w = Math.min(t.w, near * 0.0045);
    _q.setFromUnitVectors(Z, t.dir);   // box spans local z 0..-1, so it trails behind the head
    _m.compose(_v, _q, _s.set(w, w, L));
    tracerMesh.setMatrixAt(n, _m); tracerMesh.setColorAt(n, TCOL[t.team]); n++;
  }
  tracerMesh.count = n; tracerMesh.instanceMatrix.needsUpdate = true; if (tracerMesh.instanceColor) tracerMesh.instanceColor.needsUpdate = true;
  // sparks
  let k = 0;
  for (let i = sparks.length - 1; i >= 0; i--) { const s = sparks[i]; s.t += dt; if (s.t > s.life) { sparks.splice(i, 1); continue; } s.v.y -= 18 * dt; s.p.addScaledVector(s.v, dt); }
  for (const s of sparks) { const sc = 1 - s.t / s.life; _m.compose(s.p, _q.identity(), _s.set(sc, sc, sc * 2.5)); sparkMesh.setMatrixAt(k++, _m); }
  sparkMesh.count = k; sparkMesh.instanceMatrix.needsUpdate = true;
  // muzzle lights
  for (const s of lights) { s.t = Math.max(0, s.t - dt); s.l.intensity = s.t > 0 ? 14 * s.k * (s.t / (0.06 * s.k)) : 0; }
  // puffs
  for (const p of pool) {
    if (!p.on) continue;
    p.t += dt; const q = p.t / p.life;
    if (q >= 1) { p.on = false; p.mesh.visible = false; continue; }
    p.mesh.position.addScaledVector(p.vel, dt);
    p.mesh.scale.setScalar(p.size * (p.kind === 'fire' ? 0.4 + q * 0.8 : 0.4 + q * 1.1));
    p.mesh.material.opacity = p.kind === 'fire' ? (1 - q) : (1 - q) * 0.55;
  }
  if (pingT > 0) { pingT -= dt * 1.4; ping.scale.setScalar(1 + (1 - pingT) * 3); ping.material.opacity = Math.max(0, pingT); if (pingT <= 0) ping.visible = false; }
}

/* ---------- audio: layered synthesis (crack + thump + tail), no sound files ---------- */
let AC = null, NB = null, master = null, sndN = 0, vol = null, volume = 0.8;
// master volume (settings, ADR 0033): a gain after the compressor
export function setVolume(v) { volume = v; if (vol) vol.gain.value = v; }
export function initAudio() {
  try {
    AC = new (window.AudioContext || window.webkitAudioContext)();
    const n = AC.sampleRate * 1.2 | 0; NB = AC.createBuffer(1, n, AC.sampleRate); const d = NB.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    master = AC.createDynamicsCompressor(); master.threshold.value = -14; master.ratio.value = 6; vol = AC.createGain(); vol.gain.value = volume; master.connect(vol); vol.connect(AC.destination);
  } catch (e) { AC = null; }
}
export function resetSoundBudget() { sndN = 0; }
// the audio graph, for the continuous layers in soundscape.js
export const audio = () => (AC ? { AC, NB, master, volume } : null);
// crack: band-passed noise; thump: falling sine; tail: long low-passed noise (echo)
const VOICE = {
  rifle:    { crack: 2400, q: 0.9, cl: 0.06, thump: 140, tl: 0.09, tail: 0.5, g: 0.5 },
  gunner:   { crack: 1900, q: 0.8, cl: 0.05, thump: 120, tl: 0.08, tail: 0.35, g: 0.45 },
  marksman: { crack: 3000, q: 1.1, cl: 0.08, thump: 95, tl: 0.14, tail: 0.9, g: 0.65 },
  rocket:   { crack: 700, q: 0.6, cl: 0.25, thump: 70, tl: 0.2, tail: 0.6, g: 0.6 },
  mg:       { crack: 1800, q: 0.8, cl: 0.05, thump: 110, tl: 0.08, tail: 0.35, g: 0.45 },
  cannon:   { crack: 500, q: 0.6, cl: 0.12, thump: 60, tl: 0.35, tail: 1.1, g: 0.85 },
  boom:     { crack: 300, q: 0.5, cl: 0.2, thump: 48, tl: 0.5, tail: 1.2, g: 1 },
};
VOICE.scout = VOICE.mg; VOICE.gtower = VOICE.mg; VOICE.ctower = VOICE.cannon; VOICE.tank = VOICE.cannon;
function noise(t0, dur, filterType, freq, q, gain, out) {
  const s = AC.createBufferSource(); s.buffer = NB;
  const f = AC.createBiquadFilter(); f.type = filterType; f.frequency.value = freq; f.Q.value = q;
  const g = AC.createGain(); g.gain.setValueAtTime(gain, t0); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  s.connect(f); f.connect(g); g.connect(out); s.start(t0, Math.random() * 0.3, dur + 0.05);
}
function tone(t0, f0, f1, dur, gain, out, type = 'sine') {
  const o = AC.createOscillator(); o.type = type; o.frequency.setValueAtTime(f0, t0); o.frequency.exponentialRampToValueAtTime(f1, t0 + dur);
  const g = AC.createGain(); g.gain.setValueAtTime(gain, t0); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  o.connect(g); g.connect(out); o.start(t0); o.stop(t0 + dur + 0.02);
}
// kind: a weapon role/type, 'boom', or UI sounds 'reload' | 'empty' | 'hit' | 'kill'
export function sound(pos, kind, mine) {
  if (!AC || G.muted) return;
  try {
    const t0 = AC.currentTime;
    if (kind === 'reload') { noise(t0, 0.05, 'bandpass', 3200, 2, 0.25, master); noise(t0 + 0.35, 0.06, 'bandpass', 2600, 2, 0.3, master); return; }
    if (kind === 'empty') { noise(t0, 0.03, 'bandpass', 4200, 3, 0.25, master); return; }
    if (kind === 'alert') { tone(t0, 880, 880, 0.09, 0.16, master, 'square'); tone(t0 + 0.13, 660, 660, 0.12, 0.16, master, 'square'); return; }   // an alert's two-tone beep
    if (kind === 'hit') { tone(t0, 1800, 1500, 0.05, 0.12, master, 'triangle'); return; }
    if (kind === 'kill') { tone(t0, 1500, 1500, 0.05, 0.12, master, 'triangle'); tone(t0 + 0.07, 2200, 2200, 0.08, 0.12, master, 'triangle'); return; }
    G.shotHeat = Math.min(30, (G.shotHeat || 0) + (kind === 'boom' || kind === 'cannon' ? 2.5 : 0.4));   // the distant-battle rumble follows this
    if (sndN > 6) return;
    const v = VOICE[kind] || VOICE.rifle, d = pos ? pos.distanceTo(camera.position) : 0, far = kind === 'boom' || kind === 'cannon' ? 320 : 180;
    if (d > far) return; sndN++;
    const near = Math.max(0, 1 - d / far), size = typeof mine === 'number' ? mine : 1;
    const bus = AC.createBiquadFilter(); bus.type = 'lowpass'; bus.frequency.value = mine === true ? 12000 : 700 + 9000 * near * near;
    const g = AC.createGain(); g.gain.value = v.g * (mine === true ? 0.7 : 1) * Math.min(1.2, near * near * size + 0.02); bus.connect(g); g.connect(master);
    noise(t0, v.cl, 'bandpass', v.crack * (0.92 + Math.random() * 0.16), v.q, 1, bus);
    tone(t0, v.thump * 2.2, v.thump * 0.6, v.tl, 0.9, bus);
    noise(t0 + 0.02 + d / 900, v.tail, 'lowpass', 900, 0.7, 0.25 + (1 - near) * 0.3, bus);
    if (kind === 'rocket') noise(t0, 0.6, 'bandpass', 1400, 0.4, 0.5, bus);
  } catch (e) { /* audio is optional */ }
}
