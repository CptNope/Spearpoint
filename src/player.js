// Possession: drive any soldier or vehicle in first or third person, plus the camera for every mode.
import { THREE, scene, camera, ghost, sky, sun, SUN, setShadow, V, clamp, lerp, smooth, fwd, rgt, rand, wrapA } from './engine.js';
import { G } from './state.js';
import { R, rr } from './rng.js';
import { groundY, rayGround, rayObs, raySph, EDGE } from './world.js';
import { setLeader, tclass, dmgMult, consume, captureBuilding, board, unload } from './entities.js';
import { muzzle, launch, clearGoal, engReach, capturable, carry } from './sim.js';
import { makeViewmodel, EYE_Y } from './models.js';
import { SIGHTS } from './art.js';
import { sound } from './fx.js';
import { toast } from './hud.js';
import { doPing } from './fx.js';
import { TEAM, ENGINEER } from './config.js';
import { down } from './bindings.js';

G.trans = 1;
const CP = V(), CL = V(), fromP = V(), fromQ = new THREE.Quaternion(), TD = V();
export function startTrans() { fromP.copy(camera.position); fromQ.copy(camera.quaternion); G.trans = 0; }

export function possess(u, silent) {
  if (u && u.inside) u = u.inside;   // a soldier riding in an APC: you take the APC
  if (!u || !u.alive || u.team !== 0) return;
  const was = G.mode;
  if (G.P && G.P !== u && !G.P.inside) G.P.m.g.visible = true;   // (a soldier who just boarded stays hidden)
  G.P = u; const sq = u.sq;
  if (u.kind === 'inf' && sq.follow) { sq.hold = null; setLeader(sq, u); }
  sq.order = null; u.tgt = null; clearGoal(u);
  G.squads.forEach(s => (s.sel = s === sq)); G.selB = null; G.placing && cancelPlacingHook && cancelPlacingHook();
  G.yaw = u.kind === 'veh' ? u.th : u.h; G.pitch = -0.05;
  G.tpDist = u.kind === 'veh' ? (u.type === 'tank' ? 10 : u.type === 'arty' ? 12 : u.type === 'apc' ? 9.5 : 8.5) : 4.2;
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
  const I = G.input, sprint = down('sprint') || I.sprint;   // keys as bound (ADR 0036)
  const f = clamp((down('forward') ? 1 : 0) - (down('back') ? 1 : 0) + I.moveY, -1, 1), s = clamp((down('right') ? 1 : 0) - (down('left') ? 1 : 0) + I.moveX, -1, 1);
  if (P.kind === 'inf') {
    const [fx, fz] = fwd(G.yaw), [rx, rz] = rgt(G.yaw);
    let mx = fx * f + rx * s, mz = fz * f + rz * s; const l = Math.hypot(mx, mz), amt = Math.min(1, l);   // analog sticks give partial speed
    const spd = (G.aiming ? 2.4 : sprint && f > 0.3 ? 6.6 : 4.2) * amt;
    if (l > 0.05) { mx /= l; mz /= l; P.mh = G.yaw; P.p.x += mx * spd * dt; P.p.z += mz * spd * dt; P.spd = spd; }
    else { P.spd = 0; if (Math.abs(wrapA(G.yaw - P.mh)) > 1.2) P.mh = G.yaw; }   // turning in place swings the formation behind you
    P.h = G.yaw; P.aimPitch = G.pitch;
  } else {
    const Vt = P.V, target = f * Vt.speed * (f < 0 ? 0.5 : 1) * (sprint && f > 0 ? 1.2 : 1);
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
    // automatic weapons fire while held; semi-automatic ones (marksman, rocket, cannon) once per press
    if (P.W.semi ? G.fireQueued : G.firing) playerFire(P);
  }
}
export function startReload(u) { if (u.W && u.W.reload && u.rl <= 0 && u.mag < u.W.mag) { u.rl = u.W.reload; sound(null, 'reload'); } }
function playerFire(u) {
  const W = u.W;
  if (u.cool > 0 || u.rl > 0) return;
  if (u.mag <= 0) { sound(null, 'empty'); G.fireQueued = false; if (W.reload) startReload(u); else u.rl = 0.1; return; }
  G.fireQueued = false;
  if (u.kind === 'veh' && Math.abs(wrapA(G.yaw - u.th)) > 0.12) return;   // turret still turning
  u.cool = carry(u.cool) + W.rof; if (--u.mag <= 0) { if (W.reload > 0) u.rl = W.reload; else u.mag = W.mag; }
  const moving = u.spd > 0.4, sp = W.spread * (G.aiming ? 0.35 : 1) * (moving ? 1.7 : 1) + G.kick * 0.012;
  camera.getWorldDirection(TD); TD.x += rr(-sp, sp); TD.y += rr(-sp, sp); TD.z += rr(-sp, sp); TD.normalize();
  const O = camera.position.clone(), minT = G.mode === 'tp' ? G.tpDist - 0.3 : (u.kind === 'veh' ? 2 : 0.2);
  let bt = 340, bu = null, hd = false;
  for (const e of G.units) {
    if (!e.alive || e.team === u.team) continue;
    if (e.kind === 'veh') { const t = raySph(O, TD, e.p.x, e.p.y + 1.3, e.p.z, e.radius + 0.2); if (t > minT && t < bt) { bt = t; bu = e; hd = false; } continue; }
    // hitboxes match the soldier model: head, chest, hips, legs
    let t = raySph(O, TD, e.p.x, e.p.y + EYE_Y + 0.03, e.p.z, 0.17); if (t > minT && t < bt) { bt = t; bu = e; hd = true; }
    t = raySph(O, TD, e.p.x, e.p.y + 1.3, e.p.z, 0.33); if (t > minT && t < bt) { bt = t; bu = e; hd = false; }
    t = raySph(O, TD, e.p.x, e.p.y + 1.0, e.p.z, 0.27); if (t > minT && t < bt) { bt = t; bu = e; hd = false; }
    t = raySph(O, TD, e.p.x, e.p.y + 0.5, e.p.z, 0.26); if (t > minT && t < bt) { bt = t; bu = e; hd = false; }
  }
  G.lastHitSurface = 'ground';
  const tg = rayGround(O, TD, 340); if (tg > 0 && tg < bt) { bt = tg; bu = null; }
  const ob = rayObs(O, TD, bt); if (ob.t < bt && ob.t > minT) { bt = ob.t; bu = ob.ref && ob.ref.alive && ob.ref.team !== u.team ? ob.ref : null; G.lastHitSurface = ob.ref ? 'bld' : 'obs'; }
  if (W.arc) { artyFire(u, W); return; }
  const to = O.clone().addScaledVector(TD, bt), cls = bu ? tclass(bu) : 'inf';
  const dmg = bu ? W.dmg * W.vs[cls] * dmgMult(u) * (u.kind === 'inf' ? 1.2 : 1.1) * (hd ? 2.2 : 1) : 0;
  launch(u, W, muzzle(u), to, bu, dmg);
  // camera and weapon recoil (recovers in updateCamera)
  const kick = W.proj ? 1 : u.type === 'marksman' ? 0.9 : u.type === 'gunner' || u.type === 'scout' ? 0.14 : 0.24;
  G.kick = Math.min(1, G.kick + kick); G.vmKick = Math.min(1.5, (G.vmKick || 0) + kick);
  const climb = (W.proj ? 0.03 : u.type === 'marksman' ? 0.022 : 0.006) * (G.aiming ? 0.6 : 1);
  G.pitch += climb; G.recoilDebt = (G.recoilDebt || 0) + climb * 0.6; G.yaw += rand(-1, 1) * climb * 0.35;
}
/* ---------- artillery you control (ADR 0032): the camera's pitch sets the range, a marker shows where shells land ---------- */
// drawn over everything: from behind the gun the barrel would otherwise hide it
const artyMark = new THREE.Mesh(new THREE.RingGeometry(4.6, 6, 48).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffcf5a, transparent: true, opacity: 0.85, depthWrite: false, depthTest: false }));
artyMark.renderOrder = 10; artyMark.visible = false; scene.add(artyMark);
// …and a beacon standing on it: seen from behind the gun, a flat ring 100 m away is only a line a pixel tall
const beacon = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.35, 12, 8).translate(0, 6, 0), new THREE.MeshBasicMaterial({ color: 0xffcf5a, transparent: true, opacity: 0.7, depthWrite: false, depthTest: false }));
beacon.renderOrder = 10; artyMark.add(beacon);
export function artyAim(u) {
  const W = u.W, k = clamp((G.pitch + 0.1) / 0.45, 0, 1), d = W.minRange + k * (W.range - W.minRange), [fx, fz] = fwd(u.th);
  const x = u.p.x + fx * d, z = u.p.z + fz * d; return { x, z, d: Math.round(d) };
}
function artyFire(u, W) {
  const a = artyAim(u), sc = a.d * W.scatter * 0.5 * Math.sqrt(R()), ang = R() * Math.PI * 2;
  const x = a.x + Math.cos(ang) * sc, z = a.z + Math.sin(ang) * sc, to = V(x, groundY(x, z) + 0.2, z);
  let hit = null;
  for (const b of G.buildings) if (b.alive && b.team !== u.team && Math.hypot(b.x - x, b.z - z) < b.r) hit = b;
  for (const e of G.units) if (e.alive && e.team !== u.team && Math.hypot(e.p.x - x, e.p.z - z) < (e.kind === 'veh' ? e.radius : 0.8)) hit = e;
  launch(u, W, muzzle(u), to, hit, hit ? W.dmg * W.vs[tclass(hit)] * dmgMult(u) : 0);
  G.kick = Math.min(1, G.kick + 1);
}
export function updateArtyMark() {
  const P = G.P, on = !!(P && P.alive && P.W && P.W.arc && G.mode !== 'cmd');
  artyMark.visible = on; if (!on) return;
  const a = artyAim(P); artyMark.position.set(a.x, groundY(a.x, a.z) + 0.15, a.z); P.pitch = 0.22 + 0.55 * a.d / P.W.range;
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
// the interact key (F, controller A, the touch Use button): for now an engineer you control captures the enemy structure
// it stands beside (ADR 0030); the APC will use the same key to mount and dismount
export function interactTarget() {
  const P = G.P; if (!P || !P.alive) return null;
  // transports (ADR 0031): drive an APC with passengers → unload them; lead a squad on foot next to an empty APC → board it
  if (P.kind === 'veh') return P.cargo ? { ok: true, text: `F: unload ${P.cargo.call}`, act: 'unload' } : null;
  let apc = null, ad = 7;
  for (const a of G.units) if (a.alive && a.team === P.team && a.kind === 'veh' && a.V.carries && !a.cargo) { const d = Math.hypot(a.p.x - P.p.x, a.p.z - P.p.z) - a.radius; if (d < ad) { ad = d; apc = a; } }
  const cap = P.type === 'engineer' ? captureTarget(P) : null;
  if (cap && (cap.ok || !apc)) return cap;
  if (apc) return { ok: true, text: `F: board ${apc.sq.call} with ${P.sq.call}`, act: 'board', apc };
  return cap;
}
function captureTarget(P) {
  let best = null, bd = 1e9;
  for (const b of G.buildings) { if (b.team === P.team || !capturable(b) || !engReach(P, b)) continue; const d = Math.hypot(b.x - P.p.x, b.z - P.p.z) - b.r; if (d < bd) { bd = d; best = b; } }
  if (!best) return null;
  const pc = Math.round(best.hp / best.maxhp * 100), ok = pc < ENGINEER.captureBelow * 100;
  return { b: best, ok, act: 'capture', text: ok ? `F: capture the enemy ${best.B.name.toLowerCase()}` : `Enemy ${best.B.name.toLowerCase()} at ${pc}%: capture below ${ENGINEER.captureBelow * 100}%` };
}
export function interact() {
  const it = interactTarget(), P = G.P;
  if (!it) { if (P && P.type === 'engineer') toast('Get next to an enemy structure to capture it (not an HQ)'); else if (P && P.kind === 'inf') toast('Nothing to use here: stand next to an empty APC to board it'); return; }
  if (!it.ok) { toast(it.text); return; }
  if (it.act === 'capture') { consume(P); captureBuilding(it.b, P.team); return; }
  if (it.act === 'board') { board(P.sq, it.apc); possess(it.apc); return; }   // you take the wheel
  if (it.act === 'unload') { const sq = unload(P); if (sq && sq.leader && sq.leader.alive) possess(sq.leader); }   // and step out with them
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
  const cp = Math.cos(G.pitch), dx = Math.sin(G.yaw) * cp, dy = Math.sin(G.pitch), dz = Math.cos(G.yaw) * cp, [rx, rz] = rgt(G.yaw), p = P.rp || P.p;   // where it's drawn, between ticks (ADR 0037)
  if (P.kind === 'inf') {
    if (G.mode === 'fp') CP.set(p.x + Math.sin(G.yaw) * 0.1, p.y + EYE_Y, p.z + Math.cos(G.yaw) * 0.1);
    else { const px = p.x + rx * 0.7, py = p.y + 1.62, pz = p.z + rz * 0.7; CP.set(px - dx * G.tpDist, py - dy * G.tpDist + 0.25, pz - dz * G.tpDist); }
  } else {
    const hgtV = P.type === 'tank' ? 3.4 : P.type === 'arty' ? 5.2 : P.type === 'harvester' || P.type === 'apc' ? 3.6 : 2.6;   // artillery sits higher so you can see the landing ring
    if (G.mode === 'fp') { const [tx, tz] = fwd(P.type === 'harvester' ? P.h : P.th), k = P.type === 'tank' ? 1.3 : P.type === 'harvester' ? 1.9 : P.type === 'apc' ? 0.6 : 0.4; CP.set(p.x + tx * k, p.y + (P.type === 'tank' ? 3.15 : P.type === 'harvester' ? 3.1 : P.type === 'apc' ? 3.25 : 2.4), p.z + tz * k); }
    else CP.set(p.x - dx * G.tpDist, p.y + hgtV - dy * G.tpDist + 0.8, p.z - dz * G.tpDist);
  }
  const gy = groundY(CP.x, CP.z) + 0.5; if (CP.y < gy) CP.y = gy;
  CL.set(CP.x + dx * 30, CP.y + dy * 30, CP.z + dz * 30);
}
// first-person viewmodel: the possessed soldier's own arms-and-weapon rig, with ADS, bob, sway, recoil and reload dip
// camera-space offsets of the rig's shoulder point (the rig is drawn at 80% scale); ADS lines the sights up with the eye
const VM_SCALE = 0.8;
const HIP = { rifle: [0.07, -0.17, -0.12], gunner: [0.07, -0.18, -0.12], marksman: [0.07, -0.17, -0.12], rocket: [0.06, -0.2, -0.06], engineer: [0.07, -0.17, -0.1] };
const ADS = { rifle: [-0.112, -0.046, -0.19], gunner: [-0.112, -0.07, -0.22], marksman: [-0.112, -0.056, -0.06], rocket: [0, -0.19, -0.12], engineer: [-0.112, -0.05, -0.16] };
export const VM_OFFSETS = { HIP, ADS };   // live tables: tune from the browser console through __spearpointDebug.vm
let vm = null, vmRole = '', lastYaw = 0, lastPitch = 0, swayX = 0, swayY = 0, bobT = 0;
function ensureVm(role) {
  if (vm && vmRole === role && vm.art === !!SIGHTS[role]) return vm;   // built again once the detailed weapons have loaded
  if (vm) camera.remove(vm.g);
  vm = makeViewmodel(0, role); vm.g.scale.setScalar(VM_SCALE); vmRole = role; camera.add(vm.g); return vm;
}
// slows the look speed while the crosshair is over an enemy (controller and touch only)
export function aimFriction() {
  if (!G.P || G.input.device === 'kbm') return 1;
  camera.getWorldDirection(TD); const o = camera.position, range = G.P.W ? G.P.W.range * 1.2 : 60;
  for (const e of G.units) {
    if (!e.alive || e.team === 0) continue;
    const dx = e.p.x - o.x, dy = e.p.y + 1.2 - o.y, dz = e.p.z - o.z, d = Math.hypot(dx, dy, dz);
    if (d > range || d < 1) continue;
    if ((dx * TD.x + dy * TD.y + dz * TD.z) / d > 0.9985) return 0.45;
  }
  return 1;
}
function updateViewmodel(dt) {
  const P = G.P, show = G.mode === 'fp' && !!P && P.alive && P.kind === 'inf' && G.trans > 0.55;
  const scoped = show && P.type === 'marksman' && G.ads > 0.75;
  document.body.classList.toggle('scoped', scoped);
  if (!show) { if (vm) vm.g.visible = false; return; }
  const v = ensureVm(P.type); v.g.visible = !scoped;
  G.ads += ((G.aiming ? 1 : 0) - G.ads) * (1 - Math.exp(-12 * dt));
  const h = HIP[P.type], b = ADS[P.type], a = SIGHTS[P.type] && P.type !== 'rocket' ? [b[0], -SIGHTS[P.type] * VM_SCALE, b[2]] : b, k = G.ads;   // detailed weapons say how high their sights are
  // sway follows how fast you're turning; bob follows movement
  const dyaw = wrapA(G.yaw - lastYaw), dp = G.pitch - lastPitch; lastYaw = G.yaw; lastPitch = G.pitch;
  swayX += (clamp(dyaw * 1.4, -0.06, 0.06) - swayX) * (1 - Math.exp(-10 * dt)); swayY += (clamp(-dp * 1.4, -0.05, 0.05) - swayY) * (1 - Math.exp(-10 * dt));
  const moving = P.spd > 0.5; bobT += dt * (moving ? P.spd * 2 : 1.2);
  const bob = (moving ? 1 : 0.15) * (1 - k * 0.8), sprint = P.spd > 5 ? 1 : 0;
  G.vmKick = Math.max(0, (G.vmKick || 0) - dt * 8);
  const rl = P.rl > 0 && P.W && P.W.reload ? Math.sin(Math.min(1, 1 - P.rl / P.W.reload) * Math.PI) : 0;
  v.g.position.set(
    h[0] + (a[0] - h[0]) * k + swayX * (1 - k * 0.7) + Math.cos(bobT) * 0.012 * bob,
    h[1] + (a[1] - h[1]) * k + swayY * (1 - k * 0.7) - Math.abs(Math.sin(bobT)) * 0.012 * bob - rl * 0.1 - sprint * 0.05,
    h[2] + (a[2] - h[2]) * k + G.vmKick * 0.05);
  v.g.rotation.set(G.vmKick * 0.12 + rl * 0.7 + sprint * 0.35, swayX * 0.5 + sprint * 0.5, -swayX * 0.6 + rl * 0.3);
  v.fl.visible = P.flash > 0; if (v.fl.visible) { v.fl.rotation.z = Math.random() * 6.28; }
}
export function updateCamera(dt) {
  camDesired(); ghost.position.copy(CP); ghost.lookAt(CL);
  if (G.trans < 1) { G.trans = Math.min(1, G.trans + dt / 0.75); const e = smooth(G.trans); camera.position.lerpVectors(fromP, CP, e); camera.quaternion.copy(fromQ).slerp(ghost.quaternion, e); }
  else { camera.position.copy(CP); camera.quaternion.copy(ghost.quaternion); }
  const P = G.P;
  const zoom = G.mode !== 'cmd' && G.aiming && P && P.W ? (P.W.zoom || 38) : 55;
  camera.fov = lerp(camera.fov, zoom, 1 - Math.exp(-12 * dt)); camera.updateProjectionMatrix();
  sky.position.copy(camera.position);
  const f = G.mode === 'cmd' || !P ? CL : P.rp || P.p;
  sun.target.position.set(f.x, f.y, f.z); sun.position.copy(sun.target.position).addScaledVector(SUN, 220);
  setShadow(G.mode === 'cmd' ? clamp(G.cmd.dist * 0.85, 50, 150) : 60);
  updateViewmodel(dt);
  if (G.photo) {   // screenshot tooling: a free camera ({ pos, look, fov })
    const { pos: a, look: b } = G.photo;
    camera.position.set(a[0], a[1], a[2]); camera.lookAt(b[0], b[1], b[2]); camera.fov = G.photo.fov || 45; camera.updateProjectionMatrix();
    sky.position.copy(camera.position); sun.target.position.set(b[0], b[1], b[2]); sun.position.copy(sun.target.position).addScaledVector(SUN, 220); setShadow(G.photo.shadow || 70);
  }
  G.kick = Math.max(0, G.kick - dt * 4);
  if (G.recoilDebt > 0) { const r = Math.min(G.recoilDebt, dt * 0.25); G.pitch -= r; G.recoilDebt -= r; }   // muzzle climb partly recovers
}
