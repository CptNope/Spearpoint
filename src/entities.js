// Creating, damaging and destroying units, vehicles and buildings.
import { THREE, V, fwd, rgt, rand, dxz, wrapA } from './engine.js';
import { INFANTRY, VEHICLES, BUILDINGS, WEAPONS, SQUADS, SLOTS, CALLS, ECON, MAP, RESEARCH, UPGRADE, WALL, TRANSPORT, upgradeCostFor, side, foe } from './config.js';
import { G } from './state.js';
import { R, rr } from './rng.js';
import { groundY, addObs, removeObs, POINTS, ORE, EDGE, walkable, OBS, wouldCutOff, cutOffNow, navVersion, groundBlocked, onBridge } from './world.js';
import { makeInfantry, makeVehicle, makeBuilding } from './models.js';
import { explosion, sound, rubble } from './fx.js';
import { toast, alert } from './hud.js';

let UID = 0, SID = 0, BID = 0;
// for save and load (ADR 0044): the next ids to hand out
export const idCounters = () => ({ UID, SID, BID });
export function setIdCounters(c) { ({ UID, SID, BID } = c); }
const res = team => G.players[team].research;

/* ---------- units ---------- */
function baseUnit(sq, x, z, h) {
  return { id: UID++, sq, team: sq.team, p: V(x, groundY(x, z), z), h, mh: h, th: h, pitch: 0, spd: 0, vel: 0, tgt: null, scan: R() * 0.4, cool: 0, rl: 0,
    alive: true, dead: 0, walk: Math.random() * 6, flash: 0, seen: false, gone: false, path: null, pi: 0, stuck: 0, lastD: 1e9, repath: 0 };
}
// stance: your squads only (aggressive / defensive / hold); the AI keeps its own logic, so soak results stay comparable
function newSquad(team, type, call) {
  const pl = G.players[team], k = call ? 0 : pl.callIdx++;
  const sq = { id: SID++, team, type, call: call || CALLS[team][k % 16] + (k >= 16 ? ' ' + (1 + (k / 16 | 0)) : ''), units: [], leader: null, order: null, queue: [], post: null, stance: team === 0 && !G.auto ? 'defensive' : null, hold: null, follow: true, sel: false, dead: false, think: 0.5 + R() * 2, role: null };
  G.squads.push(sq);
  return sq;
}
export function spawnSquad(team, type, x, z, h) {
  const S = SQUADS[type], sq = newSquad(team, type);
  const [fx, fz] = fwd(h), [rx, rz] = rgt(h);
  S.roster.forEach((role, i) => {
    const s = SLOTS[i], u = baseUnit(sq, x + rx * s[0] + fx * s[1], z + rz * s[0] + fz * s[1], h);
    const I = INFANTRY[role];
    Object.assign(u, { kind: 'inf', type: role, slot: i, I, W: WEAPONS[I.weapon], name: sq.call + ' ' + (i + 1), radius: 0.45, speed: I.speed });
    u.maxhp = I.hp * (i === 0 ? 1.15 : 1) * (res(team).infArmor ? RESEARCH.infArmor.mult : 1); u.hp = u.maxhp; u.mag = u.W.mag;
    u.m = makeInfantry(team, role);
    sq.units.push(u); G.units.push(u);
  });
  sq.leader = sq.units[0];
  return sq;
}
export function spawnVehicle(team, type, x, z, h) {
  const Vt = VEHICLES[type], sq = newSquad(team, 'veh', Vt.name + ' ' + (G.squads.filter(s => s.team === team && s.type === 'veh' && s.units[0]?.type === type).length + 1));
  const u = baseUnit(sq, x, z, h);
  Object.assign(u, { kind: 'veh', type, slot: 0, V: Vt, W: Vt.weapon ? WEAPONS[Vt.weapon] : null, name: sq.call, radius: Vt.radius, speed: Vt.speed, carry: 0, hs: 'toField', field: null, unloadT: 0, dock: null });
  u.maxhp = Vt.hp * (res(team).vehArmor ? RESEARCH.vehArmor.mult : 1); u.hp = u.maxhp; u.mag = u.W ? u.W.mag : 0;
  u.m = makeVehicle(team, type);
  if (type === 'harvester' || !u.W) sq.stance = null;   // harvesters don't fight
  sq.units.push(u); sq.leader = u; G.units.push(u);
  return sq;
}
export function setLeader(sq, u) { const o = sq.leader; if (o && o !== u) { const s = o.slot; o.slot = u.slot; u.slot = s; } sq.leader = u; }
export const tclass = t => (t.isBuilding ? 'bld' : t.kind === 'veh' ? 'veh' : 'inf');
// a weapon's damage multiplier against a target; some hit guard towers harder than other structures (ADR 0064)
export const vsOf = (W, t) => (t.isBuilding && t.B.weapon && W.vs.tower) || W.vs[tclass(t)];
export function aimPoint(t) { return t.isBuilding ? V(t.x, t.y + t.B.h * 0.45, t.z) : V(t.p.x, t.p.y + (t.kind === 'veh' ? 1.3 : 1.25), t.p.z); }
export const tpos = t => (t.isBuilding ? t : t.p);
export const tdist = (a, t) => dxz(a, tpos(t)) - (t.isBuilding ? t.r : 0);
export function dmgMult(src) {
  if (!src || src.isBuilding) return src && src.isBuilding ? BUILDINGS[src.type].lvlDmg?.[src.lvl - 1] || 1 : 1;
  return src.kind === 'inf' && res(src.team).infWeapons ? RESEARCH.infWeapons.mult : 1;
}

/* ---------- damage ---------- */
// `at`: where a shell or rocket burst, for hits that come from a blast rather than a bullet (ADR 0036)
export function damage(t, amount, src, at) {
  if (!t.alive) return;
  const f = at || (src && (src.p || (src.isBuilding ? src : null)));
  if (f && !t.isBuilding) t.hitFrom = { x: f.x, z: f.z, blast: !!at, t: G.time };
  const mine = t === G.P;
  t.hp -= amount * (mine ? 0.7 : 1);
  t.lastHit = G.time; if (t.kind === 'inf') t.flinch = 1;
  // your squads and vehicles under fire: an alert at most every 25 s per squad, not for the one you're controlling
  if (t.team === 0 && t.sq && !mine && !(G.P && G.P.sq === t.sq) && G.time - (t.sq.warned || -99) > 25) { t.sq.warned = G.time; alert(`${t.sq.call} under fire`, 'bad', t.p.x, t.p.z); }
  if (mine) G.hurt = Math.min(1, G.hurt + amount / t.maxhp * 2.2);
  if (src === G.P) { G.hitT = 0.15; G.hitKill = t.hp <= 0; sound(null, G.hitKill ? 'kill' : 'hit'); }
  if (t.isBuilding) { if (t.team === 0 && !t.B.wall && G.time - (t.warned || -99) > 20) { t.warned = G.time; alert(t.B.name + ' under attack', 'bad', t.x, t.z, ['Base under attack', 20, true]); } if (t.hp <= 0) destroyBuilding(t, src); return; }
  if (t.hp <= 0) kill(t, src);
}
export function kill(u, src) {
  u.alive = false; u.hp = 0; u.dead = 0; u.tgt = null; u.path = null;
  deathPose(u);
  if (src === G.P) { G.stats.kills++; toast('You took down ' + u.name, 'good'); }
  if (u.team === 0) G.stats.lost++;
  if (u.kind === 'veh') explosion(V(u.p.x, u.p.y + 1.2, u.p.z), u.type === 'tank' ? 1.4 : 1, 'fuel');
  if (u.cargo) unload(u, true);   // passengers bail out of a destroyed APC
  const sq = u.sq;
  if (sq.leader === u) {
    const nx = sq.units.filter(x => x.alive).sort((a, b) => a.slot - b.slot)[0];
    if (nx) { setLeader(sq, nx); if (sq.team === 0 && u !== G.P && nx !== G.P) toast(sq.call + ': ' + nx.name + ' takes the lead'); }
  }
  if (!sq.units.some(x => x.alive)) { sq.dead = true; sq.sel = false; if (sq.team === 0) alert(sq.call + (u.kind === 'veh' ? ' destroyed' : ' squad lost'), 'bad', u.p.x, u.p.z, ['Unit lost', 6]); }
  if (u === G.P) { G.switchT = 1.4; toast(u.name + ' is down', 'bad'); }
}

// How a body goes down (ADR 0036). Soldiers fall away from whatever killed them, turning to fall on their back or front,
// whichever is the smaller turn; a blast throws them clear. A tank killed by a blast may lose its turret.
function deathPose(u) {
  const h = u.hitFrom && G.time - u.hitFrom.t < 0.5 ? u.hitFrom : null;
  if (u.kind === 'inf') {
    const away = h ? Math.atan2(u.p.x - h.x, u.p.z - h.z) : u.h + Math.PI + rand(-0.6, 0.6);
    const back = wrapA(away + Math.PI - u.h), front = wrapA(away - u.h);
    u.die = Math.abs(back) <= Math.abs(front) ? { h: u.h + back, dir: -1 } : { h: u.h + front, dir: 1 };
    u.die.roll = rand(-0.25, 0.25);
    if (h && h.blast) {
      const d = Math.hypot(u.p.x - h.x, u.p.z - h.z), k = Math.max(0.35, 1 - d / 7), sp = rand(3, 6) * k;
      u.die.toss = { vx: Math.sin(away) * sp, vz: Math.cos(away) * sp, vy: rand(3.5, 6) * k + 1.5 };
      u.die.toss.T = 2 * u.die.toss.vy / 16;   // airtime under the 16 m/s² gravity the pose uses
      u.die.roll = rand(-0.9, 0.9);
    }
  } else if (u.type === 'tank' && (h ? h.blast : true) && Math.random() < 0.6) {
    u.die = { pop: { vy: rand(5, 8), rx: rand(-0.5, 0.5), rz: rand(-0.5, 0.5), dx: rand(-0.6, 0.6), dz: rand(-0.8, 0.2) } };
  } else u.die = { jolt: rand(0.25, 0.5), tilt: rand(-0.12, 0.12) };
}

/* ---------- transports (ADR 0031) ---------- */
// a squad boards an APC: its soldiers leave G.units (so nothing targets, pushes or counts them) and ride inside
export function board(sq, apc) {
  if (apc.cargo || !apc.alive || sq.inApc) return false;
  const wasP = sq.units.includes(G.P);
  for (const u of sq.units) if (u.alive) {
    const i = G.units.indexOf(u); if (i >= 0) G.units.splice(i, 1);
    u.inside = apc; u.tgt = null; u.path = null; u.goal = null; u.spd = 0; u.m.g.visible = false;
  }
  sq.inApc = apc; apc.cargo = sq; sq.order = null; sq.queue = []; sq.hold = null;
  if (sq.team === 0) toast(`${sq.call} boarded ${apc.sq.call}`);
  return wasP;
}
// out the back, spread across the ramp; `bail`: the APC was destroyed, so they're hurt and some may not make it
export function unload(apc, bail) {
  const sq = apc.cargo; if (!sq) return null;
  const [fx, fz] = fwd(apc.th), al = sq.units.filter(u => u.alive);
  al.forEach((u, i) => {
    const side = (i - (al.length - 1) / 2) * 1.3, back = apc.radius + 1.6 + (i % 2) * 1.1;
    let x = apc.p.x - fx * back + fz * side, z = apc.p.z - fz * back - fx * side;
    if (!walkable(x, z, u.radius, u.team)) { x = apc.p.x + fz * side; z = apc.p.z - fx * side; }
    u.p.set(x, groundY(x, z), z); u.h = apc.th + Math.PI; u.inside = null; u.port = false; u.tgt = null; u.m.g.visible = true; u.spd = 0;
    G.units.push(u);
  });
  apc.cargo = null; sq.inApc = null; sq.order = null; sq.hold = null; sq.post = { x: apc.p.x, z: apc.p.z };
  if (bail) for (const u of al) { u.hp -= u.maxhp * TRANSPORT.bailDamage * (0.6 + R() * 0.8); if (u.hp <= 0) kill(u); }
  if (sq.team === 0) toast(bail ? `${sq.call} bailed out of the burning ${apc.name}` : `${sq.call} unloaded`, bail ? 'bad' : '');
  return sq;
}

/* ---------- buildings ---------- */
export function placeBuilding(team, type, x, z, instant, rot0) {
  const B = BUILDINGS[type], rot = rot0 ?? (side(team) ? Math.PI : 0), y = groundY(x, z);
  const b = { id: BID++, isBuilding: true, team, type, B, x, y, z, rot, r: B.r, lvl: 1, alive: true, seen: team === 0, known: team === 0, spotted: [side(team) === 0, side(team) === 1],   // spotted[s]: side s has seen it (sides always know their own; ADR 0042)
    built: instant ? 1 : 0, maxhp: B.hp, hp: instant ? B.hp : B.hp * 0.1, queue: [], rally: null, cool: 0, tgt: null, scan: 0, h: rot, invested: B.cost, dead: 0, smokeT: 0 };
  b.p = b;   // so generic code can use t.p
  b.m = makeBuilding(team, type, B);
  b.m.g.position.set(x, y, z); b.m.g.rotation.y = rot;
  b.obs = addObs(x, z, B.r, y + B.h, b, B.gate ? 'gate' : B.wall ? 'wall' : 'building', B.gate ? side(team) : undefined);
  const [fx, fz] = fwd(rot);
  b.exit = { x: x + fx * (B.r + 4), z: z + fz * (B.r + 4) };
  if (type === 'refinery') b.dock = { x: x + fx * (B.r + 1.5), z: z + fz * (B.r + 1.5) };
  b.rally = { x: x + fx * (B.r + 14) + rr(-3, 3), z: z + fz * (B.r + 14) };
  G.buildings.push(b);
  syncBuilding(b);
  if (instant) finishBuilding(b, true);
  return b;
}
export function finishBuilding(b, silent) {
  b.built = 1; b.hp = Math.max(b.hp, b.maxhp * 0.999);
  if (b.B.freeUnit === 'harvester') { const s = spawnVehicle(b.team, 'harvester', b.exit.x, b.exit.z, b.rot); s.units[0].home = b; }
  if (!silent && b.team === 0 && !b.B.wall) alert(b.B.name + ' complete', 'good', b.x, b.z, ['Construction complete', 4]);
}
export function syncBuilding(b) {
  const m = b.m, k = b.built;
  m.body.scale.y = 0.12 + 0.88 * k;
  m.scaffold.visible = k < 1;
  m.chev.forEach((c, i) => (c.visible = b.lvl > i + 1));
  const s = 1 + (b.lvl - 1) * 0.04; m.body.scale.x = m.body.scale.z = s;
}
export const upgradeCost = b => upgradeCostFor(b.type, b.lvl);
export function applyLevel(b) {
  const B = b.B, frac = b.hp / b.maxhp;
  b.lvl++;
  b.maxhp = B.hp * (B.lvlHp ? B.lvlHp[b.lvl - 1] : 1); b.hp = b.maxhp * Math.min(1, frac + UPGRADE.repair);
  syncBuilding(b);
}
export function buildRadius(team) {
  const hq = G.buildings.find(b => b.alive && b.team === team && b.type === 'hq');
  return ECON.buildRadius + (hq ? BUILDINGS.hq.lvlRadius[hq.lvl - 1] : 0);
}
// returns '' if ok, otherwise a reason
// would this structure seal off the team's exits, docks or ore from its HQ? Cached per spot and map state.
const cutCache = new Map();
function cutsOff(team, x, z, r) {
  const hq = G.buildings.find(b => b.alive && b.team === team && b.type === 'hq'); if (!hq) return false;
  const key = `${team}|${x.toFixed(0)}|${z.toFixed(0)}|${r}|${navVersion()}`;
  if (cutCache.has(key)) return cutCache.get(key);
  if (cutCache.size > 400) cutCache.clear();
  // building exits, refinery docks and the ore fields near those refineries must stay reachable for the widest vehicle
  const mine = G.buildings.filter(b => b.alive && b.team === team), refs = mine.filter(b => b.type === 'refinery');
  const fields = ORE.filter(f => refs.some(b => Math.hypot(b.x - f.x, b.z - f.z) < 80)).map(f => ({ x: f.x, z: f.z }));
  const pts = [...mine.filter(b => b.exit).map(b => b.exit), ...refs.map(b => b.dock), ...fields, { x: 0, z: 0 }];
  const v = wouldCutOff(x, z, r, hq.exit, pts, Math.max(VEHICLES.tank.radius, VEHICLES.harvester.radius), team);
  cutCache.set(key, v); return v;
}
// the points your vehicles must be able to reach from the HQ (exits, docks, nearby ore) that walls have sealed off
export function sealedOff(team) {
  const hq = G.buildings.find(b => b.alive && b.team === team && b.type === 'hq'); if (!hq) return [];
  const mine = G.buildings.filter(b => b.alive && b.team === team && !b.B.wall && b.type !== 'hq'), refs = mine.filter(b => b.type === 'refinery');
  const pts = [...mine.filter(b => b.exit && (b.B.trains || b.B.builds)).map(b => ({ ...b.exit, b })), ...refs.map(b => ({ ...b.dock, b }))];
  return cutOffNow(hq.exit, pts, Math.max(VEHICLES.tank.radius, VEHICLES.harvester.radius), team).map(p => p.b);
}
// walls and gates (ADR 0030): near your base, off trees, ore and points, and not on top of other structures. A gate may
// go on your own wall (it replaces those segments). They skip the vehicle-gap and route rules; sealing yourself in warns instead
function canPlaceWall(team, type, x, z) {
  const B = BUILDINGS[type];
  if (Math.abs(x) > EDGE - 12 || Math.abs(z) > EDGE - 12) return 'Too close to the map edge';
  const R = buildRadius(team);
  if (!G.buildings.some(b => b.alive && b.team === team && b.built >= 1 && !b.B.wall && Math.hypot(b.x - x, b.z - z) < R + b.r + B.r)) return 'Must be near your base';
  for (const b of G.buildings) {
    if (!b.alive) continue;
    const d = Math.hypot(b.x - x, b.z - z);
    if (b.B.wall) { if (type === 'gate' && b.team === team && b.type === 'wall') continue; if (d < (type === 'wall' && b.type === 'wall' ? WALL.seg * 0.8 : b.r + B.r)) return 'Overlaps a wall or gate'; }
    else if (d < b.r + B.r + WALL.gap) return 'Overlaps a building';
  }
  for (const o of OBS) if (!o.ref && Math.hypot(o.x - x, o.z - z) < o.r + B.r) return 'Trees or rocks are in the way';
  for (const f of ORE) if (Math.hypot(f.x - x, f.z - z) < f.r + B.r) return 'Blocks an ore field';
  for (const p of POINTS) if (Math.hypot(p.x - x, p.z - z) < 11 + B.r) return 'Blocks a capture point';
  for (const u of G.units) if (u.alive && Math.hypot(u.p.x - x, u.p.z - z) < B.r + u.radius) return 'Units are in the way';
  return '';
}
export function canPlace(team, type, x, z) {
  const B = BUILDINGS[type];
  if (B.wall) return canPlaceWall(team, type, x, z);
  if (Math.abs(x) > EDGE - 12 || Math.abs(z) > EDGE - 12) return 'Too close to the map edge';
  const R = buildRadius(team);
  const expansion = type === 'refinery' && ORE.some(f => Math.hypot(f.x - x, f.z - z) < f.r + B.r + 14);
  if (!expansion && !G.buildings.some(b => b.alive && b.team === team && b.built >= 1 && Math.hypot(b.x - x, b.z - z) < R + b.r + B.r)) return 'Must be near your base';
  for (const b of G.buildings) if (b.alive && Math.hypot(b.x - x, b.z - z) < b.r + B.r + 2.5) return 'Overlaps a building';
  // leave a lane a tank fits through, so bases don't turn into mazes (ADR 0024)
  for (const b of G.buildings) if (b.alive && Math.hypot(b.x - x, b.z - z) < b.r + B.r + ECON.buildingGap) return 'Too close: leave room for vehicles';
  // no building in the river or on the ridge: every point of the footprint, plus a ring around it (ADR 0039)
  if (onBridge(x, z, B.r + 2)) return 'Can\'t build on a bridge';
  for (let a = 0; a < 12; a++) for (const k of [0, 0.6, 1.05]) if (groundBlocked(x + Math.cos(a * 0.524) * B.r * k, z + Math.sin(a * 0.524) * B.r * k)) return 'Can\'t build on water or cliffs';
  for (const o of OBS) if (!o.ref && Math.hypot(o.x - x, o.z - z) < o.r + B.r + 0.5) return 'Trees or rocks are in the way';
  for (const f of ORE) if (Math.hypot(f.x - x, f.z - z) < f.r + B.r + 2) return 'Blocks an ore field';
  for (const p of POINTS) if (Math.hypot(p.x - x, p.z - z) < 11 + B.r) return 'Blocks a capture point';
  for (const u of G.units) if (u.alive && Math.hypot(u.p.x - x, u.p.z - z) < B.r + 0.5) return 'Units are in the way';
  const y0 = groundY(x, z); let lo = y0, hi = y0;
  for (let a = 0; a < 8; a++) { const yy = groundY(x + Math.cos(a / 8 * 6.283) * B.r, z + Math.sin(a / 8 * 6.283) * B.r); lo = Math.min(lo, yy); hi = Math.max(hi, yy); }
  if (hi - lo > 3.2) return 'Ground is too steep';
  if (!walkable(x, z) && !G.buildings.length) return 'Blocked';
  if (cutsOff(team, x, z, B.r)) return 'Would block a route your vehicles need';
  return '';
}
export function destroyBuilding(b, src, sold) {
  if (!b.alive) return;
  b.alive = false; b.hp = 0; b.dead = 0.001; b.sold = !!sold;
  removeObs(b.obs);
  if (G.selB === b) G.selB = null;
  // refund queued items
  for (const q of b.queue) if (q.paid) G.players[b.team].credits += q.cost;
  b.queue.length = 0;
  if (!sold && b.B.wall) { explosion(V(b.x, b.y + 1, b.z), b.B.gate ? 1.2 : 0.6, 'bld'); rubble(b.x, b.z, b.B.gate ? 2.2 : 1.4); checkDefeat(b.team); return; }   // walls fall quietly
  if (!sold) {
    for (let i = 0; i < 4; i++) setTimeout(() => explosion(V(b.x + rand(-b.r, b.r) * 0.6, b.y + rand(1, b.B.h), b.z + rand(-b.r, b.r) * 0.6), 1.2 + b.r * 0.12, 'bld'), i * 220);
    setTimeout(() => rubble(b.x, b.z, b.r), 1300);   // the pile shows as the shell of the building sinks (ADR 0036)
    const enemy = side(b.team) === 1;
    if (enemy) G.stats.destroyed++;
    alert((enemy ? 'Enemy ' : 'Our ') + b.B.name.toLowerCase() + ' destroyed', enemy ? 'good' : 'bad', b.x, b.z, enemy ? ['Enemy structure destroyed', 6] : ['Structure lost', 6, true]);
  }
  checkDefeat(b.team);
}
// an engineer goes inside a structure: it leaves the field without dying (no kill, no loss counted)
export function consume(u) {
  u.alive = false; u.hp = 0; u.tgt = null; u.path = null; u.gone = true; u.entered = true;
  if (u.m.g.parent) u.m.g.parent.remove(u.m.g);
  const sq = u.sq;
  if (sq.leader === u) { const nx = sq.units.filter(x => x.alive).sort((a, b) => a.slot - b.slot)[0]; if (nx) setLeader(sq, nx); }
  if (!sq.units.some(x => x.alive)) { sq.dead = true; sq.sel = false; }
  if (u === G.P) G.switchT = 0.6;   // control passes to the next squadmate, as when the soldier you control falls
}
// a structure changes sides (engineer capture, ADR 0029). The old owner gets its queued spending back.
export function captureBuilding(b, team) {
  const old = b.team, pl = G.players[old];
  for (const q of b.queue) { if (q.paid) pl.credits += q.cost; if (q.kind === 'research') delete pl.researching[q.key]; }
  b.queue.length = 0; b.repairing = false; b.repairStalled = false; b.tgt = null;
  b.team = team; b.spotted = [true, true]; b.seen = true; b.known = true;
  const [fx, fz] = fwd(b.rot); b.rally = { x: b.x + fx * (b.r + 14), z: b.z + fz * (b.r + 14) };
  if (b.m.g.parent) b.m.g.parent.remove(b.m.g);
  b.m = makeBuilding(team, b.type, b.B); b.m.g.position.set(b.x, b.y, b.z); b.m.g.rotation.y = b.rot;
  syncBuilding(b);
  if (team === 0) { G.stats.captured = (G.stats.captured || 0) + 1; alert('Enemy ' + b.B.name.toLowerCase() + ' captured', 'good', b.x, b.z, ['Structure captured', 6]); }
  else if (old === 0) alert('Our ' + b.B.name.toLowerCase() + ' was captured', 'bad', b.x, b.z, ['Structure lost', 6, true]);
  if (G.aiDebug) (G.aiLog = G.aiLog || []).push(`${Math.round(G.time)} T${team} CAPTURED ${b.type}`);
  checkDefeat(old);
}
export function checkDefeat(team) {
  const alive = G.buildings.some(b => b.alive && b.team === team && ['hq', 'barracks', 'factory'].includes(b.type));
  if (!alive) G.players[team].defeated = true;
}
export function startPos(team) { return MAP.bases[team]; }
