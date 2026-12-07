// Controller support through the Gamepad API (standard mapping: Xbox / PlayStation layout).
// Command view: a virtual cursor (left stick) that also presses HUD buttons. In the field: twin-stick controls.
import { clamp, fwd, rgt } from './engine.js';
import { G, mineSquads, selectedSquads } from './state.js';
import { EDGE } from './world.js';
import { possess, toCommand, cycleUnit, sendSquad, toggleFollow, startReload, aimFriction, startTrans, interact } from './player.js';
import { S as SET, pitchSign, padNav, takePadPress } from './settings.js';
import { nav as codexNav, scroll as codexScroll, close as codexClose } from './codex.js';
import { btn, setPadFamily, phys } from './bindings.js';
import { setDevice, clickAt, commandAt, boxSelect, updatePlacing, confirmPlacing, cancelPlacing, clearSel, centerOn, selectSquad, assignGroup, recallGroup } from './input.js';
import { toast, nextAlert } from './hud.js';

// fixed buttons, for menus and the settings panel only; everything in play goes through btn(action) (ADR 0040)
const BTN = { A: 0, B: 1, X: 2, Y: 3, LB: 4, RB: 5, LT: 6, RT: 7, BACK: 8, START: 9, LS: 10, RS: 11, UP: 12, DOWN: 13, LEFT: 14, RIGHT: 15 };
const DZ = 0.2;
const axis = v => (Math.abs(v) < DZ ? 0 : Math.sign(v) * ((Math.abs(v) - DZ) / (1 - DZ)));
const curve = v => Math.sign(v) * v * v;                     // finer control near the centre
let prev = [], aDown = null, groupIdx = -1, sprintLatch = false, lbUsed = true, rbUsed = true;
const DPAD = [12, 15, 13, 14];   // up, right, down, left: groups 1–4 with LB or RB held (#38)
export const cursor = { x: innerWidth / 2, y: innerHeight / 2 };
const $ = s => document.querySelector(s);

export function connectedPad() { const pads = navigator.getGamepads ? navigator.getGamepads() : []; for (const p of pads) if (p && p.connected) return p; return null; }
addEventListener('gamepadconnected', e => toast('Controller connected: ' + (e.gamepad.id.split('(')[0].trim() || 'gamepad')));

// press whatever HUD button (or the minimap) sits under the cursor; returns true if the HUD took the press
function pressHud(x, y, secondary) {
  const el = document.elementFromPoint(x, y); if (!el) return false;
  if (el.closest('#mini')) { $('#mini').dispatchEvent(new MouseEvent('mousedown', { clientX: x, clientY: y, button: secondary ? 2 : 0, bubbles: true })); return true; }
  const b = el.closest('button'); if (!b || !b.closest('.hud, .cover')) return false;
  if (b.closest('.cover')) { b.click(); return true; }
  b.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, clientX: x, clientY: y }));
  return true;
}

export function pollGamepad(dt) {
  const gp = connectedPad();
  if (!gp) { prev = []; return; }
  // in layout terms: with southpaw, the stick clicks swap places along with the sticks (phys is its own inverse)
  const now = gp.buttons.map((b, i) => !!(gp.buttons[phys(i)] && gp.buttons[phys(i)].pressed)), val = i => (gp.buttons[phys(i)] ? gp.buttons[phys(i)].value : 0);
  const pressed = i => now[i] && !prev[i], released = i => !now[i] && prev[i];
  setPadFamily(gp.id);
  let lx = axis(gp.axes[0] || 0), ly = axis(gp.axes[1] || 0), rx = axis(gp.axes[2] || 0), ry = axis(gp.axes[3] || 0);
  if (SET.southpaw) [lx, ly, rx, ry] = [rx, ry, lx, ly];   // southpaw: move and point with the right stick, look and pan with the left
  if ((now.some(Boolean) || lx || ly || rx || ry) && G.input.device !== 'pad') setDevice('pad');
  if (G.input.device !== 'pad') { prev = now; return; }
  const cur = $('#padcursor');

  // a controller binding is waiting in the settings panel: the next new press is the answer
  const first = now.findIndex((v, i) => v && !prev[i]);
  if (first >= 0 && takePadPress(first)) { prev = now; return; }
  // the encyclopedia is open: the d-pad moves through entries and tabs, the right stick scrolls, B or Start closes
  if (G.codexOpen) {
    if (pressed(BTN.UP)) codexNav('up'); if (pressed(BTN.DOWN)) codexNav('down');
    if (pressed(BTN.LEFT)) codexNav('left'); if (pressed(BTN.RIGHT)) codexNav('right');
    if (ry) codexScroll(ry * 900 * dt);
    if (pressed(BTN.B) || pressed(BTN.START)) codexClose();
    prev = now; return;
  }
  // the settings panel is open (paused, or from the start screen): the d-pad moves, A presses, B closes
  if (G.paused || ($('#settings') && !$('#settings').classList.contains('gone'))) {
    if (pressed(BTN.UP)) padNav('up'); if (pressed(BTN.DOWN)) padNav('down');
    if (pressed(BTN.LEFT)) padNav('left'); if (pressed(BTN.RIGHT)) padNav('right'); if (pressed(BTN.A)) padNav('press');
    if (pressed(BTN.B) || (G.paused && pressed(BTN.START))) { if (G.paused) G.paused = false; else $('#setClose')?.click(); }
    prev = now; return;
  }
  if (!G.started || G.over) {   // menus: A presses the big button
    if (pressed(BTN.A) || pressed(BTN.START)) (G.over ? $('#again') : $('#deploy'))?.click();
    prev = now; return;
  }
  if (pressed(BTN.START)) G.paused = true;
  if (pressed(btn('p_mute'))) { G.muted = !G.muted; toast(G.muted ? 'Sound off' : 'Sound on'); }

  if (G.mode === 'cmd') {
    if (pressed(btn('p_alert'))) nextAlert();   // jump to the latest alert, then older ones (ADR 0033)
    cur.style.display = 'block';
    // left stick: cursor; pushing it against a screen edge pans
    const cs = 1100 * dt;
    cursor.x = clamp(cursor.x + curve(lx) * cs, 0, innerWidth - 1); cursor.y = clamp(cursor.y + curve(ly) * cs, 0, innerHeight - 1);
    cur.style.transform = `translate(${cursor.x}px,${cursor.y}px)`;
    const c = G.cmd, [fx, fz] = fwd(c.yaw), [sx, sz] = rgt(c.yaw), sp = c.dist * 1.1 * dt;
    let px = curve(rx), pz = -curve(ry);
    if (cursor.x < 12 && lx < 0) px = -1; if (cursor.x > innerWidth - 13 && lx > 0) px = 1;
    if (cursor.y < 12 && ly < 0) pz = 1; if (cursor.y > innerHeight - 13 && ly > 0) pz = -1;
    c.x = clamp(c.x + (fx * pz + sx * px) * sp, -EDGE, EDGE); c.z = clamp(c.z + (fz * pz + sz * px) * sp, -EDGE, EDGE);
    // LB and RB double as modifiers while held (#38): LB + X queues the order, LB + d-pad recalls group 1–4,
    // RB + d-pad saves the selection as group 1–4; tapped alone they still step through your squads (on release)
    const LB = btn('p_prevGroup'), RB = btn('p_nextGroup'), lb = now[LB], rb = now[RB];
    if (pressed(LB)) lbUsed = false; if (pressed(RB)) rbUsed = false;
    if (lb || rb) DPAD.forEach((b, i) => { if (pressed(b)) { if (rb) { assignGroup(i + 1); rbUsed = true; } else { recallGroup(i + 1); lbUsed = true; } } });
    else {
      if (now[btn('p_zoomIn')]) c.dist = clamp(c.dist * (1 - 1.4 * dt), 22, 200); if (now[btn('p_zoomOut')]) c.dist = clamp(c.dist * (1 + 1.4 * dt), 22, 200);
      if (now[btn('p_rotL')]) c.yaw += 1.7 * dt; if (now[btn('p_rotR')]) c.yaw -= 1.7 * dt;
    }
    if (G.placing) updatePlacing(cursor.x, cursor.y);
    // A: click / place / box select (hold and move)
    if (pressed(btn('p_select'))) {
      if (!pressHud(cursor.x, cursor.y)) { if (G.placing) confirmPlacing(false, cursor.x, cursor.y); else aDown = { x: cursor.x, y: cursor.y }; }
    }
    if (aDown) {
      const moved = Math.hypot(cursor.x - aDown.x, cursor.y - aDown.y) > 14, b = $('#box').style;
      if (moved) { b.display = 'block'; b.left = Math.min(aDown.x, cursor.x) + 'px'; b.top = Math.min(aDown.y, cursor.y) + 'px'; b.width = Math.abs(cursor.x - aDown.x) + 'px'; b.height = Math.abs(cursor.y - aDown.y) + 'px'; }
      if (released(btn('p_select'))) { if (moved) boxSelect(aDown.x, aDown.y, cursor.x, cursor.y, false); else clickAt(cursor.x, cursor.y, false); aDown = null; b.display = 'none'; }
    }
    if (pressed(btn('p_order')) && !pressHud(cursor.x, cursor.y, true)) { commandAt(cursor.x, cursor.y, now[btn('p_attack')], lb); if (lb) lbUsed = true; }   // RT + X attack-move, LB + X queue
    if (pressed(btn('p_take'))) { const s = selectedSquads()[0] || mineSquads(0).find(q => q.type !== 'veh'); if (s && s.leader) possess(s.leader); }
    if (pressed(btn('p_clear'))) { if (G.placing) cancelPlacing(); else clearSel(); }
    if (pressed(btn('p_halt'))) selectedSquads().forEach(s => { s.order = null; });
    const step = (released(LB) && !lbUsed) ? -1 : (released(RB) && !rbUsed) ? 1 : 0;
    if (step) { const ms = mineSquads(0); if (ms.length) { groupIdx = (groupIdx + step + ms.length) % ms.length; selectSquad(ms[groupIdx], false); centerOn([ms[groupIdx]]); } }
  } else {
    cur.style.display = 'none';
    const I = G.input;
    I.moveX = lx; I.moveY = -ly;
    if (pressed(btn('p_sprint'))) sprintLatch = !sprintLatch;
    if (Math.hypot(lx, ly) < 0.3) sprintLatch = false;
    I.sprint = sprintLatch;
    G.aiming = val(btn('p_aim')) > 0.4;
    const trig = val(btn('p_fire')) > 0.5;
    if (trig && !G.firing) G.fireQueued = true;
    G.firing = trig;
    const rate = 2.9 * SET.padSens * (G.aiming ? 0.45 : 1) * aimFriction();
    G.yaw -= curve(rx) * rate * dt;
    G.pitch = clamp(G.pitch - curve(ry) * rate * 0.7 * dt * pitchSign(), G.mode === 'fp' ? -1.2 : -0.85, 1.1);
    if (pressed(btn('p_reload')) && G.P) startReload(G.P);
    if (pressed(btn('p_view'))) { G.mode = G.mode === 'fp' ? 'tp' : 'fp'; startTrans(); }
    if (pressed(btn('p_command'))) { toCommand(); cursor.x = innerWidth / 2; cursor.y = innerHeight / 2; }
    if (pressed(btn('p_prev'))) cycleUnit(-1); if (pressed(btn('p_next'))) cycleUnit(1);
    if (pressed(btn('p_send'))) sendSquad(); if (pressed(btn('p_follow'))) toggleFollow();
    if (pressed(btn('p_interact'))) interact();
  }
  prev = now;
}
// stop sticks driving the player when the device changes
export function releasePad() { G.input.moveX = G.input.moveY = 0; G.input.sprint = false; }
