// Boot and main loop.
import { renderer, scene, camera, resize, fwd, rgt, clamp } from './engine.js';
import { G } from './state.js';
import { MAP, TEAMS, side } from './config.js';
import { buildWorld, EDGE, groundY, POINTS, walkable } from './world.js';
import { initFog, setFogStrength } from './fog.js';
import { flush as flushInstances } from './instancing.js';
import { updateSoundscape } from './soundscape.js';
import { down } from './bindings.js';
import { apply as applySettings, buildPanel, reset as resetSettings } from './settings.js';
import { placeBuilding, spawnSquad, spawnVehicle, damage, destroyBuilding } from './entities.js';
import { sim, syncUnit, snapshot, renderSync, TICK } from './sim.js';
import { seedRng } from './rng.js';
import { buildSetup, startMatch, describeEnemy } from './skirmish.js';
import { aiTick } from './ai.js';
import { playerUpdate, updateCamera, startTrans, possess, VM_OFFSETS, updateArtyMark } from './player.js';
import { bindInput, K } from './input.js';
import { pollGamepad, cursor as padCursor } from './gamepad.js';
import { bindTouch } from './touch.js';
import { hudSlow, hudFast, drawOverlay, drawMini, resizeOverlay, buildMinimapBg, toast, project } from './hud.js';
import { updateFx, initAudio, resetSoundBudget, fxStats } from './fx.js';

const $ = s => document.querySelector(s);
$('#app').appendChild(renderer.domElement);
resize(resizeOverlay);
addEventListener('resize', () => resize(resizeOverlay));

buildWorld();
buildMinimapBg();
initFog();
applySettings();
// settings panel (ADR 0033): from the start screen, or whenever the game is paused (P, the touch Pause button, Start)
{
  const el = document.querySelector('#settings');
  buildPanel(el);
  const close = () => { G.settingsOpen = false; G.paused = false; };
  document.querySelector('#openSettings').addEventListener('click', () => { G.settingsOpen = true; });
  document.querySelector('#setClose').addEventListener('click', close);
  document.querySelector('#setReset').addEventListener('click', () => { resetSettings(); buildPanel(el); });
  let was = null;
  setInterval(() => {   // keep the panel in step with the pause state, whichever device paused
    const open = !!(G.settingsOpen || (G.paused && G.started && !G.over));
    if (open === was) return; was = open;
    el.classList.toggle('gone', !open);
    document.querySelector('#setT').textContent = G.started ? 'Paused' : 'Settings';
    document.querySelector('#setClose').textContent = G.started ? 'Resume' : 'Close';
    if (open) { if (document.pointerLockElement) document.exitPointerLock(); buildPanel(el); }
  }, 100);
}

// the match is seeded (ADR 0037): ?seed=N replays the same AI-vs-AI match; otherwise a fresh seed each time.
// Seeded before anything is spawned, since new units and squads draw their first timers from it
{ const q = new URLSearchParams(location.search); G.seed = q.has('seed') ? (+q.get('seed') >>> 0) : (Math.random() * 4294967296) >>> 0; seedRng(G.seed); }
function setupBase(team) {
  const b = MAP.bases[team], s = side(team) ? -1 : 1;
  // the refinery goes on the side facing the nearest ore field, the barracks opposite (in 1v1 that's the usual layout)
  const ore = MAP.ore.reduce((a, o) => (Math.hypot(o.x - b.x, o.z - b.z) < Math.hypot(a.x - b.x, a.z - b.z) ? o : a)), sx = Math.sign(ore.x - b.x) || s;
  placeBuilding(team, 'hq', b.x, b.z, true);
  placeBuilding(team, 'refinery', b.x + 36 * sx, b.z + 10 * s, true);
  placeBuilding(team, 'barracks', b.x - 30 * sx, b.z + 10 * s, true);
  spawnSquad(team, 'rifle', b.x - 4 * s, b.z + 28 * s, side(team) ? Math.PI : 0);
}
for (let t = 0; t < TEAMS; t++) setupBase(t);
for (const u of G.units) syncUnit(u, 0);

function cmdPan(dt) {
  const c = G.cmd, [fx, fz] = fwd(c.yaw), [rx, rz] = rgt(c.yaw), sp = c.dist * 0.95 * dt;
  const f = (down('forward') ? 1 : 0) - (down('back') ? 1 : 0), s = (down('right') ? 1 : 0) - (down('left') ? 1 : 0);   // keys as bound
  c.x = clamp(c.x + (fx * f + rx * s) * sp, -EDGE, EDGE); c.z = clamp(c.z + (fz * f + rz * s) * sp, -EDGE, EDGE);
  if (down('prev')) c.yaw += 1.7 * dt; if (down('next')) c.yaw -= 1.7 * dt;
}
function checkEnd() {
  // you win when every enemy commander is beaten (two of them in 1v2, ADR 0042)
  const win = G.players.every(q => q.team === 0 || q.defeated), lose = G.players[0].defeated;
  if (!win && !lose) return;
  G.over = true; G.firing = false; if (document.pointerLockElement) document.exitPointerLock();
  const m = Math.floor(G.time / 60), s = String(Math.floor(G.time % 60)).padStart(2, '0');
  $('#endT').textContent = win ? 'Victory' : 'Defeat';
  $('#endS').textContent = (win ? (TEAMS > 2 ? 'Both enemy bases have fallen. ' : 'The enemy base has fallen. ') : 'Your base has been destroyed. ') + `${MAP.name} · Enemy: ${describeEnemy()} · Match time ${m}:${s} · ${G.stats.destroyed} enemy structures destroyed${G.stats.captured ? ` and ${G.stats.captured} captured` : ''} · ${G.stats.kills} enemies downed in person · ${Math.round(G.players[0].mined).toLocaleString('en-US')} credits mined.`;
  $('#end').classList.remove('gone');
}

bindInput({ startTrans });
bindTouch();
document.body.classList.add('dev-kbm');
buildSetup($('#skirmish'));
$('#deploy').addEventListener('click', () => {
  startMatch();   // fixes difficulty, personality and credits for this match (ADR 0038)
  $('#start').classList.add('gone'); document.body.classList.add('playing');
  G.started = true; initAudio();
  const b = MAP.bases[0]; Object.assign(G.cmd, { x: b.x, z: b.z + 22, yaw: 0, dist: 95 }); startTrans();
  const s = G.squads.find(q => q.team === 0 && q.type === 'rifle'); if (s) s.sel = true;
  toast('Build up, harvest ore, and destroy the enemy HQ, barracks and factory.');
});
$('#again').addEventListener('click', () => location.reload());

// developer options: ?speed=4 runs the simulation faster, ?auto=1 lets the AI play blue too,
// ?fast=1 skips rendering and steps a fixed 50 ms per tick (speed up to 64) for quick soak tests
const QS = new URLSearchParams(location.search), AUTO = QS.has('auto'), FAST = QS.has('fast');
G.speed = clamp(+QS.get('speed') || 1, 1, FAST ? 64 : 16);   // tests can change it at runtime
G.auto = AUTO;   // AI plays both sides: no handicap for red, so soak matches compare equals

// one simulation tick: always TICK long, whatever the frame rate (ADR 0037)
function tick() {
  snapshot();
  playerUpdate(TICK, K);
  sim(TICK); for (let t = 1; t < TEAMS; t++) aiTick(TICK, t); if (AUTO) aiTick(TICK, 0);
  checkEnd();
  if (G.haltAt && G.tick >= G.haltAt) G.frozen = true;   // tests stop on an exact tick
}
let last = performance.now(), hudT = 0, acc = 0;
function loop(now) {
  requestAnimationFrame(loop);
  const dt = FAST ? TICK : Math.min(0.1, (now - last) / 1000); last = now;
  pollGamepad(dt);
  const running = () => G.started && !G.paused && !G.frozen && !G.over;
  const live = running();
  if (live) {
    resetSoundBudget();
    if (G.mode === 'cmd') cmdPan(dt);
    if (FAST) for (let i = 0; i < G.speed && running(); i++) tick();
    else {
      // bank the frame's time and spend it in whole ticks; a frame that falls far behind drops the rest
      // (the game slows down instead of spiralling), so the most a frame runs is about 0.1 s of game time per speed step
      acc += dt * G.speed; let n = 0; const most = Math.ceil(G.speed * 0.1 / TICK) + 1;
      while (acc >= TICK && n < most && running()) { tick(); acc -= TICK; n++; }
      if (n >= most) acc = Math.min(acc, TICK);
    }
    updateArtyMark();
  } else if (!G.started) G.cmd.yaw += dt * 0.03;
  if (FAST) { updateFx(live ? dt : 0); return; }   // keeps effect pools from growing; nothing is drawn
  // draw part of the way between the last two ticks; frozen or paused, draw the latest state as it is
  renderSync(live ? Math.min(1, acc / TICK) : 1, live ? dt : 0);
  updateCamera(dt);
  updateFx(live ? dt : 0);
  setFogStrength(G.mode === 'cmd' ? 1 : 0.4);   // lighter fog when you see through a soldier's eyes
  flushInstances();   // every unit part into its instanced mesh (ADR 0034)
  updateSoundscape(dt);   // engines, wind, distant battle (ADR 0035)
  renderer.render(scene, camera);
  drawOverlay();
  if (G.started) { hudT -= dt; if (hudT <= 0) { hudT = 0.2; hudSlow(); } hudFast(); drawMini(); }
}
requestAnimationFrame(loop);
window.__spearpoint = G;
// used by the automated browser tests and tests/screenshots.py; step() advances a frozen world by fixed frames (no AI commander)
function step(dt = TICK, n = 1) { for (let i = 0; i < n && !G.over; i++) { resetSoundBudget(); snapshot(); playerUpdate(dt, K); sim(dt); renderSync(1, dt); updateFx(dt); } }
window.__spearpointDebug = { project, padCursor, step, spawnSquad, spawnVehicle, placeBuilding, possess, syncUnit, groundY, damage, destroyBuilding, fxStats, walkable, POINTS, vm: VM_OFFSETS };
