// Touch controls.
// Command view: tap to select or order, drag to pan, pinch to zoom, twist to rotate, double-tap a unit to take control,
// long-press to attack-move, plus an action bar. In the field: a virtual stick (left), drag to look (right), and buttons.
import { renderer, clamp, fwd, rgt } from './engine.js';
import { G, mineSquads, selectedSquads } from './state.js';
import { EDGE } from './world.js';
import { possess, toCommand, cycleUnit, sendSquad, toggleFollow, startReload, aimFriction, startTrans, interact } from './player.js';
import { S as SET, pitchSign } from './settings.js';
import { PHONE, setDevice, clickAt, commandAt, boxSelect, pickAt, updatePlacing, confirmPlacing, cancelPlacing, clearSel, centerOn, assignGroup, recallGroup } from './input.js';
import { toast } from './hud.js';

const $ = s => document.querySelector(s), cv = renderer.domElement;
const pts = new Map();                 // active touches on the canvas: id -> { x, y, sx, sy, t0, role }
let gesture = null, boxMode = false, amoveMode = false, queueMode = false, longT = null, stick = null, look = null;
const touchNow = () => { G.lastTouch = performance.now(); };

function haveSelection() { return selectedSquads().length > 0 || (G.selB && G.selB.team === 0 && (G.selB.B.trains || G.selB.B.builds)); }
function panBy(dx, dy) { const c = G.cmd, [fx, fz] = fwd(c.yaw), [rx, rz] = rgt(c.yaw), k = c.dist * 0.0022; c.x = clamp(c.x - (rx * dx - fx * dy) * k, -EDGE, EDGE); c.z = clamp(c.z - (rz * dx - fz * dy) * k, -EDGE, EDGE); }
function two() { const [a, b] = [...pts.values()]; return { mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2, d: Math.hypot(a.x - b.x, a.y - b.y), ang: Math.atan2(b.y - a.y, b.x - a.x) }; }
function setBox(a, b) { const s = $('#box').style; if (!a) { s.display = 'none'; return; } s.display = 'block'; s.left = Math.min(a.x, b.x) + 'px'; s.top = Math.min(a.y, b.y) + 'px'; s.width = Math.abs(b.x - a.x) + 'px'; s.height = Math.abs(b.y - a.y) + 'px'; }

function onDown(e) {
  if (e.pointerType !== 'touch' || !G.started || G.over) return;
  touchNow(); setDevice('touch'); e.preventDefault();
  try { cv.setPointerCapture(e.pointerId); } catch (err) { /* pointer already gone */ }
  const p = { x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, t0: performance.now(), moved: false };
  pts.set(e.pointerId, p);
  if (G.paused) return;
  if (G.mode !== 'cmd') {
    // left 45% of the screen: movement stick; elsewhere: look
    if (e.clientX < innerWidth * 0.45 && !stick) { stick = { id: e.pointerId, ox: e.clientX, oy: e.clientY }; showStick(e.clientX, e.clientY, 0, 0); }
    else if (!look) look = { id: e.pointerId, x: e.clientX, y: e.clientY };
    return;
  }
  if (pts.size === 2) { clearTimeout(longT); setBox(null); gesture = { ...two(), dist: G.cmd.dist, yaw: G.cmd.yaw }; return; }
  if (G.placing) { updatePlacing(e.clientX, e.clientY); return; }
  clearTimeout(longT);
  longT = setTimeout(() => {        // long press: attack-move to that point
    const q = pts.get(e.pointerId); if (!q || q.moved || pts.size !== 1 || !haveSelection()) return;
    q.long = true; commandAt(q.x, q.y, true, queueMode); toast(queueMode ? 'Attack-move queued' : 'Attack-move');
  }, 520);
}
function onMove(e) {
  if (e.pointerType !== 'touch') return;
  const p = pts.get(e.pointerId); if (!p) return;
  touchNow(); e.preventDefault();
  const dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY;
  if (Math.hypot(p.x - p.sx, p.y - p.sy) > 10) p.moved = true;
  if (G.paused) return;
  if (G.mode !== 'cmd') {
    if (stick && stick.id === e.pointerId) {
      const vx = clamp((p.x - stick.ox) / 60, -1, 1), vy = clamp((p.y - stick.oy) / 60, -1, 1);
      G.input.moveX = vx; G.input.moveY = -vy; G.input.sprint = Math.hypot(vx, vy) > 0.98 && vy < -0.7;
      showStick(stick.ox, stick.oy, vx, vy);
    } else if (look && look.id === e.pointerId) {
      const k = 0.0052 * SET.touchSens * (G.aiming ? 0.45 : 1) * aimFriction();
      G.yaw -= dx * k; G.pitch = clamp(G.pitch - dy * k * pitchSign(), G.mode === 'fp' ? -1.2 : -0.85, 1.1);
    }
    return;
  }
  if (pts.size === 2 && gesture) {
    const g = two();
    G.cmd.dist = clamp(gesture.dist * gesture.d / Math.max(20, g.d), 22, 200);
    G.cmd.yaw = gesture.yaw + (g.ang - gesture.ang);
    panBy((g.mx - gesture.mx) * 0.5, (g.my - gesture.my) * 0.5); gesture.mx = g.mx; gesture.my = g.my;
    return;
  }
  if (pts.size !== 1) return;
  if (G.placing) { updatePlacing(p.x, p.y); return; }
  if (!p.moved) return;
  clearTimeout(longT);
  if (boxMode) setBox({ x: p.sx, y: p.sy }, p); else panBy(dx, dy);
}
function onUp(e) {
  if (e.pointerType !== 'touch') return;
  const p = pts.get(e.pointerId); pts.delete(e.pointerId); if (!p) return;
  touchNow(); clearTimeout(longT);
  if (stick && stick.id === e.pointerId) { stick = null; G.input.moveX = G.input.moveY = 0; G.input.sprint = false; hideStick(); }
  if (look && look.id === e.pointerId) look = null;
  if (G.mode !== 'cmd' || G.paused) return;
  if (pts.size < 2) gesture = null;
  if (p.long || G.placing) return;
  if (boxMode && p.moved) { boxSelect(p.sx, p.sy, p.x, p.y, false); setBox(null); return; }
  if (p.moved || performance.now() - p.t0 > 450) return;
  // tap: units and structures select (double-tap takes control); with a selection, a tap elsewhere is an order
  const hit = pickAt(p.x, p.y);
  if (hit && hit.team === 0) { clickAt(p.x, p.y, false); return; }
  if (haveSelection()) { commandAt(p.x, p.y, amoveMode, queueMode); if (amoveMode) setAmove(false); return; }
  clickAt(p.x, p.y, false);
}
function showStick(ox, oy, vx, vy) { const s = $('#tstick'); s.classList.remove('idle'); s.style.transform = `translate(${ox}px,${oy}px)`; $('#tstick i').style.transform = `translate(${vx * 44}px,${vy * 44}px)`; }
function hideStick() { const s = $('#tstick'); s.classList.add('idle'); s.style.transform = `translate(110px,${innerHeight - 120}px)`; $('#tstick i').style.transform = ''; }   // idle hint where the stick lives
function setAmove(on) { amoveMode = on; $('#tAmove').classList.toggle('on', on); }

export function bindTouch() {
  hideStick();
  addEventListener('resize', () => { if (!stick) hideStick(); });
  cv.addEventListener('pointerdown', onDown, { passive: false });
  cv.addEventListener('pointermove', onMove, { passive: false });
  cv.addEventListener('pointerup', onUp); cv.addEventListener('pointercancel', onUp);
  // the first touch sets up the touch layout, on the start screen too, so a match never opens with the mouse's. A device
  // with nothing finer than a finger gets it before it's touched
  const fold = (...ids) => ids.forEach(id => $(id).classList.add('collapsed'));
  const begin = () => { setDevice('touch'); if (begin.done) return; begin.done = true; if (innerWidth < 1100) fold('#army', '#build'); };   // small screens start with panels folded
  addEventListener('touchstart', () => { touchNow(); begin(); }, { passive: true, capture: true });
  if (matchMedia('(pointer: coarse)').matches && !matchMedia('(any-pointer: fine)').matches) begin();
  // command bar
  const on = (id, fn) => $(id).addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); touchNow(); fn(e); });
  on('#tBox', () => { boxMode = !boxMode; $('#tBox').classList.toggle('on', boxMode); toast(boxMode ? 'Drag to box-select' : 'Drag to pan'); });
  on('#tAmove', () => setAmove(!amoveMode));
  on('#tMore', () => { const open = $('#tbar').classList.toggle('open'); $('#tMore').setAttribute('aria-expanded', open); $('#tMore').textContent = open ? 'Less' : 'More'; });
  // queued orders and control groups on touch (#38): Queue stays on until tapped again, so a run of taps queues a route;
  // a group button recalls group N with a tap (twice centres on it) and saves the selection as group N with a long press
  on('#tQueue', () => { queueMode = !queueMode; $('#tQueue').classList.toggle('on', queueMode); $('#tQueue').setAttribute('aria-pressed', queueMode); toast(queueMode ? 'Orders queue up: tap each stop' : 'Orders replace the current one'); });
  for (const b of document.querySelectorAll('#tbar [data-g]')) {
    let t = null, saved = false;
    b.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); touchNow(); saved = false; b.classList.add('on'); t = setTimeout(() => { saved = true; assignGroup(+b.dataset.g); }, 550); });
    const end = recall => { clearTimeout(t); b.classList.remove('on'); if (recall && !saved) recallGroup(+b.dataset.g); saved = true; };
    b.addEventListener('pointerup', () => end(true)); b.addEventListener('pointercancel', () => end(false)); b.addEventListener('pointerleave', () => end(false));
  }
  on('#tControl', () => { const s = selectedSquads()[0] || mineSquads(0).find(q => q.type !== 'veh'); if (s && s.leader) possess(s.leader); });
  on('#tHalt', () => selectedSquads().forEach(s => { s.order = null; }));
  on('#tClear', () => clearSel());
  on('#tHome', () => { const hq = G.buildings.find(b => b.alive && b.team === 0 && b.type === 'hq'); if (hq) { G.cmd.x = hq.x; G.cmd.z = hq.z; } });
  on('#tFull', () => { try { const d = document.documentElement; (document.fullscreenElement ? document.exitFullscreen() : d.requestFullscreen().then(() => navigator.keyboard?.lock?.().catch(() => {}))).catch(() => toast('Full screen is not available here')); } catch (err) { toast('Full screen is not available here'); } });
  on('#tPlace', () => confirmPlacing(false, 0, 0, false));
  on('#tCancel', () => cancelPlacing());
  // field buttons
  const hold = (id, down, up) => { const el = $(id); el.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); touchNow(); el.classList.add('on'); down(); }); const end = () => { el.classList.remove('on'); up && up(); }; el.addEventListener('pointerup', end); el.addEventListener('pointercancel', end); el.addEventListener('pointerleave', end); };
  hold('#fFire', () => { G.firing = true; G.fireQueued = true; }, () => { G.firing = false; });
  on('#fAim', () => { G.aiming = !G.aiming; $('#fAim').classList.toggle('on', G.aiming); });
  on('#fReload', () => G.P && startReload(G.P));
  on('#fUse', () => interact());
  on('#fView', () => { G.mode = G.mode === 'fp' ? 'tp' : 'fp'; startTrans(); });
  on('#fSend', () => sendSquad());
  on('#fFollow', () => toggleFollow());
  on('#fPrev', () => cycleUnit(-1)); on('#fNext', () => cycleUnit(1));
  on('#fBack', () => { G.aiming = false; $('#fAim').classList.remove('on'); toCommand(); });
  on('#tPause', () => { G.paused = !G.paused; });
  // collapsible panels on small touch screens. On a phone they open over the battlefield, so there's one at a time
  for (const [id, other] of [['#army', '#build'], ['#build', '#army']]) $(id + ' h2').addEventListener('pointerdown', () => { if (!$(id).classList.toggle('collapsed') && PHONE.matches) fold(other); });
}
