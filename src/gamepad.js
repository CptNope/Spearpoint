// Controller support through the Gamepad API (standard mapping: Xbox / PlayStation layout).
// Command view: a virtual cursor (left stick) that also presses HUD buttons. In the field: twin-stick controls.
import { clamp, fwd, rgt } from './engine.js';
import { G, mineSquads, selectedSquads } from './state.js';
import { EDGE } from './world.js';
import { possess, toCommand, cycleUnit, sendSquad, toggleFollow, startReload, aimFriction, startTrans, interact } from './player.js';
import { S as SET, pitchSign, padNav } from './settings.js';
import { setDevice, clickAt, commandAt, boxSelect, updatePlacing, confirmPlacing, cancelPlacing, clearSel, centerOn, selectSquad } from './input.js';
import { toast, nextAlert } from './hud.js';

const BTN = { A: 0, B: 1, X: 2, Y: 3, LB: 4, RB: 5, LT: 6, RT: 7, BACK: 8, START: 9, LS: 10, RS: 11, UP: 12, DOWN: 13, LEFT: 14, RIGHT: 15 };
const DZ = 0.2;
const axis = v => (Math.abs(v) < DZ ? 0 : Math.sign(v) * ((Math.abs(v) - DZ) / (1 - DZ)));
const curve = v => Math.sign(v) * v * v;                     // finer control near the centre
let prev = [], aDown = null, groupIdx = -1, sprintLatch = false;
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
  const now = gp.buttons.map(b => !!(b && b.pressed)), val = i => (gp.buttons[i] ? gp.buttons[i].value : 0);
  const pressed = i => now[i] && !prev[i], released = i => !now[i] && prev[i];
  const lx = axis(gp.axes[0] || 0), ly = axis(gp.axes[1] || 0), rx = axis(gp.axes[2] || 0), ry = axis(gp.axes[3] || 0);
  if ((now.some(Boolean) || lx || ly || rx || ry) && G.input.device !== 'pad') setDevice('pad');
  if (G.input.device !== 'pad') { prev = now; return; }
  const cur = $('#padcursor');

  if (!G.started || G.over) {   // menus: A presses the big button
    if (pressed(BTN.A) || pressed(BTN.START)) (G.over ? $('#again') : $('#deploy'))?.click();
    prev = now; return;
  }
  if (pressed(BTN.START)) G.paused = !G.paused;
  if (pressed(BTN.BACK)) { G.muted = !G.muted; toast(G.muted ? 'Sound off' : 'Sound on'); }
  // paused: the settings panel is open; the d-pad moves between controls and adjusts them, A presses buttons
  if (G.paused) {
    if (pressed(BTN.UP)) padNav('up'); if (pressed(BTN.DOWN)) padNav('down');
    if (pressed(BTN.LEFT)) padNav('left'); if (pressed(BTN.RIGHT)) padNav('right'); if (pressed(BTN.A)) padNav('press');
    if (pressed(BTN.B)) G.paused = false;
    prev = now; return;
  }

  if (G.mode === 'cmd') {
    if (pressed(BTN.LS)) nextAlert();   // jump to the latest alert, then older ones (ADR 0033)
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
    if (now[BTN.UP]) c.dist = clamp(c.dist * (1 - 1.4 * dt), 22, 200); if (now[BTN.DOWN]) c.dist = clamp(c.dist * (1 + 1.4 * dt), 22, 200);
    if (now[BTN.LEFT]) c.yaw += 1.7 * dt; if (now[BTN.RIGHT]) c.yaw -= 1.7 * dt;
    if (G.placing) updatePlacing(cursor.x, cursor.y);
    // A: click / place / box select (hold and move)
    if (pressed(BTN.A)) {
      if (!pressHud(cursor.x, cursor.y)) { if (G.placing) confirmPlacing(false, cursor.x, cursor.y); else aDown = { x: cursor.x, y: cursor.y }; }
    }
    if (aDown) {
      const moved = Math.hypot(cursor.x - aDown.x, cursor.y - aDown.y) > 14, b = $('#box').style;
      if (moved) { b.display = 'block'; b.left = Math.min(aDown.x, cursor.x) + 'px'; b.top = Math.min(aDown.y, cursor.y) + 'px'; b.width = Math.abs(cursor.x - aDown.x) + 'px'; b.height = Math.abs(cursor.y - aDown.y) + 'px'; }
      if (released(BTN.A)) { if (moved) boxSelect(aDown.x, aDown.y, cursor.x, cursor.y, false); else clickAt(cursor.x, cursor.y, false); aDown = null; b.display = 'none'; }
    }
    if (pressed(BTN.X) && !pressHud(cursor.x, cursor.y, true)) commandAt(cursor.x, cursor.y, now[BTN.RT]);   // RT + X = attack-move
    if (pressed(BTN.Y)) { const s = selectedSquads()[0] || mineSquads(0).find(q => q.type !== 'veh'); if (s && s.leader) possess(s.leader); }
    if (pressed(BTN.B)) { if (G.placing) cancelPlacing(); else clearSel(); }
    if (pressed(BTN.LT)) selectedSquads().forEach(s => { s.order = null; });
    if (pressed(BTN.LB) || pressed(BTN.RB)) {
      const ms = mineSquads(0); if (ms.length) { groupIdx = (groupIdx + (pressed(BTN.RB) ? 1 : -1) + ms.length) % ms.length; selectSquad(ms[groupIdx], false); centerOn([ms[groupIdx]]); }
    }
  } else {
    cur.style.display = 'none';
    const I = G.input;
    I.moveX = lx; I.moveY = -ly;
    if (pressed(BTN.LS)) sprintLatch = !sprintLatch;
    if (Math.hypot(lx, ly) < 0.3) sprintLatch = false;
    I.sprint = sprintLatch;
    G.aiming = val(BTN.LT) > 0.4;
    const trig = val(BTN.RT) > 0.5;
    if (trig && !G.firing) G.fireQueued = true;
    G.firing = trig;
    const rate = 2.9 * SET.padSens * (G.aiming ? 0.45 : 1) * aimFriction();
    G.yaw -= curve(rx) * rate * dt;
    G.pitch = clamp(G.pitch - curve(ry) * rate * 0.7 * dt * pitchSign(), G.mode === 'fp' ? -1.2 : -0.85, 1.1);
    if (pressed(BTN.X) && G.P) startReload(G.P);
    if (pressed(BTN.Y)) { G.mode = G.mode === 'fp' ? 'tp' : 'fp'; startTrans(); }
    if (pressed(BTN.B)) { toCommand(); cursor.x = innerWidth / 2; cursor.y = innerHeight / 2; }
    if (pressed(BTN.LB)) cycleUnit(-1); if (pressed(BTN.RB)) cycleUnit(1);
    if (pressed(BTN.UP)) sendSquad(); if (pressed(BTN.DOWN)) toggleFollow();
    if (pressed(BTN.A)) interact();
  }
  prev = now;
}
// stop sticks driving the player when the device changes
export function releasePad() { G.input.moveX = G.input.moveY = 0; G.input.sprint = false; }
