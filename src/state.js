// Shared mutable game state. Every system reads and writes through G.
import { TEAMS, ECON, POWER } from './config.js';

export const G = {
  alerts: [], alertIdx: -1,   // alerts: newest first (hud.js alert())
  started: false, paused: false, over: false, time: 0,
  frozen: false, photo: null,
  groups: {},   // control groups: number -> squad ids (Ctrl/Alt + 1-9)
  nav: { calls: 0, fails: 0, ms: 0, stuck: 0, giveUps: 0, blocked: 0 },   // pathfinding counters for tests/nav_bench.py   // screenshot tooling only: freeze the world without the pause label; override the camera
  mode: 'cmd', lastDirect: 'tp',          // 'cmd' | 'tp' | 'fp'
  P: null,                                  // possessed unit
  yaw: 0, pitch: 0, tpDist: 4.2,
  firing: false, fireQueued: false, aiming: false, ads: 0,
  input: { moveX: 0, moveY: 0, sprint: false, device: 'kbm' },   // analog state written by touch and gamepad
  locked: false, kick: 0, hurt: 0, switchT: 0, hitT: 0, hitKill: false,
  cmd: { x: 0, z: -60, yaw: 0, dist: 170 },
  units: [], squads: [], buildings: [], projectiles: [],
  selB: null,                               // selected building
  placing: null,                            // { type, ghost, ok, x, z }
  players: Array.from({ length: TEAMS }, (_, t) => ({
    team: t, credits: ECON.startCredits, mined: 0, incomeLog: [], research: {}, researching: {},
    defeated: false, callIdx: 0, power: { supply: 0, draw: 0, f: 1 },   // power: refreshed every tick by sim.js
  })),
  stats: { kills: 0, built: 0, lost: 0, destroyed: 0 },
  muted: false,
};

export const mineSquads = (team = 0) => G.squads.filter(s => s.team === team && !s.dead);
// the order squads appear in the army list (infantry, vehicles, harvesters): the number keys follow it
export const listOrder = () => { const ms = mineSquads(0), harv = s => s.type === 'veh' && s.units[0].type === 'harvester'; return [...ms.filter(s => s.type !== 'veh'), ...ms.filter(s => s.type === 'veh' && !harv(s)), ...ms.filter(harv)]; };
export const groupSquads = n => (G.groups[n] || []).map(id => G.squads.find(s => s.id === id)).filter(s => s && !s.dead);
export const selectedSquads = () => G.squads.filter(s => s.team === 0 && !s.dead && s.sel);
export const aliveBuildings = team => G.buildings.filter(b => b.alive && (team === undefined || b.team === team));
export function pop(team) {
  let n = 0;
  for (const u of G.units) if (u.alive && u.team === team) n += u.kind === 'veh' ? u.V.pop + (u.cargo ? u.cargo.units.filter(x => x.alive).length : 0) : 1;   // passengers still count
  for (const b of G.buildings) if (b.alive && b.team === team) for (const q of b.queue) n += q.pop || 0;
  return n;
}
// power (ADR 0029): what a team's finished structures generate and use. Short power (draw > supply) runs every structure
// of that team at POWER.short speed. A plant below half health gives half its supply.
export function supplyOf(b) {
  const B = b.B; if (!B.supply || !b.alive || b.built < 1) return 0;
  return B.supply * (B.lvlPower ? B.lvlPower[b.lvl - 1] : 1) * (b.hp < b.maxhp * POWER.damagedBelow ? POWER.damagedOutput : 1);
}
export function powerOf(team) {
  let supply = 0, draw = 0;
  for (const b of G.buildings) if (b.alive && b.team === team && b.built >= 1) { supply += supplyOf(b); draw += b.B.draw || 0; }
  supply = Math.round(supply);
  return { supply, draw, f: draw > supply ? POWER.short : 1 };
}
