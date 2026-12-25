// DOM HUD, overlay canvas (health bars, order lines) and minimap.
import { THREE, camera, TAU, clamp } from './engine.js';
import { G, mineSquads, selectedSquads, pop, listOrder, groupSquads, supplyOf } from './state.js';
import { BUILDINGS, BUILD_MENU, SQUADS, VEHICLES, RESEARCH, ECON, TEAM, UPGRADE, ENGINEER } from './config.js';
import { hgt, groundColor, groundY, SIZE, HALF, ORE, POINTS, trees } from './world.js';

const $ = s => document.querySelector(s);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = n => Math.floor(n).toLocaleString('en-US');

export function toast(msg, kind, at) {
  const box = $('#toasts'); if (!box) return;
  const d = document.createElement('div'); d.className = 't ' + (kind || '') + (at ? ' at' : ''); d.textContent = msg;
  if (at) { d.title = 'Show me'; d.addEventListener('pointerdown', e => { e.stopPropagation(); jumpTo(at); }); }
  box.prepend(d); while (box.children.length > 4) box.lastChild.remove();
  setTimeout(() => { d.classList.add('out'); setTimeout(() => d.remove(), 400); }, at ? 5000 : 3000);   // alerts stay longer: you can click them
}

/* ---------- alerts (ADR 0033): a toast with a place. It pings the minimap, and Space (controller: left-stick click,
   touch: tap the toast) takes the command camera there; pressing again steps back through older alerts ---------- */
let lastBeep = -99;
// voice: an optional spoken line [text, seconds before it may repeat, urgent] (ADR 0035)
export function alert(msg, kind, x, z, voice) {
  const at = { x, z };
  toast(msg, kind, at);
  if (voice) say(...voice);
  G.alerts.unshift({ x, z, t: G.time, kind, msg }); if (G.alerts.length > 12) G.alerts.length = 12;
  G.alertIdx = -1;
  if (kind === 'bad' && G.time - lastBeep > 6) { lastBeep = G.time; sound(null, 'alert'); }
}
export function jumpTo(at) {
  if (G.mode !== 'cmd') return;
  G.cmd.x = clamp(at.x, -HALF + 20, HALF - 20); G.cmd.z = clamp(at.z, -HALF + 20, HALF - 20);
}
// the next alert of the last minute, newest first; false when there are none
export function nextAlert() {
  const recent = G.alerts.filter(a => G.time - a.t < 60);
  if (!recent.length) return false;
  G.alertIdx = (G.alertIdx + 1) % recent.length;
  const a = recent[G.alertIdx]; jumpTo(a); toast(`${a.msg} (${Math.round(G.time - a.t)} s ago${recent.length > 1 ? `, ${G.alertIdx + 1} of ${recent.length}` : ''})`);
  return true;
}

export function status(s) {
  if (s.inApc) return 'Riding in ' + s.inApc.sq.call;
  const c = s.type === 'veh' && s.units[0].cargo;
  if (c) { const st = statusOf(s); return st + ' · carrying ' + c.call; }
  return statusOf(s);
}
function statusOf(s) {
  const u = s.units.find(x => x.alive);
  if (G.P && G.P.sq === s) return s.type === 'veh' ? 'You are driving' : s.follow ? 'Following you' : 'Holding your mark';
  if (u && u.type === 'harvester') return { toField: 'Heading to ore', mine: 'Mining', toRef: 'Returning ' + Math.round(u.carry), unload: 'Unloading' }[u.hs] || 'Idle';
  const alive = s.units.filter(x => x.alive);
  if (alive.length && alive.filter(pinned).length * 2 >= alive.length) return 'Pinned down';
  const o = s.order, more = s.queue && s.queue.length ? ` (+${s.queue.length})` : '';
  if (o && o.auto === 'chase') return 'Chasing';
  if (o && o.auto === 'return') return 'Returning to post';
  if (o && o.type === 'move') return 'Moving' + more;
  if (o && o.type === 'amove') return 'Attack-moving' + more;
  if (o && o.type === 'capture') { const b = o.tgt, pc = Math.round(b.hp / b.maxhp * 100); return pc < ENGINEER.captureBelow * 100 ? 'Capturing ' + b.B.name.toLowerCase() : `Waiting to capture (${pc}%)`; }
  if (o && o.type === 'repair' || s.units.some(u => u.alive && u.fixing)) { const t = o && o.type === 'repair' ? o.tgt : s.units.find(u => u.alive && u.fixing).fixing; return 'Repairing ' + (t.isBuilding ? t.B.name.toLowerCase() : t.sq.call) + more; }
  if (o && o.type === 'attack') return 'Attacking ' + (o.tgt.isBuilding ? o.tgt.B.name.toLowerCase() : o.tgt.sq.call) + more;
  if (s.stance === 'hold') return 'Holding fire';
  if (s.units.some(x => x.alive && x.tgt)) return 'Engaging';
  return 'Holding';
}
const sqLabel = s => s.type === 'veh' ? s.units[0].V.name : SQUADS[s.type].name;
// the encyclopedia entry for a squad or structure, behind a small "?" in the card's header (ADR 0045)
const vehKey = V => Object.keys(VEHICLES).find(k => VEHICLES[k] === V);
const infoBtn = (id, name) => `<button class="info" data-codex="${id}" title="About the ${esc(name)}" aria-label="About the ${esc(name)} in the encyclopedia">?</button>`;

/* ---------- slow HUD (5 Hz) ---------- */
let lastCard = '', lastArmy = '', lastBuild = '', lastHelp = '';
// the keyboard hints read the current bindings (ADR 0036)
const pk = a => `<kbd>${padLabel(a)}</kbd>`, stick = side => ((side === 'L') !== !!SET.southpaw ? 'LS' : 'RS');   // with southpaw, the right stick moves
const kb = a => `<kbd>${label(a)}</kbd>`, move = () => ['forward', 'left', 'back', 'right'].map(label).join('').length === 4 ? `<kbd>${['forward', 'left', 'back', 'right'].map(label).join('')}</kbd>` : ['forward', 'left', 'back', 'right'].map(kb).join('');
const HELP = {
  cmd: () => `<kbd>Left-click</kbd> select · drag box · <kbd>Right-click</kbd> move, attack, harvest or set rally · <kbd>Ctrl</kbd>+right attack-move · <kbd>Shift</kbd>+right queue · <kbd>Alt</kbd>+<kbd>1–9</kbd> save group · <kbd>Double-click</kbd>/${kb('interact')} take control · ${move()} pan · ${kb('prev')}${kb('next')} rotate · ${kb('alert')} alerts`,
  direct: () => `${move()} move or drive · <kbd>Click</kbd> fire · <kbd>Right</kbd> aim · ${kb('reload')} reload · ${kb('view')} view · ${kb('send')} send squad · ${kb('follow')} follow/hold · ${kb('prev')}${kb('next')} switch soldier · ${kb('command')} command`,
  place: () => '<kbd>Left-click</kbd> place · <kbd>Shift</kbd>+click place another · <kbd>Right-click</kbd> or <kbd>Esc</kbd> cancel',
  'cmd-pad': () => `<kbd>${stick('L')}</kbd> cursor · <kbd>${stick('R')}</kbd> pan · ${pk('p_zoomIn')}${pk('p_zoomOut')} zoom · ${pk('p_rotL')}${pk('p_rotR')} rotate · ${pk('p_select')} select (hold to box) · ${pk('p_order')} order · ${pk('p_attack')}+${pk('p_order')} attack-move · ${pk('p_take')} take control · ${pk('p_prevGroup')}${pk('p_nextGroup')} squads · ${pk('p_prevGroup')}+${pk('p_order')} queue · ${pk('p_nextGroup')}+<kbd>D-pad</kbd> save group, ${pk('p_prevGroup')}+<kbd>D-pad</kbd> recall · ${pk('p_clear')} clear`,
  'direct-pad': () => `<kbd>${stick('L')}</kbd> move (${pk('p_sprint')} sprint) · <kbd>${stick('R')}</kbd> look · ${pk('p_fire')} fire · ${pk('p_aim')} aim · ${pk('p_reload')} reload · ${pk('p_view')} view · ${pk('p_prev')}${pk('p_next')} switch soldier · ${pk('p_send')} send squad · ${pk('p_follow')} follow/hold · ${pk('p_command')} command`,
  'place-pad': () => `${pk('p_select')} place · ${pk('p_clear')} cancel`,
};
export function hudSlow() {
  const pl = G.players[0];
  // resources
  const inc = pl.incomeLog.reduce((a, x) => a + x[1], 0) * 2 + POINTS.filter(p => p.own === 0).length * ECON.pointIncome * 60;
  $('#inc').innerHTML = '+' + fmt(inc) + '<i class="wide"> per minute</i><i class="thin">/min</i>';   // phones have room for the short one
  $('#pop').textContent = 'Army ' + pop(0) + ' / ' + ECON.popCap;
  // army list
  const ms = listOrder();   // same order the number keys use
  const groups = [['Infantry', ms.filter(s => s.type !== 'veh')], ['Vehicles', ms.filter(s => s.type === 'veh' && s.units[0].type !== 'harvester')], ['Harvesters', ms.filter(s => s.type === 'veh' && s.units[0].type === 'harvester')]];
  // the key column: control groups the squad belongs to (highlighted), else its list number if no group took that key
  const inGroups = id => Object.keys(G.groups).filter(k => groupSquads(+k).some(s => s.id === id));
  const keyFor = (s, n) => { const g = inGroups(s.id); return g.length ? `<b>${g.join('')}</b>` : n <= 9 && !groupSquads(n).length ? n : ''; };
  let n = 0;
  const army = groups.filter(g => g[1].length).map(([t, list]) => `<h3>${t}</h3>` + list.map(s => {
    n++; const al = s.units.filter(u => u.alive), u0 = al[0];
    const bar = s.type === 'veh' ? `<span class="hp"><b style="width:${Math.round(u0.hp / u0.maxhp * 100)}%"></b></span>` : `<span class="pips">${s.units.map(u => `<i class="${u.alive ? '' : 'x'}"></i>`).join('')}</span>`;
    return `<button class="sq${s.sel ? ' on' : ''}${G.P && G.P.sq === s ? ' you' : ''}" data-s="${s.id}"><span class="k">${keyFor(s, n)}</span><span class="nm">${esc(s.call)}</span><span class="st">${esc(status(s))}</span>${bar}</button>`;
  }).join('')).join('') || '<p class="tip">No units. Train squads at the barracks.</p>';
  if (army !== lastArmy) { $('#armylist').innerHTML = army; lastArmy = army; }
  // build menu
  const hasHQ = G.buildings.some(b => b.alive && b.team === 0);
  // each button shows the power it adds (+60) or uses (−20); red when building it would leave you short
  const pw = pl.power;
  const build = BUILD_MENU.map(t => {
    const B = BUILDINGS[t], dis = !hasHQ || pl.credits < B.cost, over = B.draw && pw.draw + B.draw > pw.supply;
    const tag = B.supply ? `<span class="pwr" title="Supplies ${B.supply} power">+${B.supply}</span>` : B.draw ? `<span class="pwr use${over ? ' over' : ''}" title="Uses ${B.draw} power${over ? ': this would leave you short' : ''}">−${B.draw}</span>` : '';
    return `<button class="bt${G.placing && G.placing.type === t ? ' on' : ''}" data-build="${t}" ${dis ? 'aria-disabled="true"' : ''}><span class="nm">${B.name}</span>${tag}<span class="cost">${fmt(B.cost)}</span></button>`;
  }).join('');
  if (build !== lastBuild) { $('#buildlist').innerHTML = build; lastBuild = build; }
  // command card
  const card = cardHTML();
  if (card !== lastCard) { $('#card').innerHTML = card; lastCard = card; }
  // points
  $('#pts').innerHTML = POINTS.map(p => { const c = p.prog >= 0 ? TEAM[0].css : TEAM[1].css, pc = Math.round(Math.abs(p.prog) * 100), o = p.own < 0 ? '#f2e6cc' : TEAM[p.own].css; return `<div class="pt" title="Point ${p.n}" style="background:conic-gradient(${c} ${pc}%,rgba(255,255,255,.12) 0)"><span style="color:${o}">${p.n}</span></div>`; }).join('');
  const foe = G.buildings.filter(b => b.alive && b.team !== 0 && b.known && !b.B.wall).length;
  $('#foe').textContent = foe ? foe + ' enemy structures spotted' : 'Enemy base not yet scouted';
  const mins = Math.floor(G.time / 60), secs = String(Math.floor(G.time % 60)).padStart(2, '0');
  $('#clock').textContent = mins + ':' + secs;
  document.body.classList.toggle('placing', !!G.placing);
  const hk = (G.placing ? 'place' : G.mode === 'cmd' ? 'cmd' : 'direct') + (G.input.device === 'pad' ? '-pad' : '');
  const help = (HELP[hk] || HELP[hk.replace('-pad', '')])(); if (help !== lastHelp) { $('#help').innerHTML = help; lastHelp = help; }
  $('#modeTxt').textContent = G.paused ? 'Paused' : G.mode === 'cmd' ? 'Command view' : (G.mode === 'fp' ? 'First person · ' : 'Third person · ') + (G.P ? G.P.name : '');
}
function btn(attrs, title, sub, dis, extra = '') { return `<button class="ab" ${attrs} ${dis ? 'aria-disabled="true" title="' + esc(dis) + '"' : ''}><span class="nm">${title}</span><span class="cost">${sub}</span>${extra}</button>`; }
// stance buttons for the selected squads (harvesters have none); the active one is lit
const STANCES = [['aggressive', 'Aggressive', 'Chases any enemy it sees'], ['defensive', 'Defensive', 'Fights near its post, then returns'], ['hold', 'Hold fire', 'Shoots only when ordered to attack']];
function stanceRow(sqs) {
  const st = sqs.filter(s => s.stance); if (!st.length) return '';
  return `<div class="stances">${STANCES.map(([k, name, d]) => `<button class="ab st${st.every(s => s.stance === k) ? ' on' : ''}" data-stance="${k}" title="${d}"><span class="nm">${name}</span><span class="ds">${d}</span></button>`).join('')}</div>`;
}
// the card's hints are written for a mouse; a finger taps
const forTouch = h => h.replace('Right-click to move, Ctrl+right-click to attack-move, Shift to queue. Ctrl or Alt + 1–9 saves a group.', 'Tap to move, long-press to attack-move. More has Queue and groups: hold a number to save one.')
  .replace('Click where the wall starts, then where it ends, or drag from one to the other. Hold Shift to carry on from the end.', 'Tap where the wall starts and press Place here, then do the same where it ends.')
  .replace('Select units with a click or a drag. Click a structure to train units, research or upgrade. Build from the menu on the right.', 'Tap a unit to select it, or a structure to train units, research or upgrade. Build is at the top right.')
  .replace(/\bright-click/g, 'tap').replace(/\bRight-click/g, 'Tap').replace(/\bclick\b/g, 'tap').replace(/\bClick\b/g, 'Tap');
function cardHTML() { const h = cardText(); return G.input.device === 'touch' ? forTouch(h) : h; }
function cardText() {
  const pl = G.players[0], b = G.selB;
  if (G.placing) { const B = BUILDINGS[G.placing.type]; const pt = placePowerText(G.placing.type, pl.power), P = G.placing;
    const tip = P.type === 'wall' ? (P.a ? P.reason : 'Click where the wall starts, then where it ends, or drag from one to the other. Hold Shift to carry on from the end.' + (P.reason ? ' Here: ' + P.reason.toLowerCase() + '.' : ''))
      : P.type === 'gate' && !P.reason ? 'Drop it on one of your walls: it replaces the segments under it. Your units pass; the enemy has to break it.' : P.reason || 'Pick a spot near your base.';
    return `<div class="ch"><h3>Placing ${B.name}</h3><span class="tag">${fmt(B.cost)} credits${P.type === 'wall' ? ' per 2 m' : ''}</span></div><p class="tip">${esc(tip)}</p>${pt ? `<p class="tip${/short/.test(pt) ? ' warn' : ''}">${esc(pt)}</p>` : ''}`; }
  if (b && b.alive) {
    const mine = b.team === 0, B = b.B, hp = Math.round(b.hp / b.maxhp * 100);
    const full = B.supply ? B.supply * (B.lvlPower ? B.lvlPower[b.lvl - 1] : 1) : 0, sup = supplyOf(b);
    const ptag = B.supply ? `<span class="tag pw">+${Math.round(b.built < 1 ? full : sup)} power${b.built < 1 ? ' when built' : sup < full ? ' (damaged: half output)' : ''}</span>` : B.draw ? `<span class="tag">−${B.draw} power</span>` : '';
    let h = `<div class="ch"><h3>${mine ? '' : 'Enemy '}${B.name}</h3><span class="tag">Level ${b.lvl}</span><span class="tag">${fmt(b.hp)} / ${fmt(b.maxhp)}</span>${ptag}${infoBtn('bld-' + b.type, B.name)}</div><div class="hp big"><b style="width:${hp}%"></b></div>`;
    if (!mine) return h + '<p class="tip">Select squads, then right-click this structure to attack it.</p>';
    if (b.built < 1) return h + `<p class="tip">Under construction · ${Math.floor(b.built * 100)}%</p>`;
    const acts = [];
    if (B.trains) for (const k of B.trains) { const S = SQUADS[k], lock = canEnqueue(b, 'squad', k); acts.push(btn(`data-q="squad:${k}"`, S.name, fmt(S.cost), lock)); }
    if (B.builds) for (const k of B.builds) { const Vt = VEHICLES[k], lock = canEnqueue(b, 'veh', k); acts.push(btn(`data-q="veh:${k}"`, Vt.name, fmt(Vt.cost), lock)); }
    if (B.research) for (const k in RESEARCH) { const R = RESEARCH[k], done = pl.research[k], going = pl.researching[k]; acts.push(btn(`data-q="research:${k}" data-wide="1"`, R.name, done ? 'Done' : going ? 'In progress' : `${fmt(R.cost)} · ${R.time} s`, canEnqueue(b, 'research', k), `<span class="fx sum">${esc(researchSummary(k))}</span>` + fxHTML(researchEffects(k, pl.research)))); }
    const up = upCost(b);
    if (up) acts.push(btn('data-q="upgrade:" data-wide="1"', 'Upgrade to level ' + (b.lvl + 1), `${fmt(up.cost)} · ${up.time} s`, canEnqueue(b, 'upgrade'), fxHTML(upgradeEffects(b.type, b.lvl, pl.research))));
    else if (!B.noUpgrade && (b.type !== 'hq' || b.lvl >= 3)) acts.push(`<p class="tip maxed">Level ${b.lvl}: fully upgraded</p>`);
    if (B.gate) acts.push('<p class="tip">Opens for your units only. The enemy has to break it down or go round.</p>');
    if (b.hp < b.maxhp - 0.5 || b.repairing) {
      const on = !!b.repairing, why = on && b.repairStalled ? 'Paused: not enough credits' : '';
      acts.push(`<button class="ab rep${on ? ' on' : ''}" data-repair="1" data-wide="1"><span class="nm">${on ? 'Repairing · click to stop' : 'Repair'}</span><span class="cost">${why || (on ? Math.floor(b.hp / b.maxhp * 100) + '%' : '')}</span>${fxHTML(repairEffects(b.type, b.maxhp, b.hp))}</button>`);
    }
    const armed = G.sellArm && G.sellArm.b === b && performance.now() - G.sellArm.t < 3000;
    if (b.type !== 'hq') acts.push(`<button class="ab sell${armed ? ' armed' : ''}" data-sell="1"><span class="nm">${armed ? 'Click again to sell' : 'Sell'}</span><span class="cost">+${fmt(b.invested * ECON.sellRefund * b.hp / b.maxhp)}</span></button>`);
    h += `<div class="acts">${acts.join('')}</div>`;
    if (b.queue.length) h += `<div class="queue">${b.queue.map((q, i) => `<button class="qi" data-cancel="${i}" title="Cancel and refund"><span>${esc(qName(q))}</span><i><b style="width:${Math.floor(q.t / q.time * 20) * 5}%"></b></i>${q.blocked ? '<em>Population cap</em>' : ''}</button>`).join('')}</div>`;
    if (B.trains || B.builds) h += '<p class="tip">' + ({ touch: 'Tap', pad: 'Press X on' }[G.input.device] || 'Right-click') + ' the ground to set where new units gather.</p>';
    return h;
  }
  const sel = selectedSquads();
  if (sel.length === 1) {
    const s = sel[0], al = s.units.filter(u => u.alive);
    let h = `<div class="ch"><h3>${esc(s.call)}</h3><span class="tag">${esc(sqLabel(s))}</span><span class="tag">${esc(status(s))}</span>${infoBtn(s.type === 'veh' ? 'veh-' + vehKey(s.units[0].V) : 'sq-' + s.type, sqLabel(s))}</div>`;
    h += `<div class="units">${al.map(u => `<button class="un" data-u="${u.id}"><span class="nm">${esc(u.kind === 'inf' ? u.I.name : u.V.name)}${u === s.leader && al.length > 1 ? '<em>Lead</em>' : ''}</span><span class="hp"><b style="width:${Math.round(u.hp / u.maxhp * 100)}%"></b></span></button>`).join('')}</div>`;
    const u0 = al[0];
    // transports (ADR 0031)
    const apc = s.inApc || (u0 && u0.V && u0.V.carries ? u0 : null);
    if (apc && apc.cargo) h += `<div class="acts"><button class="ab" data-unload="${apc.id}" data-wide="1"><span class="nm">Unload ${esc(apc.cargo.call)}</span><span class="cost">out the back</span></button></div>`;
    if (s.inApc) return h + `<p class="tip">${esc(s.call)} is riding in ${esc(apc.sq.call)} and fires from its ports. Orders you give it go to the APC.</p>`;
    if (apc && !apc.cargo) h += `<p class="tip">Carries one infantry squad: select the squad and right-click this APC to load it.</p>`;
    if (u0 && u0.type === 'harvester') h += `<p class="tip">Carrying ${Math.round(u0.carry)} / ${ECON.harvesterLoad} ore. Right-click an ore field to send it there.</p>`;
    else if (s.type === 'eng') h += stanceRow([s]) + `<p class="tip">Right-click an enemy structure below ${ENGINEER.captureBelow * 100}% health to capture it: one engineer goes inside. Right-click a damaged structure or vehicle of yours to repair it, free (${ENGINEER.repairBld} health per second per engineer on structures, ${ENGINEER.repairVeh} on vehicles). With no orders, engineers repair anything damaged within ${ENGINEER.autoRange} m.</p>`;
    else h += stanceRow([s]) + '<p class="tip">' + ({ touch: 'Double-tap a soldier to take control · Tap to move · Long-press to attack-move', pad: '<kbd>Y</kbd> take control · <kbd>X</kbd> move or attack · <kbd>LT</kbd> halt' }[G.input.device] || 'Click a soldier to take control · Right-click to move or attack · <kbd>H</kbd> halt') + '</p>';
    return h;
  }
  if (sel.length > 1) return `<div class="ch"><h3>${sel.length} groups selected</h3></div><p class="tip">${sel.map(s => esc(s.call)).join(' · ')}</p>${stanceRow(sel)}<p class="tip">Right-click to move, Ctrl+right-click to attack-move, Shift to queue. Ctrl or Alt + 1–9 saves a group.</p>`;
  return `<div class="ch"><h3>Command</h3></div><p class="tip">Select units with a click or a drag. Click a structure to train units, research or upgrade. Build from the menu on the right.</p>`;
}
import { canEnqueue, pinned } from './sim.js';
import { upgradeCost as upCost } from './entities.js';
import { interactTarget, artyAim } from './player.js';
import { fogMinimap } from './fog.js';
import { sound } from './fx.js';
import { label, padLabel } from './bindings.js';
import { S as SET } from './settings.js';
import { say } from './soundscape.js';
import { upgradeEffects, researchEffects, repairEffects, placePowerText, researchSummary } from './effects.js';
// exact effects, in order: each run of changing values on one wrapped line (new value bold), other lines on their own
function fxHTML(lines) {
  const out = []; let vals = [];
  const flush = () => { if (vals.length) out.push(`<span class="fx">${vals.join(' · ')}</span>`); vals = []; };
  for (const l of lines) { if (l.text) { flush(); out.push(`<span class="fx note">${esc(l.text)}</span>`); } else vals.push(`${esc(l.label)} ${esc(String(l.from))} → <b>${esc(String(l.to))}</b>`); }
  flush(); return out.join('');
}
function qName(q) { return q.kind === 'squad' ? SQUADS[q.key].name : q.kind === 'veh' ? VEHICLES[q.key].name : q.kind === 'research' ? RESEARCH[q.key].name : 'Upgrade'; }

/* ---------- fast HUD ---------- */
export function hudFast() {
  const pl = G.players[0];
  $('#supfx').style.opacity = G.P && G.P.kind === 'inf' && G.mode !== 'cmd' ? Math.min(1, (G.P.sup || 0) * 1.1) : 0;
  $('#cr').textContent = fmt(pl.credits);
  const pw = pl.power;
  $('#pw').classList.toggle('short', pw.f < 1);
  $('#pwb').style.width = (pw.supply ? Math.min(100, pw.draw / pw.supply * 100) : 100) + '%';
  $('#pwn').textContent = `${pw.draw} / ${pw.supply}`;
  const P = G.P, it = P && G.mode !== 'cmd' ? interactTarget() : null;
  document.body.classList.toggle('can-use', !!(it && it.ok));   // shows the touch Capture button
  if (P && G.mode !== 'cmd') {
    $('#meName').textContent = P.name + (P.kind === 'inf' ? ' · ' + P.I.name : '');
    $('#meAmmo').innerHTML = !P.W ? Math.round(P.carry || 0) + ' <small>/ ' + ECON.harvesterLoad + ' ore</small>' : P.W.mag === 1 ? (P.cool > 0 ? 'Loading <small>' + P.cool.toFixed(1) + 's</small>' : 'Ready') : (P.rl > 0 ? 'Reloading' : P.mag) + ' <small>/ ' + P.W.mag + '</small>';
    $('#meHp').style.width = Math.max(0, P.hp / P.maxhp * 100) + '%';
    if (it) $('#fUse').textContent = { capture: 'Capture', board: 'Board', unload: 'Unload' }[it.act];
    $('#meSub').textContent = it ? (G.input.device === 'pad' ? it.text.replace('F:', 'A:') : G.input.device === 'touch' ? it.text.replace(/^F: (\w)/, (m, c) => c.toUpperCase()) : it.text) : !P.alive ? 'Switching…' : P.kind === 'veh' ? (P.type === 'harvester' ? 'Drive into ore to mine, then to a refinery dock to unload' : P.W && P.W.arc ? `Range ${artyAim(P).d} m: look up for further, down for nearer (${P.W.minRange}–${P.W.range} m) · W/S drive · A/D steer` : 'W/S drive · A/D steer · mouse aims the turret') : (P.sq.follow ? P.sq.call + ' is following you' : P.sq.call + ' is holding your mark') + (P === P.sq.leader ? ' · you lead' : '');
  }
  const cr = $('#cross'); cr.className = G.hitT > 0 ? (G.hitKill ? 'hud kill' : 'hud hit') : 'hud';
  const sp = 4 + G.kick * 10 + (G.aiming ? -3 : 0);
  cr.style.setProperty('--sp', sp + 'px');
  $('#hurt').style.opacity = G.hurt;
  $('#lockhint').style.display = G.mode !== 'cmd' && !G.locked && G.started && !G.over && !G.paused ? 'block' : 'none';
}

/* ---------- overlay ---------- */
const ov = $('#ov'), oc = ov.getContext('2d'), TP = new THREE.Vector3();
export function resizeOverlay() { const r = Math.min(devicePixelRatio, 2); ov.width = innerWidth * r; ov.height = innerHeight * r; oc.setTransform(r, 0, 0, r, 0, 0); }
export function project(x, y, z) { TP.set(x, y, z).project(camera); if (TP.z > 1) return null; return [(TP.x + 1) / 2 * innerWidth, (1 - TP.y) / 2 * innerHeight]; }
function bar(x, y, w, frac, col) { oc.fillStyle = 'rgba(0,0,0,.55)'; oc.fillRect(x - w / 2 - 1, y - 1, w + 2, 5); oc.fillStyle = col; oc.fillRect(x - w / 2, y, w * clamp(frac, 0, 1), 3); }
// pinned: two amber chevrons pointing down, beside the health bar
function pinIcon(x, y) {
  oc.strokeStyle = '#ffcf5a'; oc.lineWidth = 2; oc.beginPath();
  for (const k of [0, 4]) { oc.moveTo(x - 3.5, y - 5 + k); oc.lineTo(x, y - 2 + k); oc.lineTo(x + 3.5, y - 5 + k); }
  oc.stroke();
}
export function drawOverlay() {
  oc.clearRect(0, 0, innerWidth, innerHeight); if (!G.started) return;
  oc.font = '600 12px "Chakra Petch",sans-serif'; oc.textAlign = 'center';
  const cmd = G.mode === 'cmd';
  if (cmd) {
    // each selected squad's orders as a chain: leader → current order → queued orders, numbered
    for (const s of selectedSquads()) {
      const L = s.leader; if (!L || !s.order || s.inApc) continue;
      const lp = L.rp || L.p; let a = project(lp.x, lp.y + 0.3, lp.z);
      [s.order, ...(s.queue || [])].forEach((o, i) => {
        const t = o.type === 'attack' ? (o.tgt.isBuilding ? o.tgt : o.tgt.p) : o, b = project(t.x, groundY(t.x, t.z) + 0.3, t.z);
        if (a && b) {
          oc.setLineDash([6, 6]); oc.strokeStyle = o.type === 'move' ? 'rgba(141,255,176,.8)' : 'rgba(255,90,60,.85)'; oc.lineWidth = 1.5; oc.beginPath(); oc.moveTo(a[0], a[1]); oc.lineTo(b[0], b[1]); oc.stroke(); oc.setLineDash([]);
          if (s.queue && s.queue.length) { oc.fillStyle = 'rgba(10,14,18,.75)'; oc.beginPath(); oc.arc(b[0], b[1], 7, 0, Math.PI * 2); oc.fill(); oc.fillStyle = '#fff'; oc.fillText(String(i + 1), b[0], b[1] + 4); }
        }
        a = b;
      });
    }
    const b = G.selB;
    if (b && b.alive && b.team === 0 && b.rally && (b.B.trains || b.B.builds)) { const a = project(b.x, b.y + 1, b.z), r = project(b.rally.x, groundY(b.rally.x, b.rally.z) + 0.3, b.rally.z); if (a && r) { oc.setLineDash([4, 6]); oc.strokeStyle = 'rgba(255,207,90,.9)'; oc.beginPath(); oc.moveTo(a[0], a[1]); oc.lineTo(r[0], r[1]); oc.stroke(); oc.setLineDash([]); oc.fillStyle = '#ffcf5a'; oc.beginPath(); oc.arc(r[0], r[1], 4, 0, TAU); oc.fill(); } }
  }
  for (const b of G.buildings) {
    if (!b.alive || (b.team !== 0 && !b.known)) continue;
    const show = cmd ? (b.hp < b.maxhp * 0.999 || G.selB === b || b.built < 1 || b.queue.length) : (G.P && Math.hypot(b.x - G.P.p.x, b.z - G.P.p.z) < 90 && b.hp < b.maxhp);
    if (!show) continue;
    const s = project(b.x, b.y + b.B.h + 2.2, b.z); if (!s) continue;
    const w = Math.max(30, b.r * 6);
    bar(s[0], s[1], w, b.hp / b.maxhp, b.team ? TEAM[b.team].css : '#8dffb0');
    if (b.repairing && b.team === 0) { oc.fillStyle = b.repairStalled ? '#ffcf5a' : '#8dffb0'; oc.fillText('+', s[0] + w / 2 + 8, s[1] + 4); }   // repairing (amber: paused)
    if (b.built < 1) bar(s[0], s[1] + 6, w, b.built, '#ffcf5a');
    else if (b.queue[0] && b.team === 0) bar(s[0], s[1] + 6, w, b.queue[0].t / b.queue[0].time, '#ffcf5a');
  }
  for (const u of G.units) {
    if (!u.alive || !u.m.g.visible || u === G.P) continue;
    const near = G.P ? Math.hypot(u.p.x - G.P.p.x, u.p.z - G.P.p.z) : 0;
    const pin = pinned(u);
    const show = cmd ? (u.sq.sel || u.hp < u.maxhp || pin || (u === u.sq.leader && u.team === 0)) : (near < 80 && (u.team === 0 || u.hp < u.maxhp || pin));
    if (!show) continue;
    const top = u.kind === 'veh' ? 4 : 2.4, rp = u.rp || u.p, s = project(rp.x, rp.y + top, rp.z); if (!s) continue;
    if (!cmd && u.team === 0) { oc.fillStyle = G.P && u.sq === G.P.sq ? '#ffcf5a' : TEAM[0].css; oc.beginPath(); oc.moveTo(s[0], s[1] - 2); oc.lineTo(s[0] - 5, s[1] - 9); oc.lineTo(s[0] + 5, s[1] - 9); oc.fill(); if (u.hp >= u.maxhp && !pin) continue; }
    bar(s[0], s[1], u.kind === 'veh' ? 34 : 22, u.hp / u.maxhp, u.team ? TEAM[u.team].css : u.sq.sel ? '#8dffb0' : TEAM[0].css);
    if (pin) pinIcon(s[0] + 16, s[1] + 1);
    if (u.type === 'harvester' && u.team === 0 && cmd) bar(s[0], s[1] + 5, 34, u.carry / ECON.harvesterLoad, '#f2c14e');
    if (cmd && u.team === 0 && u === u.sq.leader && u.sq.type !== 'veh') { oc.fillStyle = '#fff'; oc.shadowColor = '#000'; oc.shadowBlur = 3; oc.fillText(u.sq.call, s[0], s[1] - 5); oc.shadowBlur = 0; }
  }
}

/* ---------- minimap ---------- */
const mm = $('#mm'), mc = mm.getContext('2d'), mbg = document.createElement('canvas'); mbg.width = mbg.height = 220;
export const w2m = (x, z, s) => [(x + HALF) / SIZE * s, (HALF - z) / SIZE * s];
export const m2w = (mx, my, s) => [mx / s * SIZE - HALF, HALF - my / s * SIZE];
export function buildMinimapBg() {
  const g = mbg.getContext('2d'), c = new THREE.Color();
  for (let y = 0; y < 110; y++) for (let x = 0; x < 110; x++) {
    const wx = (x + 0.5) / 110 * SIZE - HALF, wz = HALF - (y + 0.5) / 110 * SIZE, h = hgt(wx, wz); groundColor(wx, wz, h, c);
    const k = 0.78 + clamp(h / 30, -0.2, 0.3); g.fillStyle = `rgb(${Math.min(255, c.r * 255 * k * 1.3) | 0},${Math.min(255, c.g * 255 * k * 1.3) | 0},${Math.min(255, c.b * 255 * k * 1.3) | 0})`; g.fillRect(x * 2, y * 2, 2, 2);
  }
  g.fillStyle = 'rgba(40,58,30,.9)'; for (const t of trees) { const [a, b] = w2m(t.x, t.z, 220); g.beginPath(); g.arc(a, b, 1.5 * t.s, 0, TAU); g.fill(); }
}
export function drawMini() {
  const S = 400; mc.drawImage(mbg, 0, 0, S, S);
  for (const f of ORE) { const [a, b] = w2m(f.x, f.z, S); mc.fillStyle = `rgba(242,193,78,${0.25 + 0.6 * f.amt / f.max})`; mc.beginPath(); mc.arc(a, b, f.r / SIZE * S, 0, TAU); mc.fill(); }
  mc.lineWidth = 3;
  for (const p of POINTS) { const [a, b] = w2m(p.x, p.z, S); mc.strokeStyle = p.own < 0 ? '#f2e6cc' : TEAM[p.own].css; mc.fillStyle = 'rgba(10,14,20,.5)'; mc.beginPath(); mc.arc(a, b, 10, 0, TAU); mc.fill(); mc.stroke(); mc.fillStyle = '#fff'; mc.font = '700 13px "Chakra Petch",sans-serif'; mc.textAlign = 'center'; mc.textBaseline = 'middle'; mc.fillText(p.n, a, b + 1); }
  for (const b of G.buildings) { if (!b.alive || (b.team !== 0 && !b.known)) continue; const [a, c] = w2m(b.x, b.z, S), r = Math.max(4, b.r / SIZE * S * 1.1); mc.fillStyle = TEAM[b.team].css; mc.globalAlpha = b.team !== 0 && !b.seen ? 0.55 : 1; mc.fillRect(a - r, c - r, r * 2, r * 2); mc.globalAlpha = 1; if (G.selB === b) { mc.strokeStyle = '#8dffb0'; mc.strokeRect(a - r - 2, c - r - 2, r * 2 + 4, r * 2 + 4); } }
  const shroud = fogMinimap(); if (shroud) { mc.imageSmoothingEnabled = true; mc.drawImage(shroud, 0, 0, S, S); }   // fog of war (ADR 0032)
  for (const u of G.units) { if (!u.alive || (u.team !== 0 && !u.seen)) continue; const [a, b] = w2m(u.p.x, u.p.z, S); mc.fillStyle = u.team ? TEAM[u.team].css : u.sq.sel ? '#8dffb0' : '#7fb0ff'; mc.beginPath(); mc.arc(a, b, u.kind === 'veh' ? 4.5 : 2.8, 0, TAU); mc.fill(); }
  for (const al of G.alerts) {   // alert pings: two expanding rings for four seconds
    const age = G.time - al.t; if (age > 4 || age < 0) continue;
    const [a, b] = w2m(al.x, al.z, S); mc.strokeStyle = al.kind === 'bad' ? '#ff5a3c' : al.kind === 'good' ? '#8dffb0' : '#ffcf5a'; mc.lineWidth = 3;
    for (const off of [0, 0.5]) { const k = ((age + off) % 1); mc.globalAlpha = 1 - k; mc.beginPath(); mc.arc(a, b, 6 + k * 26, 0, TAU); mc.stroke(); }
    mc.globalAlpha = 1;
  }
  if (G.objective) {   // the tutorial's objective (ADR 0046): a pulsing gold ring
    const [a, b] = w2m(G.objective.x, G.objective.z, S), k = (performance.now() / 1000) % 1.2 / 1.2;
    mc.strokeStyle = '#ffcf5a'; mc.lineWidth = 3; mc.globalAlpha = 1; mc.beginPath(); mc.arc(a, b, 9, 0, TAU); mc.stroke();
    mc.globalAlpha = 1 - k; mc.beginPath(); mc.arc(a, b, 9 + k * 16, 0, TAU); mc.stroke(); mc.globalAlpha = 1;
  }
  if (G.P && G.P.alive) { const [a, b] = w2m(G.P.p.x, G.P.p.z, S); mc.strokeStyle = '#ffcf5a'; mc.lineWidth = 2.5; mc.beginPath(); mc.arc(a, b, 7, 0, TAU); mc.stroke(); mc.beginPath(); mc.moveTo(a, b); mc.lineTo(a + Math.sin(G.yaw) * 16, b - Math.cos(G.yaw) * 16); mc.stroke(); }
  else { const c = G.cmd, [a, b] = w2m(c.x, c.z, S), r = c.dist * 0.9 / SIZE * S; mc.save(); mc.translate(a, b); mc.rotate(-c.yaw); mc.strokeStyle = 'rgba(255,255,255,.75)'; mc.lineWidth = 2; mc.strokeRect(-r * 0.8, -r * 0.6, r * 1.6, r * 1.2); mc.restore(); }
}
