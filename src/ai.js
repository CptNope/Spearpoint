// Enemy commander: economy, build order, production, upgrades, defence and attack waves.
import { rand, dxz } from './engine.js';
import { AI, BUILDINGS, VEHICLES, SQUADS, RESEARCH, ECON } from './config.js';
import { G, pop } from './state.js';
import { canPlace, placeBuilding, upgradeCost } from './entities.js';
import { enqueue, meets } from './sim.js';
import { ORE, POINTS } from './world.js';

let T = 1, S = null;
const STATES = [0, 1].map(() => ({ think: 3, waveN: 0, nextWave: AI.firstWaveAt, extraTowers: 0, milT: 0 }));
const isArmy = s => s.team === T && !s.dead && !(s.type === 'veh' && s.units[0].type === 'harvester');

function findSpot(type, anchor) {
  const B = BUILDINGS[type], toC = Math.atan2(-anchor.x, -anchor.z);
  if (type === 'refinery') {
    const fields = ORE.filter(f => f.amt > 1500 && !G.buildings.some(b => b.alive && b.type === 'refinery' && dxz(b, f) < 30)).sort((a, b) => dxz(a, anchor) - dxz(b, anchor));
    for (const f of fields.slice(0, 2)) for (let k = 0; k < 40; k++) {
      const a = Math.atan2(anchor.x - f.x, anchor.z - f.z) + rand(-1.2, 1.2), d = f.r + B.r + rand(3, 9);
      const x = f.x + Math.sin(a) * d, z = f.z + Math.cos(a) * d; if (!canPlace(T, type, x, z)) return { x, z };
    }
    return null;
  }
  const tower = type === 'gtower' || type === 'ctower';
  for (let k = 0; k < 80; k++) {
    const a = toC + rand(-1, 1) * (tower ? 1.1 : 2.2), d = tower ? rand(28, 48) : rand(16, 40);
    const x = anchor.x + Math.sin(a) * d, z = anchor.z + Math.cos(a) * d;
    if (!canPlace(T, type, x, z)) return { x, z };
  }
  return null;
}
// walks the build order; returns the credits it is saving for (0 if nothing to save for)
function tryBuild(pl, mine, anchor) {
  const have = t => mine.filter(b => b.type === t).length, lvls = t => mine.filter(b => b.type === t).reduce((n, b) => n + b.lvl - 1, 0);
  const need = { hq: 1, refinery: 1, barracks: 1 }, needUp = {};
  let next = null;
  for (const it of AI.buildOrder) {
    if (it.startsWith('res:')) { const k = it.slice(4); if (!pl.research[k] && !pl.researching[k]) { next = it; break; } continue; }
    if (it.startsWith('up:')) { const t = it.slice(3); needUp[t] = (needUp[t] || 0) + 1; if (have(t) && lvls(t) < needUp[t] + (mine.some(b => b.type === t && b.queue.some(q => q.kind === 'upgrade')) ? -1 : 0)) { next = it; break; } }
    else { need[it] = (need[it] || 0) + 1; if (have(it) < need[it]) { next = it; break; } }
  }
  if (!next) {
    if (pl.credits > 2400 && have('refinery') < 3) next = 'refinery';
    else if (pl.credits > 2000 && S.extraTowers < 6) { next = Math.random() < 0.5 ? 'gtower' : 'ctower'; S.extraTowers++; }
  }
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
  const pl = G.players[T]; if (pl.defeated || G.players[1 - T].defeated) return;
  military(dt);
  S.think -= dt; if (S.think > 0) return; S.think = AI.thinkEvery;
  const mine = G.buildings.filter(b => b.alive && b.team === T);
  const anchor = mine.find(b => b.type === 'hq') || mine[0]; if (!anchor) return;
  const idle = t => mine.find(b => b.type === t && b.built >= 1 && b.queue.length === 0);

  // economy: keep harvesters topped up
  const refs = mine.filter(b => b.type === 'refinery' && b.built >= 1).length;
  const harv = G.units.filter(u => u.alive && u.team === T && u.type === 'harvester').length + mine.reduce((n, b) => n + b.queue.filter(q => q.key === 'harvester').length, 0);
  if (refs && harv < refs * AI.harvestersPerRefinery) { const f = idle('factory'); if (f) enqueue(f, 'veh', 'harvester'); }

  const saving = tryBuild(pl, mine, anchor);
  const reserve = saving;
  const infSquads = G.squads.filter(s => s.team === T && !s.dead && s.type !== 'veh').length;

  // production (saving for the build order comes first, unless we're under attack)
  const tanks = G.units.filter(u => u.alive && u.team === T && u.type === 'tank').length + mine.reduce((n, b) => n + b.queue.filter(q => q.key === 'tank').length, 0);
  const wantTank = meets(T, VEHICLES.tank.req) && tanks < infSquads * AI.tanksPerInfantry && !!idle('factory');
  const br = idle('barracks');
  if (br && infSquads < AI.maxInfantrySquads + Math.min(S.waveN, AI.infantryCapGrowth) && (infSquads < 3 || (!wantTank && pl.credits > 360 + reserve))) enqueue(br, 'squad', meets(T, SQUADS.at.req) && Math.random() < (playerVehicles() > 2 ? 0.6 : 0.3) ? 'at' : 'rifle');
  const fa = idle('factory');
  // the first two tanks jump the build-order queue, otherwise saving and tank priority deadlock each other
  if (fa && pl.credits > (wantTank ? VEHICLES.tank.cost + (tanks < 2 ? 0 : reserve) : 1100 + reserve)) { if (meets(T, VEHICLES.tank.req)) enqueue(fa, 'veh', Math.random() < 0.75 ? 'tank' : 'scout'); else if (Math.random() < 0.35) enqueue(fa, 'veh', 'scout'); }

  // late upgrades with spare money (research is in the build order)
  if (!saving && pl.credits > 2600) {
    const b = mine.find(x => x.built >= 1 && x.lvl < 3 && x.queue.length === 0 && upgradeCost(x) && x.type !== 'armory');
    if (b) enqueue(b, 'upgrade');
  }
}
const playerVehicles = () => G.units.filter(u => u.alive && u.team !== T && u.kind === 'veh' && u.type !== 'harvester').length;

function military(dt) {
  S.milT -= dt; if (S.milT > 0) return; S.milT = 1.5;
  const mine = G.buildings.filter(b => b.alive && b.team === T);
  const anchor = mine.find(b => b.type === 'hq') || mine[0]; if (!anchor) return;
  const army = G.squads.filter(isArmy);
  const toC = Math.atan2(-anchor.x, -anchor.z), stage = { x: anchor.x + Math.sin(toC) * 50, z: anchor.z + Math.cos(toC) * 50 };

  // defence: anything of ours near the base pulls nearby squads in
  let threat = null;
  for (const u of G.units) if (u.alive && u.team !== T && mine.some(b => dxz(b, u.p) < AI.defendRadius + b.r)) { threat = u; break; }
  if (threat) for (const s of army) if (!s.wave && s.leader && dxz(s.leader.p, threat.p) < 160 && (!s.order || s.order.type !== 'amove' || dxz(s.order, threat.p) > 25)) s.order = { type: 'amove', x: threat.p.x + rand(-5, 5), z: threat.p.z + rand(-5, 5) };

  // waves
  const idleArmy = army.filter(s => !s.wave && !s.order && s.leader && dxz(s.leader.p, stage) < 60);
  const size = Math.min(AI.waveMax, AI.waveBase + S.waveN * AI.waveGrowth);
  if (G.time > S.nextWave && idleArmy.length >= size) {
    const tgt = nearestEnemyBuilding(stage);
    if (tgt) { for (const s of idleArmy) { s.wave = true; s.order = { type: 'attack', tgt }; } S.waveN++; S.nextWave = G.time + 110; }
  }
  // wave squads that finished their target pick the next one
  for (const s of army) if (s.wave && !s.order && s.leader) { const t = nearestEnemyBuilding(s.leader.p); if (t) s.order = { type: 'attack', tgt: t }; }

  // idle squads: contest capture points with up to two squads, the rest gather at the staging point
  let raiders = army.filter(s => s.raid && !s.dead).length;
  for (const s of army) {
    if (s.order || s.wave || !s.leader) continue;
    const pts = POINTS.filter(p => p.own !== T).sort((a, b) => dxz(a, s.leader.p) - dxz(b, s.leader.p));
    if (raiders < 2 && pts.length && s.type !== 'veh') { s.raid = true; raiders++; const p = pts[0]; s.order = { type: 'amove', x: p.x + rand(-4, 4), z: p.z + rand(-4, 4) }; continue; }
    if (s.raid) { if (pts.length) { const p = pts[0]; s.order = { type: 'amove', x: p.x + rand(-4, 4), z: p.z + rand(-4, 4) }; } continue; }
    if (dxz(s.leader.p, stage) > 14) s.order = { type: 'move', x: stage.x + rand(-12, 12), z: stage.z + rand(-12, 12) };
  }
}
function nearestEnemyBuilding(p) {
  let best = null, bd = 1e9;
  for (const b of G.buildings) if (b.alive && b.team !== T) { const d = dxz(b, p) * (b.type === 'gtower' || b.type === 'ctower' ? 1.3 : 1); if (d < bd) { bd = d; best = b; } }
  return best;
}
