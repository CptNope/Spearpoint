// Skirmish setup (ADR 0038): the enemy's difficulty and personality and the starting credits, chosen on the start
// screen and kept for the next match. The URL can set any of them for one match (tests, soak runs):
//   ?diff=hard  ?ai=rusher  ?credits=5000   and per team for AI-vs-AI: ?ai0=turtle&ai1=tech  ?diff0=easy
// 'random' picks a personality when the match starts; it's revealed at the end
import { AI, PERSONALITIES, DIFFICULTY, START_CREDITS, MAPS, MAP_KEY, VERSUS, TEAMS } from './config.js';
import { G } from './state.js';
import { R } from './rng.js';

const KEY = 'spearpoint.skirmish.v1';
export const SETUP = { map: 'valley', vs: '1v1', diff: 'normal', ai: 'balanced', credits: 2000 };
const valid = { map: v => v in MAPS, vs: v => v === '1v1' || v === '1v2', diff: v => v in DIFFICULTY, ai: v => v in PERSONALITIES || v === 'random', credits: v => START_CREDITS.some(c => c[0] === v) };
try { const s = JSON.parse(localStorage.getItem(KEY) || '{}'); for (const k in SETUP) if (valid[k](s[k])) SETUP[k] = s[k]; } catch (e) { /* defaults */ }
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(SETUP)); } catch (e) { /* not kept */ } };
// a loaded game's map and mode become the remembered setup, so Play again and the start screen match it (ADR 0044)
export function rememberSetup(map, vs) { SETUP.map = map; SETUP.vs = vs; save(); }

const QS = new URLSearchParams(location.search);
const q = (k, team) => QS.get(k + team) ?? QS.get(k);

// fixed when the match starts: every team's commander (two enemies in 1v2, each with the chosen difficulty and personality;
// Random picks for each separately). Blue's only matters with ?auto=1 (the AI plays it too)
export function startMatch() {
  const credits = +q('credits', '') || SETUP.credits;
  G.sk = { credits, sides: Array.from({ length: TEAMS }, (_, t) => {
    // blue is the player's own side: it's only an AI with ?auto=1, and then it's balanced/normal unless the URL says
    const own = t === 0, diff = q('diff', t) || (own ? 'normal' : SETUP.diff);
    let ai = q('ai', t) || (own ? 'balanced' : SETUP.ai);
    if (ai === 'random') { const k = Object.keys(PERSONALITIES); ai = k[Math.floor(R() * k.length)]; }
    return { diff: diff in DIFFICULTY ? diff : 'normal', ai: ai in PERSONALITIES ? ai : 'balanced', hidden: !own && (q('ai', t) || SETUP.ai) === 'random' };
  }) };
  for (const p of G.players) p.credits = credits;
}
// a commander's plan: the base AI tuning, the personality's changes, then difficulty
export function aiParams(team) {
  const s = G.sk ? G.sk.sides[team] : { diff: 'normal', ai: 'balanced' }, P = PERSONALITIES[s.ai], D = DIFFICULTY[s.diff];
  const A = { ...AI, ...P };
  A.thinkEvery = D.think;
  A.firstWaveAt = A.firstWaveAt * D.waves; A.waveInterval = A.waveInterval * D.waves;
  return A;
}
// how much longer an AI waits between shots: only against a human (AI-vs-AI soak matches compare equals)
export const fireFactor = team => (team === 0 || G.auto || !G.sk ? 1 : DIFFICULTY[G.sk.sides[team].diff].fire);
// what a load of ore is worth to an AI side
// In 1v2 each enemy commander's loads are worth less (VS_INCOME): two bases already double their economy (ADR 0042)
export const VS_INCOME = 0.55;
export const incomeFactor = team => (!G.sk || (team === 0 && !G.auto) ? 1 : DIFFICULTY[G.sk.sides[team].diff].income * (TEAMS > 2 && team > 0 ? VS_INCOME : 1));
// for the end screen: "Hard · Turtle (it was random)"
// (1v2: "Hard · Turtle and Rusher (it was random)")
export function describeEnemy() {
  const e = G.sk ? G.sk.sides.slice(1) : []; if (!e.length) return '';
  const names = e.map(s => PERSONALITIES[s.ai].name);
  return `${DIFFICULTY[e[0].diff].name} · ${names.join(' and ')}${e[0].hidden ? ' (it was random)' : ''}`;
}

/* ---------- the panel on the start screen ---------- */
const ROWS = [
  ['map', 'Map', Object.entries(MAPS).map(([k, m]) => [k, m.name, m.blurb])],
  ['vs', 'Opponents', [['1v1', 'One', 'One enemy commander, across the map.'], ['1v2', 'Two', 'Two allied enemy commanders, bases side by side. They share sight and capture points; each mines 45% less, since they hold two bases.']]],
  ['diff', 'Difficulty', Object.entries(DIFFICULTY).map(([k, d]) => [k, d.name, d.blurb])],
  ['ai', 'Enemy commander', [...Object.entries(PERSONALITIES).map(([k, p]) => [k, p.name, p.blurb]), ['random', 'Random', 'One of the four, revealed when the match ends.']]],
  ['credits', 'Starting credits', START_CREDITS.map(([v, n]) => [v, n, `${v.toLocaleString('en-US')} credits each.`])],
];
// map names and descriptions can come from other players (links, files), so they're always text, never markup
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
export function buildSetup(el) {
  el.innerHTML = ROWS.map(([k, label, opts]) => `<div class="skrow${opts.length > 5 || (k === 'map' && opts.length > 3) ? ' many' : ''}" data-row="${k}"><span class="sklab">${label}</span><div class="seg" role="radiogroup" aria-label="${label}">` +
    opts.map(([v, n]) => `<button type="button" role="radio" data-k="${k}" data-v="${esc(v)}"${String(v).startsWith('custom:') ? ' class="mine" title="Made in the map editor"' : ''}>${esc(n)}</button>`).join('') + `</div><span class="skhint"></span></div>`).join('');
  const show = () => ROWS.forEach(([k, , opts]) => {
    const row = el.querySelector(`[data-row="${k}"]`);
    row.querySelectorAll('button').forEach(b => { const on = String(SETUP[k]) === b.dataset.v; b.classList.toggle('on', on); b.setAttribute('aria-checked', on); });
    row.querySelector('.skhint').textContent = (opts.find(o => String(o[0]) === String(SETUP[k])) || [])[2] || '';
  });
  el.addEventListener('click', e => {
    const b = e.target.closest('button[data-k]'); if (!b) return;
    const k = b.dataset.k; SETUP[k] = k === 'credits' ? +b.dataset.v : b.dataset.v; save(); show();
    // the world is built from the map once, at load: a different map means a fresh page (unless the URL fixes it)
    if (k === 'map' && SETUP.map !== MAP_KEY && !QS.has('map')) { el.classList.add('loading'); location.reload(); }
    if (k === 'vs' && SETUP.vs !== VERSUS && !QS.has('vs')) { el.classList.add('loading'); location.reload(); }   // bases too (ADR 0042)
  });
  if (QS.has('map')) SETUP.map = MAP_KEY;
  if (QS.has('vs')) SETUP.vs = VERSUS;
  show();
}
