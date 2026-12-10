// Save and load (ADR 0044). A save is a snapshot of the whole match: every unit, squad, structure and shell in flight,
// each player's economy and research, the AI commanders' plans, capture points, ore, both sides' fog, the simulation's
// timers and the random generator's state. Loading one rebuilds the world from it, so the match carries on exactly
// as it would have: the same seed and the same inputs give the same match, saved or not (tests/save_test.py).
//
// Encoding is generic: entities refer to each other (a unit's squad, its target, an APC's cargo, a siege's objective),
// so references to units, squads, structures, ore fields and capture points are written as ids; references to config
// (a unit's weapon, a structure's type) as their key; Vector3s as arrays; meshes and other drawing state are left
// out and rebuilt. Anything else is copied as plain data.
import { THREE, V } from './engine.js';
import { G } from './state.js';
import { MAP_KEY, VERSUS, WEAPONS, INFANTRY, VEHICLES, BUILDINGS, SQUADS, RESEARCH, MAPS, DIFFICULTY } from './config.js';
import { rngState, setRngState } from './rng.js';
import { ORE, POINTS, addObs, updateOre } from './world.js';
import { makeInfantry, makeVehicle, makeBuilding } from './models.js';
import { syncBuilding, idCounters, setIdCounters } from './entities.js';
import { projMesh } from './fx.js';
import { simTimers, setSimTimers } from './sim.js';
import { aiStates } from './ai.js';
import { fogArrays, refreshFogTexture } from './fog.js';

export const VERSION = 1;
const KEY = slot => `spearpoint.save.${slot}`;
export const SLOTS = ['1', '2', '3', 'auto'];

// config objects by identity, so a reference is saved as "WEAPONS/rifle"
const CFG = new Map(), CFGK = new Map();
for (const [name, table] of Object.entries({ WEAPONS, INFANTRY, VEHICLES, BUILDINGS, SQUADS, RESEARCH })) for (const [k, v] of Object.entries(table)) { CFG.set(v, `${name}/${k}`); CFGK.set(`${name}/${k}`, v); }
// drawing state and things rebuilt on load
const SKIP = new Set(['m', 'obs', 'rp', 'ring', 'disc', 'flag', 'mesh', 'crystals', 'ghost']);

const b64 = a => { let s = ''; const u = new Uint8Array(a.buffer, a.byteOffset, a.byteLength); for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000)); return btoa(s); };
const unb64 = (s, T) => { const bin = atob(s), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return T === 'f32' ? new Float32Array(u.buffer) : u; };

function encoder() {
  const units = new Set(), squads = new Set(G.squads);
  for (const u of G.units) units.add(u);
  for (const s of G.squads) for (const u of s.units) units.add(u);   // soldiers riding in an APC are out of G.units
  const enc = (v, top) => {
    if (v === null || v === undefined) return v === null ? null : undefined;
    if (typeof v === 'number') return Number.isFinite(v) ? v : { $n: String(v) };
    if (typeof v !== 'object') return typeof v === 'function' ? undefined : v;
    if (v.isVector3) return { $v: [v.x, v.y, v.z] };
    if (v.isObject3D || v.isMaterial || v.isBufferGeometry || v.isTexture || v.isColor) return undefined;
    if (CFG.has(v)) return { $c: CFG.get(v) };
    if (!top) {
      if (v.isBuilding) return { $b: v.id };
      if (units.has(v)) return { $u: v.id };
      if (squads.has(v)) return { $s: v.id };
      const o = ORE.indexOf(v); if (o >= 0) return { $o: o };
      const p = POINTS.indexOf(v); if (p >= 0) return { $p: p };
    }
    if (ArrayBuffer.isView(v)) return { $a: b64(v), t: v instanceof Float32Array ? 'f32' : 'u8' };
    if (Array.isArray(v)) return v.map(x => { const e = enc(x); return e === undefined ? null : e; });
    const o = {};
    for (const k in v) { if (SKIP.has(k)) continue; const e = enc(v[k]); if (e !== undefined) o[k] = e; }
    return o;
  };
  return { enc, units: [...units] };
}

export function snapshot() {
  const { enc, units } = encoder(), fog = fogArrays(), st = aiStates();
  return {
    version: VERSION, map: MAP_KEY, vs: VERSUS, savedAt: Date.now(),
    G: { time: G.time, tick: G.tick, seed: G.seed, sk: enc(G.sk), players: enc(G.players), stats: enc(G.stats), mode: G.mode, cmd: enc(G.cmd), yaw: G.yaw, pitch: G.pitch, P: G.P ? G.P.id : null, groups: G.groups },
    ids: idCounters(), rng: rngState(), timers: simTimers(),
    units: units.map(u => ({ inWorld: G.units.includes(u), d: enc(u, true) })),
    squads: G.squads.map(s => enc(s, true)),
    buildings: G.buildings.map(b => enc(b, true)),
    projectiles: G.projectiles.map(p => enc(p, true)),
    ore: ORE.map(f => f.amt), points: POINTS.map(p => ({ own: p.own, prog: p.prog, acc: p.acc || 0 })),
    fog: { vis: fog.vis.map(a => b64(a)), explored: fog.explored.map(a => b64(a)) },
    ai: st.map(s => { const { A, ...rest } = s; return enc(rest); }),   // A (the plan) is rebuilt from the setup
  };
}

// put a snapshot back into a freshly built world (no bases set up yet)
export function restore(S) {
  const U = new Map(), Q = new Map(), B = new Map();
  for (const { d } of S.units) U.set(d.id, {});
  for (const s of S.squads) Q.set(s.id, {});
  for (const b of S.buildings) B.set(b.id, {});
  const dec = v => {
    if (v === null || typeof v !== 'object') return v;
    if (Array.isArray(v)) return v.map(dec);
    if ('$v' in v) return V(v.$v[0], v.$v[1], v.$v[2]);
    if ('$u' in v) return U.get(v.$u) || null;
    if ('$s' in v) return Q.get(v.$s) || null;
    if ('$b' in v) return B.get(v.$b) || null;
    if ('$o' in v) return ORE[v.$o];
    if ('$p' in v) return POINTS[v.$p];
    if ('$c' in v) return CFGK.get(v.$c);
    if ('$n' in v) return Number(v.$n);
    if ('$a' in v) return unb64(v.$a, v.t);
    const o = {}; for (const k in v) o[k] = dec(v[k]); return o;
  };
  // structures: mesh, obstacle, then their saved state
  for (const raw of S.buildings) {
    const b = Object.assign(B.get(raw.id), dec(raw)); b.p = b;
    b.m = makeBuilding(b.team, b.type, b.B); b.m.g.position.set(b.x, b.y, b.z); b.m.g.rotation.y = b.rot;
    if (b.alive) b.obs = addObs(b.x, b.z, b.B.r, b.y + b.B.h, b, b.B.gate ? 'gate' : b.B.wall ? 'wall' : 'building', b.B.gate ? (b.team === 0 ? 0 : 1) : undefined);
    G.buildings.push(b); syncBuilding(b);
  }
  for (const raw of S.squads) G.squads.push(Object.assign(Q.get(raw.id), dec(raw)));
  for (const { inWorld, d } of S.units) {
    const u = Object.assign(U.get(d.id), dec(d));
    u.m = u.kind === 'inf' ? makeInfantry(u.team, u.type) : makeVehicle(u.team, u.type);
    u.burnt = false;   // a wreck goes dark again on its next frame
    if (inWorld) G.units.push(u); else u.m.g.visible = false;
  }
  for (const raw of S.projectiles) { const p = dec(raw); p.m = projMesh(p.W.proj); p.m.position.copy(p.from); p.m.lookAt(p.to); G.projectiles.push(p); }
  // the match itself
  Object.assign(G, { time: S.G.time, tick: S.G.tick, seed: S.G.seed, sk: dec(S.G.sk), stats: dec(S.G.stats), mode: S.G.mode, yaw: S.G.yaw, pitch: S.G.pitch, groups: S.G.groups || {} });
  Object.assign(G.cmd, dec(S.G.cmd));
  dec(S.G.players).forEach((p, i) => Object.assign(G.players[i], p));
  G.P = S.G.P !== null ? U.get(S.G.P) || null : null;
  S.ore.forEach((amt, i) => { ORE[i].amt = amt; updateOre(ORE[i]); });
  S.points.forEach((p, i) => Object.assign(POINTS[i], p));
  const fog = fogArrays();
  S.fog.vis.forEach((s, i) => fog.vis[i].set(unb64(s))); S.fog.explored.forEach((s, i) => fog.explored[i].set(unb64(s)));
  const st = aiStates(); S.ai.forEach((s, i) => { for (const k of Object.keys(st[i])) if (k !== 'A') delete st[i][k]; Object.assign(st[i], dec(s)); st[i].A = undefined; });
  setIdCounters(S.ids); setSimTimers(S.timers);
  setRngState(S.rng);   // last: rebuilding nothing above may draw from it, but set it after everything all the same
  refreshFogTexture();
}

/* ---------- slots in the browser ---------- */
export function save(slot) {
  const S = snapshot(), text = JSON.stringify(S);
  try { localStorage.setItem(KEY(slot), text); return { ok: true, size: text.length }; } catch (e) { return { ok: false, error: 'The browser refused to store it (storage full or disabled)' }; }
}
// a save whose map is gone (a custom map since deleted) can't be loaded, so it reads as empty
// a save that's damaged or the wrong shape (or whose map is gone) reads as empty, so it can't break the start screen
const shaped = S => S && typeof S === 'object' && S.G && typeof S.G === 'object' && Number.isFinite(S.G.time) && Number.isFinite(S.G.tick) && Number.isFinite(S.savedAt)
  && ['units', 'squads', 'buildings', 'projectiles'].every(k => Array.isArray(S[k])) && S.fog && Array.isArray(S.fog.vis) && Array.isArray(S.ai);
export function read(slot) { try { const S = JSON.parse(localStorage.getItem(KEY(slot)) || 'null'); return S && S.version === VERSION && S.map in MAPS && shaped(S) ? S : null; } catch (e) { return null; } }
export function remove(slot) { try { localStorage.removeItem(KEY(slot)); } catch (e) { /* nothing to remove */ } }
// a one-line description for the menus: "River crossing · 1v2 · Hard · 12:34"
export function describe(S) {
  const m = Math.floor(S.G.time / 60), s = String(Math.floor(S.G.time % 60)).padStart(2, '0'), e = S.G.sk && S.G.sk.sides && S.G.sk.sides[1];
  return `${(MAPS[S.map] || { name: S.map }).name} · ${S.vs}${e && DIFFICULTY[e.diff] ? ' · ' + DIFFICULTY[e.diff].name : ''} · ${m}:${s}`;
}
export const whenSaved = S => new Date(S.savedAt).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
// loading reloads the page on the save's map and mode, then main.js restores it
export function load(slot) {
  const S = read(slot); if (!S) return false;
  const q = new URLSearchParams(location.search); q.set('load', slot); q.set('map', S.map); q.set('vs', S.vs);
  location.search = q.toString();
  return true;
}
export const latest = () => SLOTS.map(s => [s, read(s)]).filter(x => x[1]).sort((a, b) => b[1].savedAt - a[1].savedAt)[0] || null;

/* ---------- the menus: saving from the pause panel, loading from there or the start screen ---------- */
const NAME = { 1: 'Slot 1', 2: 'Slot 2', 3: 'Slot 3', auto: 'Autosave' };
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
// inMatch: the pause panel (Save buttons on the three slots, Load on any filled one); otherwise the start screen (Load only)
export function buildSaves(el, inMatch) {
  const rows = SLOTS.map(slot => {
    const S = read(slot);
    if (!S && (!inMatch || slot === 'auto')) return '';
    const info = S ? `${esc(describe(S))}<small>${whenSaved(S)}</small>` : '<em>Empty</em>';   // the map's name may come from another player
    return `<div class="saverow" data-slot="${slot}"><span class="slot">${NAME[slot]}</span><span class="sinfo">${info}</span>` +
      (inMatch && slot !== 'auto' ? `<button class="kb" data-save="${slot}">Save</button>` : '') + (S ? `<button class="kb" data-load="${slot}">Load</button>` : '') + '</div>';
  }).join('');
  el.innerHTML = rows ? `<h3>${inMatch ? 'Save or load' : 'Saved games'}</h3><p class="savemsg" aria-live="polite"></p>${rows}` : '';
  el.querySelectorAll('[data-save]').forEach(b => b.addEventListener('click', () => {
    const r = save(b.dataset.save); buildSaves(el, inMatch);
    el.querySelector('.savemsg').textContent = r.ok ? `Saved to ${NAME[b.dataset.save]}` : r.error;
  }));
  el.querySelectorAll('[data-load]').forEach(b => b.addEventListener('click', () => load(b.dataset.load)));
}
