// Settings (ADR 0033): look sensitivity per device, invert Y, shadow quality, render scale and volume, kept in
// localStorage when the browser allows it (it can be unavailable or throw, so every access is guarded).
import { renderer, sun } from './engine.js';
import { setGround, TEXTURED } from './ground.js';
import { setVolume } from './fx.js';
import { setAmbience, setVoice } from './soundscape.js';
import { ACTIONS, label, bind, keyName, PAD_ACTIONS, PB, padLabel, bindPad, btnName, phys } from './bindings.js';

const KEY = 'spearpoint.settings.v1';
export const DEFAULTS = { mouseSens: 1, padSens: 1, touchSens: 1, invertY: false, shadows: 'high', ground: TEXTURED, renderScale: 1, volume: 0.8, ambience: 0.6, voice: true, keys: {}, pad: {}, southpaw: false };   // keys: action → KeyboardEvent.code, only those you changed (bindings.js)
export const S = { ...DEFAULTS };
try { const saved = JSON.parse(localStorage.getItem(KEY) || '{}'); for (const k in DEFAULTS) if (typeof saved[k] === typeof DEFAULTS[k]) S[k] = saved[k]; } catch (e) { /* no storage: defaults */ }

export function save() { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { /* not kept, still applied */ } }
// how a look input should move the camera's pitch: sensitivity is applied by each device, this flips it when asked
export const pitchSign = () => (S.invertY ? -1 : 1);

const SHADOW = { off: 0, low: 1024, high: 2048 };
export function apply() {
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75) * S.renderScale);
  const size = SHADOW[S.shadows] ?? 2048;
  sun.castShadow = size > 0;
  if (size && sun.shadow.mapSize.x !== size) { sun.shadow.mapSize.set(size, size); if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; } }
  setGround(S.ground).catch(() => {});   // art.js reports a picture that can't be loaded
  setVolume(S.volume); setAmbience(S.ambience); setVoice(S.voice);
  dispatchEvent(new Event('resize'));   // the canvas picks up the new pixel ratio
}
export function set(k, v) { S[k] = v; apply(); save(); }
export function reset() { Object.assign(S, DEFAULTS, { keys: {}, pad: {} }); apply(); save(); }

/* ---------- the panel: from the start screen, or whenever the game is paused ---------- */
const ROWS = [
  ['Controls'],
  ['mouseSens', 'Mouse sensitivity', 'range', 0.3, 2.5, 0.05, v => `${Math.round(v * 100)}%`],
  ['padSens', 'Controller look speed', 'range', 0.3, 2.5, 0.05, v => `${Math.round(v * 100)}%`],
  ['touchSens', 'Touch look speed', 'range', 0.3, 2.5, 0.05, v => `${Math.round(v * 100)}%`],
  ['invertY', 'Invert vertical look', 'check'],
  ['southpaw', 'Swap controller sticks (southpaw)', 'check'],
  ['Graphics'],
  ['shadows', 'Shadows', 'select', [['high', 'High'], ['low', 'Low'], ['off', 'Off']]],
  ['ground', 'Ground textures', 'check'],
  ['renderScale', 'Render scale', 'range', 0.5, 1, 0.05, v => `${Math.round(v * 100)}%`],
  ['Sound'],
  ['volume', 'Volume', 'range', 0, 1, 0.05, v => `${Math.round(v * 100)}%`],
  ['ambience', 'Engines and ambience', 'range', 0, 1, 0.05, v => `${Math.round(v * 100)}%`],
  ['voice', 'Voice announcements', 'check'],
];
export function buildPanel(el) {
  const rows = ROWS.map(r => {
    if (r.length === 1) return `<h3>${r[0]}</h3>`;
    const [k, label, type] = r;
    if (type === 'range') return `<label class="row"><span>${label}</span><input type="range" data-k="${k}" min="${r[3]}" max="${r[4]}" step="${r[5]}" value="${S[k]}"><output data-o="${k}">${r[6](S[k])}</output></label>`;
    if (type === 'check') return `<label class="row"><span>${label}</span><input type="checkbox" data-k="${k}"${S[k] ? ' checked' : ''}></label>`;
    return `<label class="row"><span>${label}</span><select data-k="${k}">${r[3].map(([v, n]) => `<option value="${v}"${S[k] === v ? ' selected' : ''}>${n}</option>`).join('')}</select></label>`;
  }).join('');
  // keyboard bindings (ADR 0036): click an action, then press its new key; Escape cancels
  const keys = '<h3>Keyboard</h3><p class="keymsg" aria-live="polite"></p>' + ACTIONS.map(([a, lbl]) => `<div class="row key"><span>${lbl}</span><button class="kb" data-bind="${a}">${label(a)}</button></div>`).join('');
  // controller buttons (ADR 0040): click or press A on an action, then press its new button; Start cancels
  const group = v => PAD_ACTIONS.filter(x => x[3] === v).map(([a, lbl]) => `<div class="row key"><span>${lbl}</span><button class="kb" data-pad="${a}">${padLabel(a)}</button></div>`).join('');
  const pad = '<h3>Controller</h3><p class="padmsg" aria-live="polite"></p><h4>Command view</h4>' + group('command') + '<h4>In the field</h4>' + group('field') + '<h4>Everywhere</h4>' + group('both');
  el.querySelector('.rows').innerHTML = rows + keys + pad;
  el.querySelectorAll('[data-bind]').forEach(b => b.addEventListener('click', () => listen(el, b)));
  el.querySelectorAll('[data-pad]').forEach(b => b.addEventListener('click', () => listenPad(el, b)));
  el.querySelectorAll('[data-k]').forEach(inp => inp.addEventListener('input', () => {
    const k = inp.dataset.k, r = ROWS.find(x => x[0] === k);
    const v = inp.type === 'checkbox' ? inp.checked : inp.type === 'range' ? +inp.value : inp.value;
    set(k, v);
    const o = el.querySelector(`[data-o="${k}"]`); if (o) o.textContent = r[6](v);
  }));
}

// controller capture: the next newly pressed pad button binds the waiting action (gamepad.js asks first)
let padWaiting = null;
function listenPad(el, b) {
  if (padWaiting) padWaiting.btn.textContent = padLabel(padWaiting.a);
  const a = b.dataset.pad, msg = el.querySelector('.padmsg');
  b.textContent = 'Press a button…'; b.classList.add('wait');
  msg.textContent = navigator.getGamepads && [...navigator.getGamepads()].some(p => p && p.connected) ? '' : 'Connect a controller, then press a button on it.';
  padWaiting = { a, el, btn: b };
}
export function takePadPress(i) {
  if (!padWaiting) return false;
  const { a, el } = padWaiting; padWaiting = null;
  // i is already in layout terms (gamepad.js reads through phys), so name it through phys again for the screen
  const m = i === PB.START ? 'Cancelled' : (bindPad(a, i) || `${PAD_ACTIONS.find(x => x[0] === a)[1]}: ${btnName(phys(i))}`);
  const top = el.querySelector('.rows').scrollTop;
  buildPanel(el); el.querySelector('.rows').scrollTop = top;
  el.querySelector('.padmsg').textContent = m;
  el.querySelector(`[data-pad="${a}"]`)?.focus();   // a controller user carries on from the same row
  return true;
}
export const padCapturing = () => !!padWaiting;
// controller navigation inside the panel
export function padNav(dir) {
  const els = [...document.querySelectorAll('#settings [data-k], #settings button')];
  if (!els.length) return;
  let i = els.indexOf(document.activeElement);
  if (dir === 'up' || dir === 'down') { i = i < 0 ? 0 : (i + (dir === 'up' ? -1 : 1) + els.length) % els.length; els[i].focus(); return; }
  const el = els[i]; if (!el) { els[0].focus(); return; }
  if (dir === 'press') { if (el.tagName === 'BUTTON') el.click(); else if (el.type === 'checkbox') { el.checked = !el.checked; el.dispatchEvent(new Event('input')); } return; }
  const d = dir === 'left' ? -1 : 1;
  if (el.type === 'range') { el.value = Math.min(+el.max, Math.max(+el.min, +el.value + d * +el.step)); el.dispatchEvent(new Event('input')); }
  else if (el.tagName === 'SELECT') { el.selectedIndex = (el.selectedIndex + d + el.options.length) % el.options.length; el.dispatchEvent(new Event('input')); }
  else if (el.type === 'checkbox') { el.checked = !el.checked; el.dispatchEvent(new Event('input')); }
}

let waiting = null;
function listen(el, btn) {
  if (waiting) waiting();
  const a = btn.dataset.bind, msg = el.querySelector('.keymsg');
  btn.textContent = 'Press a key…'; btn.classList.add('wait'); msg.textContent = '';
  const onKey = e => {
    e.preventDefault(); e.stopImmediatePropagation();   // the game doesn't act on it
    if (e.code !== 'Escape') { const m = bind(a, e.code); msg.textContent = m || `${ACTIONS.find(x => x[0] === a)[1]}: ${keyName(e.code)}`; }
    done(); buildPanel(el); el.querySelector('.keymsg').textContent = msg.textContent;
  };
  const done = () => { removeEventListener('keydown', onKey, true); btn.classList.remove('wait'); waiting = null; };
  addEventListener('keydown', onKey, true); waiting = () => { done(); btn.textContent = label(a); };
}
