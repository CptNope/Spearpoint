#!/usr/bin/env node
// Regenerates the stat tables in the docs from src/config.js, so docs never drift from the game.
//   node tools/gen-docs.mjs          rewrite the tables in place
//   node tools/gen-docs.mjs --check  exit 1 if any table is out of date (used by CI)
// Tables live between <!-- gen:name --> and <!-- /gen:name --> markers.
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { ECON, WEAPONS, INFANTRY, SQUADS, VEHICLES, BUILDINGS, BUILD_MENU, RESEARCH, AI, MAP, COMBAT, POWER, ENGINEER, WALL, TRANSPORT, VISION, PERSONALITIES, upgradeCostFor } from '../src/config.js';
import { upgradeEffects, researchEffects, researchSummary, lineText, dps, squadDps, squadHp } from '../src/effects.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const n = v => Number(v).toLocaleString('en-US', { maximumFractionDigits: 2 });
const s = v => `${n(v)} s`;
const pct = v => `${v > 0 ? '+' : ''}${Math.round(v * 100)}%`;
const table = (head, rows, align) => {
  const al = align || head.map(() => '---');
  return [`| ${head.join(' | ')} |`, `|${al.map(a => (a === 'r' ? '---:' : a === 'c' ? ':---:' : '---')).join('|')}|`, ...rows.map(r => `| ${r.join(' | ')} |`)].join('\n');
};
const WEAPON_USERS = {};
for (const [k, I] of Object.entries(INFANTRY)) (WEAPON_USERS[I.weapon] ||= []).push(I.name);
for (const V of Object.values(VEHICLES)) if (V.weapon) (WEAPON_USERS[V.weapon] ||= []).push(V.name);
for (const B of Object.values(BUILDINGS)) if (B.weapon) (WEAPON_USERS[B.weapon] ||= []).push(B.name);
const reqTxt = r => (r ? `${BUILDINGS[r.b].name} L${r.lvl}` : '—');
const lc = t => (/^[A-Z][a-z]/.test(t) ? t[0].toLowerCase() + t.slice(1) : t);   // keep acronyms like "AT

/* ---------- combat maths: hitChance, dps, squadDps, squadHp live in src/effects.js (shared with the encyclopedia) ---------- */
const attackers = [
  ['Rifle squad', SQUADS.rifle.cost, cls => squadDps(SQUADS.rifle.roster, cls)],
  ['AT team', SQUADS.at.cost, cls => squadDps(SQUADS.at.roster, cls)],
  ['Scout car', VEHICLES.scout.cost, cls => dps(WEAPONS.mg, cls)],
  ['Battle tank', VEHICLES.tank.cost, cls => dps(WEAPONS.cannon, cls)],
  ['Gun tower L1', BUILDINGS.gtower.cost, cls => dps(WEAPONS.towerMg, cls)],
  ['Cannon tower L1', BUILDINGS.ctower.cost, cls => dps(WEAPONS.towerGun, cls)],
];
const targets = [
  ['Rifle squad', 'inf', squadHp(SQUADS.rifle.roster)],
  ['AT team', 'inf', squadHp(SQUADS.at.roster)],
  ['Scout car', 'veh', VEHICLES.scout.hp],
  ['Battle tank', 'veh', VEHICLES.tank.hp],
  ['Harvester', 'veh', VEHICLES.harvester.hp],
  ['Gun tower', 'tower', BUILDINGS.gtower.hp],
  ['Cannon tower', 'tower', BUILDINGS.ctower.hp],
  ['Barracks', 'bld', BUILDINGS.barracks.hp],
  ['Headquarters', 'bld', BUILDINGS.hq.hp],
];
const ttk = sec => { const t = Math.round(sec); return t > 600 ? '—' : t >= 60 ? `${Math.floor(t / 60)}m ${String(t % 60).padStart(2, '0')}s` : `${t} s`; };

/* ---------- economy maths (mirrors sim.js harvester) ---------- */
function harvesterPerMin(dist) {
  const v = VEHICLES.harvester.speed * 0.85;                // average speed incl. turning and accel
  const cycle = ECON.harvesterLoad / ECON.harvestRate + 2 * dist / v + ECON.unloadTime + 2;
  return ECON.harvesterLoad / cycle * 60;
}

/* ---------- blocks ---------- */
const B = {};
B.economy = table(['Setting', 'Value'], [
  ['Starting credits', n(ECON.startCredits)],
  ['Harvester load', `${n(ECON.harvesterLoad)} ore`],
  ['Mining rate', `${n(ECON.harvestRate)} ore/s while parked in a field`],
  ['Unload time', s(ECON.unloadTime)],
  ['Ore per field', `${n(ECON.oreFieldAmount)}, regrowing ${n(ECON.oreRegen)}/s up to the cap`],
  ['Ore fields', `${MAP.ore.length} (mirrored pairs)`],
  ['Harvesters move on below', `${n(ECON.fieldLow)} ore`],
  ['Capture point income', `+${n(ECON.pointIncome)} credits/s per point held (${MAP.points.length} points)`],
  ['Capture speed', `${n(ECON.captureRate)} of the bar per second per soldier, up to 4 soldiers`],
  ['Build radius', `${n(ECON.buildRadius)} m from a finished structure (refineries: any ore field)`],
  ['Population cap', `${n(ECON.popCap)} (infantry 1 each, vehicles ${Object.values(VEHICLES).map(v => v.pop).join('/')})`],
  ['Sell refund', `${Math.round(ECON.sellRefund * 100)}% of the money invested, scaled by health`],
  ['Vehicle repair', `${Math.round(ECON.repairRate * 1000) / 10}% of health per second within ${n(ECON.repairRange)} m of your own vehicle factory, free`],
  ['Structure repair', `toggle on the command card: ${Math.round(ECON.structRepairRate * 100)}% of health per second, ${ECON.repairCost} credits per health point; stops when full, pauses without credits`],
]);
B.structures = table(['Structure', 'Cost', 'Build', 'Health', 'Power', 'Radius', 'Height', 'Notes'],
  Object.entries(BUILDINGS).map(([k, b]) => [b.name, b.buildable === false ? 'start only' : n(b.cost), b.buildable === false ? '—' : s(b.time), n(b.hp), b.supply ? `+${n(b.supply)}` : b.draw ? `−${n(b.draw)}` : '—', n(b.r), n(b.h),
    [b.freeUnit && `comes with a free ${b.freeUnit}`, b.trains && `trains ${b.trains.map(t => SQUADS[t].name).join(', ')}`, b.builds && `builds ${b.builds.map(t => VEHICLES[t].name).join(', ')}`, b.research && 'researches upgrades', b.weapon && `weapon: ${b.weapon}`, k === 'power' && 'supplies power', k === 'wall' && 'per 2 m segment; no levels', k === 'gate' && 'opens for your side only; no levels'].filter(Boolean).join('; ') || 'base anchor']),
  ['---', 'r', 'r', 'r', 'r', 'r', 'r', '---']);
B.upgrades = table(['Structure', 'L2 cost', 'L2 time', 'L3 cost', 'L3 time', 'Health L1/L2/L3', 'Other per level'],
  Object.entries(BUILDINGS).filter(([, b]) => !b.noUpgrade).map(([k, b]) => {
    const a = upgradeCostFor(k, 1), c = upgradeCostFor(k, 2);
    const other = [b.lvlRadius && `build radius +${b.lvlRadius.join('/+')} m`, b.lvlSpeed && `production ×${b.lvlSpeed.join('/×')}`, b.lvlIncome && `ore value ×${b.lvlIncome.join('/×')}`, b.lvlDmg && `damage ×${b.lvlDmg.join('/×')}`, b.lvlRange && `range ×${b.lvlRange.join('/×')}`, b.lvlPower && `power ${b.lvlPower.map(x => n(b.supply * x)).join('/')}`].filter(Boolean).join('; ') || '—';
    return [b.name, n(a.cost), s(a.time), n(c.cost), s(c.time), b.lvlHp.map(x => n(b.hp * x)).join(' / '), other];
  }), ['---', 'r', 'r', 'r', 'r', 'r', '---']);
B.unlocks = table(['Unlock', 'Requires'], [
  ...Object.values(SQUADS).map(q => [q.name, reqTxt(q.req)]), ...Object.values(VEHICLES).map(v => [v.name, reqTxt(v.req)]),
  ['Research', 'Armory'], ['Structures', 'any finished structure within the build radius'],
]);
B.research = table(['Research', 'Cost', 'Time', 'Effect', 'Exactly'], Object.entries(RESEARCH).map(([k, r]) => [r.name, n(r.cost), s(r.time), researchSummary(k), researchEffects(k).map(lineText).join('<br>')]), ['---', 'r', 'r', '---', '---']);
// the same text the command card shows on each upgrade button (src/effects.js)
B.upgradeEffects = table(['Structure', 'Step', 'Cost', 'Time', 'Exactly'],
  Object.keys(BUILDINGS).filter(k => !BUILDINGS[k].noUpgrade).flatMap(k => [1, 2].map(l => { const c = upgradeCostFor(k, l); return [BUILDINGS[k].name, `${l} → ${l + 1}`, n(c.cost), s(c.time), upgradeEffects(k, l).map(lineText).join('<br>')]; })),
  ['---', '---', 'r', 'r', '---']);
B.squads = table(['Squad', 'Cost', 'Time', 'Soldiers', 'Total health', 'Requires'],
  Object.values(SQUADS).map(q => [q.name, n(q.cost), s(q.time), q.roster.map((r, i) => (i === 0 ? 'Leader ' : '') + lc(INFANTRY[r].name)).join(', '), n(Math.round(squadHp(q.roster))), reqTxt(q.req)]),
  ['---', 'r', 'r', '---', 'r', '---']);
B.infantry = table(['Soldier', 'Health', 'Speed (m/s)', 'Weapon'], Object.values(INFANTRY).map(i => [i.name, n(i.hp), n(i.speed), i.weapon]), ['---', 'r', 'r', '---']);
B.vehicles = table(['Vehicle', 'Cost', 'Time', 'Health', 'Speed (m/s)', 'Turn (rad/s)', 'Weapon', 'Pop', 'Requires'],
  Object.values(VEHICLES).map(v => [v.name, n(v.cost), s(v.time), n(v.hp), n(v.speed), n(v.turn), v.weapon || '—', n(v.pop), reqTxt(v.req)]),
  ['---', 'r', 'r', 'r', 'r', 'r', '---', 'r', '---']);
B.weapons = table(['Weapon', 'Used by', 'Trigger', 'Range', 'Damage', 'Interval', 'Accuracy', 'Mag / reload', 'vs inf', 'vs veh', 'vs bld', 'Projectile', 'Suppression'],
  Object.entries(WEAPONS).map(([k, w]) => [k, (WEAPON_USERS[k] || []).join(', '), w.semi ? 'semi' : 'automatic', `${n(w.range)} m`, n(w.dmg), s(w.rof), `${Math.round(w.acc * 100)}%`, w.mag >= 900 ? '∞' : w.reload ? `${w.mag} / ${s(w.reload)}` : `${w.mag} / —`, n(w.vs.inf), n(w.vs.veh), w.vs.tower ? `${n(w.vs.bld)} (towers ${n(w.vs.tower)})` : n(w.vs.bld), w.proj ? `${w.proj}, ${n(w.speed)} m/s, ${n(w.splash)} m splash` : 'hitscan', w.proj ? `${Math.round(w.sup * 100)}% per blast` : `${Math.round(w.sup * 100)}% per round`]),
  ['---', '---', '---', 'r', 'r', 'r', 'r', 'r', 'r', 'r', 'r', '---', 'r']);
B.power = table(['Rule', 'Value'], [
  ['Supply', Object.values(BUILDINGS).filter(b => b.supply).map(b => `${b.name} +${n(b.supply)}${b.lvlPower ? ` (${b.lvlPower.slice(1).map(x => n(b.supply * x)).join(' and ')} at levels 2 and 3)` : ''}`).join('; ')],
  ['Draw', Object.values(BUILDINGS).filter(b => b.draw).map(b => `${b.name.toLowerCase()} ${n(b.draw)}`).join(', ')],
  ['Counted', 'finished structures only: a structure under construction neither uses nor supplies power'],
  ['Short power', `when draw exceeds supply, every structure of that side runs at ${Math.round(POWER.short * 100)}% speed: construction, training, building vehicles, upgrades, research and tower fire`],
  ['Damaged plants', `a power plant below ${Math.round(POWER.damagedBelow * 100)}% health gives ${Math.round(POWER.damagedOutput * 100)}% of its supply`],
]);
B.engineers = table(['Rule', 'Value'], [
  ['Team', `${SQUADS.eng.roster.length} engineers, ${n(SQUADS.eng.cost)} credits, ${s(SQUADS.eng.time)} at the barracks`],
  ['Capture', `right-click an enemy structure below ${Math.round(ENGINEER.captureBelow * 100)}% health: one engineer goes inside and the structure changes sides. Above that, the team waits beside it`],
  ['Can\'t capture', ENGINEER.noCapture.map(k => BUILDINGS[k].name).join(', ')],
  ['Repair', `${n(ENGINEER.repairBld)} health per second per engineer on structures, ${n(ENGINEER.repairVeh)} on vehicles; free`],
  ['Reach', `${n(ENGINEER.reach)} m from a structure's edge or a vehicle`],
  ['On their own', `with no orders, a team repairs anything damaged within ${n(ENGINEER.autoRange)} m`],
]);
B.walls = table(['Rule', 'Value'], [
  ['Wall', `${n(BUILDINGS.wall.cost)} credits and ${n(BUILDINGS.wall.hp)} health per ${n(WALL.seg)} m segment, ${s(BUILDINGS.wall.time)} to build each; up to ${n(WALL.maxLen)} m per wall`],
  ['Gate', `${n(BUILDINGS.gate.cost)} credits, ${n(BUILDINGS.gate.hp)} health, about ${n(BUILDINGS.gate.r * 2)} m wide: wide enough for a tank. Dropped on your own wall it replaces the segments under it (refunded)`],
  ['Who passes', 'walls block everyone; a gate opens for its own side and blocks the other, on the nav grid and physically'],
  ['Sight and fire', 'walls and gates don\'t block line of sight, so towers fire over them; shots fired by hand still hit them'],
  ['Placement', 'near your base, off trees, rocks, ore and capture points, and not on other structures. No vehicle gap or route rule: walls that seal in your production or docks are allowed with a warning, so you can add the gate after'],
  ['Power, levels, capture', 'none: walls use no power, have no upgrades and can\'t be captured'],
]);
B.transport = table(['Rule', 'Value'], [
  ['APC', `${n(VEHICLES.apc.cost)} credits, ${s(VEHICLES.apc.time)} at the vehicle factory (no upgrade needed), ${n(VEHICLES.apc.hp)} health, ${n(VEHICLES.apc.speed)} m/s, a machine gun`],
  ['Capacity', 'one infantry squad of any kind'],
  ['Boarding', `select the squad and right-click the APC; it boards once its leader is within ${n(TRANSPORT.boardReach)} m of the APC. Leading a squad yourself: F beside an empty APC, and you take the wheel`],
  ['Riding', "passengers can't shoot or be shot, don't take or hold capture points, and still count toward your army size. Orders you give a riding squad go to its APC"],
  ['Unloading', 'the Unload button on the card (or F while you drive it): the squad steps out behind the APC'],
  ['Destroyed APC', `passengers bail out, each losing about ${Math.round(TRANSPORT.bailDamage * 100)}% of their health (between ${Math.round(TRANSPORT.bailDamage * 60)}% and ${Math.round(TRANSPORT.bailDamage * 140)}%); some may not make it`],
]);
B.fog = table(['Sees', 'Metres'], [
  ['Infantry', n(VISION.infantry)], ['Scout car', n(VISION.scout)], ['Other vehicles', n(VISION.vehicle)], ['Artillery', n(VISION.arty)],
  ['Structures', `${n(VISION.building)} past their edge`], ['Towers', `${n(VISION.tower)} past their edge`],
]);
B.artillery = table(['Rule', 'Value'], [
  ['Artillery', `${n(VEHICLES.arty.cost)} credits, ${s(VEHICLES.arty.time)}, needs a level ${VEHICLES.arty.req.lvl} vehicle factory; ${n(VEHICLES.arty.hp)} health, ${n(VEHICLES.arty.speed)} m/s`],
  ['Range', `${n(WEAPONS.howitzer.minRange)}–${n(WEAPONS.howitzer.range)} m; nothing inside the minimum`],
  ['Targets', 'enemy units your side can see right now (anyone\'s eyes), or enemy structures your side has spotted. No line of sight needed'],
  ['Firing', `only when stopped; one shell every ${n(WEAPONS.howitzer.rof)} s, ${n(WEAPONS.howitzer.dmg)} damage on a direct hit (×${WEAPONS.howitzer.vs.bld} on structures, ×${WEAPONS.howitzer.vs.veh} on vehicles), splash ${n(WEAPONS.howitzer.splash)} m that reaches structures too`],
  ['Scatter', `shells land within ${n(WEAPONS.howitzer.scatter * 100)}% of the distance (about ${n(WEAPONS.howitzer.range * WEAPONS.howitzer.scatter)} m at full range); half that when you aim it yourself`],
  ['You control it', `the camera's pitch sets the range: look down for ${n(WEAPONS.howitzer.minRange)} m, up for ${n(WEAPONS.howitzer.range)} m. A ring marks where shells land`],
]);
B.combat = table(['Rule', 'Value'], [
  ['Suppression reach', `${n(COMBAT.supRadius)} m around where a round lands; blasts reach twice their splash radius`],
  ['Fades', `from ${s(COMBAT.supDelay)} after the last round, ${Math.round(COMBAT.supDecay * 100)}% per second`],
  ['Pinned at', `${Math.round(COMBAT.pinnedAt * 100)}% (AI-controlled infantry only)`],
  ['Pinned effects', `${COMBAT.pinnedFire}× time between shots, ${Math.round(COMBAT.pinnedSpeed * 100)}% speed, looks for cover within ${n(COMBAT.coverSeek)} m`],
  ['Cover', `a rock or sandbag within ${n(COMBAT.coverDist)} m, on the shooter's side`],
  ['Cover effect', `${Math.round(COMBAT.coverReduce * 100)}% lower hit chance for AI shots`],
]);
B.dps = table(['Attacker', 'Cost', 'DPS vs infantry', 'DPS vs vehicles', 'DPS vs buildings', 'DPS vs towers', 'Vehicle DPS per 1,000 credits'],
  attackers.map(([name, cost, f]) => [name, n(cost), n(f('inf').toFixed(1)), n(f('veh').toFixed(1)), n(f('bld').toFixed(1)), n(f('tower').toFixed(1)), n((f('veh') / cost * 1000).toFixed(1))]),
  ['---', 'r', 'r', 'r', 'r', 'r', 'r']);
B.ttk = table(['Attacker ↓ / target →', ...targets.map(t => t[0])],
  attackers.map(([name, , f]) => [name, ...targets.map(([, cls, hp]) => ttk(hp / f(cls)))]),
  ['---', ...targets.map(() => 'r')]);
B.harvest = table(['One-way distance to the field', 'Credits per minute per harvester', 'Minutes to pay back a harvester'],
  [20, 40, 80, 120, 180].map(d => { const r = harvesterPerMin(d); return [`${d} m`, n(Math.round(r)), n((VEHICLES.harvester.cost / r).toFixed(1))]; }),
  ['---', 'r', 'r']);
B.ai = table(['Setting', 'Value'], [
  ['Thinks every', s(AI.thinkEvery)],
  ['Handicap against a human', `waits ${Math.round((AI.fireHandicap - 1) * 100)}% longer between shots (not in AI-vs-AI matches)`],
  ['Build order', AI.buildOrder.map(x => (x.startsWith('up:') ? `upgrade ${BUILDINGS[x.slice(3)].name.toLowerCase()}` : x.startsWith('res:') ? `research ${RESEARCH[x.slice(4)].name.toLowerCase()}` : BUILDINGS[x].name.toLowerCase())).join(' → ')],
  ['Harvesters per refinery', n(AI.harvestersPerRefinery)],
  ['First wave no earlier than', `${Math.floor(AI.firstWaveAt / 60)}:${String(AI.firstWaveAt % 60).padStart(2, '0')}`],
  ['Wave size', `${AI.waveBase} groups, +${AI.waveGrowth} per wave, max ${AI.waveMax}`],
  ['Infantry squad cap', `${AI.maxInfantrySquads} + 1 per wave sent (up to +${AI.infantryCapGrowth})`],
  ['Tank priority', `once tanks unlock, while tanks < ${AI.tanksPerInfantry} × infantry squads it saves for a tank: the barracks keeps 3 squads and trains more only with a tank's price (${n(VEHICLES.tank.cost)}) beyond its savings`],
  ['Defends against units within', `${AI.defendRadius} m of a structure`],
  ['Between sieges', `${s(AI.waveInterval)} after a siege ends; sooner when dominant (after ${Math.floor(AI.dominanceAfter / 60)}:${String(AI.dominanceAfter % 60).padStart(2, '0')}, with army power ${AI.dominance}× the enemy's and 60% of its army home)`],
  ['Rally point', `${n(AI.rallyClear)} m outside the range of every enemy tower it has spotted, on the line back from the objective`],
  ['Gathering', `the assault starts when 75% of the wave is at the rally, or after ${s(AI.gatherTime)} + travel time`],
  ['Tanks lead', `when the wave has vehicles, rifle squads wait ${s(AI.infantryLead)} after the tanks and AT teams move off`],
  ['Retreat', `squads under ${Math.round(AI.retreatAt * 100)}% strength fall back and regroup; the wave pulls back below ${Math.round(AI.breakAt * 100)}% of its starting power`],
  ['Called off', `after ${s(AI.stallTime)} without damaging the target or getting closer`],
  ['Vehicles rejoin at', `${Math.round(AI.vehicleReady * 100)}% health, after repairing at the factory`],
  ['Scouting', 'targets only enemy structures it has spotted; until it finds an HQ, barracks or factory, a scout car (or a rifle squad) checks the mirror of its own base, then the capture points'],
  ['Flanking', `${Math.round(AI.flankChance * 100)}% of waves of 4+ squads split into two prongs, the second approaching about ${Math.round(AI.flankAngle * 180 / Math.PI)}° round the objective; each clears its own side's towers`],
  ['Power', 'builds a power plant (behind its HQ when there is room) before any structure that would leave it short, and first of all when it is already short'],
  ['Engineers', `one team once it has an armory. It repairs structures below ${Math.round(AI.engineerFixBelow * 100)}% with no enemy within ${n(AI.repairSafe)} m. When a siege targets a barracks or factory, the team follows the wave to its rally and goes in once the objective is below ${Math.round(AI.captureSendAt * 100)}%; within ${n(AI.spareWithin)} m of it, the wave stops shooting the objective so it can be captured`],
  ['APC', `one, once it has an engineer team, as their taxi: it never joins a wave. On a siege the engineers ride to the rally, then right up to the objective once it's weak, and get out within ${n(AI.apcDropAt)} m of it. With no siege it brings them home`],
  ['Artillery', `up to ${n(AI.artyMax)} artillery piece (the Tech commander ${n(PERSONALITIES.tech.artyMax)}) once it has two tanks. It goes with the wave like a tank and shells from range`],
  ['Walls', `the Turtle walls in once its barracks is upgraded: an arc about ${n(AI.wallRadii[0])} m out across the approach to its base (closer if that doesn't fit; if troops stand on the gate spot it tries again for about 80 s), ${Math.round(AI.wallSpan * 2 * 180 / Math.PI)}° wide, a gate in the middle and the ends open. Other plans don't build walls. If a tank can't reach its siege target, the wave breaks the wall or gate segment that lies most nearly on its way, and keeps widening the gap until tanks fit`],
  ['Assault APC', `the Rusher keeps ${n(PERSONALITIES.rusher.assaultApcs)} more APC. It loads an infantry squad when a wave launches, rides to the rally, and when the assault starts drives at the target and lets them out within ${n(AI.assaultDropAt)} m of it, or sooner: as it reaches a known tower's range, or below 60% health`],
  ['Spotter', `the Tech commander keeps up to ${n(PERSONALITIES.tech.artyMax)} artillery pieces and a scout car. During a siege the car parks about ${n(AI.spotFrom)} m from the objective, out of every known tower's reach, so the artillery can shell the defenders it sees; hurt below half health it goes home, and after losing one it waits 2 minutes before sending another`],
  ['Repair', `repairs structures below ${Math.round(AI.repairBelow * 100)}% with no enemy within ${n(AI.repairSafe)} m, when it has ${n(AI.repairSpare)} credits beyond its savings`],
]);

/* ---------- write ---------- */
const FILES = ['docs/GAME_DESIGN.md', 'docs/BALANCE.md'];
const check = process.argv.includes('--check');
let stale = 0, used = new Set();
for (const f of FILES) {
  const p = join(ROOT, f), src = readFileSync(p, 'utf8');
  const out = src.replace(/(<!-- gen:([\w-]+) -->)[\s\S]*?(<!-- \/gen:\2 -->)/g, (m, open, name, close) => {
    if (!B[name]) throw new Error(`${f}: unknown generated block "${name}"`);
    used.add(name);
    return `${open}\n${B[name]}\n${close}`;
  });
  if (out !== src) { stale++; if (check) console.error(`✗ ${f} is out of date: run node tools/gen-docs.mjs`); else { writeFileSync(p, out); console.log(`✓ updated ${f}`); } }
  else console.log(`✓ ${f} up to date`);
}
const unused = Object.keys(B).filter(k => !used.has(k));
if (unused.length) console.log('note: blocks not used in any doc:', unused.join(', '));
if (check && stale) process.exit(1);
