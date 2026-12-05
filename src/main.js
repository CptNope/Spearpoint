// Boot and main loop.
import { renderer, scene, camera, resize, fwd, rgt, clamp } from './engine.js';
import { G } from './state.js';
import { MAP } from './config.js';
import { buildWorld, EDGE, groundY, POINTS, walkable } from './world.js';
import { initFog, setFogStrength } from './fog.js';
import { flush as flushInstances } from './instancing.js';
import { updateSoundscape } from './soundscape.js';
import { down } from './bindings.js';
import { apply as applySettings, buildPanel, reset as resetSettings } from './settings.js';
import { placeBuilding, spawnSquad, spawnVehicle, damage, destroyBuilding } from './entities.js';
import { sim, syncUnit } from './sim.js';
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

function setupBase(team) {
  const b = MAP.bases[team], s = team ? -1 : 1;
  placeBuilding(team, 'hq', b.x, b.z, true);
  placeBuilding(team, 'refinery', b.x + 36 * s, b.z + 10 * s, true);
  placeBuilding(team, 'barracks', b.x - 30 * s, b.z + 10 * s, true);
  spawnSquad(team, 'rifle', b.x - 4 * s, b.z + 28 * s, team ? Math.PI : 0);
}
setupBase(0); setupBase(1);
for (const u of G.units) syncUnit(u, 0);

function cmdPan(dt) {
  const c = G.cmd, [fx, fz] = fwd(c.yaw), [rx, rz] = rgt(c.yaw), sp = c.dist * 0.95 * dt;
  const f = (down('forward') ? 1 : 0) - (down('back') ? 1 : 0), s = (down('right') ? 1 : 0) - (down('left') ? 1 : 0);   // keys as bound
  c.x = clamp(c.x + (fx * f + rx * s) * sp, -EDGE, EDGE); c.z = clamp(c.z + (fz * f + rz * s) * sp, -EDGE, EDGE);
  if (down('prev')) c.yaw += 1.7 * dt; if (down('next')) c.yaw -= 1.7 * dt;
}
function checkEnd() {
  const win = G.players[1].defeated, lose = G.players[0].defeated;
  if (!win && !lose) return;
  G.over = true; G.firing = false; if (document.pointerLockElement) document.exitPointerLock();
  const m = Math.floor(G.time / 60), s = String(Math.floor(G.time % 60)).padStart(2, '0');
  $('#endT').textContent = win ? 'Victory' : 'Defeat';
  $('#endS').textContent = (win ? 'The enemy base has fallen. ' : 'Your base has been destroyed. ') + `Match time ${m}:${s} · ${G.stats.destroyed} enemy structures destroyed${G.stats.captured ? ` and ${G.stats.captured} captured` : ''} · ${G.stats.kills} enemies downed in person · ${Math.round(G.players[0].mined).toLocaleString('en-US')} credits mined.`;
  $('#end').classList.remove('gone');
}

bindInput({ startTrans });
bindTouch();
document.body.classList.add('dev-kbm');
$('#deploy').addEventListener('click', () => {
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
let last = performance.now(), hudT = 0;
function loop(now) {
  requestAnimationFrame(loop);
  const dt = FAST ? 0.05 : Math.min(0.05, (now - last) / 1000); last = now;
  pollGamepad(dt);
  const live = G.started && !G.paused && !G.frozen;
  if (live && !G.over) {
    resetSoundBudget();
    if (G.mode === 'cmd') cmdPan(dt);
    playerUpdate(dt, K); updateArtyMark();
    for (let i = 0; i < G.speed && !G.over; i++) { sim(dt); aiTick(dt, 1); if (AUTO) aiTick(dt, 0); checkEnd(); }
  } else if (!G.started) G.cmd.yaw += dt * 0.03;
  if (FAST) { updateFx(live ? dt : 0); return; }   // keeps effect pools from growing; nothing is drawn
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
function step(dt = 1 / 30, n = 1) { for (let i = 0; i < n && !G.over; i++) { resetSoundBudget(); playerUpdate(dt, K); sim(dt); updateFx(dt); } }
window.__spearpointDebug = { project, padCursor, step, spawnSquad, spawnVehicle, placeBuilding, possess, syncUnit, groundY, damage, destroyBuilding, fxStats, walkable, POINTS, vm: VM_OFFSETS };
