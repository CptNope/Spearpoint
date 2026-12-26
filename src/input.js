// Keyboard, mouse, selection, orders, building placement and HUD button wiring.
import { renderer, camera, scene, clamp, fwd, rgt, V } from './engine.js';
import { G, mineSquads, selectedSquads, listOrder, groupSquads } from './state.js';
import { BUILDINGS, ECON, ENGINEER, WALL } from './config.js';
import { S as SET, pitchSign } from './settings.js';
import { is, ACTIONS } from './bindings.js';
import { rayGround, raySph, groundY, oreAt, EDGE } from './world.js';
import { canPlace, placeBuilding, destroyBuilding, sealedOff, unload } from './entities.js';
import { enqueue, cancelQueue, clearGoal, isEng, capturable } from './sim.js';
import { possess, toCommand, cycleUnit, sendSquad, toggleFollow, setCancelPlacing, startReload, interact } from './player.js';
import { toast, project, m2w, nextAlert } from './hud.js';
import { doPing } from './fx.js';
import { open as openCodex } from './codex.js';
import { makeGhost, tintGhost } from './models.js';

const $ = s => document.querySelector(s);
export const K = {};
export const PHONE = matchMedia('(max-height:560px),(max-width:700px)');   // the same as the phone layout's in style.css (ADR 0062)
// which device the player last used: kbm | touch | pad. Drives the HUD hints and on-screen controls.
export function setDevice(d) {
  if (G.input.device === d) return;
  G.input.device = d; document.body.classList.remove('dev-kbm', 'dev-touch', 'dev-pad'); document.body.classList.add('dev-' + d);
  if (d !== 'kbm') { G.input.moveX = G.input.moveY = 0; }
}
// browsers send emulated mouse events after a touch; ignore them
export const recentTouch = () => performance.now() - (G.lastTouch || 0) < 900;
const cv = renderer.domElement, TV = V();
let drag = null, pan = null, lastClick = { t: 0, u: null }, numTap = { k: '', t: 0 }, mouse = { x: 0, y: 0 };

function mouseRay(mx, my) { return TV.set(mx / innerWidth * 2 - 1, -(my / innerHeight) * 2 + 1, 0.5).unproject(camera).sub(camera.position).normalize().clone(); }
export function groundAt(mx, my) { const d = mouseRay(mx, my), o = camera.position, t = rayGround(o, d, 900); return t > 0 ? { x: o.x + d.x * t, z: o.z + d.z * t } : null; }
export function pickAt(mx, my) {
  const d = mouseRay(mx, my), o = camera.position, grow = G.cmd.dist * 0.007;
  let bt = 1e9, best = null;
  for (const u of G.units) {
    if (!u.alive || (u.team !== 0 && !u.seen)) continue;
    const t = raySph(o, d, u.p.x, u.p.y + (u.kind === 'veh' ? 1.3 : 1.1), u.p.z, (u.kind === 'veh' ? u.radius + 0.4 : 1.1) + grow);
    if (t > 0 && t < bt) { bt = t; best = u; }
  }
  for (const b of G.buildings) {
    if (!b.alive || (b.team !== 0 && !b.known)) continue;
    const t = raySph(o, d, b.x, b.y + b.B.h * 0.4, b.z, b.r * 1.05);
    if (t > 0 && t < bt - 1) { bt = t; best = b; }
  }
  return best;
}

/* ---------- selection & orders ---------- */
export function clearSel() { G.squads.forEach(s => (s.sel = false)); G.selB = null; }
export function selectSquad(sq, add) { if (!add) clearSel(); G.selB = null; sq.sel = add ? !sq.sel : true; }
export function selectBuilding(b) { clearSel(); G.selB = b; }
export function centerOn(list) { const L = list.map(s => s.leader).filter(Boolean); if (!L.length) return; G.cmd.x = L.reduce((a, u) => a + u.p.x, 0) / L.length; G.cmd.z = L.reduce((a, u) => a + u.p.z, 0) / L.length; }
// give a squad an order: replace what it's doing, or (queue) append it after the orders it already has
function give(s, o, queue) {
  if (queue && (s.order && !s.order.auto || s.queue.length)) s.queue.push(o);
  else { s.order = o; s.queue = []; }
  s.hold = null; s.post = null;
}
function orderAt(x, z, target, amove, queue = false) {
  // a squad riding in an APC can't walk anywhere: its orders go to the APC (ADR 0031)
  const sel = [...new Set(selectedSquads().map(s => s.inApc ? s.inApc.sq : s))].filter(s => !s.dead); if (!sel.length) return false;
  const ore = oreAt(x, z, 2);
  const harv = sel.filter(s => s.units[0].type === 'harvester'), rest = sel.filter(s => s.units[0].type !== 'harvester');
  for (const s of harv) {
    const u = s.units[0];
    if (ore) { u.prefField = ore; u.field = ore; u.spot = null; u.hs = 'toField'; s.order = null; clearGoal(u); }
    else s.order = { type: 'move', x, z };
  }
  if (target && target.team !== 0) {
    // engineers capture structures they can; everyone else attacks
    const cap = capturable(target), engs = rest.filter(isEng);
    for (const s of rest) give(s, cap && isEng(s) ? { type: 'capture', tgt: target } : { type: 'attack', tgt: target }, queue);
    const p = target.isBuilding ? target : target.p; doPing(p.x, p.z, 0xff5a3c);
    const nm = target.isBuilding ? 'enemy ' + target.B.name.toLowerCase() : '', hp = target.isBuilding ? Math.round(target.hp / target.maxhp * 100) : 0;
    if (cap && engs.length) toast(hp < ENGINEER.captureBelow * 100 ? `${engs[0].call}: capturing the ${nm}` : `${engs[0].call} will capture the ${nm} once it drops below ${ENGINEER.captureBelow * 100}% health (it's at ${hp}%)`);
    else if (target.isBuilding && engs.length && !cap) toast(`Engineers can't capture the ${nm}`);
    else if (rest.length) toast((rest.length > 1 ? rest.length + ' groups' : rest[0].call) + ' attacking ' + (target.isBuilding ? 'enemy ' + target.B.name.toLowerCase() : target.sq.call));
    return true;
  }
  const [rx, rz] = rgt(G.cmd.yaw), n = rest.length;
  rest.forEach((s, i) => { const o = (i - (n - 1) / 2) * 11; give(s, { type: amove ? 'amove' : 'move', x: clamp(x + rx * o, -EDGE, EDGE), z: clamp(z + rz * o, -EDGE, EDGE) }, queue); });
  doPing(x, z, amove ? 0xff9a5c : ore && harv.length ? 0xf2c14e : 0x8dffb0);
  return true;
}

export function setStance(st) {
  const sel = selectedSquads().filter(s => s.stance); if (!sel.length) return;
  for (const s of sel) { s.stance = st; if (s.order && s.order.auto) s.order = null; s.post = s.leader ? { x: s.leader.p.x, z: s.leader.p.z } : null; }
  toast((sel.length > 1 ? sel.length + ' groups' : sel[0].call) + ': ' + { aggressive: 'aggressive', defensive: 'defensive', hold: 'hold fire' }[st]);
}

/* ---------- control groups ---------- */
// number N: control group N if you've made one, otherwise the Nth squad in the army list
export function numbered(n) { const g = groupSquads(n); if (g.length) return g; const s = listOrder()[n - 1]; return s ? [s] : []; }
// N (keyboard), LB + d-pad (controller), a group button (touch): select group N, or the Nth squad; twice quickly centres on it
export function recallGroup(n, add = false) {
  const list = numbered(n); if (!list.length) return [];
  if (!add) clearSel(); G.selB = null; list.forEach(s => (s.sel = true));
  const now = performance.now(); if (numTap.k === n && now - numTap.t < 400) centerOn(list); numTap = { k: n, t: now };
  return list;
}
// Ctrl or Alt + N: the selected squads become group N (Chrome keeps Ctrl + number for tabs outside full screen)
export function assignGroup(n) {
  const sel = selectedSquads();
  if (!sel.length) { delete G.groups[n]; toast('Group ' + n + ' cleared'); return; }
  G.groups[n] = sel.map(s => s.id); toast('Group ' + n + ': ' + sel.map(s => s.call).join(', '), 'good');
}

/* ---------- building placement ---------- */
export function startPlacing(type) {
  const B = BUILDINGS[type];
  if (!G.buildings.some(b => b.alive && b.team === 0)) return;
  if (G.players[0].credits < B.cost) { toast('Not enough credits for a ' + B.name.toLowerCase()); return; }
  cancelPlacing();
  if (G.mode !== 'cmd') toCommand();
  clearSel();
  G.placing = { type, ghost: makeGhost(type, B), ok: false, reason: '' };
  updatePlacing(mouse.x, mouse.y);
}
export function cancelPlacing() { if (!G.placing) return; scene.remove(G.placing.ghost.g); for (const g of G.placing.pool || []) scene.remove(g.g); G.placing = null; }
setCancelPlacing(cancelPlacing);

/* walls (ADR 0030): the first click sets the start, the second (or the end of a drag) lays 2 m segments to it */
function wallSegments(a, p) {
  const dx = p.x - a.x, dz = p.z - a.z, L = Math.min(Math.hypot(dx, dz), WALL.maxLen), n = Math.floor(L / WALL.seg) + 1;
  const ux = L ? dx / Math.hypot(dx, dz) : 1, uz = L ? dz / Math.hypot(dx, dz) : 0, rot = Math.atan2(-uz, ux);
  return Array.from({ length: n }, (_, i) => ({ x: a.x + ux * WALL.seg * i, z: a.z + uz * WALL.seg * i, rot }));
}
function updateWall(pl, p) {
  let segs = pl.a ? wallSegments(pl.a, p) : [{ x: p.x, z: p.z, rot: 0 }];
  if (pl.a && pl.chain) segs = segs.length > 1 ? segs.slice(1) : [];   // continuing a wall: its first point is already built
  pl.pool = pl.pool || [];
  while (pl.pool.length < segs.length) pl.pool.push(makeGhost('wall', BUILDINGS.wall));
  let ok = 0, cost = 0, why = '';
  const left = G.players[0].credits;
  pl.pool.forEach((g, i) => {
    const sg = segs[i]; g.g.visible = !!sg; if (!sg) return;
    const r = canPlace(0, 'wall', sg.x, sg.z), afford = cost + BUILDINGS.wall.cost <= left;
    sg.ok = !r && afford; if (sg.ok) { ok++; cost += BUILDINGS.wall.cost; } else if (!why) why = r || 'Not enough credits';
    g.g.position.set(sg.x, groundY(sg.x, sg.z), sg.z); g.g.rotation.y = sg.rot; tintGhost(g, sg.ok);
  });
  pl.ghost.g.visible = false;
  pl.segs = segs; pl.ok = ok > 0; pl.cost = cost; if (!segs.length) { pl.ok = false; pl.reason = 'Move away from the end of the wall'; return; }
  pl.reason = !pl.a ? (pl.ok ? '' : why) : `${ok} of ${segs.length} segments · ${cost} credits${why && ok < segs.length ? ' · red: ' + why.toLowerCase() : ''}`;
}
function confirmWall(pl, shift) {
  if (!pl.a) { if (!pl.ok) { toast(pl.reason || 'Can’t build there'); return; } pl.a = { x: pl.segs[0].x, z: pl.segs[0].z }; return 'anchored'; }
  const built = pl.segs.filter(sg => sg.ok);
  if (!built.length) { toast(pl.reason || 'Can’t build there'); return; }
  for (const sg of built) { G.players[0].credits -= BUILDINGS.wall.cost; placeBuilding(0, 'wall', sg.x, sg.z, false, sg.rot); }
  G.stats.built += built.length;
  const skipped = pl.segs.length - built.length, end = pl.segs[pl.segs.length - 1];
  toast(`Wall: ${built.length} segments, ${built.length * BUILDINGS.wall.cost} credits` + (skipped ? ` (${skipped} skipped)` : ''), 'good');
  warnSealed();
  if (shift) { pl.a = { x: end.x, z: end.z }; pl.chain = true; updatePlacing(mouse.x, mouse.y); } else cancelPlacing();
}
// a wall that seals your own production or docks off from your HQ is allowed (you may be about to add a gate), but say so
function warnSealed() {
  const cut = sealedOff(0);
  if (cut.length) toast(`Your walls seal in your ${[...new Set(cut.map(b => b.B.name.toLowerCase()))].join(' and ')}: add a gate`, 'bad');
}
// a gate snaps onto your nearest wall line and replaces the segments under it
function gateSnap(p) {
  let best = null, bd = 5;
  for (const b of G.buildings) if (b.alive && b.team === 0 && b.type === 'wall') { const d = Math.hypot(b.x - p.x, b.z - p.z); if (d < bd) { bd = d; best = b; } }
  if (!best) return { x: Math.round(p.x), z: Math.round(p.z), rot: 0, on: false };
  const ux = Math.cos(best.rot), uz = -Math.sin(best.rot), t = (p.x - best.x) * ux + (p.z - best.z) * uz;
  return { x: best.x + ux * t, z: best.z + uz * t, rot: best.rot, on: true };
}

export function updatePlacing(mx, my) {
  const pl = G.placing; if (!pl) return;
  const p = groundAt(mx, my); if (!p) return;
  if (pl.type === 'wall') { updateWall(pl, p); return; }
  if (pl.type === 'gate') {
    const q = gateSnap(p); pl.x = q.x; pl.z = q.z; pl.rot = q.rot; pl.reason = canPlace(0, 'gate', q.x, q.z); pl.ok = !pl.reason;
    if (pl.ok && G.players[0].credits < BUILDINGS.gate.cost) { pl.ok = false; pl.reason = 'Not enough credits'; }
    if (pl.ok && !q.on) pl.reason = 'Tip: drop a gate on one of your walls and it replaces the segments under it';
    pl.ghost.g.position.set(q.x, groundY(q.x, q.z), q.z); pl.ghost.g.rotation.y = q.rot; pl.ghost.mat.color.setHex(pl.ok ? 0x8dffb0 : 0xff5a3c);
    return;
  }
  const x = Math.round(p.x), z = Math.round(p.z);
  pl.x = x; pl.z = z; pl.reason = canPlace(0, pl.type, x, z); pl.ok = !pl.reason;
  if (pl.ok && G.players[0].credits < BUILDINGS[pl.type].cost) { pl.ok = false; pl.reason = 'Not enough credits'; }
  pl.ghost.g.position.set(x, groundY(x, z), z); pl.ghost.g.rotation.y = 0;
  pl.ghost.mat.color.setHex(pl.ok ? 0x8dffb0 : 0xff5a3c);
}
export function confirmPlacing(shift, x = mouse.x, y = mouse.y, moveGhost = true) {
  const pl = G.placing; if (!pl) return;
  if (moveGhost) updatePlacing(x, y);
  if (pl.type === 'wall') return confirmWall(pl, shift);
  if (!pl.ok) { toast(pl.reason || 'Can’t build there'); return; }
  const B = BUILDINGS[pl.type];
  if (pl.type === 'gate') {   // the wall segments under the gate are removed and refunded
    for (const w of G.buildings) if (w.alive && w.team === 0 && w.type === 'wall' && Math.hypot(w.x - pl.x, w.z - pl.z) < B.r + 0.6) { G.players[0].credits += w.B.cost; destroyBuilding(w, null, true); }
  }
  G.players[0].credits -= B.cost; G.stats.built++;
  const b = placeBuilding(0, pl.type, pl.x, pl.z, false, pl.type === 'gate' ? pl.rot : undefined);
  if (pl.type === 'gate') setTimeout(warnSealed, 0);
  doPing(pl.x, pl.z, 0xffcf5a);
  if (shift && G.players[0].credits >= B.cost) updatePlacing(x, y); else { cancelPlacing(); G.selB = b; }
}

/* ---------- pointer lock ---------- */
// a page that embeds the game without allowing pointer lock refuses every request with a console error: ask once, then drag to look
let lockRefused = false;
function tryLock() { if (lockRefused) return; try { const r = cv.requestPointerLock(); if (r && r.catch) r.catch(e => { lockRefused = /sandbox/i.test(e.message); }); } catch (e) { /* drag-to-look fallback */ } }
document.addEventListener('pointerlockchange', () => { G.locked = document.pointerLockElement === cv; });

export function bindInput(callbacks) {
  addEventListener('contextmenu', e => e.preventDefault());
  addEventListener('blur', () => { for (const k in K) K[k] = false; G.firing = G.aiming = false; });
  addEventListener('keydown', e => {
    const k = e.key.toLowerCase(), num = /^Digit[1-9]$/.test(e.code) ? +e.code[5] : 0;   // by key position, so it works on any layout
    if (G.started) setDevice('kbm');
    if (['tab', ' ', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k) || (G.started && ACTIONS.some(a => is(e, a[0])))) e.preventDefault();
    K[k] = true; K.ctrl = e.ctrlKey || e.metaKey;
    if (e.repeat || !G.started || G.over) return;
    if (is(e, 'pause')) { G.paused = !G.paused; return; }
    if (is(e, 'mute')) { G.muted = !G.muted; toast(G.muted ? 'Sound off' : 'Sound on'); return; }
    if (G.paused) return;
    if (G.mode === 'cmd') {
      if (k === 'escape') { if (G.placing) cancelPlacing(); else clearSel(); }
      else if (num && (e.ctrlKey || e.metaKey || e.altKey)) { e.preventDefault(); assignGroup(num); }
      else if (num) recallGroup(num, e.shiftKey);
      else if (is(e, 'interact') || is(e, 'command')) { const s = selectedSquads()[0] || mineSquads(0).find(q => q.type !== 'veh') || mineSquads(0)[0]; if (s && s.leader) possess(s.leader); }
      else if (is(e, 'alert')) { if (!nextAlert()) centerOn(selectedSquads().length ? selectedSquads() : mineSquads(0)); }   // alerts first (ADR 0033)
      else if (is(e, 'halt')) selectedSquads().forEach(s => { s.order = null; s.queue = []; s.post = null; s.units.forEach(clearGoal); });
      else if (is(e, 'home')) { const hq = G.buildings.find(b => b.alive && b.team === 0 && b.type === 'hq'); if (hq) { G.cmd.x = hq.x; G.cmd.z = hq.z; } }
    } else {
      if (is(e, 'command') || k === 'escape') { if (is(e, 'command')) toCommand(); }
      else if (is(e, 'view')) { G.mode = G.mode === 'fp' ? 'tp' : 'fp'; callbacks.startTrans(); }
      else if (is(e, 'reload') && G.P && G.P.alive) startReload(G.P);
      else if (is(e, 'follow')) toggleFollow(); else if (is(e, 'send')) sendSquad(); else if (is(e, 'interact')) interact();
      else if (is(e, 'prev')) cycleUnit(-1); else if (is(e, 'next')) cycleUnit(1);
      else if (num) { const s = numbered(num)[0]; if (s && s.leader) possess(s.leader); }
    }
  });
  addEventListener('keyup', e => { K[e.key.toLowerCase()] = false; if (e.key === 'Shift') K.shift = false; K.ctrl = e.ctrlKey || e.metaKey; });

  cv.addEventListener('mousedown', e => {
    if (!G.started || G.over || G.paused || recentTouch()) return;
    setDevice('kbm');
    if (G.mode === 'cmd') {
      if (G.placing) { if (e.button === 0) { if (confirmPlacing(e.shiftKey) === 'anchored') G.placing.dragFrom = { x: e.clientX, y: e.clientY }; } else if (e.button === 2) cancelPlacing(); return; }
      if (e.button === 0) drag = { x: e.clientX, y: e.clientY, on: false };
      else if (e.button === 2) rightClick(e);
      else if (e.button === 1) { e.preventDefault(); pan = { x: e.clientX, y: e.clientY }; }
    } else { if (!G.locked) tryLock(); if (e.button === 0) { G.firing = true; G.fireQueued = true; } if (e.button === 2) G.aiming = true; }
  });
  addEventListener('mouseup', e => {
    if (recentTouch()) return;
    // a wall can be dragged: press at the start, release at the end
    if (e.button === 0 && G.placing && G.placing.type === 'wall' && G.placing.dragFrom && Math.hypot(e.clientX - G.placing.dragFrom.x, e.clientY - G.placing.dragFrom.y) > 14) { G.placing.dragFrom = null; confirmPlacing(e.shiftKey, e.clientX, e.clientY); return; }
    if (e.button === 0) { G.firing = false; if (drag) { finishDrag(e); drag = null; $('#box').style.display = 'none'; } }
    if (e.button === 2) G.aiming = false; if (e.button === 1) pan = null;
  });
  addEventListener('mousemove', e => {
    if (recentTouch()) return;
    mouse.x = e.clientX; mouse.y = e.clientY;
    if (G.mode !== 'cmd' && G.started && !G.paused) { if (G.locked || e.buttons) { const s = 0.0024 * SET.mouseSens * (G.aiming ? 0.5 : 1); G.yaw -= e.movementX * s; G.pitch = clamp(G.pitch - e.movementY * s * pitchSign(), G.mode === 'fp' ? -1.2 : -0.85, 1.1); } return; }
    if (G.placing) { updatePlacing(e.clientX, e.clientY); return; }
    if (drag) { const dx = e.clientX - drag.x, dy = e.clientY - drag.y; if (Math.abs(dx) + Math.abs(dy) > 6) drag.on = true; if (drag.on) { const b = $('#box').style; b.display = 'block'; b.left = Math.min(drag.x, e.clientX) + 'px'; b.top = Math.min(drag.y, e.clientY) + 'px'; b.width = Math.abs(dx) + 'px'; b.height = Math.abs(dy) + 'px'; } }
    if (pan) { const [fx, fz] = fwd(G.cmd.yaw), [rx, rz] = rgt(G.cmd.yaw), k = G.cmd.dist * 0.0016, dx = e.clientX - pan.x, dy = e.clientY - pan.y; G.cmd.x -= (rx * dx - fx * dy) * k; G.cmd.z -= (rz * dx - fz * dy) * k; pan = { x: e.clientX, y: e.clientY }; }
    if (G.mode === 'cmd' && G.started && !drag && e.target === cv) { const u = pickAt(e.clientX, e.clientY); cv.style.cursor = u ? (u.team ? 'crosshair' : 'pointer') : 'default'; }
  });
  cv.addEventListener('wheel', e => { if (G.mode === 'cmd') G.cmd.dist = clamp(G.cmd.dist * (1 + e.deltaY * 0.001), 22, 200); else G.tpDist = clamp(G.tpDist + e.deltaY * 0.005, G.P && G.P.kind === 'veh' ? 6 : 2.6, G.P && G.P.kind === 'veh' ? 18 : 8); }, { passive: true });

  // minimap
  $('#mini').addEventListener('mousedown', e => {
    if (!G.started || G.over) return;
    const r = $('#mm').getBoundingClientRect(), [x, z] = m2w(e.clientX - r.left, e.clientY - r.top, r.width);
    if (e.button === 2) { if (G.selB && G.selB.team === 0) { G.selB.rally = { x, z }; doPing(x, z, 0xffcf5a); } else orderAt(x, z, null, K.ctrl); }
    else if (G.mode === 'cmd') { G.cmd.x = clamp(x, -EDGE, EDGE); G.cmd.z = clamp(z, -EDGE, EDGE); }
  });
  // HUD buttons: pointerdown, because the panels are drawn again five times a second and a click would miss the button that
  // was pressed. A finger waits until it's lifted, and does nothing if it moved: that was scrolling the panel
  const press = (id, fn) => $(id).addEventListener('pointerdown', e => {
    if (e.pointerType !== 'touch') { fn(e); return; }
    const done = u => { if (u.pointerId !== e.pointerId) return; removeEventListener('pointerup', done, true); removeEventListener('pointercancel', done, true); if (u.type === 'pointerup' && Math.hypot(u.clientX - e.clientX, u.clientY - e.clientY) < 12) fn(e); };
    addEventListener('pointerup', done, true); addEventListener('pointercancel', done, true);
  });
  press('#armylist', e => {
    const b = e.target.closest('button'); if (!b || !G.started) return;
    const s = G.squads.find(x => x.id === +b.dataset.s); if (!s) return;
    if (G.mode !== 'cmd') { if (s.leader) possess(s.leader); return; }
    const was = s.sel && selectedSquads().length === 1; selectSquad(s, e.shiftKey); if (was) centerOn([s]);
  });
  press('#buildlist', e => {
    const b = e.target.closest('button'); if (!b || !G.started || G.over) return;
    startPlacing(b.dataset.build);
    if (G.placing && G.input.device === 'touch' && PHONE.matches) $('#build').classList.add('collapsed');   // out of the way, to see where it can go
  });
  press('#card', e => {
    const b = e.target.closest('button'); if (!b || !G.started) return;
    if (b.dataset.codex) { e.preventDefault(); openCodex(b.dataset.codex, true); return; }   // pauses until it's closed (ADR 0045)
    if (b.dataset.u) { const u = G.units.find(x => x.id === +b.dataset.u) || G.squads.flatMap(q => q.units).find(x => x.id === +b.dataset.u); if (u) possess(u); return; }
    if (b.dataset.stance) { setStance(b.dataset.stance); return; }
    if (b.dataset.unload) { const a = G.units.find(x => x.id === +b.dataset.unload); if (a && a.cargo) unload(a); return; }
    const sb = G.selB; if (!sb || sb.team !== 0) return;
    if (b.dataset.q) { const [kind, key] = b.dataset.q.split(':'); const err = enqueue(sb, kind, key); if (err) toast(err); }
    else if (b.dataset.cancel) cancelQueue(sb, +b.dataset.cancel);
    else if (b.dataset.repair) { sb.repairing = !sb.repairing; toast(sb.B.name + (sb.repairing ? ': repairing' : ': repair stopped')); }
    else if (b.dataset.sell && !(G.sellArm && G.sellArm.b === sb && performance.now() - G.sellArm.t < 3000)) { G.sellArm = { b: sb, t: performance.now() }; }
    else if (b.dataset.sell) { G.sellArm = null; const refund = Math.floor(sb.invested * ECON.sellRefund * sb.hp / sb.maxhp); G.players[0].credits += refund; toast(sb.B.name + ' sold for ' + refund); destroyBuilding(sb, null, true); }
  });
}

function rightClick(e) { commandAt(e.clientX, e.clientY, e.ctrlKey || e.metaKey, e.shiftKey); }   // Shift queues the order
// the context action at a screen point: rally point, attack, harvest, move or attack-move
export function commandAt(x, y, amove, queue = false) {
  const hit = pickAt(x, y), g = groundAt(x, y);
  if (G.selB && G.selB.team === 0 && (G.selB.B.trains || G.selB.B.builds) && g) { G.selB.rally = { x: g.x, z: g.z }; doPing(g.x, g.z, 0xffcf5a); return; }
  if (hit && hit.team !== 0) { orderAt(0, 0, hit, false, queue); return; }
  // infantry selected + right-click your APC: the first squad on foot boards it (an APC carries one squad)
  if (hit && hit.team === 0 && hit.kind === 'veh' && hit.V.carries) {
    const inf = selectedSquads().filter(s => s.type !== 'veh' && !s.inApc && !s.dead);
    if (inf.length) {
      if (hit.cargo) { toast(`${hit.sq.call} is already carrying ${hit.cargo.call}: unload it first`); return; }
      give(inf[0], { type: 'board', tgt: hit }, queue); doPing(hit.p.x, hit.p.z, 0x8dffb0);
      toast(`${inf[0].call}: boarding ${hit.sq.call}` + (inf.length > 1 ? ` (an APC carries one squad; ${inf.length - 1} more stay put)` : '')); return;
    }
  }
  // engineers repair a damaged friendly structure or vehicle you right-click (free, ADR 0029)
  const engs = selectedSquads().filter(isEng);
  if (hit && hit.team === 0 && engs.length && hit.hp < hit.maxhp - 0.5 && (hit.isBuilding ? hit.built >= 1 : hit.kind === 'veh')) {
    for (const s of engs) give(s, { type: 'repair', tgt: hit }, queue);
    const p = hit.isBuilding ? hit : hit.p; doPing(p.x, p.z, 0x8dffb0);
    toast(`${engs.length > 1 ? engs.length + ' engineer teams' : engs[0].call}: repairing ${hit.isBuilding ? 'the ' + hit.B.name.toLowerCase() : hit.sq.call}`); return;
  }
  if (g) orderAt(g.x, g.z, null, amove, queue);
}
function finishDrag(e) {
  if (!drag.on) { clickAt(e.clientX, e.clientY, e.shiftKey); return; }
  boxSelect(drag.x, drag.y, e.clientX, e.clientY, e.shiftKey);
}
// select what's at a screen point; a second click on the same squad within 380 ms takes control (fingers needn't be exact)
export function clickAt(x, y, add) {
  const u = pickAt(x, y), now = performance.now();
  if (u && u.isBuilding) { selectBuilding(u); return 'building'; }
  if (u && u.team === 0) { if (lastClick.u && lastClick.u.sq === u.sq && now - lastClick.t < 380) { possess(u); lastClick = { t: 0, u: null }; return 'possess'; } selectSquad(u.sq, add); lastClick = { t: now, u }; return 'unit'; }
  if (!add) clearSel();
  return 'none';
}
export function boxSelect(ax, ay, bx, by, add) {
  const x0 = Math.min(ax, bx), x1 = Math.max(ax, bx), y0 = Math.min(ay, by), y1 = Math.max(ay, by);
  if (!add) clearSel();
  const inBox = u => { if (!u.alive) return false; const p = project(u.p.x, u.p.y + 1, u.p.z); return p && p[0] >= x0 && p[0] <= x1 && p[1] >= y0 && p[1] <= y1; };
  const hits = mineSquads(0).filter(s => s.units.some(inBox));
  const combat = hits.filter(s => s.units[0].type !== 'harvester');
  (combat.length ? combat : hits).forEach(s => (s.sel = true));
}
