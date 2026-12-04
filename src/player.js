// Possession: drive any soldier or vehicle in first or third person, plus the camera for every mode.
import { THREE, camera, ghost, sky, sun, SUN, setShadow, V, clamp, lerp, smooth, fwd, rgt, rand, wrapA } from './engine.js';
import { G } from './state.js';
import { groundY, rayGround, rayObs, raySph, EDGE } from './world.js';
import { setLeader, tclass, dmgMult } from './entities.js';
import { muzzle, launch, clearGoal } from './sim.js';
import { toast } from './hud.js';
import { doPing } from './fx.js';
import { TEAM } from './config.js';

G.trans = 1;
const CP = V(), CL = V(), fromP = V(), fromQ = new THREE.Quaternion(), TD = V();
export function startTrans() { fromP.copy(camera.position); fromQ.copy(camera.quaternion); G.trans = 0; }

export function possess(u, silent) {
  if (!u || !u.alive || u.team !== 0) return;
  const was = G.mode;
  if (G.P && G.P !== u) G.P.m.g.visible = true;
  G.P = u; const sq = u.sq;
  if (u.kind === 'inf' && sq.follow) { sq.hold = null; setLeader(sq, u); }
  sq.order = null; u.tgt = null; clearGoal(u);
  G.squads.forEach(s => (s.sel = s === sq)); G.selB = null; G.placing && cancelPlacingHook && cancelPlacingHook();
  G.yaw = u.kind === 'veh' ? u.th : u.h; G.pitch = -0.05;
  G.tpDist = u.kind === 'veh' ? (u.type === 'tank' ? 10 : 8.5) : 4.2;
  G.mode = was === 'cmd' ? G.lastDirect : was;
  document.body.classList.add('direct');
  startTrans();
  if (!silent) toast('You are ' + u.name + (u.kind === 'inf' ? ' · ' + u.I.name : ''));
}
let cancelPlacingHook = null;
export function setCancelPlacing(fn) { cancelPlacingHook = fn; }

export function toCommand() {
  if (G.mode === 'cmd') return;
  G.lastDirect = G.mode; const P = G.P;
  if (P) {
    G.cmd.x = P.p.x; G.cmd.z = P.p.z; G.cmd.yaw = G.yaw; G.cmd.dist = Math.min(G.cmd.dist, 80);
    P.m.g.visible = true; const sq = P.sq;
    if (sq.hold && sq.leader === P && P.alive) sq.order = { type: 'move', x: sq.hold.x, z: sq.hold.z };
    sq.hold = null; sq.follow = true;
    if (P.kind === 'veh') { P.vel = 0; if (P.type === 'harvester') P.hs = P.carry > 0 ? 'toRef' : 'toField'; }
  }
  G.P = null; G.mode = 'cmd'; G.firing = G.aiming = false; G.hurt = 0;
  document.body.classList.remove('direct');
  if (document.pointerLockElement) document.exitPointerLock();
  startTrans();
}

export function playerUpdate(dt, K) {
  const P = G.P; if (!P) return;
  if (!P.alive) {
    G.switchT -= dt;
    if (G.switchT <= 0) {
      const sq = P.sq, nx = (sq.leader && sq.leader.alive ? sq.leader : null) || sq.units.find(x => x.alive);
      if (nx) { possess(nx, true); toast('Now controlling ' + nx.name); } else { toast('Lost control, back to command view', 'bad'); toCommand(); }
    }
    return;
  }
  const f = (K.w || K.arrowup ? 1 : 0) - (K.s || K.arrowdown ? 1 : 0), s = (K.d || K.arrowright ? 1 : 0) - (K.a || K.arrowleft ? 1 : 0);
  if (P.kind === 'inf') {
    const [fx, fz] = fwd(G.yaw), [rx, rz] = rgt(G.yaw);
    let mx = fx * f + rx * s, mz = fz * f + rz * s; const l = Math.hypot(mx, mz);
    const spd = G.aiming ? 2.4 : K.shift && f > 0 ? 6.6 : 4.2;
    if (l > 0) { mx /= l; mz /= l; P.mh = G.yaw; P.p.x += mx * spd * dt; P.p.z += mz * spd * dt; P.spd = spd; }
    else { P.spd = 0; if (Math.abs(wrapA(G.yaw - P.mh)) > 1.2) P.mh = G.yaw; }   // turning in place swings the formation behind you
    P.h = G.yaw;
  } else {
    const Vt = P.V, target = f * Vt.speed * (f < 0 ? 0.5 : 1) * (K.shift && f > 0 ? 1.2 : 1);
    P.vel += clamp(target - P.vel, -10 * dt, (f ? 5 : 8) * dt);
    const canTurn = P.type === 'tank' ? 1 : clamp(Math.abs(P.vel) / 2, 0, 1);
    P.h -= s * Vt.turn * dt * (P.vel < -0.2 ? -1 : 1) * canTurn;
    const [fx, fz] = fwd(P.h); P.p.x += fx * P.vel * dt; P.p.z += fz * P.vel * dt; P.spd = Math.abs(P.vel); P.mh = P.h;
    const tr = P.type === 'scout' ? 5 : 2.4;
    P.th += clamp(wrapA(G.yaw - P.th), -tr * dt, tr * dt);
    P.pitch = clamp(G.pitch + 0.05, -0.12, 0.35);
  }
  if (P.W) {
    P.cool -= dt; if (P.rl > 0) { P.rl -= dt; if (P.rl <= 0) { P.rl = 0; P.mag = P.W.mag; } }
    if (G.firing) playerFire(P);
  }
}
function playerFire(u) {
  const W = u.W;
  if (u.cool > 0 || u.rl > 0) return;
  if (u.mag <= 0) { u.rl = W.reload || 0.1; return; }
  if (u.kind === 'veh' && Math.abs(wrapA(G.yaw - u.th)) > 0.12) return;   // turret still turning
  u.cool = W.rof; if (--u.mag <= 0) { if (W.reload > 0) u.rl = W.reload; else u.mag = W.mag; }
  const moving = u.spd > 0.4, sp = W.spread * (G.aiming ? 0.35 : 1) * (moving ? 1.7 : 1) + G.kick * 0.012;
  camera.getWorldDirection(TD); TD.x += rand(-sp, sp); TD.y += rand(-sp, sp); TD.z += rand(-sp, sp); TD.normalize();
  const O = camera.position.clone(), minT = G.mode === 'tp' ? G.tpDist - 0.3 : (u.kind === 'veh' ? 2 : 0.2);
  let bt = 340, bu = null, hd = false;
  for (const e of G.units) {
    if (!e.alive || e.team === u.team) continue;
    if (e.kind === 'veh') { const t = raySph(O, TD, e.p.x, e.p.y + 1.3, e.p.z, e.radius + 0.2); if (t > minT && t < bt) { bt = t; bu = e; hd = false; } continue; }
    let t = raySph(O, TD, e.p.x, e.p.y + 1.9, e.p.z, 0.27); if (t > minT && t < bt) { bt = t; bu = e; hd = true; }
    t = raySph(O, TD, e.p.x, e.p.y + 1.25, e.p.z, 0.5); if (t > minT && t < bt) { bt = t; bu = e; hd = false; }
    t = raySph(O, TD, e.p.x, e.p.y + 0.55, e.p.z, 0.4); if (t > minT && t < bt) { bt = t; bu = e; hd = false; }
  }
  const tg = rayGround(O, TD, 340); if (tg > 0 && tg < bt) { bt = tg; bu = null; }
  const ob = rayObs(O, TD, bt); if (ob.t < bt && ob.t > minT) { bt = ob.t; bu = ob.ref && ob.ref.alive && ob.ref.team !== u.team ? ob.ref : null; }
  const to = O.clone().addScaledVector(TD, bt), cls = bu ? tclass(bu) : 'inf';
  const dmg = bu ? W.dmg * W.vs[cls] * dmgMult(u) * (u.kind === 'inf' ? 1.2 : 1.1) * (hd ? 2.2 : 1) : 0;
  launch(u, W, muzzle(u), to, bu, dmg);
  G.kick = Math.min(1, G.kick + (W.proj ? 1 : u.type === 'marksman' ? 0.9 : u.type === 'gunner' || u.type === 'scout' ? 0.12 : 0.22));
  G.pitch += W.proj ? 0.03 : u.type === 'marksman' ? 0.02 : 0.004;
}
export function cycleUnit(dir) {
  const P = G.P; if (!P || P.kind !== 'inf') return;
  const al = P.sq.units.filter(x => x.alive); if (al.length < 2) return;
  possess(al[(al.indexOf(P) + dir + al.length) % al.length]);
}
export function sendSquad() {
  const P = G.P; if (!P || !P.alive || P.kind !== 'inf') return;
  camera.getWorldDirection(TD); const t = rayGround(camera.position, TD, 220);
  if (t < 0) { toast('Aim at the ground to send your squad'); return; }
  const x = clamp(camera.position.x + TD.x * t, -EDGE, EDGE), z = clamp(camera.position.z + TD.z * t, -EDGE, EDGE);
  P.sq.hold = { x, z, h: G.yaw }; P.sq.follow = false; doPing(x, z); toast(P.sq.call + ' moving to your mark');
}
export function toggleFollow() {
  const P = G.P; if (!P || P.kind !== 'inf') return; const sq = P.sq;
  sq.follow = !sq.follow;
  if (sq.follow) { sq.hold = null; setLeader(sq, P); toast(sq.call + ' following you'); }
  else { sq.hold = { x: P.p.x, z: P.p.z, h: P.mh }; toast(sq.call + ' holding here'); }
}

/* ---------- camera ---------- */
function camDesired() {
  const P = G.P;
  if (G.mode === 'cmd' || !P) {
    const c = G.cmd, pa = lerp(0.72, 1.18, clamp((c.dist - 25) / 170, 0, 1)), [fx, fz] = fwd(c.yaw), gy = groundY(c.x, c.z);
    CL.set(c.x, gy, c.z); CP.set(c.x - fx * Math.cos(pa) * c.dist, gy + Math.sin(pa) * c.dist, c.z - fz * Math.cos(pa) * c.dist); return;
  }
  const cp = Math.cos(G.pitch), dx = Math.sin(G.yaw) * cp, dy = Math.sin(G.pitch), dz = Math.cos(G.yaw) * cp, [rx, rz] = rgt(G.yaw), p = P.p;
  if (P.kind === 'inf') {
    if (G.mode === 'fp') CP.set(p.x + Math.sin(G.yaw) * 0.12, p.y + 1.86, p.z + Math.cos(G.yaw) * 0.12);
    else { const px = p.x + rx * 0.75, py = p.y + 1.78, pz = p.z + rz * 0.75; CP.set(px - dx * G.tpDist, py - dy * G.tpDist + 0.25, pz - dz * G.tpDist); }
  } else {
    const hgtV = P.type === 'tank' ? 3.4 : P.type === 'harvester' ? 3.6 : 2.6;
    if (G.mode === 'fp') { const [tx, tz] = fwd(P.type === 'harvester' ? P.h : P.th), k = P.type === 'tank' ? 1.3 : P.type === 'harvester' ? 1.9 : 0.4; CP.set(p.x + tx * k, p.y + (P.type === 'tank' ? 3.15 : P.type === 'harvester' ? 3.1 : 2.4), p.z + tz * k); }
    else CP.set(p.x - dx * G.tpDist, p.y + hgtV - dy * G.tpDist + 0.8, p.z - dz * G.tpDist);
  }
  const gy = groundY(CP.x, CP.z) + 0.5; if (CP.y < gy) CP.y = gy;
  CL.set(CP.x + dx * 30, CP.y + dy * 30, CP.z + dz * 30);
}
const vm = new THREE.Group();
{
  const gm = new THREE.MeshStandardMaterial({ color: 0x26292c, flatShading: true, roughness: 1 });
  const g = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.034, 0.5), gm); g.position.set(0, 0, -0.2);
  const s = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.05, 0.04), gm); s.position.set(0, -0.04, -0.12);
  const a = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.032, 0.13), new THREE.MeshStandardMaterial({ color: TEAM[0].body, flatShading: true, roughness: 1 })); a.position.set(0.014, -0.028, 0.0);
  vm.add(g, s, a); vm.rotation.y = 0.07; vm.position.set(0.11, -0.1, -0.42); vm.visible = false; camera.add(vm);
}
export function updateCamera(dt) {
  camDesired(); ghost.position.copy(CP); ghost.lookAt(CL);
  if (G.trans < 1) { G.trans = Math.min(1, G.trans + dt / 0.75); const e = smooth(G.trans); camera.position.lerpVectors(fromP, CP, e); camera.quaternion.copy(fromQ).slerp(ghost.quaternion, e); }
  else { camera.position.copy(CP); camera.quaternion.copy(ghost.quaternion); }
  const P = G.P;
  const zoom = G.mode !== 'cmd' && G.aiming && P && P.W ? (P.W.zoom || 38) : 55;
  camera.fov = lerp(camera.fov, zoom, 1 - Math.exp(-12 * dt)); camera.updateProjectionMatrix();
  sky.position.copy(camera.position);
  const f = G.mode === 'cmd' || !P ? CL : P.p;
  sun.target.position.set(f.x, f.y, f.z); sun.position.copy(sun.target.position).addScaledVector(SUN, 220);
  setShadow(G.mode === 'cmd' ? clamp(G.cmd.dist * 0.85, 50, 150) : 60);
  vm.visible = G.mode === 'fp' && !!P && P.alive && P.kind === 'inf' && G.trans > 0.55;
  vm.position.z = -0.42 + G.kick * 0.05; G.kick = Math.max(0, G.kick - dt * 4);
}
