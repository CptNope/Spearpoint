// The tutorial (ADR 0046): a guided match on the Valley against a passive enemy. A short checklist of steps (look around,
// select, move, build, train, capture, take control, return, fight, hold) advances as the player does each one, with
// instructions for whichever device they're using and a link to the encyclopedia entry behind each step.
// Started with ?tutorial=1 (from the start screen's Tutorial button); the enemy commander doesn't play, an enemy AT team
// holds point C, and saving is off. The steps only read the state, so the simulation itself is unchanged.
import { THREE, scene } from './engine.js';
import { G } from './state.js';
import { ECON, SQUADS } from './config.js';
import { POINTS, groundY } from './world.js';
import { spawnSquad } from './entities.js';
import { label, padLabel } from './bindings.js';
import { S as SET } from './settings.js';
import { open as openCodex } from './codex.js';

export const TUTORIAL = new URLSearchParams(location.search).has('tutorial');
export const TUTORIAL_URL = '?tutorial=1&map=valley&vs=1v1&credits=' + ECON.startCredits;

const $ = s => document.querySelector(s);
const kb = a => `<kbd>${label(a)}</kbd>`, pk = a => `<kbd>${padLabel(a)}</kbd>`;
const stick = side => `<kbd>${(side === 'L') !== !!SET.southpaw ? 'LS' : 'RS'}</kbd>`;
const wasd = () => ['forward', 'left', 'back', 'right'].map(a => label(a)).join('');
const pt = n => POINTS.find(p => p.n === n);
const near = (a, b, r) => a && b && Math.hypot(a.x - b.x, a.z - b.z) < r;
const mine = () => G.squads.filter(s => s.team === 0 && !s.dead && s.type !== 'veh');

// each step: what to do (per device), when it's done, where to look, and the encyclopedia entry behind it
const STEPS = [
  { id: 'look', title: 'Look around',
    text: { kbm: () => `Pan with <kbd>${wasd()}</kbd> or the arrow keys, rotate with ${kb('prev')}${kb('next')}, and zoom with the mouse wheel.`,
      pad: () => `${stick('R')} pans the view, ${pk('p_zoomIn')}${pk('p_zoomOut')} zoom and ${pk('p_rotL')}${pk('p_rotR')} rotate.`,
      touch: () => 'Drag to pan, pinch to zoom, and twist two fingers to rotate.' },
    enter: T => { const c = G.cmd; T.cam = { x: c.x, z: c.z, yaw: c.yaw, dist: c.dist }; },
    done: T => { const c = G.cmd, o = T.cam; return Math.hypot(c.x - o.x, c.z - o.z) > 12 || Math.abs(c.yaw - o.yaw) > 0.3 || Math.abs(c.dist - o.dist) > 10; } },
  { id: 'select', title: 'Select Alpha', codex: 'sq-rifle',
    text: { kbm: () => 'Alpha is your rifle squad, in front of your headquarters. Click one of its soldiers, or press <kbd>1</kbd>. Its orders appear in the card at the bottom.',
      pad: () => `Alpha is your rifle squad, in front of your headquarters. Move the cursor onto it with ${stick('L')} and press ${pk('p_select')}, or press ${pk('p_nextGroup')}.`,
      touch: () => 'Alpha is your rifle squad, in front of your headquarters. Tap one of its soldiers.' },
    done: T => T.alpha.sel },
  { id: 'move', title: 'Send Alpha to point B', codex: 'rule-points', mark: 'B',
    text: { kbm: () => 'Right-click near point B, the ring in the middle of the map (marked in gold). You can right-click the minimap too.',
      pad: () => `Put the cursor near point B, the ring in the middle of the map (marked in gold), and press ${pk('p_order')}.`,
      touch: () => 'Tap near point B, the ring in the middle of the map (marked in gold). Tapping the minimap moves the view there first.' },
    done: T => { const a = T.alpha, o = a.order, L = a.leader; return (o && !o.auto && near(o, pt('B'), 35)) || (L && near(L.p, pt('B'), 30)); } },
  { id: 'power', title: 'Build a power plant', codex: 'bld-power',
    text: { kbm: () => 'While Alpha walks: pick <b>Power plant</b> in the build menu on the right, then click an open spot near your base. Your power meter is top left; short power slows the whole base to half speed.',
      pad: () => `While Alpha walks: move the cursor to <b>Power plant</b> in the build menu on the right, press ${pk('p_select')}, then place it near your base with ${pk('p_select')}. Short power slows the whole base to half speed.`,
      touch: () => 'While Alpha walks: tap <b>Build</b> at the top right, then <b>Power plant</b>. Drag it to an open spot near your base and tap <b>Place here</b>. Short power slows the whole base to half speed.' },
    done: () => G.buildings.some(b => b.alive && b.team === 0 && b.type === 'power') },
  { id: 'train', title: 'Train a second squad', codex: 'bld-barracks',
    text: { kbm: () => `Select your barracks and press <b>Rifle squad</b> in its card. It takes ${SQUADS.rifle.time} seconds; the new squad gathers by the barracks.`,
      pad: () => `Select your barracks with ${pk('p_select')}, then press <b>Rifle squad</b> in its card. It takes ${SQUADS.rifle.time} seconds.`,
      touch: () => `Tap your barracks, then <b>Rifle squad</b> in its card. It takes ${SQUADS.rifle.time} seconds.` },
    done: () => mine().filter(s => s.type === 'rifle').length >= 2 || G.buildings.some(b => b.alive && b.team === 0 && b.type === 'barracks' && b.queue.some(q => q.kind === 'squad')) },
  { id: 'capture', title: 'Take point B', codex: 'rule-points', mark: 'B',
    text: { kbm: () => `Alpha captures B by standing on it with no enemies there; more soldiers capture faster. A point you hold pays ${ECON.pointIncome} credits a second.`,
      pad: () => `Alpha captures B by standing on it with no enemies there. A point you hold pays ${ECON.pointIncome} credits a second.`,
      touch: () => `Alpha captures B by standing on it with no enemies there. A point you hold pays ${ECON.pointIncome} credits a second.` },
    done: () => pt('B').own === 0 },
  { id: 'possess', title: 'Take control of a soldier', codex: 'rule-control',
    text: { kbm: () => `Double-click one of Alpha's soldiers (or select Alpha and press ${kb('interact')}). You'll play them in third person: <kbd>${wasd()}</kbd> moves, the mouse aims, click fires, ${kb('view')} switches to first person. The squad follows you.`,
      pad: () => `Point at one of Alpha's soldiers and press ${pk('p_take')}. ${stick('L')} moves, ${stick('R')} looks, ${pk('p_fire')} fires, ${pk('p_aim')} aims. The squad follows you.`,
      touch: () => 'Double-tap one of Alpha\'s soldiers. The left stick moves, drag on the right to look, and the fire button shoots. The squad follows you.' },
    done: () => G.mode !== 'cmd' && !!G.P },
  { id: 'back', title: 'Back to command', codex: 'rule-control',
    text: { kbm: () => `Press ${kb('command')} to hand the soldier back and return to the command view.`,
      pad: () => `Press ${pk('p_command')} to hand the soldier back and return to the command view.`,
      touch: () => 'Tap <b>Command</b> to hand the soldier back and return to the command view.' },
    done: () => G.mode === 'cmd' },
  { id: 'attack', title: 'Clear point C', codex: 'rule-cover', mark: 'C',
    text: { kbm: () => 'An enemy anti-tank team holds point C (marked in gold). Drag a box around both your squads, then <kbd>Ctrl</kbd>+right-click point C to attack-move: they fight anything they meet on the way. Rocket soldiers are weak against infantry.',
      pad: () => `An enemy anti-tank team holds point C (marked in gold). Hold ${pk('p_select')} and move the cursor to box both your squads, then hold ${pk('p_attack')} and press ${pk('p_order')} on point C to attack-move.`,
      touch: () => 'An enemy anti-tank team holds point C (marked in gold). Tap <b>Box select</b> and drag around both your squads, then tap <b>Attack-move</b> and tap point C.' },
    done: T => !T.outpost.units.some(u => u.alive) },
  { id: 'hold', title: 'Take point C', codex: 'rule-points', mark: 'C',
    text: { kbm: () => 'Move your squads onto point C to capture it.', pad: () => 'Move your squads onto point C to capture it.', touch: () => 'Move your squads onto point C to capture it.' },
    done: () => pt('C').own === 0 },
];
export const STEP_IDS = STEPS.map(s => s.id);

const T = { i: -1, alpha: null, outpost: null, doneAt: 0, finished: false, ring: null };

// called once the world is built, instead of the enemy commander: Alpha is the player's starting squad, and an enemy
// AT team holds point C
export function setupTutorial() {
  G.tutorial = true;
  T.alpha = G.squads.find(s => s.team === 0 && s.type === 'rifle');
  const C = pt('C');
  T.outpost = spawnSquad(1, 'at', C.x + 4, C.z + 3, Math.PI);
  T.outpost.stance = 'defensive'; T.outpost.post = { x: C.x, z: C.z };
  C.own = 1; C.prog = -1;   // already theirs, so there's no "enemy took point C" alert mid-lesson
  // the objective marker: a gold ring pulsing on the ground
  T.ring = new THREE.Mesh(new THREE.RingGeometry(12.5, 14, 48), new THREE.MeshBasicMaterial({ color: 0xffcf5a, transparent: true, opacity: 0.6, depthWrite: false, side: THREE.DoubleSide }));
  T.ring.rotation.x = -Math.PI / 2; T.ring.visible = false; T.ring.renderOrder = 3; scene.add(T.ring);
}

function show() {
  const s = STEPS[T.i], el = $('#tut'), dev = G.input.device === 'pad' ? 'pad' : G.input.device === 'touch' ? 'touch' : 'kbm';
  const html = `<div class="tuthead"><span>Tutorial · step ${T.i + 1} of ${STEPS.length}</span>${s.codex ? '<button data-tut="more" title="Open this in the encyclopedia">More about this</button>' : ''}<button data-tut="leave">Leave</button></div>`
    + `<h3>${s.title}</h3><p>${s.text[dev]()}</p>`;
  if (el.dataset.k !== s.id + dev) { el.innerHTML = html; el.dataset.k = s.id + dev; }
  el.classList.remove('done');
  const m = s.mark && pt(s.mark);
  G.objective = m ? { x: m.x, z: m.z } : null;
  if (m) T.ring.position.set(m.x, groundY(m.x, m.z) + 0.25, m.z);
}

function enter(i) { T.i = i; const s = STEPS[i]; G.tutStep = s.id; if (s.enter) s.enter(T); show(); }

function finish() {
  T.finished = true; G.tutStep = 'finished'; G.objective = null; T.ring.visible = false; $('#tut').classList.add('gone');
  G.over = true; G.firing = false; if (document.pointerLockElement) document.exitPointerLock();
  $('#endT').textContent = 'Tutorial complete';
  $('#endS').textContent = 'You\'ve built, trained, captured, taken control and won a fight. A skirmish plays the same way: harvest ore, build up, take the capture points, and destroy the enemy headquarters, barracks and vehicle factory. The encyclopedia in the pause panel has every unit\'s numbers.';
  $('#again').textContent = 'Play a skirmish';
  $('#end').classList.remove('gone');
}

// 4 times a second: is the current step done? A finished step shows a tick for a moment before the next one
function poll() {
  if (!G.started || T.finished || G.over) return;
  if (T.i < 0) { enter(0); return; }
  const s = STEPS[T.i];
  if (T.doneAt) {
    if (performance.now() - T.doneAt > 1400) { T.doneAt = 0; if (T.i + 1 >= STEPS.length) finish(); else enter(T.i + 1); }
    return;
  }
  if (s.done(T)) { T.doneAt = performance.now(); const el = $('#tut'); el.classList.add('done'); el.querySelector('h3').textContent = '✓ ' + s.title; return; }
  show();   // the device may have changed
}

// the marker pulses every frame
export function tutorialFrame(t) {
  if (!T.ring) return;
  T.ring.visible = !!G.objective && !T.finished && G.mode === 'cmd';
  if (T.ring.visible) { const k = 1 + 0.08 * Math.sin(t * 4); T.ring.scale.set(k, k, 1); T.ring.material.opacity = 0.45 + 0.25 * Math.sin(t * 4); }
}

export function initTutorial() {
  const el = $('#tut'); if (!el) return;
  el.classList.remove('gone'); document.body.classList.add('tutorial');
  el.addEventListener('pointerdown', e => {
    const b = e.target.closest('button'); if (!b) return; e.stopPropagation();
    if (b.dataset.tut === 'leave') location.search = '';
    else if (b.dataset.tut === 'more') openCodex(STEPS[T.i].codex, true);
  });
  setInterval(poll, 250);
}

// for tests: the current step
export const tutorialStep = () => (T.finished ? 'finished' : STEPS[T.i] ? STEPS[T.i].id : null);
