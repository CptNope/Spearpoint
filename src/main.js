// Boot and main loop.
import { renderer, scene, camera, resize, fwd, rgt, clamp } from './engine.js';
import { G } from './state.js';
import { MAP, MAP_KEY, TEAMS, side, LINKED, LINK_ERROR, CUSTOM_MAPS_KEY } from './config.js';
import { checkMap } from './mapdata.js';
import { buildWorld, EDGE, groundY, POINTS, walkable } from './world.js';
import { initFog, setFogStrength } from './fog.js';
import { flush as flushInstances } from './instancing.js';
import { ready as artReady } from './art.js';
import { drawScenery, sceneryStats } from './scenery.js';
import { updateSoundscape } from './soundscape.js';
import { down } from './bindings.js';
import { apply as applySettings, buildPanel, reset as resetSettings } from './settings.js';
import { placeBuilding, spawnSquad, spawnVehicle, damage, destroyBuilding } from './entities.js';
import { sim, syncUnit, snapshot, renderSync, TICK } from './sim.js';
import { seedRng } from './rng.js';
import { buildSetup, startMatch, describeEnemy, rememberSetup } from './skirmish.js';
import { initCodex } from './codex.js';
import { TUTORIAL, TUTORIAL_URL, setupTutorial, initTutorial, tutorialFrame } from './tutorial.js';
import { read, restore, save, describe, buildSaves, latest, load } from './save.js';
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
initCodex();   // the encyclopedia (ADR 0045): from the start screen or the pause panel
// settings panel (ADR 0033): from the start screen, or whenever the game is paused (P, the touch Pause button, Start)
{
  const el = document.querySelector('#settings');
  buildPanel(el);
  const close = () => { G.settingsOpen = false; G.paused = false; };
  document.querySelector('#openSettings').addEventListener('click', () => { G.settingsOpen = true; });
  addEventListener('keydown', e => { if (e.code === 'Escape' && G.settingsOpen && !G.started) { close(); e.preventDefault(); } });   // as in the encyclopedia
  document.querySelector('#openEditor').href = `editor.html?map=${encodeURIComponent(MAP_KEY)}`;   // the map editor opens on the chosen map (ADR 0051)
  // maps from other players (ADR 0052): a link opens straight into its map, and a copy joins your maps; a map file loads
  // the same way. Either way the address becomes ?map=custom:<id>, so a reload or a map change behaves as usual
  const note = t => { const n = document.querySelector('#linkNote'); n.textContent = t; n.classList.remove('gone'); };
  const mine = () => { try { return JSON.parse(localStorage.getItem(CUSTOM_MAPS_KEY) || '{}') || {}; } catch (e) { return {}; } };
  const keep = (id, m) => { const all = mine(); all[id] = { ...m }; delete all[id].draft; try { localStorage.setItem(CUSTOM_MAPS_KEY, JSON.stringify(all)); return true; } catch (e) { return false; } };
  if (LINKED) {
    const kept = keep(LINKED.id, LINKED.map);
    try { history.replaceState(null, '', `${location.pathname}?map=custom:${LINKED.id}`); } catch (e) { /* the address is cosmetic */ }
    note(`Playing "${LINKED.map.name}" from a link.${kept ? ' It\'s in your maps now.' : ' (The browser is out of room to keep a copy.)'}`);
  } else if (LINK_ERROR) note(`That map link couldn't be opened: ${LINK_ERROR}.`);
  if (new URLSearchParams(location.search).has('loadfailed')) note('That saved game is damaged and couldn\'t be loaded. Here\'s a fresh match on its map.');
  const file = document.querySelector('#loadMapFile');
  document.querySelector('#loadMap').addEventListener('click', () => file.click());
  file.addEventListener('change', () => {
    const f = file.files[0]; file.value = ''; if (!f) return;
    const r = new FileReader();
    r.onload = () => {
      let m; try { m = JSON.parse(r.result); } catch (e) { return note('That file isn\'t a map.'); }
      const err = checkMap(m); if (err) return note(`That map can't be played: ${err}.`);
      const id = 'f' + Date.now().toString(36);
      if (!keep(id, m)) return note('The browser is out of room for maps: delete one in the map editor first.');
      location.href = `${location.pathname}?map=custom:${id}`;
    };
    r.readAsText(f);
  });
  document.querySelector('#setClose').addEventListener('click', close);
  document.querySelector('#setReset').addEventListener('click', () => { resetSettings(); buildPanel(el); });
  let was = null;
  setInterval(() => {   // keep the panel in step with the pause state, whichever device paused
    const open = !!(G.settingsOpen || (G.paused && G.started && !G.over));
    if (open === was) return; was = open;
    el.classList.toggle('gone', !open);
    document.querySelector('#setT').textContent = G.started ? 'Paused' : 'Settings';
    document.querySelector('#setClose').textContent = G.started ? 'Resume' : 'Close';
    if (open) { if (document.pointerLockElement) document.exitPointerLock(); buildPanel(el); buildSaves(el.querySelector('.saves'), G.started && !G.over && !G.tutorial); }   // save or load mid-match (ADR 0044)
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
// a saved game (ADR 0044): ?load=slot restores it into the freshly built world instead of setting up the bases
const LOADED = (() => { const slot = new URLSearchParams(location.search).get('load'); return slot ? read(slot) : null; })();
// a save that can't be restored (damaged inside) starts the page over on its map, with a note, rather than leaving a
// half-built match
const sound = () => {   // what the match needs to run: real squads of real units with positions, buildings with numbers
  const num = v => Number.isFinite(v), pt = p => p && num(p.x) && num(p.y) && num(p.z);
  const ok = G.squads.every(q => q && Array.isArray(q.units) && q.units.every(u => u && pt(u.p) && num(u.hp)))
    && G.units.every(u => u && u.sq && Array.isArray(u.sq.units) && pt(u.p) && num(u.hp)) && G.buildings.every(b => b && num(b.x) && num(b.z) && num(b.hp));
  if (!ok) throw new Error('the saved game is damaged');
};
if (LOADED) { try { restore(LOADED); sound(); } catch (e) { console.error(e); const q = new URLSearchParams(location.search); q.delete('load'); q.set('loadfailed', '1'); location.replace(`${location.pathname}?${q}`); } }
if (!LOADED) for (let t = 0; t < TEAMS; t++) setupBase(t);
if (TUTORIAL && !LOADED) setupTutorial();   // the tutorial (ADR 0046): no enemy commander, an enemy team on point C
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
document.body.classList.add('dev-kbm');
bindTouch();   // may switch to the touch layout straight away
buildSetup($('#skirmish'));
$('#deploy').addEventListener('click', () => {
  startMatch();   // fixes difficulty, personality and credits for this match (ADR 0038)
  $('#start').classList.add('gone'); document.body.classList.add('playing');
  G.started = true; initAudio();
  const b = MAP.bases[0]; Object.assign(G.cmd, { x: b.x, z: b.z + 22, yaw: 0, dist: 95 }); startTrans();
  if (TUTORIAL) return;   // the tutorial's first steps are selecting Alpha and looking around
  const s = G.squads.find(q => q.team === 0 && q.type === 'rifle'); if (s) s.sel = true;
  toast('Build up, harvest ore, and destroy the enemy HQ, barracks and factory.');
});
// play again: a fresh match with the same setup (and not the save this page was loaded from)
$('#again').addEventListener('click', () => {
  if (TUTORIAL) { location.search = ''; return; }   // after the tutorial: a skirmish with the remembered setup
  const q = new URLSearchParams(location.search); q.delete('load'); location.search = q.toString();
});
$('#tutorialBtn').addEventListener('click', () => { location.search = TUTORIAL_URL; });
// the tutorial starts straight away, without the start screen
if (TUTORIAL && !LOADED) { initTutorial(); $('#deploy').click(); }
// a loaded game skips the start screen and carries on where it was saved
if (LOADED) {
  $('#start').classList.add('gone'); document.body.classList.add('playing');
  G.started = true; initAudio();
  toast('Game loaded: ' + describe(LOADED), 'good');
  // tidy the address: a refresh shouldn't reload the save, and the start screen should be free to pick another map
  rememberSetup(LOADED.map, LOADED.vs);
  const q = new URLSearchParams(location.search); ['load', 'map', 'vs'].forEach(k => q.delete(k));
  history.replaceState(null, '', location.pathname + (q.toString() ? '?' + q : ''));
}
let autoT = G.time;
// the start screen: your saved games, and Continue for the most recent
if (!LOADED) {
  buildSaves($('#startSaves'), false);
  const last = latest();
  if (last) { const c = $('#continue'); c.classList.remove('gone'); c.title = describe(last[1]); c.addEventListener('click', () => load(last[0])); }
}

// developer options: ?speed=4 runs the simulation faster, ?auto=1 lets the AI play blue too,
// ?fast=1 skips rendering and steps a fixed 50 ms per tick (speed up to 64) for quick soak tests
const QS = new URLSearchParams(location.search), AUTO = QS.has('auto'), FAST = QS.has('fast');
G.speed = clamp(+QS.get('speed') || 1, 1, FAST ? 64 : 16);   // tests can change it at runtime
G.auto = AUTO;
if (QS.has('haltAt')) G.haltAt = +QS.get('haltAt');   // tests: stop on an exact tick (a loaded game starts running at once)   // AI plays both sides: no handicap for red, so soak matches compare equals

// one simulation tick: always TICK long, whatever the frame rate (ADR 0037)
function tick() {
  snapshot();
  playerUpdate(TICK, K);
  sim(TICK); if (!G.tutorial) for (let t = 1; t < TEAMS; t++) aiTick(TICK, t); if (AUTO) aiTick(TICK, 0);
  checkEnd();
  if (G.haltAt && G.tick >= G.haltAt) G.frozen = true;   // tests stop on an exact tick
  // autosave every three minutes of play (not while the AI plays both sides)
  if (!AUTO && !G.tutorial && !G.over && G.time - autoT >= 180) { autoT = G.time; const r = save('auto'); if (r.ok) toast('Autosaved'); }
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
  tutorialFrame(now / 1000);
  updateCamera(dt);
  updateFx(live ? dt : 0);
  setFogStrength(G.mode === 'cmd' ? 1 : 0.4);   // lighter fog when you see through a soldier's eyes
  drawScenery(); flushInstances();   // every unit part into its instanced mesh (ADR 0034)
  updateSoundscape(dt);   // engines, wind, distant battle (ADR 0035)
  renderer.render(scene, camera);
  drawOverlay();
  if (G.started) { hudT -= dt; if (hudT <= 0) { hudT = 0.2; hudSlow(); } hudFast(); drawMini(); }
}
requestAnimationFrame(loop);
window.__spearpoint = G;
// used by the automated browser tests and tests/screenshots.py; step() advances a frozen world by fixed frames (no AI commander)
function step(dt = TICK, n = 1) { for (let i = 0; i < n && !G.over; i++) { resetSoundBudget(); snapshot(); playerUpdate(dt, K); sim(dt); renderSync(1, dt); updateFx(dt); } }
window.__spearpointDebug = { project, padCursor, step, spawnSquad, spawnVehicle, placeBuilding, possess, syncUnit, groundY, damage, destroyBuilding, fxStats, sceneryStats, walkable, POINTS, vm: VM_OFFSETS, artReady };
