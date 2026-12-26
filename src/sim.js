// The simulation tick: movement, pathing, harvesting, combat, projectiles, construction, production, economy.
import { V, rand, clamp, wrapA, fwd, rgt, dxz, lerp, TAU } from './engine.js';
import { SLOTS, ECON, RESEARCH, VEHICLES, SQUADS, BUILDINGS, TEAM, WEAPONS, COMBAT, AI, ENGINEER, TRANSPORT, side, foe } from './config.js';
import { G, pop, powerOf, supplyOf } from './state.js';
import { R, rr } from './rng.js';
import { fireFactor, incomeFactor } from './skirmish.js';
import { stamp, visibleTo, refreshFogTexture } from './fog.js';
import { detach } from './instancing.js';
import { say } from './soundscape.js';
import { groundY, findPath, los, eachObs, ORE, POINTS, EDGE, updateOre, oreAt, groundBlocked, terrainBlocked, walkable } from './world.js';
import { damage, tclass, vsOf, aimPoint, tdist, dmgMult, spawnSquad, spawnVehicle, finishBuilding, syncBuilding, applyLevel, upgradeCost, setLeader, consume, captureBuilding, board } from './entities.js';
import { tracer, explosion, smoke, sound, projMesh, dropMesh, dust, impact, muzzleLight, shot, burn } from './fx.js';
import { MUZZLE, SHOULDER_Y, HIP_Y } from './models.js';
import { toast, alert } from './hud.js';

/* ---------- movement ---------- */
// every path request goes through here so the counters in G.nav see it
function navPath(u, x, z) {
  const t0 = performance.now(), p = findPath(u.p.x, u.p.z, x, z, u.radius, u.team);
  G.nav.ms += performance.now() - t0; G.nav.calls++; if (!p) G.nav.fails++;
  return p;
}
export function setGoal(u, x, z) {
  x = clamp(x, -EDGE + 2, EDGE - 2); z = clamp(z, -EDGE + 2, EDGE - 2);
  if (u.goal && Math.hypot(u.goal.x - x, u.goal.z - z) < 1.5 && u.path) return;
  u.goal = { x, z }; u.path = navPath(u, x, z) || [{ x, z }]; u.pi = 0; u.stuck = 0; u.lastD = 1e9; u.repath = 0; u.gaveUp = false;
}
export function clearGoal(u) { u.goal = null; u.path = null; }
// returns [dirX, dirZ, distToFinal] toward the next waypoint, or null when arrived
function follow(u, dt, arrive = 1.2) {
  if (!u.path) return null;
  let wp = u.path[u.pi];
  while (wp && u.pi < u.path.length - 1 && Math.hypot(wp.x - u.p.x, wp.z - u.p.z) < 2.6) wp = u.path[++u.pi];
  if (!wp) { u.path = null; return null; }
  const dx = wp.x - u.p.x, dz = wp.z - u.p.z, d = Math.hypot(dx, dz);
  const fin = u.path[u.path.length - 1], df = Math.hypot(fin.x - u.p.x, fin.z - u.p.z);
  if (df < arrive) { u.path = null; return null; }
  // stuck detection → repath
  u.repath += dt;
  if (u.repath > 1.5) {
    if (df > u.lastD - 0.8) {
      u.stuck++; G.nav.stuck++;
      if (u.kind === 'veh') { u.backT = 1.1; u.backDir = R() < 0.5 ? -1 : 1; }   // back off and turn before replanning
      u.path = navPath(u, fin.x, fin.z) || u.path; u.pi = 0;
      if (u.stuck > (u.kind === 'veh' ? 6 : 4)) { G.nav.giveUps++; u.path = null; u.gaveUp = true; return null; }
    } else u.stuck = 0;
    u.lastD = df; u.repath = 0;
  }
  return avoid(u, dx / d, dz / d, df);
}
// local avoidance (#33): units used to steer straight at their next waypoint and only get pushed apart on contact, so
// crowds jammed in narrow gaps (two groups meeting head-on in the open could lock for good). Now a soldier that sees a
// unit stopped, slow or oncoming just ahead in its lane edges past on the side away from it, harder the closer it is,
// if that side is open. Vehicles keep straight steering: they turn slowly, already back off and turn when stuck, and
// sidestepping made tanks weave (a staged 10 m gap took 42 s instead of 25). A grid of units, rebuilt each tick, keeps
// the search local
const UG = new Map(), UGC = 8, ugKey = (x, z) => ((x + 512) / UGC | 0) * 4096 + ((z + 512) / UGC | 0);
function bucketUnits() {
  UG.clear();
  for (const u of G.units) { if (!u.alive || u.inApc) continue; const k = ugKey(u.p.x, u.p.z); let a = UG.get(k); if (!a) UG.set(k, a = []); a.push(u); }
}
function avoid(u, dx, dz, df) {
  if (u.kind === 'veh') return [dx, dz, df];
  const look = u.radius + 2.2, h = Math.atan2(dx, dz);
  let near = 1e9, lat = 0;
  const cx = (u.p.x + 512) / UGC | 0, cz = (u.p.z + 512) / UGC | 0;
  for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
    const a = UG.get((cx + i) * 4096 + cz + j); if (!a) continue;
    for (const o of a) {
      if (o === u) continue;
      const ox = o.p.x - u.p.x, oz = o.p.z - u.p.z, ahead = ox * dx + oz * dz, side = ox * dz - oz * dx;
      if (ahead <= 0 || ahead > look + o.radius || Math.abs(side) > u.radius + o.radius + 0.3) continue;
      if (o.spd > u.speed * 0.6 && Math.cos(o.mh - h) > 0.7) continue;   // going our way at speed: just follow
      if (ahead < near) { near = ahead; lat = side; }
    }
  }
  if (near === 1e9 || df < near + 1) return [dx, dz, df];           // nothing in the way (or it's standing on our goal)
  const w = clamp(1.2 - near / (look + 1), 0.35, 1), probe = u.radius + 1.5;
  for (const s of lat >= 0 ? [-1, 1] : [1, -1]) {                    // the side away from it first
    const nx = dx + s * dz * w, nz = dz - s * dx * w, n = Math.hypot(nx, nz);
    if (walkable(u.p.x + nx / n * probe, u.p.z + nz / n * probe, u.radius, u.team)) return [nx / n, nz / n, df];
  }
  return [dx, dz, df];
}
function moveInf(u, dx, dz, speed, dt) {
  if (pinned(u)) speed *= COMBAT.pinnedSpeed;
  u.p.x += dx * speed * dt; u.p.z += dz * speed * dt; u.spd = speed;
  if (speed > 0.2 && u !== G.P) u.mh = Math.atan2(dx, dz);
}
// vehicles turn toward the direction, slow down while turning
function driveVeh(u, dx, dz, dist, dt) {
  const want = Math.atan2(dx, dz), diff = wrapA(want - u.h);
  u.h += clamp(diff, -u.V.turn * dt, u.V.turn * dt);
  const align = Math.max(0, Math.cos(diff)), target = u.speed * align * Math.min(1, dist / 4 + 0.25);
  u.vel += clamp(target - u.vel, -12 * dt, 4 * dt);
  const [fx, fz] = fwd(u.h);
  u.p.x += fx * u.vel * dt; u.p.z += fz * u.vel * dt; u.spd = Math.abs(u.vel); u.mh = u.h;
}
function reverseVeh(u, dt) {
  u.backT -= dt;
  u.vel = Math.max(-u.speed * 0.45, u.vel - 10 * dt); u.h += u.backDir * u.V.turn * 0.6 * dt;
  const [fx, fz] = fwd(u.h); u.p.x += fx * u.vel * dt; u.p.z += fz * u.vel * dt; u.spd = Math.abs(u.vel);
}
function brake(u, dt) { if (u.kind === 'veh') { u.vel *= Math.max(0, 1 - 4 * dt); const [fx, fz] = fwd(u.h); u.p.x += fx * u.vel * dt; u.p.z += fz * u.vel * dt; u.spd = Math.abs(u.vel); } else u.spd = 0; }

/* ---------- orders → goals for AI-controlled units ---------- */
// the current order is done: take the next queued one (Shift + right-click), or settle where we stand
export function nextOrder(sq) {
  const done = sq.order;
  sq.order = sq.queue && sq.queue.length ? sq.queue.shift() : null;
  if (!sq.order && done && !done.auto && sq.leader) sq.post = { x: sq.leader.p.x, z: sq.leader.p.z };
}
function leaderGoal(sq, u) {
  const o = sq.order; if (!o) return null;
  if (o.type === 'move' || o.type === 'amove') {
    if (Math.hypot(o.x - u.p.x, o.z - u.p.z) < 3) { nextOrder(sq); return null; }
    // attack-move stops to fight units, and structures only with a weapon that can break them (rifles shoot buildings in passing)
    const worth = u.tgt && (!u.tgt.isBuilding || (u.W && u.W.vs.bld >= 0.5));
    if (o.type === 'amove' && worth && tdist(u.p, u.tgt) < (u.W ? u.W.range : 40) * 0.75) return 'halt';
    return o;
  }
  // boarding an APC: walk up to it (it may be moving); transportTick puts the squad aboard
  if (o.type === 'board') {
    const a = o.tgt;
    if (!a || !a.alive || a.team !== sq.team || (a.cargo && a.cargo !== sq)) { if (sq.team === 0 && a && a.alive && a.cargo) toast(`${a.sq.call} is already carrying ${a.cargo.call}`); nextOrder(sq); return null; }
    if (Math.hypot(a.p.x - u.p.x, a.p.z - u.p.z) - a.radius < TRANSPORT.boardReach) return 'halt';
    return { x: a.p.x, z: a.p.z, moving: true };
  }
  // engineers: walk up to the structure or vehicle; engineerTick does the capturing and repairing
  if (o.type === 'capture' || o.type === 'repair') {
    const t = o.tgt;
    if (!engTargetValid(sq, o)) { nextOrder(sq); return null; }
    if (engReach(u, t)) return 'halt';
    const p = t.isBuilding ? t : t.p;
    return { x: p.x, z: p.z, moving: !t.isBuilding };
  }
  if (o.type === 'attack') {
    const t = o.tgt;
    if (!t || !t.alive) { nextOrder(sq); return null; }
    const rng = u.W ? u.W.range : 40;
    if (u.W && u.W.arc) { const d = tdist(u.p, t); if (d < rng * 0.9 && d > u.W.minRange) return 'halt'; }   // artillery: in range is enough
    else if (tdist(u.p, t) < rng * 0.75 && los(u.p, tpos3(t), t)) return 'halt';
    const p = t.isBuilding ? t : t.p;
    return { x: p.x, z: p.z, moving: !t.isBuilding };
  }
  return null;
}
const tpos3 = t => (t.isBuilding ? { x: t.x, y: t.y + 1, z: t.z } : t.p);

/* ---------- engineers (ADR 0029) ---------- */
export const isEng = sq => sq.type === 'eng';
// within reach of a structure's edge, or of a vehicle
export function engReach(u, t) { return t.isBuilding ? Math.hypot(t.x - u.p.x, t.z - u.p.z) - t.r < ENGINEER.reach : Math.hypot(t.p.x - u.p.x, t.p.z - u.p.z) < ENGINEER.reach + t.radius; }
export const capturable = b => b.isBuilding && b.alive && b.built >= 1 && !ENGINEER.noCapture.includes(b.type);
const needsFix = (t, team) => t.alive && t.team === team && t.hp < t.maxhp - 0.5 && (t.isBuilding ? t.built >= 1 : t.kind === 'veh');
function engTargetValid(sq, o) {
  const t = o.tgt; if (!t || !t.alive) return false;
  return o.type === 'capture' ? foe(t.team, sq.team) && capturable(t) : needsFix(t, sq.team);
}
// a passenger's firing port: the first TRANSPORT.ports soldiers with small arms get one (rockets can't fire from inside)
const portOf = (u, n) => u.W && !u.W.proj && n < TRANSPORT.ports ? n : -1;
// soldiers at the ports fight from inside: they pick targets and fire as usual, from the hull, and can't be shot back
function portTick(dt) { for (const sq of G.squads) if (sq.inApc && sq.inApc.alive) for (const u of sq.units) if (u.alive && u.port) combat(u, dt); }
// a squad whose leader has reached its APC goes aboard (outside the per-unit loops, since boarding edits G.units)
function transportTick() {
  for (const sq of G.squads) {
    if (sq.inApc) {   // passengers ride along, the first few at the firing ports down the hull's sides (#47)
      const a = sq.inApc, [fx, fz] = fwd(a.th); let n = 0;
      for (const u of sq.units) if (u.alive) { const port = portOf(u, n); if (port >= 0) n++; const s = port < 0 ? 0 : port % 2 ? 1.25 : -1.25, f = port < 0 ? 0 : port < 2 ? 0.6 : -1.1; u.p.set(a.p.x + fz * s + fx * f, a.p.y + 0.85, a.p.z - fx * s + fz * f); u.port = port >= 0; u.spd = a.vel; }
      continue;
    }
    const o = sq.order, L = sq.leader;
    if (!o || o.type !== 'board' || sq.dead || sq.inApc || !L || !L.alive) continue;
    const a = o.tgt;
    if (a && a.alive && !a.cargo && Math.hypot(a.p.x - L.p.x, a.p.z - L.p.z) - a.radius < TRANSPORT.boardReach) board(sq, a);
  }
}
function engineerTick(dt) {
  for (const sq of G.squads) {
    if (!isEng(sq) || sq.dead || sq.inApc) continue;
    const o = sq.order, eng = sq.units.filter(u => u.alive);
    // capture: the first engineer in reach goes inside once the structure is weak enough (not the soldier you control)
    if (o && o.type === 'capture' && engTargetValid(sq, o) && o.tgt.hp < o.tgt.maxhp * ENGINEER.captureBelow) {
      const u = eng.find(x => x !== G.P && engReach(x, o.tgt));
      if (u) { const b = o.tgt; consume(u); captureBuilding(b, sq.team); if (!sq.dead) nextOrder(sq); continue; }
    }
    // repair: each engineer fixes the squad's repair target if it reaches it, otherwise the most damaged thing in reach
    for (const u of eng) {
      let t = o && o.type === 'repair' && engTargetValid(sq, o) && engReach(u, o.tgt) ? o.tgt : null;
      if (!t) { let worst = 1; for (const c of [...G.buildings, ...G.units]) if (needsFix(c, sq.team) && c.hp / c.maxhp < worst && engReach(u, c)) { worst = c.hp / c.maxhp; t = c; } }
      u.fixing = t;
      if (t) { t.hp = Math.min(t.maxhp, t.hp + (t.isBuilding ? ENGINEER.repairBld : ENGINEER.repairVeh) * dt); u.sparkT = (u.sparkT || 0) - dt; if (u.sparkT <= 0) { u.sparkT = 0.35; const p = aimPoint(t); impact(V((p.x + u.p.x) / 2, p.y * 0.6 + u.p.y * 0.4, (p.z + u.p.z) / 2), 'spark'); } }
    }
    // an engineer team with nothing to do walks to anything damaged nearby (your own: only when it has no orders queued)
    const L = sq.leader;
    if (!o && L && L.alive && L !== G.P && !(sq.queue && sq.queue.length) && !eng.some(u => u.fixing)) {
      sq.fixT = (sq.fixT || 0) - dt; if (sq.fixT > 0) continue; sq.fixT = 1;
      let best = null, bd = ENGINEER.autoRange;
      for (const c of [...G.buildings, ...G.units]) { if (!needsFix(c, sq.team)) continue; const p = c.isBuilding ? c : c.p, d = Math.hypot(p.x - L.p.x, p.z - L.p.z) - (c.isBuilding ? c.r : 0); if (d < bd) { bd = d; best = c; } }
      if (best) sq.order = { type: 'repair', tgt: best, auto: 'fix' };
    }
  }
}

/* ---------- stances (your squads only): aggressive, defensive, hold fire ---------- */
const STANCE = { chase: 45, leash: 28, defendExtra: 12 };
function stanceTick(sq, dt) {
  sq.stT = (sq.stT || 0) - dt; if (sq.stT > 0) return; sq.stT = 0.5;
  const L = sq.leader; if (!L || !L.alive || L === G.P || sq.hold) return;
  if ((sq.order && !sq.order.auto) || (sq.queue && sq.queue.length)) return;   // your orders come first
  if (!sq.post) sq.post = { x: L.p.x, z: L.p.z };
  if (sq.stance === 'hold') { if (sq.order) sq.order = null; return; }
  const P = sq.post, defend = sq.stance === 'defensive';
  if (defend && Math.hypot(L.p.x - P.x, L.p.z - P.z) > STANCE.leash) { sq.order = { type: 'move', x: P.x, z: P.z, auto: 'return' }; return; }
  if (sq.order && sq.order.auto === 'return') return;
  // nearest enemy we can see, near the post (defensive) or near the squad (aggressive)
  const c = defend ? P : L.p, reach = defend ? (L.W ? L.W.range : 40) + STANCE.defendExtra : STANCE.chase;
  let e = null, bd = reach;
  for (const t of G.units) { if (!t.alive || !foe(t.team, sq.team) || (sq.team === 0 && !t.seen)) continue; const d = Math.hypot(t.p.x - c.x, t.p.z - c.z); if (d < bd) { bd = d; e = t; } }
  if (e) sq.order = { type: 'amove', x: e.p.x, z: e.p.z, auto: 'chase' };
  // nothing to fight: a defensive squad walks back to its post however its chase ended; an aggressive one stops
  else if (sq.order && sq.order.auto === 'fix') return;   // engineers busy repairing nearby stay on the job
  else if (defend && Math.hypot(L.p.x - P.x, L.p.z - P.z) > 4) sq.order = { type: 'move', x: P.x, z: P.z, auto: 'return' };
  else if (sq.order && sq.order.auto === 'chase') sq.order = null;
}
function unitAI(u, dt) {
  const sq = u.sq, L = sq.leader;
  if (u.kind === 'veh' && u.type === 'harvester') { harvesterAI(u, dt); return; }
  let goal = null;
  // pinned infantry dive for cover unless their leader is under way with an order
  if (u.kind === 'inf') {
    if (u.coverAt && (G.time > u.coverAt.until || (u.sup || 0) < 0.15)) u.coverAt = null;
    if (!u.coverAt && pinned(u) && !(u === L && u.goal) && !inCover(u, u.supFrom)) { const c = findCover(u); if (c) u.coverAt = { ...c, until: G.time + 8 }; }
    if (u.coverAt && !(u === L && u.goal)) {
      const dx = u.coverAt.x - u.p.x, dz = u.coverAt.z - u.p.z, d = Math.hypot(dx, dz);
      if (d > 0.5) moveInf(u, dx / d, dz / d, Math.min(u.speed * 1.2, d * 3), dt); else u.spd = 0;
      combat(u, dt); return;
    }
  }
  if (u === L) {
    const g = leaderGoal(sq, u);
    if (!g || g === 'halt') clearGoal(u);
    else if (!u.goal || Math.hypot(u.goal.x - g.x, u.goal.z - g.z) > (g.moving ? 6 : 1.5)) setGoal(u, g.x, g.z);
    const st = u.path ? follow(u, dt) : null;
    // a leader that gave up after getting stuck keeps its order: it pauses, then plans afresh from where it stands.
    // Reaching the end of a path ends a move order (the planner already stops short of unreachable targets).
    if (g && g !== 'halt' && !st && u.goal && !u.path && sq.order) {
      if (u.gaveUp || sq.order.type === 'attack' || sq.order.type === 'capture' || sq.order.type === 'repair' || sq.order.type === 'board') { u.retry = (u.retry || 0) + dt; if (u.retry > 2.5) { u.retry = 0; u.gaveUp = false; clearGoal(u); } }
      else { nextOrder(sq); clearGoal(u); }
    }
    if (u.kind === 'veh' && u.backT > 0) reverseVeh(u, dt);
    else if (st) { if (u.kind === 'veh') driveVeh(u, st[0], st[1], st[2], dt); else moveInf(u, st[0], st[1], u.speed, dt); }
    else brake(u, dt);
  } else if (isEng(sq) && sq.order && (sq.order.type === 'repair' || sq.order.type === 'capture') && sq.order.tgt && sq.order.tgt.alive && L && L.alive && engReach(L, sq.order.tgt)) {
    // engineers travel in formation, then each one closes in on the job once the leader is there
    const t = sq.order.tgt, p = t.isBuilding ? t : t.p;
    if (engReach(u, t)) { clearGoal(u); u.spd = 0; }
    else { if (!u.goal || Math.hypot(u.goal.x - p.x, u.goal.z - p.z) > 2) setGoal(u, p.x, p.z); const st = follow(u, dt, 1); if (st) moveInf(u, st[0], st[1], u.speed, dt); else u.spd = 0; }
  } else {
    const c = sq.hold || (L && L.alive ? { x: L.p.x, z: L.p.z, h: L.mh } : null);
    if (c) {
      const s = SLOTS[u.slot] || [0, -3], [fx, fz] = fwd(c.h), [rx, rz] = rgt(c.h);
      const gx = c.x + rx * s[0] + fx * s[1], gz = c.z + rz * s[0] + fz * s[1];
      const dx = gx - u.p.x, dz = gz - u.p.z, d = Math.hypot(dx, dz);
      if (d > 14) { if (!u.path || !u.goal || Math.hypot(u.goal.x - gx, u.goal.z - gz) > 8) setGoal(u, gx, gz); const st = follow(u, dt, 3); if (st) moveInf(u, st[0], st[1], u.speed * 1.4, dt); else u.spd = 0; }
      else if (d > 0.6) { clearGoal(u); moveInf(u, dx / d, dz / d, Math.min(u.speed * (d > 5 ? 1.4 : 1), d * 2.5), dt); }
      else u.spd = 0;
    } else u.spd = 0;
  }
  combat(u, dt);
}

/* ---------- harvesting ---------- */
function nearestRef(u) {
  let best = null, bd = 1e9;
  for (const b of G.buildings) if (b.alive && b.team === u.team && b.type === 'refinery' && b.built >= 1) { const d = Math.hypot(b.dock.x - u.p.x, b.dock.z - u.p.z); if (d < bd) { bd = d; best = b; } }
  return best;
}
function pickField(u) {
  let best = null, bd = 1e9; const ref = nearestRef(u) || u.p;
  const rx = ref.dock ? ref.dock.x : ref.x, rz = ref.dock ? ref.dock.z : ref.z;
  for (const pass of [ECON.fieldLow, 30]) {
    for (const f of ORE) { if (f.amt < pass) continue; let d = Math.hypot(f.x - rx, f.z - rz) + (f.amt < 2000 ? 60 : 0); if (u.prefField === f) d *= 0.3; if (d < bd) { bd = d; best = f; } }
    if (best) return best;
  }
  return best;
}
function harvestTick(u, dt) {
  // shared by AI and possessed harvesters: mine when inside a field and slow, unload at a dock
  const f = oreAt(u.p.x, u.p.z, 1);
  const cap = ECON.harvesterLoad;
  if (f && u.spd < 1.5 && u.carry < cap && f.amt > 0) {
    const a = Math.min(ECON.harvestRate * dt, cap - u.carry, f.amt); u.carry += a; f.amt -= a; f.dirty = true;
    if (Math.random() < dt * 4) dust(V(u.p.x + rand(-1, 1), u.p.y + 0.4, u.p.z + rand(-1, 1)));
    return 'mining';
  }
  // in ore with room, but still rolling: not a reason to leave. (Checked before this tick's braking, so a harvester
  // that slowed below the threshold this tick used to read as 'not mining' and drove home with a sliver of a load.)
  if (f && u.carry < cap && f.amt > 0) return 'slowing';
  const r = nearestRef(u);
  if (r && u.carry > 0 && Math.hypot(r.dock.x - u.p.x, r.dock.z - u.p.z) < 4.5 && u.spd < 1.5) {
    u.unloadT += dt;
    if (u.unloadT >= ECON.unloadTime) {
      const mult = (G.players[u.team].research.oreProc ? RESEARCH.oreProc.mult : 1) * (BUILDINGS.refinery.lvlIncome[r.lvl - 1]);
      const val = Math.round(u.carry * mult * incomeFactor(u.team)); G.players[u.team].credits += val; G.players[u.team].mined += val; u.carry = 0; u.unloadT = 0;
      G.players[u.team].incomeLog.push([G.time, val]);
      return 'unloaded';
    }
    return 'unloading';
  }
  u.unloadT = 0;
  return null;
}
function harvesterAI(u, dt) {
  const sq = u.sq;
  if (sq.order && sq.order.type === 'move') {      // manual move overrides harvesting until it arrives
    if (!u.goal || Math.hypot(u.goal.x - sq.order.x, u.goal.z - sq.order.z) > 1.5) setGoal(u, sq.order.x, sq.order.z);
    const st = follow(u, dt, 3); if (st) driveVeh(u, st[0], st[1], st[2], dt); else { brake(u, dt); sq.order = null; u.hs = u.carry >= ECON.harvesterLoad ? 'toRef' : 'toField'; clearGoal(u); }
    return;
  }
  const t = harvestTick(u, dt);
  if (u.hs === 'toField') {
    if (!u.field || u.field.amt < ECON.fieldLow) u.field = pickField(u);
    if (!u.field) { brake(u, dt); return; }
    if (!u.spot || u.spotField !== u.field) { const a = R() * 6.283, d = R() * (u.field.r - 3); u.spot = { x: u.field.x + Math.cos(a) * d, z: u.field.z + Math.sin(a) * d }; u.spotField = u.field; clearGoal(u); }
    if (!u.goal) setGoal(u, u.spot.x, u.spot.z);
    const st = follow(u, dt, 2);
    if (st) driveVeh(u, st[0], st[1], st[2], dt); else { brake(u, dt); clearGoal(u); u.hs = 'mine'; }
  } else if (u.hs === 'mine') {
    brake(u, dt);
    if (u.spd > 1.4) return;
    if (t === 'slowing') return;
    if (u.carry >= ECON.harvesterLoad || (t !== 'mining' && u.carry > 0)) { u.hs = 'toRef'; u.spot = null; }
    else if (t !== 'mining') { u.hs = 'toField'; u.field = null; u.spot = null; }
  } else if (u.hs === 'toRef') {
    const r = nearestRef(u);
    if (!r) { brake(u, dt); return; }
    if (!u.goal || u.goalRef !== r) { setGoal(u, r.dock.x, r.dock.z); u.goalRef = r; }
    const st = follow(u, dt, 2.5);
    if (st) driveVeh(u, st[0], st[1], st[2], dt); else { brake(u, dt); if (Math.hypot(r.dock.x - u.p.x, r.dock.z - u.p.z) < 4.5) { u.hs = 'unload'; u.unloadWait = 0; } else { clearGoal(u); } }
  } else if (u.hs === 'unload') {
    brake(u, dt);
    if (t === 'unloaded' || u.carry <= 0) { u.hs = 'toField'; clearGoal(u); u.goalRef = null; }
    else if ((u.unloadWait = (u.unloadWait || 0) + dt) > 4) { u.hs = 'toRef'; clearGoal(u); }   // not actually docked: drive in again
  }
}

/* ---------- combat ---------- */
// artillery (ADR 0032): enemy units your side can see right now, or structures it has spotted, between the minimum
// and maximum range. No line of sight needed: the spotting is someone else's job
function findIndirect(u, W, team) {
  const o = u.sq ? u.sq.order : null, fav = o && o.type === 'attack' ? o.tgt : null, pref = W.pref;
  let best = null, bd = 1e9;
  const consider = (t, d, k) => { if (d < W.minRange || d > W.range) return; let s = d * pref[k]; if (t === fav || t.sq === fav?.sq) s *= 0.2; if (t.isBuilding && t.B.weapon) s *= 0.6; if (s < bd) { bd = s; best = t; } };
  for (const e of G.units) if (e.alive && foe(e.team, team) && visibleTo(team, e.p.x, e.p.z)) consider(e, dxz(e.p, u.p), e.kind === 'veh' ? 'veh' : 'inf');
  for (const b of G.buildings) if (b.alive && foe(b.team, team) && b.spotted[side(team)] && !(b.spare && b.spare.team === team && G.time < b.spare.until)) consider(b, dxz(b, u.p), 'bld');
  return best;
}
function findTarget(u, from, W, team) {
  if (W.arc) return findIndirect(u, W, team);
  const o = u.sq ? u.sq.order : null, fav = o && o.type === 'attack' ? o.tgt : null, c = [];
  const pref = W.pref || { inf: 1, veh: 1.15, bld: 1.6 };
  for (const e of G.units) {
    if (!e.alive || !foe(e.team, team)) continue;
    let d = dxz(e.p, from); if (d > W.range) continue;
    d *= pref[e.kind === 'veh' ? 'veh' : 'inf']; if (e.sq === fav?.sq) d *= 0.5; if (e === G.P) d *= 0.85; c.push([d, e]);
  }
  for (const b of G.buildings) {
    if (!b.alive || !foe(b.team, team)) continue;
    if (b.spare && b.spare.team === team && G.time < b.spare.until) continue;   // our engineers are about to capture it (AI, ADR 0030)
    let d = dxz(b, from) - b.r; if (d > W.range) continue;
    d = Math.max(1, d) * pref.bld + 8; if (b === fav) d *= 0.2; c.push([d, b]);
  }
  c.sort((a, b) => a[0] - b[0]);
  const eye = u.isBuilding ? 4 : 1.6;
  for (let i = 0; i < Math.min(4, c.length); i++) { const t = c[i][1]; if (los(from, tpos3(t), t.isBuilding ? t : null, eye, t.isBuilding ? 2 : 1.3)) return t; }
  return null;
}
export function muzzle(u) {
  if (u.isBuilding) { const [fx, fz] = fwd(u.h); return V(u.x + fx * 2, u.y + 4.3, u.z + fz * 2); }
  if (u.kind === 'veh') { const [fx, fz] = fwd(u.th), L = u.type === 'tank' ? 4.9 : u.type === 'arty' ? 5.6 : u.type === 'apc' ? 1.8 : 1.6; return V(u.p.x + fx * L, u.p.y + (u.type === 'apc' ? 2.65 : u.type === 'arty' ? 2.3 : 1.95) + Math.sin(u.pitch || 0) * L, u.p.z + fz * L); }
  // infantry: the muzzle point of the role's weapon, carried by the aiming rig (pitch, then heading)
  const [mx, my, mz] = MUZZLE[u.type], p = u.aimPitch || 0, cp = Math.cos(p), sp = Math.sin(p);
  const y = my * cp + mz * sp, z = -my * sp + mz * cp, ch = Math.cos(u.h), sh = Math.sin(u.h);
  return V(u.p.x + mx * ch + z * sh, u.p.y + SHOULDER_Y + y, u.p.z - mx * sh + z * ch);
}
function combat(u, dt) {
  if (!u.W) return;
  const W = u.W;
  u.cool -= dt; if (u.rl > 0) { u.rl -= dt; if (u.rl <= 0) { u.rl = 0; u.mag = W.mag; } }
  // hold fire: no shooting unless the squad was ordered to attack something (an ambush waits for your word)
  if (u.sq.stance === 'hold' && u !== G.P && !(u.sq.order && u.sq.order.type === 'attack')) { u.tgt = null; return; }
  u.scan -= dt;
  if (u.scan <= 0) { u.scan = 0.35 + R() * 0.2; u.tgt = findTarget(u, u.p, W, u.team); }
  const t = u.tgt, isVeh = u.kind === 'veh';
  let want = isVeh ? u.h : (u.spd > 0.2 ? u.mh : u.h);
  if (t) {
    if (!t.alive) u.tgt = null;
    else {
      const tp = tpos3(t), dx = tp.x - u.p.x, dz = tp.z - u.p.z, d = tdist(u.p, t);
      if (d > W.range * 1.08) u.tgt = null;
      else {
        want = Math.atan2(dx, dz);
        if (!isVeh) { const ap = aimPoint(t); u.aimPitch = lerp(u.aimPitch || 0, Math.atan2(ap.y - (u.p.y + SHOULDER_Y), Math.max(1, d)), 1 - Math.exp(-8 * dt)); }
        const aimH = isVeh ? u.th : u.h;
        if (W.arc) { u.pitch = lerp(u.pitch || 0, 0.22 + 0.55 * d / W.range, 1 - Math.exp(-3 * dt)); if (u.spd > 0.3 || d < W.minRange) return; }   // artillery fires only when stopped
        if (Math.abs(wrapA(want - aimH)) < (W.proj ? 0.08 : 0.25) && u.cool <= 0 && u.rl <= 0) fireAt(u, t, d);
      }
    }
  }
  if (isVeh) u.th += clamp(wrapA(want - u.th), -2.6 * dt, 2.6 * dt);
  else u.h += clamp(wrapA(want - u.h), -7 * dt, 7 * dt);
}
/* ---------- suppression and cover (ADR 0025) ---------- */
export const pinned = u => u.kind === 'inf' && u !== G.P && (u.sup || 0) >= COMBAT.pinnedAt;
// rounds landing near enemy infantry suppress them, more the closer they land
export function suppressAt(pos, r, amt, src) {
  if (!amt) return;
  for (const e of G.units) {
    if (!e.alive || e.kind !== 'inf' || !foe(e.team, src.team)) continue;
    const d = Math.hypot(e.p.x - pos.x, e.p.z - pos.z); if (d > r) continue;
    e.sup = Math.min(1, (e.sup || 0) + amt * (1 - 0.5 * d / r)); e.supT = G.time;
    const s = src.isBuilding ? src : src.p; e.supFrom = { x: s.x, z: s.z };
  }
}
const COVER = { rock: true, sandbag: true };
// is there a rock or sandbag within reach of t, on the side facing `from`?
export function inCover(t, from) {
  let c = false;
  eachObs(t.p.x, t.p.z, o => {
    if (c || !COVER[o.kind]) return;
    const dx = o.x - t.p.x, dz = o.z - t.p.z, d = Math.hypot(dx, dz); if (d - o.r > COMBAT.coverDist) return;
    const fx = from.x - t.p.x, fz = from.z - t.p.z, fd = Math.hypot(fx, fz) || 1;
    if ((dx * fx + dz * fz) / ((d || 1) * fd) > 0.42) c = true;   // within about 65 degrees of the line to the shooter
  });
  return c;
}
// a pinned soldier picks the nearest rock or sandbag and gets behind it, relative to whoever is shooting
function findCover(u) {
  const from = u.supFrom; if (!from) return null;
  let best = null, bd = COMBAT.coverSeek;
  eachObs(u.p.x, u.p.z, o => {
    if (!COVER[o.kind]) return;
    const ax = o.x - from.x, az = o.z - from.z, al = Math.hypot(ax, az) || 1, k = o.r + u.radius + 0.35;
    const x = o.x + ax / al * k, z = o.z + az / al * k, d = Math.hypot(x - u.p.x, z - u.p.z);
    if (d < bd) { bd = d; best = { x, z }; }
  });
  return best;
}
// hit-chance formula is mirrored in tools/gen-docs.mjs (hitChance) for the DPS tables, keep them in sync (ADR 0016/0018)
export function fireAt(u, t, d) {
  const W = u.W;
  u.cool = carry(u.cool) + W.rof * rr(0.95, 1.25) * fireFactor(u.team) * (pinned(u) ? COMBAT.pinnedFire : 1);
  if (W.mag < 900 && --u.mag <= 0) { if (W.reload > 0) u.rl = W.reload; else u.mag = W.mag; }
  const moving = u.spd > 0.4, cls = tclass(t);
  let ch = W.acc * (1 - 0.45 * d / W.range) * (moving ? 0.7 : 1) * (u.inside ? TRANSPORT.portAcc : 1) * (t === G.P ? 0.55 : 1) * (cls === 'bld' ? 1.8 : cls === 'veh' ? 1.25 : 1);
  if (t.kind === 'inf' && inCover(t, u.isBuilding ? u : u.p)) ch *= 1 - COMBAT.coverReduce;
  ch = Math.min(0.95, ch);
  if (W.arc) {   // shells scatter with distance; a shell landing on the target hits it, the rest is splash
    const tp = tpos3(t), sc = d * W.scatter * Math.sqrt(R()), a = R() * TAU;
    const x = tp.x + Math.cos(a) * sc, z = tp.z + Math.sin(a) * sc, to = V(x, groundY(x, z) + 0.2, z);
    const onIt = t.isBuilding ? Math.hypot(t.x - x, t.z - z) < t.r : Math.hypot(t.p.x - x, t.p.z - z) < (t.kind === 'veh' ? t.radius : 0.8);
    launch(u, W, muzzle(u), to, onIt ? t : null, W.dmg * vsOf(W, t) * dmgMult(u) * rr(0.9, 1.1)); return;
  }
  const hit = R() < ch, from = muzzle(u), to = aimPoint(t);
  if (!hit) { to.x += rr(-1.8, 1.8); to.y += rr(-1, 1.4); to.z += rr(-1.8, 1.8); }
  const dmg = W.dmg * vsOf(W, t) * dmgMult(u) * rr(0.85, 1.15);
  launch(u, W, from, to, hit ? t : null, dmg);
}
// shared by AI and player: tracer or projectile
export function launch(u, W, from, to, hitT, dmg) {
  if (W.arc && G.aiDebug) (G.aiLog = G.aiLog || []).push(`${Math.round(G.time)} T${u.team} shell`);   // soak statistics only
  u.flash = 0.06; u.recoil = 1;
  const power = W.proj ? 2.2 : u.kind === 'veh' || u.isBuilding ? 1.3 : 1;
  muzzleLight(from, power); shot(from, to.clone().sub(from).normalize(), power);
  sound(from, W.proj === 'rocket' ? 'rocket' : W.proj === 'shell' ? 'cannon' : u.type || 'rifle', u === G.P);
  if (W.proj) {
    const dir = to.clone().sub(from), len = dir.length(); dir.normalize();
    const m = projMesh(W.proj); m.position.copy(from); m.lookAt(to);
    G.projectiles.push({ m, from, to, dir, len, t: 0, speed: W.speed, hitT, dmg, base: W.dmg * dmgMult(u), W, src: u, team: u.team, trail: 0 });
  } else {
    tracer(from, to, u.team, u === G.P);
    suppressAt(to, COMBAT.supRadius, W.sup, u);
    if (hitT) { impact(to, tclass(hitT)); damage(hitT, dmg, u); }
    else if (u === G.P) impact(to, G.lastHitSurface || 'ground');
    else if (Math.random() < 0.35) impact(V(to.x, groundY(to.x, to.z) + 0.05, to.z), 'ground');
  }
}
// where a projectile is `t` metres along its flight (a howitzer shell follows a parabola)
function placeProj(pr, t) {
  pr.m.position.copy(pr.from).addScaledVector(pr.dir, Math.min(t, pr.len));
  if (pr.W.arc) { const f = Math.min(1, t / pr.len); pr.m.position.y += 4 * pr.len * 0.3 * f * (1 - f); }
}
function updateProjectiles(dt) {
  for (let i = G.projectiles.length - 1; i >= 0; i--) {
    const pr = G.projectiles[i];
    pr.t += pr.speed * dt;
    placeProj(pr, pr.t);
    if (pr.W.proj === 'rocket') for (let end = Math.min(pr.t, pr.len); pr.trail < end; pr.trail += 0.9) smoke(V().copy(pr.from).addScaledVector(pr.dir, pr.trail), 0.35);   // evenly along the flight, however fast it goes
    if (pr.t >= pr.len) {
      dropMesh(pr.m); G.projectiles.splice(i, 1);
      const sp = pr.W.splash || 0;
      if (pr.hitT && pr.hitT.alive) damage(pr.hitT, pr.dmg, pr.src, sp ? pr.to : null);
      explosion(pr.to, pr.W.arc ? 1.7 : pr.W.proj === 'shell' ? 0.9 : 0.6);
      if (sp && pr.W.splashBld) for (const b of G.buildings) {   // artillery splash reaches structures too
        if (!b.alive || !foe(b.team, pr.team) || b === pr.hitT) continue;
        const d = Math.max(0, Math.hypot(b.x - pr.to.x, b.z - pr.to.z) - b.r); if (d < sp) damage(b, pr.base * 0.5 * (1 - d / sp) * pr.W.vs.bld, pr.src);
      }
      suppressAt(pr.to, (pr.W.splash || 1.5) * 2, pr.W.sup, pr.src);
      if (sp) for (const e of G.units) {
        if (!e.alive || !foe(e.team, pr.team) || e === pr.hitT) continue;
        const d = e.p.distanceTo(pr.to); if (d < sp) damage(e, pr.base * 0.5 * (1 - d / sp) * pr.W.vs[tclass(e)], pr.src, pr.to);
      }
    }
  }
}

/* ---------- buildings: construction, production, towers ---------- */
// structure repair (the Repair toggle): costs credits per health point, stops when full, pauses when you can't pay
function repairStructure(b, dt) {
  if (!b.repairing || b.built < 1) return;
  if (b.hp >= b.maxhp) { b.repairing = false; b.repairStalled = false; return; }
  const pl = G.players[b.team], amt = Math.min(b.maxhp * ECON.structRepairRate * dt, b.maxhp - b.hp), cost = amt * ECON.repairCost;
  if (pl.credits < cost) { b.repairStalled = true; return; }
  pl.credits -= cost; b.hp += amt; b.repairStalled = false;
}
function buildingTick(b, dt) {
  repairStructure(b, dt);
  const pl = G.players[b.team], pf = pl.power.f;   // power factor: 1, or POWER.short when the team is short
  if (b.built < 1) {
    b.built = Math.min(1, b.built + dt * pf / b.B.time);
    b.hp = Math.min(b.maxhp, b.hp + b.maxhp * 0.9 * dt * pf / b.B.time);
    syncBuilding(b);
    if (b.built >= 1) finishBuilding(b);
    return;
  }
  // production / upgrade / research queue
  const q = b.queue[0];
  if (q) {
    if (q.pop && pop(b.team) - q.pop >= ECON.popCap) { q.blocked = true; }
    else {
      q.blocked = false;
      const sp = b.B.lvlSpeed ? b.B.lvlSpeed[b.lvl - 1] : 1;
      q.t += dt * sp * pf;
      if (q.t >= q.time) { b.queue.shift(); complete(b, q); }
    }
  }
  // towers
  if (b.B.weapon) {
    const W = b.W || (b.W = { ...b.weaponBase, range: 0 });
    const base = b.weaponBase; W.range = base.range * (b.B.lvlRange[b.lvl - 1]);
    b.cool -= dt * pf; b.scan -= dt;
    if (b.scan <= 0) { b.scan = 0.4; b.tgt = findTarget(b, b, W, b.team); }
    const t = b.tgt;
    if (t && (!t.alive || tdist(b, t) > W.range * 1.05)) b.tgt = null;
    if (b.tgt) {
      const tp = tpos3(b.tgt), want = Math.atan2(tp.x - b.x, tp.z - b.z);
      b.h += clamp(wrapA(want - b.h), -3 * dt, 3 * dt);
      if (Math.abs(wrapA(want - b.h)) < 0.1 && b.cool <= 0) {
        b.cool = carry(b.cool) + W.rof * rr(0.95, 1.15);
        const d = tdist(b, b.tgt), cls = tclass(b.tgt);
        const ch = Math.min(0.95, W.acc * (1 - 0.4 * d / W.range) * (cls === 'veh' ? 1.25 : cls === 'bld' ? 1.8 : 1) * (b.tgt === G.P ? 0.6 : 1));
        const hit = R() < ch, to = aimPoint(b.tgt); if (!hit) { to.x += rr(-2, 2); to.z += rr(-2, 2); to.y += rr(-1, 1); }
        launch(b, W, muzzle(b), to, hit ? b.tgt : null, W.dmg * vsOf(W, b.tgt) * dmgMult(b) * rr(0.9, 1.1));
      }
    }
    if (b.m.head) b.m.head.rotation.y = b.h - b.rot;
  }
}
function complete(b, q) {
  const pl = G.players[b.team];
  if (q.kind === 'squad' || q.kind === 'veh') {
    const sq = q.kind === 'squad' ? spawnSquad(b.team, q.key, b.exit.x, b.exit.z, b.rot) : spawnVehicle(b.team, q.key, b.exit.x, b.exit.z, b.rot);
    if (q.key !== 'harvester') sq.order = { type: 'move', x: b.rally.x + rr(-4, 4), z: b.rally.z + rr(-4, 4) };
    if (b.team === 0) alert((q.kind === 'squad' ? SQUADS[q.key].name : VEHICLES[q.key].name) + ' ready: ' + sq.call, 'good', b.x, b.z, ['Unit ready', 4]);
    sq.fresh = true;
  } else if (q.kind === 'upgrade') {
    applyLevel(b);
    if (b.team === 0) toast(b.B.name + ' upgraded to level ' + b.lvl, 'good');
  } else if (q.kind === 'research') {
    pl.research[q.key] = true; delete pl.researching[q.key];
    if (q.key === 'infArmor') for (const u of G.units) if (u.alive && u.team === b.team && u.kind === 'inf') { u.maxhp *= RESEARCH.infArmor.mult; u.hp *= RESEARCH.infArmor.mult; }
    if (q.key === 'vehArmor') for (const u of G.units) if (u.alive && u.team === b.team && u.kind === 'veh') { u.maxhp *= RESEARCH.vehArmor.mult; u.hp *= RESEARCH.vehArmor.mult; }
    if (b.team === 0) toast(RESEARCH[q.key].name + ' researched', 'good');
  }
}
// queue an item; returns '' or a reason
// why this structure can't queue that item right now ('' if it can). The command card and enqueue() both ask this,
// so a button never looks available when the queue would refuse it, or the other way round
export function canEnqueue(b, kind, key) {
  const pl = G.players[b.team];
  if (!b.alive || b.built < 1) return 'Not ready';
  if (b.queue.length >= 5) return 'Queue full';
  let cost = 0, popc = 0;
  if (kind === 'squad') { const S = SQUADS[key]; if (S.req && !meets(b.team, S.req)) return reqText(S.req); cost = S.cost; popc = S.roster.length; }
  else if (kind === 'veh') { const Vt = VEHICLES[key]; if (Vt.req && !meets(b.team, Vt.req)) return reqText(Vt.req); cost = Vt.cost; popc = Vt.pop; }
  else if (kind === 'upgrade') { const u = upgradeCost(b); if (!u) return 'Max level'; if (b.queue.some(q => q.kind === 'upgrade')) return 'Already upgrading'; cost = u.cost; }
  else if (kind === 'research') { if (pl.research[key]) return 'Already researched'; if (pl.researching[key]) return 'Researching'; cost = RESEARCH[key].cost; }
  if (popc && pop(b.team) + popc > ECON.popCap) return 'Army is at the population cap';
  if (pl.credits < cost) return 'Not enough credits';
  return '';
}
export function enqueue(b, kind, key) {
  const why = canEnqueue(b, kind, key); if (why) return why;
  const pl = G.players[b.team];
  let cost, time, popc = 0;
  if (kind === 'squad') { const S = SQUADS[key]; cost = S.cost; time = S.time; popc = S.roster.length; }
  else if (kind === 'veh') { const Vt = VEHICLES[key]; cost = Vt.cost; time = Vt.time; popc = Vt.pop; }
  else if (kind === 'upgrade') { const u = upgradeCost(b); cost = u.cost; time = u.time; }
  else if (kind === 'research') { cost = RESEARCH[key].cost; time = RESEARCH[key].time; pl.researching[key] = true; }
  pl.credits -= cost;
  b.queue.push({ kind, key, cost, time, t: 0, pop: popc, paid: true });
  return '';
}
export function cancelQueue(b, i) {
  const q = b.queue[i]; if (!q) return;
  b.queue.splice(i, 1); G.players[b.team].credits += q.cost;
  if (q.kind === 'research') delete G.players[b.team].researching[q.key];
}
export function meets(team, req) { return G.buildings.some(b => b.alive && b.team === team && b.type === req.b && b.built >= 1 && b.lvl >= req.lvl); }
export const reqText = req => 'Needs ' + BUILDINGS[req.b].name.toLowerCase() + ' level ' + req.lvl;

/* ---------- world systems ---------- */
function separate() {
  const A = G.units.filter(u => u.alive);
  for (let i = 0; i < A.length; i++) {
    const a = A[i];
    for (let j = i + 1; j < A.length; j++) {
      const b = A[j], dx = b.p.x - a.p.x, dz = b.p.z - a.p.z, rr = a.radius + b.radius + 0.2, d2 = dx * dx + dz * dz;
      if (d2 < rr * rr && d2 > 1e-6) {
        const d = Math.sqrt(d2), k = (rr - d) / d * 0.5;
        let wa = a === G.P ? 0.15 : a.kind === 'veh' ? 0.3 : 1, wb = b === G.P ? 0.15 : b.kind === 'veh' ? 0.3 : 1;
        if (a.kind === 'veh' && b.kind !== 'veh') { wa = 0.05; wb = 1; } else if (b.kind === 'veh' && a.kind !== 'veh') { wb = 0.05; wa = 1; }
        a.p.x -= dx * k * wa; a.p.z -= dz * k * wa; b.p.x += dx * k * wb; b.p.z += dz * k * wb;
      }
    }
  }
  for (const a of A) {
    eachObs(a.p.x, a.p.z, o => { if (o.gate === side(a.team)) return; const dx = a.p.x - o.x, dz = a.p.z - o.z, d = Math.hypot(dx, dz), m = o.r + a.radius; if (d < m && d > 1e-4) { a.p.x = o.x + dx / d * m; a.p.z = o.z + dz / d * m; if (a.kind === 'veh') a.vel *= 0.9; } });
    // water and cliffs (ADR 0039): paths avoid them, but a unit you drive can push into them; slide along the edge instead
    // (the unit you drive gets the exact edge; everyone else follows paths through clear 2 m nav cells)
    const stop = a === G.P ? terrainBlocked : groundBlocked;
    if (a.qx !== undefined && stop(a.p.x, a.p.z) && !stop(a.qx, a.qz)) {
      if (!stop(a.qx, a.p.z)) a.p.x = a.qx; else if (!stop(a.p.x, a.qz)) a.p.z = a.qz; else { a.p.x = a.qx; a.p.z = a.qz; }
      if (a.kind === 'veh') a.vel *= 0.3;
    }
    a.p.x = clamp(a.p.x, -EDGE, EDGE); a.p.z = clamp(a.p.z, -EDGE, EDGE); a.p.y = groundY(a.p.x, a.p.z);
  }
}
// a point's income goes to its side, split evenly between the commanders still standing (1v2, ADR 0042)
function paySide(sd, amt) {
  const live = G.players.filter(pl => side(pl.team) === sd && !pl.defeated), n = live.length || 1;
  for (const pl of live) pl.credits += amt / n;
}
function capture(dt) {
  for (const p of POINTS) {
    let c0 = 0, c1 = 0;
    for (const u of G.units) if (u.alive && u.kind === 'inf' && dxz(u.p, p) < 10) { if (side(u.team)) c1++; else c0++; }   // points belong to sides
    const r = ECON.captureRate;
    if (c0 && !c1) p.prog = Math.min(1, p.prog + dt * r * Math.min(c0, 4));
    else if (c1 && !c0) p.prog = Math.max(-1, p.prog - dt * r * Math.min(c1, 4));
    else if (!c0 && !c1 && p.own < 0) p.prog *= 1 - dt * 0.05;
    const was = p.own;
    if (p.prog >= 1) p.own = 0; else if (p.prog <= -1) p.own = 1; else if ((p.own === 0 && p.prog <= 0) || (p.own === 1 && p.prog >= 0)) p.own = -1;
    if (was !== p.own) { if (p.own === 0) toast('Point ' + p.n + ' captured: +' + ECON.pointIncome + ' credits/s', 'good'); else if (p.own === 1) toast('Enemy took point ' + p.n, 'bad'); else toast('Point ' + p.n + ' neutralised'); }
    if (p.own >= 0) { paySide(p.own, ECON.pointIncome * dt); p.acc = (p.acc || 0) + ECON.pointIncome * dt; }
    const c = p.own < 0 ? 0xf2e6cc : TEAM[p.own].color;
    p.ring.material.color.setHex(c); p.disc.material.color.setHex(Math.abs(p.prog) > 0.02 ? TEAM[p.prog > 0 ? 0 : 1].color : 0xf2e6cc);
    p.disc.material.opacity = 0.1 + Math.abs(p.prog) * 0.16; p.flag.material.color.setHex(c); p.flag.position.y = p.y + 1.5 + Math.abs(p.prog) * 5.8; p.flag.rotation.y = Math.sin(G.time * 2 + p.x) * 0.25;
  }
}
// a wreck's darkened material, one per source material (instanced parts leave their pools first, ADR 0034)
const BURNT = new Map();
const burnt = m => { let b = BURNT.get(m); if (!b) { b = m.clone(); b.onBeforeCompile = m.onBeforeCompile; b.customProgramCacheKey = m.customProgramCacheKey; b.color.multiplyScalar(0.3); BURNT.set(m, b); BURNT.set(b, b); } return b; };
let spotT = 0, oreT = 0;
// what each side can see (grid fog, ADR 0032): every 0.3 s each side stamps its sight into its grid. Your side's grid
// drives what you see (seen/known) and the fog drawn on the ground; both sides remember enemy structures they've spotted
// (b.spotted[team]), which is all the AI may plan with (ADR 0028)
function spotting(dt) {
  spotT -= dt; if (spotT > 0) return; spotT = 0.3;
  for (const t of [0, 1]) {   // sides (ADR 0042)
    stamp(t);
    if (t === 0) for (const e of G.units) if (e.alive && side(e.team) === 1) e.seen = visibleTo(0, e.p.x, e.p.z);
    for (const b of G.buildings) if (b.alive && side(b.team) !== t && !b.spotted[t] && visibleTo(t, b.x, b.z, b.r)) b.spotted[t] = true;
    if (t === 0) for (const b of G.buildings) if (b.alive && side(b.team) === 1) { b.seen = visibleTo(0, b.x, b.z, b.r); if (b.seen) b.known = true; }
  }
  refreshFogTexture();
}
// walk cycle with knees, low-ready vs raised weapon, aim pitch, recoil and hit flinch
function animateSoldier(u, m, dt) {
  const k = Math.min(1, u.spd / 4);
  if (u.spd > 0.3) u.walk += dt * u.spd * 2.3;
  const w = u.walk, sw = k > 0.05 ? 1 : 0;
  m.thL.rotation.x = lerp(m.thL.rotation.x, Math.sin(w) * 0.6 * k * sw, 1 - Math.exp(-14 * dt));
  m.thR.rotation.x = lerp(m.thR.rotation.x, -Math.sin(w) * 0.6 * k * sw, 1 - Math.exp(-14 * dt));
  m.shL.rotation.x = lerp(m.shL.rotation.x, Math.max(0, Math.sin(w + 1.3)) * 1.0 * k * sw, 1 - Math.exp(-14 * dt));
  m.shR.rotation.x = lerp(m.shR.rotation.x, Math.max(0, -Math.sin(w + 1.3)) * 1.0 * k * sw, 1 - Math.exp(-14 * dt));
  m.body.position.y = HIP_Y + Math.abs(Math.cos(w)) * 0.045 * k - 0.02 * k;
  u.recoil = Math.max(0, (u.recoil || 0) - dt * 9);
  u.flinch = Math.max(0, (u.flinch || 0) - dt * 4);
  m.body.rotation.x = 0.1 * k - u.recoil * 0.04;
  m.body.rotation.z = Math.sin(u.flinch * 22) * 0.09 * u.flinch;
  // raise the weapon when engaging or controlled, otherwise carry it at low ready
  const engaged = u === G.P || u.tgt || u.flash > -1.5;
  u.ready = lerp(u.ready || 0, engaged ? 1 : 0, 1 - Math.exp(-6 * dt));
  m.rig.rotation.x = lerp(0.55, -(u.aimPitch || 0), u.ready) - u.recoil * 0.12;
  m.rig.rotation.y = lerp(0.35, 0, u.ready);
  m.rig.position.z = -u.recoil * 0.06;
}
export function syncUnit(u, dt, alpha = 1) {
  const m = u.m, g = m.g;
  let x = u.p.x, y = u.p.y, z = u.p.z, h = u.h, th = u.th;
  // between ticks: part of the way from the last tick's pose (not across a jump, like leaving an APC)
  if (alpha < 1 && u.alive && u.qx !== undefined && Math.abs(x - u.qx) + Math.abs(z - u.qz) < 8) {
    x = lerp(u.qx, x, alpha); y = lerp(u.qy, y, alpha); z = lerp(u.qz, z, alpha);
    h = u.qh + wrapA(h - u.qh) * alpha; th = u.qth + wrapA(th - u.qth) * alpha;
  }
  (u.rp || (u.rp = V())).set(x, y, z);   // where it's drawn: the camera and HUD follow this
  g.position.set(x, y, z); g.rotation.y = h;
  if (u.alive) {
    if (u.kind === 'inf') animateSoldier(u, m, dt);
    else {
      // follow terrain pitch
      const [fx, fz] = fwd(h), L = 2;
      const yf = groundY(x + fx * L, z + fz * L), yb = groundY(x - fx * L, z - fz * L);
      g.rotation.x = -Math.atan2(yf - yb, 2 * L); g.position.y = (yf + yb) / 2;
      for (const w of m.wheels) w.rotation.x += u.vel * dt * m.roll;
      if (m.turret) m.turret.rotation.y = th - h;
      if (m.barrel) m.barrel.rotation.x = -u.pitch;
      if (m.fill) m.fill.scale.y = Math.max(0.01, u.carry / ECON.harvesterLoad);
      if (u.hp < u.maxhp * 0.35 && Math.random() < dt * 3) smoke(V(u.p.x, u.p.y + 2, u.p.z), 0.7);
    }
    m.ant.visible = u.kind === 'inf' ? u === u.sq.leader && u.sq.units.length > 1 : false;
    m.ring.visible = G.mode === 'cmd' && u.sq.sel;
    if (m.fl) { if (u.flash > 0 && !m.fl.visible) { m.fl.rotation.z = Math.random() * 6.28; m.fl.scale.multiplyScalar(0); m.fl.scale.setScalar((u.kind === 'veh' ? (u.type === 'tank' ? 4 : 1.6) : u.type === 'rocket' ? 1.8 : 1) * (0.8 + Math.random() * 0.5)); } m.fl.visible = u.flash > 0; }
    u.flash -= dt;
    g.visible = !(u === G.P && G.mode === 'fp' && G.trans > 0.55 && u.kind === 'inf') && (u.team === 0 || u.seen || (!!G.P && dxz(u.p, G.P.p) < 95));
  } else {
    u.vd = (u.vd || 0) + dt; m.ring.visible = false; if (m.fl) m.fl.visible = false; m.ant.visible = false;
    if (u.kind === 'inf') deathPoseInf(u, g, dt);
    else { deathPoseVeh(u, m, g); if (!u.burnt) { u.burnt = true; detach(g, burnt); } g.traverse(o => { if (o.isMesh && o.material.color && !o.userData.burnt) { o.material = burnt(o.material); o.userData.burnt = true; } }); if (u.vd < 8 && Math.random() < dt * 14) burn(V(u.p.x, u.p.y + 1.3, u.p.z), 1.5 * Math.min(1, (8.5 - u.vd) / 3)); if (u.vd > 9) g.position.y -= (u.vd - 9) * 0.5; }
  }
}
// soldiers going down (ADR 0036): turn into the fall, drop on back or front, or get thrown by a blast
function deathPoseInf(u, g, dt) {
  const d = u.die || { h: u.h, dir: -1, roll: 0 };
  if (u.vh === undefined) u.vh = u.h;   // the pose turns its own copy: the unit's heading is simulation state (ADR 0037)
  u.vh += wrapA(d.h - u.vh) * (1 - Math.exp(-16 * dt)); g.rotation.y = u.vh;
  let k = Math.min(1, u.vd * 2.2), y0 = u.p.y;
  if (d.toss) {
    const t = Math.min(u.vd, d.toss.T), x = u.p.x + d.toss.vx * t, z = u.p.z + d.toss.vz * t;
    k = Math.min(1, u.vd / d.toss.T);
    const gy = groundY(x, z); y0 = gy;
    g.position.set(x, lerp(u.p.y, gy, t / d.toss.T) + Math.max(0, d.toss.vy * t - 8 * t * t), z);
    if (u.vd >= d.toss.T && !d.toss.landed) { d.toss.landed = true; dust(V(x, gy + 0.2, z), 0.5); }
  }
  g.rotation.x = d.dir * k * Math.PI / 2 * 0.97; g.rotation.z = d.roll * k;
  if (u.vd > 6) g.position.y = y0 - (u.vd - 6) * 0.7;
}
// vehicles: a jolt as it brews up, and sometimes a tank's turret goes up and comes down askew
function deathPoseVeh(u, m, g) {
  const d = u.die; if (!d) return;
  if (d.jolt) { const t = u.vd; g.position.y += Math.max(0, Math.sin(Math.min(1, t * 2.5) * Math.PI)) * d.jolt; g.rotation.z = d.tilt * Math.min(1, t * 3); }
  if (d.pop && m.turret) {
    if (d.pop.y0 === undefined) { d.pop.y0 = m.turret.position.y; d.pop.x0 = m.turret.position.x; d.pop.z0 = m.turret.position.z; }
    const T = 2 * d.pop.vy / 16, t = Math.min(u.vd, T), f = t / T;
    m.turret.position.set(d.pop.x0 + d.pop.dx * f, d.pop.y0 + Math.max(0, d.pop.vy * t - 8 * t * t), d.pop.z0 + d.pop.dz * f);
    m.turret.rotation.x = d.pop.rx * f; m.turret.rotation.z = d.pop.rz * f;
  }
}
function buildingVisual(b, dt) {
  const m = b.m;
  m.g.visible = b.team === 0 || b.known || G.auto || b.dead > 0;   // enemy structures appear once you've found them (ADR 0032)
  m.ring.visible = G.selB === b;
  if (m.fl) { b.flash = (b.flash || 0) - dt; m.fl.visible = b.flash > 0; }
  // gates slide open while any of their own side's units are close, and shut again after
  if (m.doors && b.alive) {
    let near = false; for (const u of G.units) if (u.alive && !foe(u.team, b.team) && Math.abs(u.p.x - b.x) < 9 && Math.abs(u.p.z - b.z) < 9 && Math.hypot(u.p.x - b.x, u.p.z - b.z) < 8) { near = true; break; }
    b.open = clamp((b.open || 0) + (near ? 2 : -1.2) * dt, 0, 1);
    m.doors.forEach((d, i) => { d.position.x = (i ? 1 : -1) * (1.75 + b.open * 2.4); });
  }
  if (m.glow && b.alive) { const on = supplyOf(b) / (b.B.supply * (b.B.lvlPower ? b.B.lvlPower[b.lvl - 1] : 1)); m.glow.material.color.setHex(on >= 1 ? 0x7fe3ff : on > 0 ? 0x3c7a8c : 0x1d2a30); }
  if (b.alive && b.built >= 1 && b.hp < b.maxhp * 0.4) { b.smokeT -= dt; if (b.smokeT <= 0) { b.smokeT = 0.25; smoke(V(b.x + rand(-b.r, b.r) * 0.5, b.y + b.B.h, b.z + rand(-b.r, b.r) * 0.5), 1.4); if (b.hp < b.maxhp * 0.2) burn(V(b.x + rand(-b.r, b.r) * 0.4, b.y + b.B.h * 0.8, b.z + rand(-b.r, b.r) * 0.4), 1.1); } }
  if (!b.alive) { b.vd = (b.vd || 0) + dt; m.g.position.y = b.y - b.vd * (b.sold ? 2 : 1.4); }
}

// vehicles near one of their own finished factories slowly repair (free; the structure repair toggle will cost credits)
let repT = 0;
// for save and load (ADR 0044): the simulation's own timers
export const simTimers = () => ({ spotT, oreT, repT });
export function setSimTimers(t) { ({ spotT, oreT, repT } = t); }
function repairVehicles(dt) {
  repT -= dt; if (repT > 0) return; repT = 0.5;
  for (const u of G.units) {
    if (!u.alive || u.kind !== 'veh' || u.hp >= u.maxhp) continue;
    if (G.buildings.some(b => b.alive && b.team === u.team && b.type === 'factory' && b.built >= 1 && dxz(b, u.p) < ECON.repairRange + b.r)) u.hp = Math.min(u.maxhp, u.hp + u.maxhp * ECON.repairRate * 0.5);
  }
}
/* ---------- fixed timestep (ADR 0037) ---------- */
// sim() runs at a fixed 30 Hz. Before each tick, remember where everything was, so a frame drawn between two ticks can
// place it part of the way along (renderSync)
export const TICK = 1 / 30;
export function snapshot() {
  for (const u of G.units) { u.qx = u.p.x; u.qy = u.p.y; u.qz = u.p.z; u.qh = u.h; u.qth = u.th; }
  for (const pr of G.projectiles) pr.qt = pr.t;
}
// once per drawn frame: units, buildings and shells placed `alpha` of the way from the last tick to the current one.
// dt is the frame's own time, for animation only; nothing here may change the outcome of the match
// a weapon that came off cooldown part-way through a tick keeps the remainder, so fire rates hold exactly at 30 Hz
// instead of rounding up to whole ticks (a 0.1 s machine gun would otherwise fire every 0.133 s); a weapon that has sat
// idle starts from zero, so it can't bank shots
export const carry = cool => (cool > -TICK ? cool : 0);
export function renderSync(alpha, dt) {
  for (const u of G.units) syncUnit(u, dt, alpha);
  for (const b of G.buildings) buildingVisual(b, dt);
  for (const pr of G.projectiles) placeProj(pr, pr.qt === undefined ? pr.t : lerp(pr.qt, pr.t, alpha));
}
export function sim(dt) {
  G.time += dt; G.tick = (G.tick || 0) + 1;
  for (const u of G.units) if (u.sup && G.time - u.supT > COMBAT.supDelay) u.sup = Math.max(0, u.sup - COMBAT.supDecay * dt);
  for (const sq of G.squads) if (sq.stance && !sq.dead && !sq.inApc) stanceTick(sq, dt);
  bucketUnits();
  for (const u of G.units) if (u.alive && u !== G.P) unitAI(u, dt);
  if (G.P && G.P.alive && G.P.kind === 'veh' && G.P.type === 'harvester') harvestTick(G.P, dt);
  separate();
  for (const u of G.units) { if (u.alive && u.path && u !== G.P && u.px !== undefined && Math.hypot(u.p.x - u.px, u.p.z - u.pz) < u.speed * dt * 0.15) G.nav.blocked += dt; u.px = u.p.x; u.pz = u.p.z; }
  for (const u of G.units) if (!u.alive) { u.dead += dt; if (u.dead > (u.kind === 'veh' ? 13 : 8) && !u.gone) { u.gone = true; u.m.g.parent && u.m.g.parent.remove(u.m.g); } }
  repairVehicles(dt);
  engineerTick(dt);
  transportTick();
  portTick(dt);
  powerTick();
  if (G.units.length > 300 || G.time % 5 < dt) G.units = G.units.filter(u => !u.gone);
  for (const b of G.buildings) { if (b.alive) { if (b.B.weapon && !b.weaponBase) b.weaponBase = WEAPON_OF(b); buildingTick(b, dt); } else { b.dead += dt; if (b.dead > 6 && !b.gone) { b.gone = true; b.m.g.parent && b.m.g.parent.remove(b.m.g); } } }
  G.buildings = G.buildings.filter(b => !b.gone);
  updateProjectiles(dt);
  capture(dt);
  spotting(dt);
  oreT -= dt;
  if (oreT <= 0) { oreT = 0.5; for (const f of ORE) { if (f.amt < f.max) { f.amt = Math.min(f.max, f.amt + ECON.oreRegen * 0.5); f.dirty = true; } if (f.dirty) { updateOre(f); f.dirty = false; } } }
  for (const pl of G.players) { const cut = G.time - 30; while (pl.incomeLog.length && pl.incomeLog[0][0] < cut) pl.incomeLog.shift(); }
}
const WEAPON_OF = b => WEAPONS[b.B.weapon];
// power (ADR 0029): refresh each side's supply and draw; tell the player when their base goes short or recovers
function powerTick() {
  for (const pl of G.players) {
    const was = pl.power.f, now = powerOf(pl.team);
    pl.power = now;
    if (pl.team === 0 && now.f !== was) { toast(now.f < 1 ? `Low power: ${now.draw} needed, ${now.supply} supplied. Your structures run at half speed` : 'Power restored', now.f < 1 ? 'bad' : 'good'); say(now.f < 1 ? 'Low power' : 'Power restored', 15, now.f < 1); }
  }
}
export { harvestTick };
