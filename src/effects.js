// Exact descriptions of what an upgrade or a research changes, worked out from config.js, so the text on the
// command card and in the docs can never drift from the rules. Used by hud.js and tools/gen-docs.mjs (no DOM here).
import { BUILDINGS, WEAPONS, SQUADS, VEHICLES, INFANTRY, RESEARCH, ECON, UPGRADE, POWER } from './config.js';

const num = v => (Math.abs(v - Math.round(v)) < 0.05 ? Math.round(v) : Math.round(v * 10) / 10).toLocaleString('en-US');
const pct = m => `${m >= 1 ? '+' : ''}${Math.round((m - 1) * 100)}%`;
const sec = t => `${num(t)} s`;
// how one hit is counted: per rocket, per shell, per shot (semi-automatic) or per round
const per = W => (W.proj ? `per ${W.proj}` : W.semi ? 'per shot' : 'per round');
// names keep acronyms: "AT team" stays, "Battle tank" becomes "battle tank"
const lcName = s => (/^[A-Z]{2,}\b/.test(s) ? s : s[0].toLowerCase() + s.slice(1));
// a line is { label, from, to } (a value that changes) or { text } (anything else)

// what going from level `lvl` to `lvl + 1` does to a structure of this type
export function upgradeEffects(type, lvl, research = {}) {
  const B = BUILDINGS[type], i = lvl - 1, j = lvl, out = [];
  if (lvl >= UPGRADE.maxLvl) return out;
  if (B.lvlHp) out.push({ label: 'Health', from: num(B.hp * B.lvlHp[i]), to: num(B.hp * B.lvlHp[j]) });
  if (B.weapon) {
    const W = WEAPONS[B.weapon];
    out.push({ label: `Damage ${per(W)}`, from: num(W.dmg * B.lvlDmg[i]), to: num(W.dmg * B.lvlDmg[j]) });
    out.push({ label: 'Range', from: `${num(W.range * B.lvlRange[i])} m`, to: `${num(W.range * B.lvlRange[j])} m` });
  }
  if (B.lvlSpeed) {
    const items = [...(B.trains || []).map(k => SQUADS[k]), ...(B.builds || []).map(k => VEHICLES[k])];
    for (const it of items) out.push({ label: `${it.name} build time`, from: sec(it.time / B.lvlSpeed[i]), to: sec(it.time / B.lvlSpeed[j]) });
  }
  if (B.lvlIncome) {
    const ore = research.oreProc ? RESEARCH.oreProc.mult : 1;
    out.push({ label: 'Credits per full harvester load', from: num(ECON.harvesterLoad * ore * B.lvlIncome[i]), to: num(ECON.harvesterLoad * ore * B.lvlIncome[j]) });
  }
  if (B.lvlPower) out.push({ label: 'Power supplied', from: num(B.supply * B.lvlPower[i]), to: num(B.supply * B.lvlPower[j]) });
  if (B.lvlRadius) out.push({ label: 'Build radius around each structure', from: `${num(ECON.buildRadius + B.lvlRadius[i])} m`, to: `${num(ECON.buildRadius + B.lvlRadius[j])} m` });
  for (const t of [...Object.values(SQUADS), ...Object.values(VEHICLES)]) if (t.req && t.req.b === type && t.req.lvl === lvl + 1) out.push({ text: `Unlocks the ${lcName(t.name)}` });
  out.push({ text: `Also repairs ${Math.round(UPGRADE.repair * 100)}% of its health` });
  return out;
}

// what a research does, with the numbers for every unit it touches
export function researchEffects(key, research = {}) {
  const R = RESEARCH[key], m = R.mult, out = [];
  if (key === 'infWeapons') {
    out.push({ text: `${pct(m)} damage for all your infantry, including the soldier you control` });
    for (const I of Object.values(INFANTRY)) { const W = WEAPONS[I.weapon]; out.push({ label: `${I.name} ${per(W)}`, from: num(W.dmg), to: num(W.dmg * m) }); }
  } else if (key === 'infArmor' || key === 'vehArmor') {
    const units = key === 'infArmor' ? Object.values(INFANTRY) : Object.values(VEHICLES);
    out.push({ text: `${pct(m)} health for all your ${key === 'infArmor' ? 'infantry' : 'vehicles'}, including those already in the field` });
    for (const u of units) out.push({ label: `${u.name} health`, from: num(u.hp), to: num(u.hp * m) });
  } else if (key === 'oreProc') {
    out.push({ text: `${pct(m)} credits from every load of ore` });
    out.push({ label: 'Credits per full load at a level 1 refinery', from: num(ECON.harvesterLoad), to: num(ECON.harvesterLoad * m) });
  }
  return out;
}

// one short phrase for a button headline or a table cell, e.g. "+20% infantry damage"
const WHAT = { infWeapons: 'infantry damage', infArmor: 'infantry health', vehArmor: 'vehicle health', oreProc: 'credits per load' };
export const researchSummary = key => `${pct(RESEARCH[key].mult)} ${WHAT[key]}`;
export const lineText = l => (l.text ? l.text : `${l.label}: ${l.from} → ${l.to}`);

// what the Repair toggle does for a structure right now: rate, cost per second and the cost of a full repair
export function repairEffects(type, maxhp, hp) {
  const perSec = maxhp * ECON.structRepairRate;
  return [
    { text: `Restores ${num(perSec)} health per second (${Math.round(ECON.structRepairRate * 100)}%) for ${num(perSec * ECON.repairCost)} credits per second, ${ECON.repairCost} per health point` },
    { text: `Full repair: ${num((maxhp - hp) * ECON.repairCost)} credits in ${sec((maxhp - hp) / perSec)}. Stops when full; pauses if you run out of credits` },
  ];
}

// one line on what building this structure does to your power, given the team's current supply and draw
export function placePowerText(type, power) {
  const B = BUILDINGS[type];
  if (B.supply) return `Supplies ${B.supply} power: you'd have ${power.supply + B.supply - power.draw} spare.`;
  if (!B.draw) return '';
  const left = power.supply - power.draw - B.draw;
  return left >= 0 ? `Uses ${B.draw} power: ${left} spare after it.` : `Uses ${B.draw} power: you'd be ${-left} short, and every structure would run at ${Math.round(POWER.short * 100)}% speed. Build a power plant first.`;
}

/* ---------- combat maths (mirrors sim.js fireAt), shared by the encyclopedia and tools/gen-docs.mjs ---------- */
// average hit chance at a given range fraction against a stationary target of a class (inf, veh, bld, tower)
export const hitChance = (W, cls, rangeFrac = 0.5) => Math.min(0.95, W.acc * (1 - 0.45 * rangeFrac) * (cls === 'bld' || cls === 'tower' ? 1.8 : cls === 'veh' ? 1.25 : 1));
// sustained damage per second including reloads
export function dps(W, cls, rangeFrac) {
  const cyc = W.mag >= 900 || W.reload === 0 ? W.rof * 1.1 : (W.mag * W.rof * 1.1 + W.reload) / W.mag;
  return (W.dmg * (W.vs[cls] ?? W.vs.bld) * hitChance(W, cls, rangeFrac)) / cyc;
}
export const squadDps = (roster, cls) => roster.reduce((a, role) => a + dps(WEAPONS[INFANTRY[role].weapon], cls), 0);
// a squad's leader has 15% more health (entities.js)
export const squadHp = roster => roster.reduce((a, role, i) => a + INFANTRY[role].hp * (i === 0 ? 1.15 : 1), 0);
