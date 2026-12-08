// Enemy commander: economy, build order, production, upgrades, defence and attack waves.
import { dxz, clamp } from './engine.js';
import { R, rr } from './rng.js';
import { AI, BUILDINGS, VEHICLES, SQUADS, RESEARCH, ECON, WEAPONS, ENGINEER, TEAMS, WALL, MAP, side, foe } from './config.js';
import { aiParams } from './skirmish.js';
import { G, pop } from './state.js';
import { canPlace, placeBuilding, upgradeCost, unload } from './entities.js';
import { enqueue, meets, capturable } from './sim.js';
import { ORE, POINTS, reachable } from './world.js';

let T = 1, S = null, A = AI;   // A: this commander's plan, from its personality and difficulty (ADR 0038)
// the commanders' state, for save and load (ADR 0044)
export const aiStates = () => STATES;
const STATES = Array.from({ length: TEAMS }, () => ({ think: 3, waveN: 0, nextWave: A.firstWaveAt, extraTowers: 0, milT: 0, siege: null }));
// engineers aren't army: they stay home and repair (ADR 0029)
const isArmy = s => s.team === T && !s.dead && s.type !== 'eng' && !(s.type === 'veh' && (s.units[0].type === 'harvester' || s.units[0].type === 'apc'));   // the APC is the engineers' taxi

function findSpot(type, anchor) {
  const B = BUILDINGS[type], toC = Math.atan2(-anchor.x, -anchor.z);
  if (type === 'refinery') {
    const fields = ORE.filter(f => f.amt > 1500 && !G.buildings.some(b => b.alive && b.type === 'refinery' && dxz(b, f) < 30)).sort((a, b) => dxz(a, anchor) - dxz(b, anchor));
    for (const f of fields.slice(0, 2)) for (let k = 0; k < 40; k++) {
      const a = Math.atan2(anchor.x - f.x, anchor.z - f.z) + rr(-1.2, 1.2), d = f.r + B.r + rr(3, 9);
      const x = f.x + Math.sin(a) * d, z = f.z + Math.cos(a) * d; if (!canPlace(T, type, x, z)) return { x, z };
    }
    return null;
  }
  // power plants go behind the HQ, away from the front, when there's room
  if (type === 'power') for (let k = 0; k < 40; k++) {
    const a = toC + Math.PI + rr(-1.3, 1.3), d = rr(16, 36);
    const x = anchor.x + Math.sin(a) * d, z = anchor.z + Math.cos(a) * d;
    if (!canPlace(T, type, x, z)) return { x, z };
  }
  const tower = type === 'gtower' || type === 'ctower';
  for (let k = 0; k < 80; k++) {
    const a = toC + rr(-1, 1) * (tower ? 1.1 : 2.2), d = tower ? rr(28, 48) : rr(16, 40);
    const x = anchor.x + Math.sin(a) * d, z = anchor.z + Math.cos(a) * d;
    if (!canPlace(T, type, x, z)) return { x, z };
  }
  return null;
}
// walls (#45): an arc across the approach to the base, a gate in the middle and the ends left open, so the base has a
// front door without sealing its own traffic in. Tries a few radii and takes the first where most segments fit
function wallPlan(anchor) {
  const toC = Math.atan2(-anchor.x, -anchor.z); let busy = false;
  for (const R0 of A.wallRadii) {
    const n = Math.floor(R0 * A.wallSpan * 2 / WALL.seg), segs = [];
    for (let i = 0; i <= n; i++) { const a = toC - A.wallSpan + 2 * A.wallSpan * i / n; segs.push({ x: anchor.x + Math.sin(a) * R0, z: anchor.z + Math.cos(a) * R0, rot: a, mid: Math.abs(i - n / 2) < 0.5 }); }
    const gate = { x: anchor.x + Math.sin(toC) * R0, z: anchor.z + Math.cos(toC) * R0, rot: toC }, why = canPlace(T, 'gate', gate.x, gate.z);
    if (why) { if (why === 'Units are in the way') busy = true; continue; }
    const ok = segs.filter(p => Math.hypot(p.x - gate.x, p.z - gate.z) > BUILDINGS.gate.r + 1 && !canPlace(T, 'wall', p.x, p.z));
    if (ok.length >= (n + 1) * 0.6) return { gate, segs: ok, cost: BUILDINGS.gate.cost + ok.length * BUILDINGS.wall.cost };
  }
  return busy ? { busy } : null;   // troops standing on the gate spot move on: worth another try
}
function layWall(pl, anchor) {
  const w = wallPlan(anchor);
  // nowhere suitable: give it up rather than stall the build order. Troops in the way only delay it (up to 40 tries, about 80 s)
  if (!w || (w.busy && (S.wallTries = (S.wallTries || 0) + 1) > 40)) { S.walled = true; note('no room for a wall'); return 0; }
  if (w.busy) return 0;
  if (pl.credits < w.cost) return w.cost;
  placeBuilding(T, 'gate', w.gate.x, w.gate.z, false, w.gate.rot); pl.credits -= BUILDINGS.gate.cost;
  let n = 0; for (const p of w.segs) if (!canPlace(T, 'wall', p.x, p.z)) { placeBuilding(T, 'wall', p.x, p.z, false, p.rot); pl.credits -= BUILDINGS.wall.cost; n++; }
  S.walled = true; note(`walled in: ${n} segments and a gate`);
  return 0;
}
// walks the build order; returns the credits it is saving for (0 if nothing to save for)
function tryBuild(pl, mine, anchor) {
  const have = t => mine.filter(b => b.type === t).length, lvls = t => mine.filter(b => b.type === t).reduce((n, b) => n + b.lvl - 1, 0);
  const need = { hq: 1, refinery: 1, barracks: 1 }, needUp = {};
  let next = null;
  for (const it of A.buildOrder) {
    if (it.startsWith('res:')) { const k = it.slice(4); if (!pl.research[k] && !pl.researching[k]) { next = it; break; } continue; }
    if (it === 'wall') { if (!S.walled) { next = it; break; } continue; }
    if (it.startsWith('up:')) { const t = it.slice(3); needUp[t] = (needUp[t] || 0) + 1; if (have(t) && lvls(t) < needUp[t] + (mine.some(b => b.type === t && b.queue.some(q => q.kind === 'upgrade')) ? -1 : 0)) { next = it; break; } }
    else { need[it] = (need[it] || 0) + 1; if (have(it) < need[it]) { next = it; break; } }
  }
  if (!next) {
    if (pl.credits > 2400 && have('refinery') < 3) next = 'refinery';
    else if (pl.credits > 2000 && S.extraTowers < 6 && !dominant(T)) { next = R() < 0.5 ? 'gtower' : 'ctower'; S.extraTowers++; }
  }
  // power (ADR 0029): a plant comes first when we're short (a plant was lost or damaged), or when the next
  // structure would leave us short. Only finished structures count, and only one is built at a time
  const pw = pl.power, nb = next && !next.includes(':') && next !== 'wall' ? BUILDINGS[next] : null;
  if (pw.f < 1 || (nb && nb.draw && pw.draw + nb.draw > pw.supply)) next = 'power';
  if (!next) return 0;
  if (next.startsWith('res:')) {
    const k = next.slice(4), ar = mine.find(b => b.type === 'armory' && b.built >= 1 && b.queue.length === 0);
    if (!ar) return 0;
    if (pl.credits < RESEARCH[k].cost) return RESEARCH[k].cost;
    enqueue(ar, 'research', k);
    return 0;
  }
  if (next.startsWith('up:')) {
    const t = next.slice(3), b = mine.filter(x => x.type === t && x.built >= 1 && x.lvl < 3 && !x.queue.some(q => q.kind === 'upgrade')).sort((a, c) => a.lvl - c.lvl)[0];
    if (!b) return 0;
    const u = upgradeCost(b); if (!u) return 0;
    if (pl.credits < u.cost) return u.cost;
    if (b.queue.length >= 2) return 0;
    enqueue(b, 'upgrade');
    return 0;
  }
  if (mine.some(b => b.built < 1)) return 0;          // one construction at a time
  if (next === 'wall') return layWall(pl, anchor);
  const cost = BUILDINGS[next].cost;
  if (pl.credits < cost) return cost;                 // save up for it
  const spot = findSpot(next, anchor);
  if (!spot) return 0;
  pl.credits -= cost;
  placeBuilding(T, next, spot.x, spot.z);
  return 0;
}

export function aiTick(dt, team = 1) {
  T = team; S = STATES[team];
  if (!S.A) { S.A = aiParams(T); if (!S.planned) { S.nextWave = S.A.firstWaveAt; S.planned = true; } }   // a loaded game keeps its wave timing
  A = S.A;
  const pl = G.players[T]; if (pl.defeated || G.players.every(q => !foe(q.team, T) || q.defeated)) return;
  military(dt);
  S.think -= dt; if (S.think > 0) return; S.think = A.thinkEvery;
  const mine = G.buildings.filter(b => b.alive && b.team === T);
  const anchor = mine.find(b => b.type === 'hq') || mine[0]; if (!anchor) return;
  const idle = t => mine.find(b => b.type === t && b.built >= 1 && b.queue.length === 0);

  // economy: keep harvesters topped up
  const refs = mine.filter(b => b.type === 'refinery' && b.built >= 1).length;
  const harv = G.units.filter(u => u.alive && u.team === T && u.type === 'harvester').length + mine.reduce((n, b) => n + b.queue.filter(q => q.key === 'harvester').length, 0);
  if (refs && harv < refs * A.harvestersPerRefinery) { const f = idle('factory'); if (f) enqueue(f, 'veh', 'harvester'); }

  const saving = tryBuild(pl, mine, anchor);
  const reserve = saving;
  const infSquads = G.squads.filter(s => s.team === T && !s.dead && s.type !== 'veh' && s.type !== 'eng' && strength(s) >= A.retreatAt).length;   // broken squads don't block training

  // production (saving for the build order comes first, unless we're under attack)
  const tanks = G.units.filter(u => u.alive && u.team === T && u.type === 'tank').length + mine.reduce((n, b) => n + b.queue.filter(q => q.key === 'tank').length, 0);
  const wantTank = meets(T, VEHICLES.tank.req) && tanks < infSquads * A.tanksPerInfantry && !!idle('factory');
  const br = idle('barracks');
  // saving for a tank no longer starves the barracks (#63): it keeps three squads either way, and trains more once it
  // has a tank's price beyond its savings (it used to stop at two squads, so tank-leaning plans fielded half an army)
  if (br && infSquads < A.maxInfantrySquads + Math.min(S.waveN, A.infantryCapGrowth) && (infSquads < 3 || pl.credits > 360 + reserve + (wantTank ? VEHICLES.tank.cost : 0))) enqueue(br, 'squad', meets(T, SQUADS.at.req) && R() < (playerVehicles() > 2 ? 0.6 : 0.3) ? 'at' : 'rifle');
  const fa = idle('factory');
  // artillery (ADR 0032): one once there are two tanks; it shells towers from outside their range
  const arty = G.units.filter(u => u.alive && u.team === T && u.type === 'arty').length + mine.reduce((n, b) => n + b.queue.filter(q => q.key === 'arty').length, 0);
  if (fa && meets(T, VEHICLES.arty.req) && tanks >= 2 && arty < A.artyMax && pl.credits > VEHICLES.arty.cost + reserve) enqueue(fa, 'veh', 'arty');
  // the first two tanks jump the build-order queue, otherwise saving and tank priority deadlock each other
  if (fa && pl.credits > (wantTank ? VEHICLES.tank.cost + (tanks < 2 ? 0 : reserve) : 1100 + reserve)) { if (meets(T, VEHICLES.tank.req)) enqueue(fa, 'veh', R() < 0.75 ? 'tank' : 'scout'); else if (R() < 0.35) enqueue(fa, 'veh', 'scout'); }

  // engineers (ADR 0029): one team once there's an armory; it repairs damaged structures with no enemy near, and waits by the HQ
  const engs = G.squads.filter(s => s.team === T && !s.dead && s.type === 'eng');
  const engQueued = mine.some(b => b.queue.some(q => q.key === 'eng'));
  if (!engs.length && !engQueued && br && br.queue.length === 0 && mine.some(b => b.type === 'armory' && b.built >= 1) && pl.credits > SQUADS.eng.cost + reserve) enqueue(br, 'squad', 'eng');
  // an APC as the engineers' taxi (ADR 0031): one, once there's an engineer team; it never joins a wave
  const apcSq = G.squads.find(s => s.team === T && !s.dead && s.type === 'veh' && s.units[0].type === 'apc'), apc = apcSq && apcSq.units[0].alive ? apcSq.units[0] : null;
  if (!apcSq && engs.length && fa && !mine.some(b => b.queue.some(q => q.key === 'apc')) && pl.credits > VEHICLES.apc.cost + reserve) enqueue(fa, 'veh', 'apc');
  // personality extras: the Rusher's assault APCs (#48), the Tech commander's spotter car (#50)
  const apcs = G.squads.filter(s => s.team === T && !s.dead && s.type === 'veh' && s.units[0].type === 'apc').length + mine.reduce((n, b) => n + b.queue.filter(q => q.key === 'apc').length, 0);
  if (A.assaultApcs && fa && fa.queue.length === 0 && apcs < (engs.length ? 1 : 0) + A.assaultApcs && pl.credits > VEHICLES.apc.cost + reserve) enqueue(fa, 'veh', 'apc');
  const scouts = G.squads.filter(s => s.team === T && !s.dead && s.type === 'veh' && s.units[0].type === 'scout').length + mine.reduce((n, b) => n + b.queue.filter(q => q.key === 'scout').length, 0);
  if (A.spotter && fa && fa.queue.length === 0 && !scouts && meets(T, VEHICLES.arty.req) && pl.credits > VEHICLES.scout.cost + reserve) enqueue(fa, 'veh', 'scout');
  for (const s of engs) {
    if (!s.leader) continue;
    // capture (ADR 0030): engineers follow a siege on a capturable objective to its rally, go in once the objective is
    // below A.captureSendAt, and while they're close the wave stops shooting it so it isn't destroyed first
    const sg = S.siege, obj = sg && sg.obj;
    if (obj && obj.alive && foe(obj.team, T) && capturable(obj)) {
      s.siegeEng = true;
      const R = sg.rallies[0], go = sg.phase !== 'gather' && obj.hp <= obj.maxhp * A.captureSendAt;
      // riding: the APC drives to the rally, then right up to the objective once it's weak, and lets them out beside it
      if (s.inApc) {
        const A = s.inApc, d = Math.hypot(R.x - obj.x, R.z - obj.z) || 1, ux = (R.x - obj.x) / d, uz = (R.z - obj.z) / d;
        const tgt = go ? { x: obj.x + ux * (obj.r + 7), z: obj.z + uz * (obj.r + 7) } : R;
        if (go && dxz(A.p, obj) - obj.r < A.apcDropAt) { unload(A); s.order = { type: 'capture', tgt: obj }; note(`APC dropped engineers at ${obj.type} (${Math.round(obj.hp / obj.maxhp * 100)}%)`); }
        else if (!A.sq.order || Math.hypot(A.sq.order.x - tgt.x, A.sq.order.z - tgt.z) > 4) A.sq.order = { type: 'move', x: tgt.x, z: tgt.z };
        continue;
      }
      // not yet riding and still far off: get in the APC if it's free
      if (apc && !apc.cargo && !go && dxz(s.leader.p, obj) > 70 && (!s.order || s.order.type !== 'board')) { s.order = { type: 'board', tgt: apc }; continue; }
      if (s.order && s.order.type === 'board' && apc && !apc.cargo && !go) continue;
      if (sg.phase === 'gather' || obj.hp > obj.maxhp * A.captureSendAt) { if (!s.order || s.order.type !== 'move') s.order = { type: 'move', x: sg.rallies[0].x + rr(-5, 5), z: sg.rallies[0].z + rr(-5, 5) }; }
      else {
        if (!s.order || s.order.type !== 'capture' || s.order.tgt !== obj) { s.order = { type: 'capture', tgt: obj }; note(`engineers sent to capture ${obj.type} at ${Math.round(obj.hp / obj.maxhp * 100)}%`); }
        if (dxz(s.leader.p, obj) - obj.r < A.spareWithin && obj.hp < obj.maxhp * (ENGINEER.captureBelow + 0.1)) obj.spare = { team: T, until: G.time + A.thinkEvery * 2 };
      }
      continue;
    }
    // no siege: an APC carrying them drives home and lets them out by the HQ
    if (s.inApc) { const A = s.inApc; if (dxz(A.p, anchor) < 30) unload(A); else if (!A.sq.order) A.sq.order = { type: 'move', x: anchor.exit.x, z: anchor.exit.z }; continue; }
    if (s.siegeEng) { s.siegeEng = false; s.order = null; }   // the siege ended or its objective changed hands: head home
    if (s.order) continue;
    const hurt = mine.filter(b => b.built >= 1 && b.hp < b.maxhp * A.engineerFixBelow && !G.units.some(u => u.alive && foe(u.team, T) && dxz(u.p, b) < A.repairSafe)).sort((a, b) => a.hp / a.maxhp - b.hp / b.maxhp)[0];
    if (hurt) s.order = { type: 'repair', tgt: hurt };
    else if (dxz(s.leader.p, anchor) > 30) s.order = { type: 'move', x: anchor.exit.x, z: anchor.exit.z };
  }
  // repair: damaged structures with no enemy near them go on repair when there's money beyond the build-order reserve;
  // under attack, repair stops, so the AI rebuilds between waves rather than outlasting a siege
  for (const b of mine) {
    const threatened = G.units.some(u => u.alive && foe(u.team, T) && dxz(u.p, b) < A.repairSafe);
    if (b.repairing && threatened) b.repairing = false;
    else if (!b.repairing && !threatened && b.built >= 1 && b.hp < b.maxhp * A.repairBelow && pl.credits > reserve + A.repairSpare) b.repairing = true;
  }
  // late upgrades with spare money (research is in the build order)
  if (!saving && pl.credits > 2600) {
    const b = mine.find(x => x.built >= 1 && x.lvl < 3 && x.queue.length === 0 && upgradeCost(x) && x.type !== 'armory');
    if (b) enqueue(b, 'upgrade');
  }
}
const playerVehicles = () => G.units.filter(u => u.alive && foe(u.team, T) && u.kind === 'veh' && u.type !== 'harvester').length;

/* ---------- military: defence, raids and sieges (ADR 0022) ---------- */
const WIN = ['hq', 'barracks', 'factory'];
const isTower = b => b.type === 'gtower' || b.type === 'ctower';
// the AI plans only with enemy structures it has spotted (ADR 0028)
const knows = b => !foe(b.team, T) || b.spotted[side(T)];   // allies share what they've spotted (ADR 0042)
const towerRange = b => WEAPONS[BUILDINGS[b.type].weapon].range * BUILDINGS[b.type].lvlRange[b.lvl - 1];
// fraction of a full-strength squad still standing (measured against the roster size, so merged squads count right)
export function strength(s) {
  let hp = 0, max = 0; for (const u of s.units) { max += u.maxhp; if (u.alive) hp += u.hp; }
  const n = s.type === 'veh' ? 1 : SQUADS[s.type].roster.length;
  return max ? hp / (max / s.units.length * n) : 0;
}
// regroup: broken squads of the same type at home pool their survivors into one squad
function regroup(broken) {
  for (const type of ['rifle', 'at']) {
    const n = SQUADS[type].roster.length, pool = broken.filter(s => s.type === type && !s.dead).sort((x, y) => x.id - y.id);
    while (pool.length > 1) {   // each pass either fills the first squad or empties the last, so it always ends
      const a = pool[0], b = pool[pool.length - 1];
      a.units = a.units.filter(u => u.alive);
      for (const u of b.units.filter(u => u.alive)) {
        if (a.units.length >= n) break;
        const used = new Set(a.units.map(x => x.slot)); let slot = 0; while (used.has(slot)) slot++;
        b.units.splice(b.units.indexOf(u), 1);
        Object.assign(u, { sq: a, slot, name: a.call + ' ' + (slot + 1), goal: null, path: null });
        a.units.push(u);
      }
      if (!a.leader || !a.leader.alive || a.leader.sq !== a) a.leader = a.units[0];
      if (!b.units.some(u => u.alive)) { b.dead = true; b.sel = false; pool.pop(); }
      if (a.units.length >= n) { a.retreat = false; pool.shift(); }
    }
  }
}
const POWER = { tank: 4, scout: 1.5 };
const armyPower = team => G.units.reduce((n, u) => n + (u.alive && u.team === team && u.type !== 'harvester' ? POWER[u.type] || 1 : 0), 0);
const foePower = team => G.players.reduce((n, q) => n + (foe(q.team, team) ? armyPower(q.team) : 0), 0);
export const dominant = team => armyPower(team) > (STATES[team].A || AI).dominance * Math.max(1, foePower(team));

// the enemy production building or HQ that is cheapest to reach: fewest tower guns nearby, then nearest
function pickObjective(from) {
  let best = null, bs = 1e9;
  for (const b of G.buildings) {
    if (!b.alive || !foe(b.team, T) || !WIN.includes(b.type) || !knows(b)) continue;
    const guard = G.buildings.filter(t => t.alive && !foe(t.team, b.team) && isTower(t) && knows(t) && dxz(t, b) < towerRange(t) + 15).reduce((n, t) => n + (t.type === 'ctower' ? 1.6 : 1) * t.lvl, 0);
    const score = guard * 60 + dxz(b, from);
    if (score < bs) { bs = score; best = b; }
  }
  return best;
}
// a point on the line from the objective back toward `from`, outside every enemy tower's reach
function rallyFor(obj, from) {
  const d = dxz(obj, from) || 1, ux = (from.x - obj.x) / d, uz = (from.z - obj.z) / d;
  const towers = G.buildings.filter(t => t.alive && !foe(t.team, obj.team) && isTower(t) && knows(t));
  for (let r = 80; r < d; r += 8) {
    const x = obj.x + ux * r, z = obj.z + uz * r;
    if (towers.every(t => dxz(t, { x, z }) > towerRange(t) + A.rallyClear)) return { x, z };
  }
  return { x: from.x, z: from.z };
}
// what the wave shoots next: towers guarding the objective (nearest the rally first), then the objective
function siegeTarget(sg, rally = sg.rally) {
  if (!sg.obj.alive || !foe(sg.obj.team, T)) { const o = pickObjective(sg.rally); if (!o) return null; sg.obj = o; }   // destroyed or captured: next objective
  const guards = G.buildings.filter(t => t.alive && !foe(t.team, sg.obj.team) && isTower(t) && knows(t) && dxz(t, sg.obj) < towerRange(t) + 20).sort((a, b) => dxz(a, rally) - dxz(b, rally));
  const t = guards[0] || sg.obj;
  return breachFor(t, rally) || t;
}
// walled in (ADR 0030): if a tank can't reach the target from the rally, break the wall or gate segment that lies most
// nearly on the way. One 2 m segment lets infantry through but not tanks, so the wave keeps widening the gap until they fit
function breachFor(t, rally) {
  if (reachable(rally.x, rally.z, t.x, t.z, VEHICLES.tank.radius, T)) return null;
  let best = null, bd = 1e9;
  for (const w of G.buildings) { if (!w.alive || !foe(w.team, T) || !w.B.wall) continue; const d = dxz(w, rally) + dxz(w, t); if (d < bd) { bd = d; best = w; } }
  return best;
}
// 1v2 (#61): the other AI commanders on our side, and an attack one of them has under way
const allies = () => STATES.map((st, t) => (t !== T && side(t) === side(T) && st.A ? t : -1)).filter(t => t >= 0);
function allySiege() {
  for (const a of allies()) { const sg = STATES[a].siege; if (sg && sg.obj && sg.obj.alive && foe(sg.obj.team, T)) return { a, sg }; }
  return null;
}
const note = msg => { if (G.aiDebug) (G.aiLog = G.aiLog || []).push(`${Math.round(G.time)} T${T} ${msg}`); };
function leaveSiege(s, stage) { s.wave = false; s.retreat = true; s.order = { type: 'move', x: stage.x + rr(-12, 12), z: stage.z + rr(-12, 12) }; }
const toFactory = (s, f) => { s.order = { type: 'move', x: f.x + rr(-12, 12), z: f.z + rr(-12, 12) }; };

// scouting: while no enemy HQ, barracks or factory is known, one squad goes looking. A scout car if there is one
// (the factory builds one), else a rifle squad. It tries the mirror of our own base first, since the map is
// mirrored, then the mirrors of our other structures and the capture points.
function scoutTick(army, stage, mine, anchor) {
  let sc = S.scout && !S.scout.dead && S.scout.leader ? S.scout : null;
  if (pickObjective(stage)) { if (sc) { sc.scouting = false; sc.order = null; note('scout found a target'); } S.scout = null; return; }
  const fa = mine.find(b => b.type === 'factory' && b.built >= 1), car = army.find(s => s.type === 'veh' && s.units[0].type === 'scout' && !s.wave);
  if (fa && !car && !S.carAsked && G.players[T].credits >= VEHICLES.scout.cost) { enqueue(fa, 'veh', 'scout'); S.carAsked = true; }
  if (car && sc !== car) { if (sc) { sc.scouting = false; sc.order = null; } sc = null; }   // a scout car takes over from a rifle squad
  if (!sc) {
    sc = car || army.find(s => s.type === 'rifle' && !s.wave && !s.raid && strength(s) > 0.5);
    if (!sc) return;
    S.scout = sc; sc.scouting = true; sc.raid = false; sc.order = null; note(`scouting with ${sc.call}`);
  }
  if (!sc.order) {
    // where to look (#41). On a mirrored map the enemy starts at the mirror of our base, so the mirror of our buildings
    // is the right guess (kept as it was, so shipped 1v1 matches play exactly as before: the first visit is the mirror of
    // our first building). Where an enemy starts elsewhere (a player's map that isn't mirrored, or 1v2), we scout the
    // enemies' start positions first, nearest first: anyone looking at the map can see them
    const home = MAP.bases[T], foes = MAP.bases.map((b, t) => ({ x: b.x, z: b.z, t })).filter(b => foe(b.t, T));
    const guess = foes.every(f => Math.hypot(f.x + home.x, f.z + home.z) < 20);
    const pts = S.scoutPts || (S.scoutPts = guess
      ? [{ x: -anchor.x, z: -anchor.z }, ...mine.map(b => ({ x: -b.x, z: -b.z })), ...POINTS.map(p => ({ x: p.x, z: p.z }))]
      : [...foes.sort((a, b) => dxz(a, anchor) - dxz(b, anchor)), ...mine.map(b => ({ x: -b.x, z: -b.z })), ...POINTS.map(p => ({ x: p.x, z: p.z }))]);
    const p = pts[guess ? (S.scoutI = (S.scoutI || 0) + 1) % pts.length : (S.scoutI = S.scoutI === undefined ? 0 : S.scoutI + 1) % pts.length];
    sc.order = { type: 'move', x: clamp(p.x + rr(-15, 15), -180, 180), z: clamp(p.z + rr(-15, 15), -180, 180) };
  }
}
// Tech (#50): during a siege a scout car parks where it can see the objective but no known tower can reach it, so the
// artillery (which fires at whatever its side can see) can shell the defenders as well as the towers
function spotPoint(obj, rally) {
  const towers = G.buildings.filter(t => t.alive && foe(t.team, T) && isTower(t) && knows(t)), base = Math.atan2(rally.x - obj.x, rally.z - obj.z);
  for (const da of [0, 0.3, -0.3, 0.6, -0.6, 0.9, -0.9]) {
    const a = base + da, x = clamp(obj.x + Math.sin(a) * A.spotFrom, -200, 200), z = clamp(obj.z + Math.cos(a) * A.spotFrom, -200, 200);
    if (towers.every(t => dxz(t, { x, z }) > towerRange(t) + 15)) return { x, z };
  }
  return { x: rally.x, z: rally.z };
}
function spotTick(army, stage) {
  const sg = S.siege; let sp = S.spotter && !S.spotter.dead && S.spotter.leader ? S.spotter : null;
  if (S.spotter && !sp) S.spotLost = G.time;   // lost one: wait before risking another
  // stand down with no siege, or when hurt (it goes home and the factory repairs it)
  if (!sg || !sg.obj || !sg.obj.alive || (sp && strength(sp) < 0.5)) { if (sp) { sp.spotting = false; sp.order = { type: 'move', x: stage.x, z: stage.z }; } S.spotter = null; return; }
  if (!sp) {
    if (G.time - (S.spotLost || -1e9) < 120) return;
    sp = army.find(s => s.type === 'veh' && s.units[0].type === 'scout' && !s.scouting && strength(s) > A.vehicleReady); if (!sp) return;
    S.spotter = sp; sp.spotting = true; sp.wave = false; sg.squads = sg.squads.filter(q => q !== sp); note(`${sp.call} spotting for the artillery`);
  }
  const p = spotPoint(sg.obj, sg.rallies[0]);
  if (!sp.order || sp.order.type !== 'move' || Math.hypot(sp.order.x - p.x, sp.order.z - p.z) > 6) sp.order = { type: 'move', x: p.x, z: p.z };
}
// Rusher (#48): an APC carries one infantry squad of each wave: it loads at the start, rides to the rally, and when the
// assault begins drives at the target and lets them out close to it
function assaultApcs() {
  const all = G.squads.filter(s => s.team === T && !s.dead && s.type === 'veh' && s.units[0].type === 'apc' && s.units[0].alive);
  const taxi = G.squads.some(s => s.team === T && !s.dead && s.type === 'eng') ? all[0] : null;   // the first one is the engineers' taxi
  return all.filter(q => q !== taxi).slice(0, A.assaultApcs);
}
function apcTick(stage) {
  const sg = S.siege;
  for (const q of assaultApcs()) {
    const apc = q.units[0], rider = apc.cargo;
    const home = () => { if (dxz(apc.p, stage) > 20 && (!q.order || dxz(q.order, stage) > 15)) q.order = { type: 'move', x: stage.x + rr(-8, 8), z: stage.z + rr(-8, 8) }; };
    if (!sg || !sg.obj || !sg.obj.alive) { if (rider && dxz(apc.p, stage) < 25) unload(apc); home(); continue; }
    if (!rider) {
      if (sg.phase === 'gather' && !G.squads.some(s => s.order && s.order.type === 'board' && s.order.tgt === apc)) {
        const s = sg.squads.find(s => (s.type === 'rifle' || s.type === 'at') && !s.inApc && s.leader && dxz(s.leader.p, apc.p) < 60);
        if (s) { s.order = { type: 'board', tgt: apc }; q.order = null; note(`${s.call} boarding ${q.call}`); }
      }
      if (sg.phase !== 'gather') home();
      continue;
    }
    const k = rider.prong || 0, Rp = sg.rallies[k];
    if (sg.phase === 'gather') { if (!q.order || dxz(q.order, Rp) > 8) q.order = { type: 'move', x: Rp.x, z: Rp.z }; continue; }
    const t = sg.tgts[k] || sg.obj, edge = dxz(apc.p, t) - (t.r || 0);
    // let them out close to the target, or before it drives into a known tower's reach (a cannon tower can kill an APC
    // between two of our thinks), or once it's badly hurt
    const tower = G.buildings.some(b => b.alive && foe(b.team, T) && isTower(b) && knows(b) && dxz(b, apc.p) < towerRange(b) + 5);
    if (edge < A.assaultDropAt || tower || apc.hp < apc.maxhp * 0.6) {
      unload(apc); rider.order = { type: 'amove', x: t.x + rr(-4, 4), z: t.z + rr(-4, 4) };
      note(`${q.call} dropped ${rider.call} ${Math.round(edge)} m from ${t.type}`); q.order = { type: 'move', x: Rp.x, z: Rp.z };
    } else {
      const d = dxz(t, apc.p) || 1, r = (t.r || 0) + A.assaultDropAt - 8, x = t.x + (apc.p.x - t.x) / d * r, z = t.z + (apc.p.z - t.z) / d * r;
      if (!q.order || Math.hypot(q.order.x - x, q.order.z - z) > 6) q.order = { type: 'move', x, z };
    }
  }
}
function military(dt) {
  S.milT -= dt; if (S.milT > 0) return; S.milT = 1.5;
  const mine = G.buildings.filter(b => b.alive && b.team === T);
  const anchor = mine.find(b => b.type === 'hq') || mine[0]; if (!anchor) return;
  const army = G.squads.filter(isArmy);
  const toC = Math.atan2(-anchor.x, -anchor.z), stage = { x: anchor.x + Math.sin(toC) * 50, z: anchor.z + Math.cos(toC) * 50 };
  scoutTick(army, stage, mine, anchor);
  if (A.spotter) spotTick(army, stage);
  if (A.assaultApcs) apcTick(stage);
  const healthy = s => strength(s) >= A.retreatAt;
  const ready = s => strength(s) >= (s.type === 'veh' ? A.vehicleReady : A.retreatAt);
  const factory = mine.find(b => b.type === 'factory' && b.built >= 1);

  // defence: an enemy near the base pulls in nearby squads that aren't on a siege
  let threat = null;
  for (const u of G.units) if (u.alive && foe(u.team, T) && mine.some(b => dxz(b, u.p) < A.defendRadius + b.r)) { threat = u; break; }
  if (threat) for (const s of army) if (!s.wave && !s.scouting && s.leader && dxz(s.leader.p, threat.p) < 160 && (!s.order || s.order.type !== 'amove' || dxz(s.order, threat.p) > 25)) s.order = { type: 'amove', x: threat.p.x + rr(-5, 5), z: threat.p.z + rr(-5, 5) };

  // what a wave achieved: enemy structures standing when it went in that have since fallen (for the AI log)
  const razed = sg => sg && sg.foes0 ? ` razed ${sg.foes0.filter(id => !G.buildings.some(b => b.id === id && b.alive)).length}` : '';
  // siege: launch, gather, assault
  let sg = S.siege;
  if (sg) {
    sg.squads = sg.squads.filter(s => !s.dead && s.wave);
    for (const s of sg.squads) if (sg.phase === 'assault' && !healthy(s)) leaveSiege(s, stage);   // broken squads fall back
    sg.squads = sg.squads.filter(s => s.wave);
    if (!sg.squads.length) { note(`siege spent${razed(sg)}`); S.siege = sg = null; S.nextWave = G.time + A.waveInterval; }
  }
  const atStage = army.filter(s => !s.wave && !s.raid && !s.scouting && !s.spotting && s.leader && ready(s) && (!s.order || s.retreat) && dxz(s.leader.p, stage) < 70);
  const rallyOf = (sg, s) => sg.rallies[s.prong || 0];
  const toRally = (sg, s) => { const r = rallyOf(sg, s); s.order = { type: 'move', x: r.x + rr(-10, 10), z: r.z + rr(-10, 10) }; };
  if (!sg) {
    const size = Math.min(A.waveMax, A.waveBase + S.waveN * A.waveGrowth), strong = dominant(T);
    const available = army.filter(s => !s.raid && !s.scouting && s.leader && ready(s)).length;   // a dominant AI still waits for most of its army
    // an ally's wave is gathering: join it with a smaller wave, a little early, so the two arrive together (#61)
    const ally = allySiege(), join = ally && ally.sg.phase === 'gather' && G.time > S.nextWave - A.waveInterval * 0.6 && atStage.length >= Math.max(2, Math.ceil(size / 2));
    if (join || (G.time > S.nextWave && atStage.length >= size) || (strong && G.time > A.dominanceAfter && atStage.length >= Math.max(3, Math.ceil(available * 0.6)))) {
      const obj = ally ? ally.sg.obj : pickObjective(stage);   // with an ally attacking, the same target from our side
      if (obj) {
        const rallies = [rallyFor(obj, stage)];
        // flanking: sometimes a second prong comes in on an approach swung round the objective (ADR 0028)
        if (atStage.length >= 4 && R() < A.flankChance) {
          const d = dxz(obj, stage), a0 = Math.atan2(stage.x - obj.x, stage.z - obj.z) + (R() < 0.5 ? -1 : 1) * A.flankAngle;
          const r2 = rallyFor(obj, { x: obj.x + Math.sin(a0) * d, z: obj.z + Math.cos(a0) * d });
          if (dxz(r2, rallies[0]) > 35 && Math.abs(r2.x) < 200 && Math.abs(r2.z) < 200) rallies.push(r2);
        }
        sg = S.siege = { obj, rallies, rally: rallies[0], phase: 'gather', t: 0, squads: atStage, go: 0, tgts: [null, null], lastHp: [1e9, 1e9], close: [1e9, 1e9] };
        sg.wait = A.gatherTime + Math.max(...rallies.map(r => dxz(r, stage))) / 3.5;
        // split heavy units first so each prong gets its share of tanks and rockets
        const order = [...atStage].sort((x, y) => (y.type !== 'rifle') - (x.type !== 'rifle'));
        order.forEach((s, i) => { s.wave = true; s.retreat = false; s.prong = rallies.length > 1 ? i % 2 : 0; toRally(sg, s); });
        if (ally) { sg.partner = ally.a; if (ally.sg.partner === undefined) ally.sg.partner = T; }   // a team number, not the siege itself, so saves stay acyclic
        S.waveN++; note(`launch ${atStage.length} squads at ${obj.type}#${obj.id}${strong ? ' (dominant)' : ''}${rallies.length > 1 ? ' in two prongs' : ''}${ally ? ` with T${ally.a}${join ? ' (joining)' : ''}` : ''}`);
      }
    }
  } else {
    sg.t += 1.5;
    // fresh squads join while the wave is still gathering (the smaller prong); once the assault starts, they wait for the next wave
    if (sg.phase === 'gather' && atStage.length) for (const s of atStage) {
      s.wave = true; s.retreat = false; s.prong = sg.rallies.length > 1 && sg.squads.filter(q => q.prong === 1).length < sg.squads.filter(q => !q.prong).length ? 1 : 0;
      sg.squads.push(s); toRally(sg, s);
    }
    if (sg.phase === 'gather') {
      const here = sg.squads.filter(s => s.leader && dxz(s.leader.p, rallyOf(sg, s)) < 24).length;
      // a joint attack goes in together: each waits for the other to be ready too, up to 30 s past its own wait
      sg.ready = here >= Math.ceil(sg.squads.length * 0.75) || sg.t > sg.wait;
      const p = sg.partner !== undefined ? STATES[sg.partner].siege : null, partnerHolds = p && p.phase === 'gather' && !p.ready && p.squads.length && sg.t < sg.wait + 30;
      if (sg.ready && !partnerHolds) { sg.phase = 'assault'; sg.go = G.time; sg.progressT = G.time; sg.power0 = sg.squads.reduce((n, s) => n + strength(s) * (s.type === 'veh' ? POWER[s.units[0].type] || 1 : 6), 0); sg.foes0 = G.buildings.filter(b => b.alive && foe(b.team, T)).map(b => b.id); note(`assault with ${sg.squads.length}, ${here} at rally, on ${sg.obj.type}#${sg.obj.id} team ${sg.obj.team}`); }
    }
    if (sg.phase === 'assault') {
      // each prong clears the towers on its own side first, then both converge on the objective
      const tg = sg.rallies.map((r, k) => siegeTarget(sg, r));
      if (!tg[0]) { note(`objective down${razed(sg)}`); for (const s of sg.squads) { s.wave = false; s.order = null; } S.siege = null; }
      else {
        const changed = tg.map((t, k) => t !== sg.tgts[k]);
        tg.forEach((t, k) => { if (changed[k] && t) note(`prong ${k + 1} target ${t.type} hp ${Math.round(t.hp)}`); sg.tgts[k] = t; });
        // progress = a target loses health or its prong closes in on it; 60 s without any calls the siege off
        let moved = false;
        tg.forEach((t, k) => {
          if (!t) return;
          const close = Math.min(...sg.squads.filter(s => s.leader && (s.prong || 0) === k).map(s => dxz(s.leader.p, t)), 1e9);
          if (changed[k]) { sg.close[k] = 1e9; sg.lastHp[k] = t.hp + 2; }
          if (t.hp < sg.lastHp[k] - 1 || close < sg.close[k] - 3) { moved = true; sg.lastHp[k] = t.hp; sg.close[k] = Math.min(close, sg.close[k]); }
        });
        if (moved || changed.some(Boolean)) sg.progressT = G.time;
        // a wave worn down below a third of its starting power pulls back rather than feeding the defence
        const power = sg.squads.reduce((n, s) => n + strength(s) * (s.type === 'veh' ? POWER[s.units[0].type] || 1 : 6), 0);
        if (power < A.breakAt * sg.power0) { note(`wave broken (${power.toFixed(1)} of ${sg.power0.toFixed(1)})${razed(sg)}`); for (const s of sg.squads) leaveSiege(s, stage); for (const s of sg.squads) s.retreat = !healthy(s); S.siege = null; S.nextWave = G.time + A.waveInterval; return; }
        if (G.time - sg.progressT > A.stallTime) { note(`stalled on ${tg[0].type} hp ${Math.round(tg[0].hp)}${razed(sg)}`); for (const s of sg.squads) leaveSiege(s, stage); for (const s of sg.squads) s.retreat = !healthy(s); S.siege = null; S.nextWave = G.time + A.waveInterval / 2; return; }
        const lead = G.time - sg.go < A.infantryLead && sg.squads.some(s => s.type === 'veh');
        for (const s of sg.squads) {
          if (!s.leader || s.inApc || (s.order && s.order.type === 'board')) continue;   // riding in, or getting in, an assault APC
          const k = s.prong || 0, tgt = tg[k] || tg[0], ch = changed[k];
          const heavy = s.type === 'veh' || s.type === 'at';   // tanks and rockets break structures; rifles screen them
          if (heavy) { if (ch || !s.order || s.order.tgt !== tgt) s.order = { type: 'attack', tgt }; }
          else if (!lead && (ch || !s.order || s.order.type !== 'amove')) s.order = { type: 'amove', x: tgt.x + rr(-6, 6), z: tgt.z + rr(-6, 6) };
        }
      }
    }
  }
  // regroup broken squads waiting at home
  regroup(army.filter(s => !s.wave && s.leader && !healthy(s) && s.type !== 'veh' && dxz(s.leader.p, stage) < 70));
  if (G.aiDebug) G.aiDebug[T] = { waveN: S.waveN, phase: S.siege ? S.siege.phase + ':' + S.siege.squads.length : '-', sg: S.siege };

  // idle squads: contest capture points with up to two squads, the rest gather at the staging point
  let raiders = army.filter(s => s.raid && !s.dead).length;
  for (const s of army) {
    if (s.order || s.wave || s.scouting || s.spotting || !s.leader) continue;
    const pts = POINTS.filter(p => p.own !== side(T)).sort((a, b) => dxz(a, s.leader.p) - dxz(b, s.leader.p));
    if (raiders < 2 && pts.length && s.type !== 'veh' && healthy(s)) { s.raid = true; raiders++; const p = pts[0]; s.order = { type: 'amove', x: p.x + rr(-4, 4), z: p.z + rr(-4, 4) }; continue; }
    // raiders with every point taken stay on the last one, holding it (#9: releasing them to the army made matches longer,
    // 27 of 36 on target against 30, probably because unheld points change hands and keep the losing side's income up)
    if (s.raid) { if (pts.length) { const p = pts[0]; s.order = { type: 'amove', x: p.x + rr(-4, 4), z: p.z + rr(-4, 4) }; } continue; }
    if (s.type === 'veh' && factory && !ready(s)) { if (dxz(s.leader.p, factory) > ECON.repairRange) toFactory(s, factory); continue; }   // damaged vehicles wait at the factory
    if (dxz(s.leader.p, stage) > 14) s.order = { type: 'move', x: stage.x + rr(-12, 12), z: stage.z + rr(-12, 12) };
  }
}
