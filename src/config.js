// Spearpoint — all tuning lives here. Gameplay code reads these tables; change numbers here, not in logic.

export const TEAM = [
  { name: 'Blue', color: 0x4d8bff, body: 0x3f73d9, dark: 0x223452, css: '#4d8bff' },
  { name: 'Red', color: 0xff5a3c, body: 0xd8543a, dark: 0x5b2a22, css: '#ff5a3c' },
  { name: 'Magenta', color: 0xe0559c, body: 0xc04a86, dark: 0x4f2340, css: '#e0559c' },   // the second enemy in 1v2 (ADR 0042)
];

// Maps (ADR 0039, 0050). Each map is data (src/mapdata.js describes the format): terrain heights, water, cliffs,
// bridges, bases, capture points, ore, cover and scenery. The three shipped maps live in src/maps/; maps made in the
// editor are kept in the browser and listed after them as custom:<id>. Shipped maps are point-symmetric through the
// centre (bases, points and ore in mirrored pairs, B at the centre), so neither side gets better ground
import valley from './maps/valley.js';
import river from './maps/river.js';
import pass from './maps/pass.js';
import { vs2Default, checkMap, decodeLink, linkId } from './mapdata.js';
export const BUILTIN_MAPS = { valley, river, pass };
export const CUSTOM_MAPS_KEY = 'spearpoint.maps.v1';
export function customMaps() {
  try { const all = JSON.parse(localStorage.getItem(CUSTOM_MAPS_KEY) || '{}'); return Object.fromEntries(Object.entries(all).filter(([, m]) => !m.draft && !checkMap(m))); }   // drafts: saved with problems the editor's map check found
  catch (e) { return {}; }
}
// a map shared as a link (ADR 0052): #map=<code> on the page's address. It's read before anything is built (this module
// waits for it, and so does everything that imports it) and listed with the player's maps as custom:<id>; the game
// keeps a copy (main.js) so it stays in the list. LINK_ERROR says why a link couldn't be opened
const linkCode = (() => { try { const h = location.hash.match(/[#&]map=([^&]+)/); return h ? h[1] : null; } catch (e) { return null; } })();
export let LINKED = null, LINK_ERROR = null;
if (linkCode) {
  try { LINKED = { id: linkId(linkCode), map: await decodeLink(linkCode), code: linkCode }; }
  catch (e) { LINK_ERROR = e.message || 'The map link couldn\'t be read'; }
}
export const MAPS = { ...BUILTIN_MAPS, ...Object.fromEntries(Object.entries(customMaps()).map(([id, m]) => ['custom:' + id, m])), ...(LINKED ? { ['custom:' + LINKED.id]: LINKED.map } : {}) };
// the map for this page load: ?map= for one match, otherwise the one saved by the skirmish setup. Changing it on the
// start screen reloads the page, because terrain, the nav grid and ore are built once at load
const saved = (() => { try { return JSON.parse(localStorage.getItem('spearpoint.skirmish.v1') || '{}'); } catch (e) { return {}; } })();
export const query = k => { try { return new URLSearchParams(location.search).get(k); } catch (e) { return null; } };
const chosenMap = LINKED ? 'custom:' + LINKED.id : query('map') || saved.map;
export const MAP_KEY = chosenMap in MAPS ? chosenMap : 'valley';
// 1v2 (ADR 0042): two enemy commanders, allied, with bases side by side on the far half of the map (the map's own
// pair, or the defaults); the second gets its own home ore field. Chosen like the map, at load
export const VERSUS = (query('vs') || saved.vs) === '1v2' ? '1v2' : '1v1';
const vs2 = MAPS[MAP_KEY].vs2 || vs2Default(MAPS[MAP_KEY].size);
export const MAP = VERSUS === '1v2'
  ? { ...MAPS[MAP_KEY], bases: [MAPS[MAP_KEY].bases[0], ...vs2.bases], ore: [...MAPS[MAP_KEY].ore, ...vs2.ore], vs2bases: vs2.bases }
  : MAPS[MAP_KEY];
export const TEAMS = MAP.bases.length;   // 2, or 3 in 1v2
// sides: you (team 0) against everyone else. Allies share sight, gates and capture points; only sides fight
export const side = t => (t === 0 ? 0 : 1);
export const foe = (a, b) => side(a) !== side(b);

export const ECON = {
  startCredits: 2000,
  harvestRate: 42,        // credits of ore per second while mining
  harvesterLoad: 300,
  unloadTime: 1.2,
  oreFieldAmount: 14000,
  oreRegen: 5,            // per second per field, up to max (keeps a late-game economy alive)
  fieldLow: 400,          // harvesters move on from fields below this
  pointIncome: 2,         // credits per second per held capture point
  captureRate: 0.045,
  popCap: 100,
  buildingGap: 6,         // metres of clear ground required between structures (a tank needs about 5)
  structRepairRate: 0.02,   // a structure on repair regains this share of its health per second
  repairCost: 0.25,       // credits per health point repaired
  repairRange: 25,        // vehicles within this many metres of their own factory repair
  repairRate: 0.025,      // share of a vehicle's health restored per second while repairing
  sellRefund: 0.5,
  buildRadius: 42,        // from any finished friendly structure
};

// vs = damage multiplier against target class: inf / veh / bld
// suppression and cover (ADR 0025)
export const COMBAT = {
  supRadius: 2.5,      // a hitscan round suppresses enemy infantry within this many metres of where it lands; blasts use 2x splash
  supDelay: 1.2,       // suppression starts to fade this many seconds after the last round
  supDecay: 0.35,      // per second
  pinnedAt: 0.5,       // at this suppression an AI-controlled soldier is pinned
  pinnedFire: 2,       // pinned: time between shots x this (half the fire rate)
  pinnedSpeed: 0.6,    // pinned: move speed x this
  coverDist: 2,        // within this many metres of a rock or sandbag that lies toward the shooter
  coverReduce: 0.35,   // hit chance against a soldier in cover drops by this share
  coverSeek: 7,        // pinned soldiers look for cover this far away
};
// sup: suppression added per round (or per blast) to enemy infantry near where it lands
// vs: damage against infantry, vehicles and structures. `tower`, where a weapon has one, replaces `bld` against guard
// towers: AT rockets open a defended base without levelling it, which stays the tank's job (ADR 0064)
export const WEAPONS = {
  rifle:    { range: 44, dmg: 14,  rof: 0.32, acc: 0.50, spread: 0.020, mag: 30, reload: 1.9, vs: { inf: 1, veh: 0.12, bld: 0.08 }, sup: 0.05 },
  gunner:   { range: 40, dmg: 8,   rof: 0.10, acc: 0.30, spread: 0.045, mag: 90, reload: 3.4, vs: { inf: 1, veh: 0.15, bld: 0.1 }, sup: 0.08 },
  marksman: { range: 72, dmg: 48,  rof: 1.35, acc: 0.72, spread: 0.003, mag: 8,  reload: 2.6, vs: { inf: 1, veh: 0.08, bld: 0.05 }, zoom: 20, semi: true, sup: 0.1 },
  rocket:   { range: 52, dmg: 110, rof: 5.0,  acc: 0.62, spread: 0.010, mag: 1,  reload: 0,   vs: { inf: 0.45, veh: 1.6, bld: 0.6, tower: 1.5 }, proj: 'rocket', speed: 42, splash: 2.5, pref: { inf: 1.6, veh: 0.5, bld: 0.8 }, semi: true, sup: 0.35 },
  mg:       { range: 44, dmg: 14,  rof: 0.11, acc: 0.42, spread: 0.035, mag: 120, reload: 3, vs: { inf: 0.7, veh: 0.45, bld: 0.15 }, sup: 0.07 },
  // artillery (ADR 0032): indirect fire at what your side can see, or at structures it has spotted; shells arc, scatter
  // with distance and splash units and structures alike
  howitzer: { range: 150, minRange: 35, dmg: 210, rof: 6.5, acc: 1, spread: 0, mag: 1, reload: 0, vs: { inf: 0.55, veh: 0.6, bld: 1.15 }, proj: 'shell', arc: true, speed: 62, splash: 7, splashBld: true, scatter: 0.035, pref: { inf: 1.2, veh: 1, bld: 0.7 }, semi: true, sup: 0.9 },
  cannon:   { range: 58, dmg: 230, rof: 3.0,  acc: 0.66, spread: 0.006, mag: 1,  reload: 0,   vs: { inf: 0.7, veh: 1, bld: 1 }, proj: 'shell', speed: 90, splash: 3.2, pref: { inf: 1.3, veh: 0.6, bld: 0.8 }, zoom: 30, semi: true, sup: 0.4 },
  smg:      { range: 30, dmg: 9,   rof: 0.12, acc: 0.40, spread: 0.040, mag: 30, reload: 1.8, vs: { inf: 1, veh: 0.08, bld: 0.05 }, sup: 0.04 },
  towerMg:  { range: 50, dmg: 12,  rof: 0.14, acc: 0.55, spread: 0, mag: 999, reload: 0, vs: { inf: 1, veh: 0.25, bld: 0.1 }, sup: 0.06 },
  towerGun: { range: 62, dmg: 150, rof: 3.2,  acc: 0.62, spread: 0, mag: 999, reload: 0, vs: { inf: 0.6, veh: 2.6, bld: 0.9 }, proj: 'shell', speed: 90, splash: 3, pref: { inf: 1.4, veh: 0.5, bld: 1 }, sup: 0.35 },
};

export const INFANTRY = {
  rifle:    { name: 'Rifleman', hp: 100, speed: 3.8, weapon: 'rifle' },
  gunner:   { name: 'Gunner',   hp: 125, speed: 3.3, weapon: 'gunner' },
  marksman: { name: 'Marksman', hp: 90,  speed: 3.6, weapon: 'marksman' },
  rocket:   { name: 'AT soldier', hp: 105, speed: 3.4, weapon: 'rocket' },
  engineer: { name: 'Engineer',   hp: 80,  speed: 3.8, weapon: 'smg' },
};

export const SQUADS = {
  rifle: { name: 'Rifle squad', roster: ['rifle', 'rifle', 'rifle', 'gunner', 'marksman', 'rifle'], cost: 350, time: 14 },
  at:    { name: 'AT team', roster: ['rifle', 'rocket', 'rocket', 'rocket'], cost: 550, time: 16, req: { b: 'barracks', lvl: 2 } },
  eng:   { name: 'Engineer team', roster: ['engineer', 'engineer'], cost: 500, time: 12 },
};
// engineers (ADR 0029): each one can capture one weakened enemy structure (it goes inside and is used up),
// and every engineer repairs friendly structures and vehicles it stands next to, free
export const ENGINEER = {
  captureBelow: 0.5,   // an enemy structure can be captured below this share of its health
  reach: 5,            // metres from a structure's edge, or from a vehicle's edge
  repairBld: 15,       // health per second each engineer restores to a structure
  repairVeh: 8,        // health per second each engineer restores to a vehicle
  autoRange: 18,       // an engineer team with no orders walks to damaged friendly things within this many metres
  noCapture: ['hq', 'wall', 'gate'],   // structures that can't be captured
};

export const VEHICLES = {
  harvester: { name: 'Harvester', hp: 900,  speed: 5.5, turn: 1.8, radius: 2.3, weapon: null,     cost: 800,  time: 18, pop: 2 },
  scout:     { name: 'Scout car', hp: 380,  speed: 10,  turn: 2.8, radius: 1.6, weapon: 'mg',     cost: 450,  time: 12, pop: 2 },
  apc:       { name: 'APC', hp: 1000, speed: 8, turn: 2.2, radius: 2.0, weapon: 'mg', cost: 650, time: 16, pop: 2, carries: true },   // carries one infantry squad (ADR 0031)
  arty:      { name: 'Artillery', hp: 650, speed: 4.6, turn: 1.4, radius: 2.2, weapon: 'howitzer', cost: 1100, time: 26, pop: 3, req: { b: 'factory', lvl: 2 } },
  tank:      { name: 'Battle tank', hp: 1400, speed: 5.2, turn: 1.5, radius: 2.2, weapon: 'cannon', cost: 1000, time: 24, pop: 4, req: { b: 'factory', lvl: 2 } },
};

// lvl: per-level multipliers applied on upgrade (index 0 = level 1)
// power (ADR 0029): `supply` is what a structure generates, `draw` what it uses once finished.
// lvlPower scales a power plant's supply per level.
export const BUILDINGS = {
  hq:       { name: 'Headquarters', hp: 4000, r: 8,   h: 9,  cost: 0,    time: 1,  buildable: false, supply: 50, lvlHp: [1, 1.35, 1.7], lvlRadius: [0, 10, 20] },
  power:    { name: 'Power plant',  hp: 1100, r: 5,   h: 7,  cost: 500,  time: 12, supply: 60, lvlHp: [1, 1.3, 1.6], lvlPower: [1, 4 / 3, 5 / 3] },
  refinery: { name: 'Refinery',     hp: 2000, r: 7,   h: 7,  cost: 1400, time: 20, draw: 20, lvlHp: [1, 1.3, 1.6], lvlIncome: [1, 1.15, 1.3], freeUnit: 'harvester' },
  barracks: { name: 'Barracks',     hp: 1800, r: 6.5, h: 5,  cost: 500,  time: 15, draw: 15, lvlHp: [1, 1.3, 1.6], lvlSpeed: [1, 1.25, 1.5], trains: ['rifle', 'at', 'eng'] },
  factory:  { name: 'Vehicle factory', hp: 2600, r: 8, h: 7, cost: 1200, time: 25, draw: 25, lvlHp: [1, 1.3, 1.6], lvlSpeed: [1, 1.25, 1.5], builds: ['harvester', 'scout', 'apc', 'tank', 'arty'] },
  armory:   { name: 'Armory',       hp: 1500, r: 5.5, h: 6,  cost: 800,  time: 20, draw: 20, lvlHp: [1, 1.3, 1.6], research: true },
  gtower:   { name: 'Gun tower',    hp: 900,  r: 2.4, h: 6,  cost: 450,  time: 10, draw: 10, lvlHp: [1, 1.5, 2], lvlDmg: [1, 1.4, 1.9], lvlRange: [1, 1.12, 1.25], weapon: 'towerMg' },
  ctower:   { name: 'Cannon tower', hp: 1450, r: 2.8, h: 6.5, cost: 750, time: 14, draw: 20, lvlHp: [1, 1.5, 2], lvlDmg: [1, 1.4, 1.9], lvlRange: [1, 1.12, 1.25], weapon: 'towerGun' },
  // walls and gates (ADR 0030): no levels or power. A wall is laid as 2 m segments; a gate opens for its own side only
  wall:     { name: 'Wall',         hp: 600,  r: 1.15, h: 2.2, cost: 20,  time: 2,  wall: true, noUpgrade: true },
  gate:     { name: 'Gate',         hp: 1500, r: 3.6, h: 3.2, cost: 200, time: 8,  wall: true, gate: true, noUpgrade: true },
};
// power shortfall: everything a short team's structures do runs at this speed
export const POWER = { short: 0.5, damagedBelow: 0.5, damagedOutput: 0.5 };   // a plant below half health gives half its supply
export const BUILD_MENU = ['power', 'refinery', 'barracks', 'factory', 'armory', 'gtower', 'ctower', 'wall', 'gate'];
// walls: segment spacing and the longest wall one drag can lay; a gate replaces the wall segments it's dropped on
export const WALL = { seg: 2, maxLen: 80, gap: 0.6 };
// transports (ADR 0031): a squad boards once its leader is this close to the APC's edge; passengers of a destroyed APC
// bail out having taken this share of their health
// ports (#47): soldiers riding in an APC fire small arms through firing ports, up to `ports` at a time, at `portAcc` of
// their usual accuracy (narrow slits, a moving hull). Rocket teams can't fire from inside
export const TRANSPORT = { boardReach: 3.5, bailDamage: 0.4, ports: 4, portAcc: 0.6 };
// fog of war (ADR 0032): how far each kind of unit or structure sees, in metres (structures add their radius)
export const VISION = { infantry: 60, vehicle: 60, scout: 95, arty: 40, building: 45, tower: 65 };
// upgrade cost/time as a fraction of the building's cost (HQ uses a flat price)
export const UPGRADE = { costFrac: [0.5, 1.0], timeFrac: [0.8, 1.1], hqCost: [1200, 2000], hqTime: [25, 35], maxLvl: 3, repair: 0.25 };   // repair: share of health restored by an upgrade
// cost and time to go from `lvl` to lvl + 1 (null at max level). Shared by the game and tools/gen-docs.mjs.
export function upgradeCostFor(type, lvl) {
  if (lvl >= UPGRADE.maxLvl || BUILDINGS[type].noUpgrade) return null;
  const i = lvl - 1;
  if (type === 'hq') return { cost: UPGRADE.hqCost[i], time: UPGRADE.hqTime[i] };
  const B = BUILDINGS[type];
  return { cost: Math.round(B.cost * UPGRADE.costFrac[i] / 50) * 50, time: Math.round(B.time * UPGRADE.timeFrac[i] + 6) };
}

// mult: the multiplier the research applies (descriptions are worked out from it in effects.js)
export const RESEARCH = {
  infWeapons: { name: 'Infantry weapons', mult: 1.2,  cost: 700, time: 30 },   // infantry damage
  infArmor:   { name: 'Body armour',      mult: 1.2,  cost: 700, time: 30 },   // infantry health
  vehArmor:   { name: 'Vehicle plating',  mult: 1.25, cost: 900, time: 35 },   // vehicle health
  oreProc:    { name: 'Ore processing',   mult: 1.25, cost: 900, time: 35 },   // credits per load
};

export const AI = {
  thinkEvery: 2,
  fireHandicap: 1.1,      // the enemy AI waits this much longer between shots when a human is playing (not in ?auto=1 matches)
  // 'up:x' = upgrade one more building of type x, 'res:x' = research x at the armory
  buildOrder: ['factory', 'gtower', 'up:factory', 'ctower', 'refinery', 'armory', 'res:infWeapons', 'up:barracks', 'res:vehArmor', 'gtower', 'up:refinery', 'res:oreProc', 'barracks', 'ctower', 'res:infArmor', 'up:hq', 'gtower', 'up:gtower', 'up:ctower'],
  maxInfantrySquads: 7,
  infantryCapGrowth: 3,   // the cap rises by one per wave sent, up to this many
  tanksPerInfantry: 0.5,  // once tanks unlock, the barracks waits while tanks < infantry squads × this
  harvestersPerRefinery: 2,
  firstWaveAt: 300,       // seconds
  waveBase: 3,            // squads in first wave
  waveGrowth: 1,
  waveMax: 8,
  defendRadius: 55,
  // siege (ADR 0022): waves gather at a rally point out of tower range, then assault one objective together
  waveInterval: 90,       // seconds between the end of one siege and the next launch
  rallyClear: 12,         // the rally point stays this far outside every enemy tower's range
  gatherTime: 45,         // the assault starts when 75% of the wave has arrived, or after this many seconds
  retreatAt: 0.3,         // squads under this strength leave the wave and fall back to defend
  dominance: 1.6,         // army power this many times the enemy's: launch early and stop building extra towers
  dominanceAfter: 600,    // seconds: no early launches before this, so the opening isn't decided by one lost skirmish
  infantryLead: 5,        // seconds infantry waits after the tanks move off, so tanks lead the assault
  stallTime: 60,          // a siege that damages nothing and gets no closer for this long is called off
  breakAt: 0.35,          // a wave worn down below this share of its starting power pulls back
  repairBelow: 0.75,      // the AI repairs structures below this health…
  repairSafe: 70,         // …with no enemy within this many metres…
  repairSpare: 600,       // …when it has this much beyond its build-order savings
  engineerFixBelow: 0.9,  // its engineer team walks to structures below this health (no enemy near)
  captureSendAt: 0.75,    // engineers with a siege go in once its objective (barracks or factory) drops below this health…
  spareWithin: 40,        // …and within this many metres of it, the wave stops shooting it so it can be captured
  apcDropAt: 12,          // its APC lets the engineers out this close to the objective's edge
  artyMax: 1,             // artillery pieces it keeps (more made AI-vs-AI games drag: they shell every incoming wave)
  flankChance: 0.4,       // waves of 4+ squads split into two prongs this often
  flankAngle: 0.7,        // radians: how far round the objective the second prong's approach swings (about 40 degrees)
  vehicleReady: 0.75,     // repaired vehicles rejoin waves above this health
  // personality tactics (#45, #48, #50); off unless a personality turns them on
  wallRadii: [60, 52, 46], // 'wall' in a build order: an arc this far from the HQ (the first radius where 60% of it fits)…
  wallSpan: 0.5,          // …this many radians either side of the line to the map centre, a gate in the middle
  assaultApcs: 0,         // APCs kept to carry a squad of each wave up to its target
  assaultDropAt: 22,      // an assault APC lets its squad out this close to the target's edge
  spotter: false,         // during a siege a scout car parks where it can see the objective, for the artillery
  spotFrom: 86,           // metres from the objective the spotter parks (a scout car sees 95), clear of every known tower's reach
};

// Skirmish setup (ADR 0038). A personality reshapes the enemy commander's plan; anything it leaves out comes from AI.
// The tail of every build order is the same, so a long match ends up with the same base whatever the opening
const TAIL = ['up:hq', 'gtower', 'up:gtower', 'up:ctower'];
export const PERSONALITIES = {
  balanced: { name: 'Balanced', blurb: 'Builds, defends and attacks in step.' },
  turtle: { name: 'Turtle', blurb: 'Walls in behind upgraded towers and armour, then attacks late and in strength.',
    buildOrder: ['factory', 'gtower', 'up:factory', 'refinery', 'armory', 'res:infArmor', 'ctower', 'up:barracks', 'wall', 'res:vehArmor', 'up:gtower', 'up:refinery', 'res:oreProc', 'res:infWeapons', 'barracks', ...TAIL],
    firstWaveAt: 420, waveBase: 5, waveMax: 10, tanksPerInfantry: 0.7, dominance: 2 },
  rusher: { name: 'Rusher', blurb: 'Hits early and often with infantry, riding one squad in by APC, and keeps the pressure on.',
    buildOrder: ['factory', 'gtower', 'ctower', 'up:barracks', 'armory', 'refinery', 'res:infWeapons', 'up:factory', 'barracks', 'res:infArmor', 'res:vehArmor', 'up:refinery', 'res:oreProc', ...TAIL],
    firstWaveAt: 270, waveBase: 2, waveInterval: 75, maxInfantrySquads: 8, tanksPerInfantry: 0.3, dominanceAfter: 420, assaultApcs: 1 },
  tech: { name: 'Tech', blurb: 'Researches and upgrades early, then rolls in behind armour and spotted artillery.',
    buildOrder: ['factory', 'gtower', 'up:factory', 'ctower', 'refinery', 'armory', 'res:vehArmor', 'res:infWeapons', 'up:refinery', 'res:oreProc', 'up:barracks', 'res:infArmor', 'barracks', ...TAIL],
    firstWaveAt: 360, maxInfantrySquads: 5, tanksPerInfantry: 1, artyMax: 2, spotter: true },
};
// difficulty scales the enemy commander: how often it thinks, how soon it attacks, how fast it shoots against a human
// (fire: × time between shots; 1.1 is the long-standing handicap), and how much each load of ore is worth to it
export const DIFFICULTY = {
  easy:   { name: 'Easy',   blurb: 'Slower to act and attack, shoots less often, mines 25% less.', think: 3,   waves: 1.3, fire: 1.35, income: 0.75 },
  normal: { name: 'Normal', blurb: 'The standard opponent.',                                       think: 2,   waves: 1,   fire: 1.1,  income: 1 },
  hard:   { name: 'Hard',   blurb: 'Quicker to act and attack, shoots at full rate, mines 20% more.', think: 1.5, waves: 0.9, fire: 1,    income: 1.2 },
  brutal: { name: 'Brutal', blurb: 'Relentless: acts every second, attacks early, mines 45% more.',  think: 1,   waves: 0.8, fire: 0.95, income: 1.45 },
};
export const START_CREDITS = [[2000, 'Standard'], [5000, 'Rich'], [10000, 'Very rich']];


export const SLOTS = [[0, 0], [-2.6, -2.4], [2.6, -2.4], [-5, -4.8], [5, -4.8], [0, -5.6]];
export const CALLS = [
  ['Alpha', 'Bravo', 'Charlie', 'Delta', 'Echo', 'Foxtrot', 'Golf', 'Hotel', 'India', 'Juliet', 'Kilo', 'Lima', 'Mike', 'November', 'Oscar', 'Papa'],
  ['Viper', 'Cobra', 'Jackal', 'Raven', 'Hydra', 'Wolf', 'Mamba', 'Talon', 'Scorpion', 'Shrike', 'Fang', 'Ghoul', 'Adder', 'Krait', 'Vulture', 'Wraith'],
  ['Hornet', 'Lynx', 'Basilisk', 'Condor', 'Manticore', 'Jaguar', 'Taipan', 'Harpy', 'Mantis', 'Kestrel', 'Rook', 'Banshee', 'Gorgon', 'Sabre', 'Warg', 'Specter'],   // the second enemy (1v2)
];
