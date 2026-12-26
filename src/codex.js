// The in-game encyclopedia (ADR 0045): every unit, structure and research, and the rules that matter, with the numbers
// worked out from config.js, so it can never drift from the game. entries() is plain data (tests and tools can read it);
// open/close/build draw it into #codex, opened from the start screen or the pause panel.
import { G } from './state.js';
import { WEAPONS, INFANTRY, SQUADS, VEHICLES, BUILDINGS, BUILD_MENU, RESEARCH, ECON, COMBAT, POWER, ENGINEER, TRANSPORT, VISION, UPGRADE, WALL, upgradeCostFor } from './config.js';
import { upgradeEffects, researchEffects, researchSummary, lineText, dps, squadDps, squadHp } from './effects.js';

const num = v => (Math.abs(v - Math.round(v)) < 0.05 ? Math.round(v) : Math.round(v * 10) / 10).toLocaleString('en-US');
const cr = v => `${num(v)} credits`;
const pc = v => `${Math.round(v * 100)}%`;
const per = W => (W.proj ? `per ${W.proj}` : W.semi ? 'per shot' : 'per round');
const needs = r => (r ? `${BUILDINGS[r.b].name} level ${r.lvl}` : null);
const CLS = [['inf', 'Infantry'], ['veh', 'Vehicles'], ['bld', 'Structures'], ['tower', 'Guard towers']];
const fireOf = W => Object.fromEntries(CLS.map(([c]) => [c, dps(W, c)]));
const lc = s => (/^[A-Z]{2,}\b/.test(s) ? s : s[0].toLowerCase() + s.slice(1));
const weaponFacts = (W, mult = 1) => [
  ['Range', W.minRange ? `${W.minRange}–${num(W.range * mult)} m` : `${num(W.range * mult)} m`],
  [`Damage ${per(W)}`, num(W.dmg)],
];

// what each one is for, in words; every number comes from config
const ABOUT = {
  rifle: 'The backbone of the army: four riflemen, a gunner whose machine gun pins enemy infantry, and a marksman who picks soldiers off at long range. Cheap and quick to train, good at taking and holding capture points, poor against armour and structures.',
  at: 'Three rocket soldiers and a rifleman. Rockets wreck vehicles, crack guard towers and wear down other structures, but reload slowly and do little to infantry, so keep a rifle squad nearby.',
  eng: `Two engineers. Each can capture one enemy structure below ${pc(ENGINEER.captureBelow)} health by going inside (and is used up doing it), and every engineer repairs friendly structures and vehicles within ${ENGINEER.reach} m for free. Headquarters, walls and gates can't be captured.`,
  harvester: `Mines ore and carries it to a refinery, ${ECON.harvesterLoad} credits a full load. Unarmed: protect it, since losing harvesters starves the economy. Every refinery comes with one.`,
  scout: `Fast and far-sighted (${VISION.scout} m against ${VISION.vehicle} m for other vehicles): finds the enemy base and spots targets for artillery. Its machine gun handles infantry, but it's fragile.`,
  apc: `An armoured transport with a machine gun that carries one infantry squad. Up to ${TRANSPORT.ports} passengers with rifles or machine guns fire from its ports on the move, at ${pc(TRANSPORT.portAcc)} of their usual accuracy, and nothing can shoot them while they ride; rocket teams have to get out to fire. If it's destroyed, the passengers bail out having lost ${pc(TRANSPORT.bailDamage)} of their health.`,
  arty: `Long-range indirect fire at anything your side can see, and at structures your side has spotted. It can't hit anything closer than ${WEAPONS.howitzer.minRange} m, and shells scatter more the further they fly. Pair it with scouts and a screen of troops.`,
  tank: 'A heavy cannon behind thick armour: the answer to enemy vehicles and the core of an assault on a base. Slow, expensive and wary of rocket teams.',
  hq: `Your command centre, given at the start and never built. You're defeated when your headquarters, barracks and vehicle factory are all gone. Upgrading it widens the area you can build in. It can't be captured.`,
  power: `Supplies power to the base. If your structures draw more than you supply, everything they do runs at ${pc(POWER.short)} speed. A plant below ${pc(POWER.damagedBelow)} health gives ${pc(POWER.damagedOutput)} of its power.`,
  refinery: 'Receives ore from harvesters and turns it into credits, and comes with a free harvester. Build it close to an ore field: shorter trips mean more credits a minute. Upgrades raise the credits each load is worth.',
  barracks: 'Trains infantry. Upgrading it trains squads faster, and level 2 unlocks the AT team.',
  factory: 'Builds vehicles and repairs your own vehicles parked nearby. Upgrading it builds faster, and level 2 unlocks the battle tank and artillery.',
  armory: 'Researches improvements for your whole army. Each research is bought once and applies to units already in the field.',
  gtower: 'A machine-gun tower that shreds infantry. Upgrades add health, damage and range.',
  ctower: 'A cannon tower built to stop vehicles: one beats a lone battle tank, though two tanks or artillery will bring it down, and its shells do little to infantry. Upgrades add health, damage and range.',
  wall: `Laid by dragging, in ${WALL.seg} m segments up to ${WALL.maxLen} m at a time. Blocks movement, so it funnels attackers toward your towers; a gate lets your own side through.`,
  gate: 'Dropped onto a wall, it replaces the segments under it. It opens for your own side only.',
};

const RULES = [
  { id: 'win', name: 'Winning', about: 'A side is defeated when it has no headquarters, barracks or vehicle factory left, counting ones still under construction, whether they were destroyed or captured by engineers. Refineries, armories and towers don\'t keep you alive.' },
  { id: 'economy', name: 'Credits and ore', about: `Harvesters mine ore at ${ECON.harvestRate} credits a second and carry ${ECON.harvesterLoad} at a time to a refinery. Ore fields regrow slowly (${ECON.oreRegen} a second), and harvesters move on from a field that's nearly empty.`,
    facts: [['Starting credits', num(ECON.startCredits)], ['Ore per field', num(ECON.oreFieldAmount)], ['Selling a structure refunds', pc(ECON.sellRefund)], ['Army limit', `${ECON.popCap} (a soldier counts 1, a vehicle ${Math.min(...Object.values(VEHICLES).map(v => v.pop))}–${Math.max(...Object.values(VEHICLES).map(v => v.pop))})`]] },
  { id: 'points', name: 'Capture points', about: `Points A, B and C each pay ${ECON.pointIncome} credits a second to the side holding them. Stand troops on a point with no enemies on it to take it, faster with more of them. While both sides have troops there, it doesn't move.` },
  { id: 'power', name: 'Power', about: `Power plants supply power; most structures draw it once finished. Short of power, everything your structures do (training, building, research, repair) runs at ${pc(POWER.short)} speed. The power meter in the top left shows supply and draw.` },
  { id: 'cover', name: 'Suppression and cover', about: `Rounds landing near enemy infantry suppress them. A heavily suppressed soldier is pinned: it fires at half rate, moves at ${pc(COMBAT.pinnedSpeed)} speed and looks for cover within ${COMBAT.coverSeek} m. A soldier within ${COMBAT.coverDist} m of a rock or sandbag that lies toward the shooter is in cover: ${pc(COMBAT.coverReduce)} fewer shots hit it.` },
  { id: 'fog', name: 'Fog of war and sight', about: `You see what your units and structures see, and hills, ridges and river banks block sight. Infantry see ${VISION.infantry} m, most vehicles ${VISION.vehicle} m, the scout car ${VISION.scout} m, artillery ${VISION.arty} m and towers ${VISION.tower} m. Explored ground stays mapped, but you only see enemies while something of yours is watching.` },
  { id: 'upgrades', name: 'Upgrades and repair', about: `Structures upgrade to level ${UPGRADE.maxLvl}; each upgrade also repairs ${pc(UPGRADE.repair)} of its health. Repair a structure with its Repair toggle (${ECON.repairCost} credits per health point), with engineers (free), or vehicles by parking them within ${ECON.repairRange} m of your factory.` },
  { id: 'building', name: 'Building', about: `Structures go within ${ECON.buildRadius} m of one of your finished structures, with ${ECON.buildingGap} m of clear ground between them, clear of water, cliffs, bridges, ore fields and capture points. The build card says why a spot won't do.` },
  { id: 'control', name: 'Taking control', about: 'Any soldier or vehicle can be taken over in first or third person: double-click it or press F (double-tap on touch, Y on a controller). The rest of its squad follows you, and Tab hands it back.' },
];

let ENTRIES = null;
export function entries() {
  if (ENTRIES) return ENTRIES;
  const out = [];
  for (const [k, Q] of Object.entries(SQUADS)) {
    const roles = [...new Set(Q.roster)];
    out.push({ id: 'sq-' + k, cat: 'units', group: 'Infantry', name: Q.name, tag: `${Q.roster.length} soldiers`, about: ABOUT[k],
      facts: [['Cost', cr(Q.cost)], ['Training', `${Q.time} s at the barracks`], ['Health', `${num(squadHp(Q.roster))} in all`], ['Army size', Q.roster.length], ['Sight', `${VISION.infantry} m`], ['Needs', needs(Q.req) || 'Barracks']],
      fire: Object.fromEntries(CLS.map(([c]) => [c, squadDps(Q.roster, c)])),
      members: roles.map(r => { const I = INFANTRY[r], W = WEAPONS[I.weapon]; return { name: I.name, count: Q.roster.filter(x => x === r).length, hp: I.hp, speed: I.speed, range: W.range, dmg: `${num(W.dmg)} ${per(W)}` }; }) });
  }
  for (const [k, V] of Object.entries(VEHICLES)) {
    const W = V.weapon && WEAPONS[V.weapon], sight = k === 'scout' ? VISION.scout : k === 'arty' ? VISION.arty : VISION.vehicle;
    out.push({ id: 'veh-' + k, cat: 'units', group: 'Vehicles', name: V.name, tag: W ? (V.carries ? 'Transport' : k === 'arty' ? 'Indirect fire' : k === 'tank' ? 'Heavy armour' : 'Recon') : 'Economy', about: ABOUT[k],
      facts: [['Cost', cr(V.cost)], ['Building', `${V.time} s at the factory`], ['Health', num(V.hp)], ['Speed', `${num(V.speed)} m/s`], ['Army size', V.pop], ['Sight', `${sight} m`], ['Needs', needs(V.req) || 'Vehicle factory'], ...(W ? weaponFacts(W) : [['Carries', `${ECON.harvesterLoad} credits of ore`]])],
      fire: W ? fireOf(W) : null });
  }
  for (const k of ['hq', ...BUILD_MENU]) {
    const B = BUILDINGS[k], W = B.weapon && WEAPONS[B.weapon], facts = [];
    if (k !== 'hq') facts.push(['Cost', k === 'wall' ? `${cr(B.cost)} a segment` : cr(B.cost)], ['Building', `${B.time} s`]);
    facts.push(['Health', B.lvlHp ? B.lvlHp.map(m => num(B.hp * m)).join(' / ') + ' (levels 1–3)' : num(B.hp)]);
    if (B.supply) facts.push(['Power', `+${B.supply}` + (B.lvlPower ? ` (${B.lvlPower.map(m => num(B.supply * m)).join(' / ')} by level)` : '')]);
    if (B.draw) facts.push(['Power', `uses ${B.draw}`]);
    if (B.trains) facts.push(['Trains', B.trains.map(t => SQUADS[t].name).join(', ')]);
    if (B.builds) facts.push(['Builds', B.builds.map(t => VEHICLES[t].name).join(', ')]);
    if (W) facts.push(...weaponFacts(W), ['Sight', `${VISION.tower} m`]);
    if (!B.noUpgrade && k !== 'hq' && !ENGINEER.noCapture.includes(k)) facts.push(['Engineers', `can capture it below ${pc(ENGINEER.captureBelow)} health`]);
    const ups = [];
    for (let l = 1; l < UPGRADE.maxLvl && !B.noUpgrade; l++) {
      const c = upgradeCostFor(k, l);
      ups.push({ title: `Level ${l + 1}: ${cr(c.cost)}, ${c.time} s`, items: upgradeEffects(k, l).map(lineText) });
    }
    out.push({ id: 'bld-' + k, cat: 'structures', group: k === 'wall' || k === 'gate' ? 'Defences' : W ? 'Defences' : 'Base', name: B.name, tag: k === 'hq' ? 'Command' : B.supply ? 'Power' : W ? 'Tower' : B.wall ? 'Wall' : 'Production', about: ABOUT[k], facts, fire: W ? fireOf(W) : null, lists: ups });
  }
  for (const [k, R] of Object.entries(RESEARCH)) {
    out.push({ id: 'res-' + k, cat: 'research', group: 'Armory', name: R.name, tag: researchSummary(k), about: 'Bought once at the armory. It applies to your whole army, including units already in the field, and to everything you build afterwards.',
      facts: [['Cost', cr(R.cost)], ['Research', `${R.time} s at the armory`]], lists: [{ title: 'What it changes', items: researchEffects(k).map(lineText) }] });
  }
  for (const r of RULES) out.push({ id: 'rule-' + r.id, cat: 'rules', group: 'Rules', name: r.name, about: r.about, facts: r.facts || [] });
  // firepower bars are scaled to the strongest entry against each kind of target
  const top = Object.fromEntries(CLS.map(([c]) => [c, Math.max(...out.filter(e => e.fire).map(e => e.fire[c]))]));
  for (const e of out) if (e.fire) e.bars = CLS.map(([c, label]) => ({ c, label, v: e.fire[c], w: e.fire[c] / top[c] }));
  return (ENTRIES = out);
}

export const CATS = [['units', 'Units'], ['structures', 'Structures'], ['research', 'Research'], ['rules', 'How it works']];
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const S = { cat: 'units', id: null };
const $ = s => document.querySelector(s);

function detail(e) {
  let h = `<h2>${esc(e.name)}</h2>${e.tag ? `<p class="cxtag">${esc(e.tag)}</p>` : ''}<p class="cxabout">${esc(e.about)}</p>`;
  if (e.facts.length) h += `<dl class="cxfacts">${e.facts.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join('')}</dl>`;
  if (e.bars) h += `<h3>Damage per second</h3><div class="cxbars">${e.bars.map(b => `<div class="cxbar" data-c="${b.c}"><span>${b.label}</span><i><b style="width:${Math.max(2, Math.round(b.w * 100))}%"></b></i><em>${num(b.v)}</em></div>`).join('')}</div><p class="cxnote">Average sustained damage at half range against a target standing still, reloads included.</p>`;
  if (e.members) h += `<h3>Soldiers</h3><table class="cxtable"><thead><tr><th>Soldier</th><th>Health</th><th>Speed</th><th>Range</th><th>Damage</th></tr></thead><tbody>${e.members.map(m => `<tr><td>${m.count > 1 ? m.count + ' × ' : ''}${esc(m.name)}</td><td>${num(m.hp)}</td><td>${num(m.speed)} m/s</td><td>${m.range} m</td><td>${esc(m.dmg)}</td></tr>`).join('')}</tbody></table><p class="cxnote">The squad leader has 15% more health.</p>`;
  for (const l of e.lists || []) h += `<h3>${esc(l.title)}</h3><ul class="cxlist">${l.items.map(t => `<li>${esc(t)}</li>`).join('')}</ul>`;
  return h;
}

export function build() {
  const el = $('#codex'); if (!el) return;
  const list = entries().filter(e => e.cat === S.cat);
  if (!list.some(e => e.id === S.id)) S.id = list[0].id;
  el.querySelector('.cxtabs').innerHTML = CATS.map(([k, n]) => `<button data-cat="${k}" class="${k === S.cat ? 'on' : ''}" aria-pressed="${k === S.cat}">${n}</button>`).join('');
  let g = null, nav = '';
  for (const e of list) { if (e.group !== g) { g = e.group; nav += `<h3>${esc(g)}</h3>`; } nav += `<button data-cx="${e.id}" class="${e.id === S.id ? 'on' : ''}" aria-current="${e.id === S.id}">${esc(e.name)}</button>`; }
  el.querySelector('.cxnav').innerHTML = nav;
  el.querySelector('.cxdetail').innerHTML = detail(list.find(e => e.id === S.id));
  el.querySelector('.cxdetail').scrollTop = 0;
}

export const isOpen = () => !!G.codexOpen;
// from the command card's "?" the match pauses while it's open and resumes when it closes
export function open(id, resume = false) {
  if (id) { const e = entries().find(x => x.id === id); if (e) { S.cat = e.cat; S.id = id; } }
  if (resume && !G.paused) { G.paused = true; S.resume = true; }
  G.codexOpen = true; build(); $('#codex').classList.remove('gone');
  if (document.pointerLockElement) document.exitPointerLock();
  $('#codex [data-cx].on')?.focus({ preventScroll: true });
}
export function close() { G.codexOpen = false; $('#codex').classList.add('gone'); if (S.resume) { S.resume = false; G.paused = false; } }
export function select(id) { S.id = id; build(); }
export function tab(cat) { S.cat = cat; S.id = null; build(); }
// d-pad, arrow keys: up and down move through the entries, left and right through the tabs
export function nav(dir) {
  if (dir === 'left' || dir === 'right') { const i = CATS.findIndex(c => c[0] === S.cat); tab(CATS[(i + (dir === 'left' ? -1 : 1) + CATS.length) % CATS.length][0]); }
  else { const list = entries().filter(e => e.cat === S.cat), i = list.findIndex(e => e.id === S.id); select(list[(i + (dir === 'up' ? -1 : 1) + list.length) % list.length].id); }
  $('#codex [data-cx].on')?.focus({ preventScroll: false });
}
// scroll the detail pane (right stick, Page Up / Down)
export const scroll = dy => { const d = $('#codex .cxdetail'); if (d) d.scrollTop += dy; };

export function initCodex() {
  const el = $('#codex'); if (!el) return;
  el.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.cat) tab(b.dataset.cat); else if (b.dataset.cx) select(b.dataset.cx); else if (b.id === 'cxClose') close();
  });
  document.querySelectorAll('[data-open-codex]').forEach(b => b.addEventListener('click', () => open()));
  // while it's open the keyboard belongs to it: the game behind is paused or not started
  addEventListener('keydown', e => {
    if (!G.codexOpen) return;
    const k = e.key;
    if (k === 'Escape' || k.toLowerCase() === 'p') close();
    else if (k.startsWith('Arrow')) nav(k.slice(5).toLowerCase());
    else if (k === 'PageDown' || k === 'PageUp') scroll(k === 'PageDown' ? 240 : -240);
    else return;   // anything else (Tab, Enter, Space) keeps its usual focus and press behaviour in the panel
    e.preventDefault(); e.stopImmediatePropagation();
  }, true);
}
