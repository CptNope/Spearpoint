// Keyboard bindings (ADR 0036). Actions are bound to physical keys (KeyboardEvent.code), so they sit in the same place
// on any layout, and are kept with the other settings. Arrow keys always move as well, whatever is bound.
import { S, save } from './settings.js';

// [action, label, default code, where it applies]
export const ACTIONS = [
  ['forward', 'Forward / pan up', 'KeyW', 'both'], ['back', 'Back / pan down', 'KeyS', 'both'],
  ['left', 'Left / pan left', 'KeyA', 'both'], ['right', 'Right / pan right', 'KeyD', 'both'],
  ['sprint', 'Sprint / boost', 'ShiftLeft', 'field'],
  ['prev', 'Previous soldier / rotate left', 'KeyQ', 'both'], ['next', 'Next soldier / rotate right', 'KeyE', 'both'],
  ['interact', 'Take control / interact', 'KeyF', 'both'], ['reload', 'Reload', 'KeyR', 'field'], ['view', 'First / third person', 'KeyV', 'field'],
  ['send', 'Send squad', 'KeyT', 'field'], ['follow', 'Squad follows / holds', 'KeyG', 'field'],
  ['command', 'Command view / take control', 'Tab', 'both'],
  ['halt', 'Halt', 'KeyH', 'command'], ['alert', 'Jump to alert', 'Space', 'command'], ['home', 'Centre on HQ', 'Home', 'command'],
  ['pause', 'Pause and settings', 'KeyP', 'both'], ['mute', 'Mute', 'KeyM', 'both'],
];
const DEF = Object.fromEntries(ACTIONS.map(a => [a[0], a[2]]));
export const code = a => (S.keys && S.keys[a]) || DEF[a];
export const is = (e, a) => e.code === code(a);

// held keys, by code (and both Shift keys count as Shift)
const held = new Set();
addEventListener('keydown', e => { held.add(e.code); });
addEventListener('keyup', e => { held.delete(e.code); });
addEventListener('blur', () => held.clear());
const ARROW = { forward: 'ArrowUp', back: 'ArrowDown', left: 'ArrowLeft', right: 'ArrowRight' };
export function down(a) {
  const c = code(a);
  if (held.has(c) || (ARROW[a] && held.has(ARROW[a]))) return true;
  return (c === 'ShiftLeft' || c === 'ShiftRight') && (held.has('ShiftLeft') || held.has('ShiftRight'));
}

// what a key is called on screen
export function keyName(c) {
  if (!c) return '?';
  if (/^Key[A-Z]$/.test(c)) return c[3];
  if (/^Digit\d$/.test(c)) return c[5];
  return { ShiftLeft: 'Shift', ShiftRight: 'Right Shift', ControlLeft: 'Ctrl', ControlRight: 'Right Ctrl', AltLeft: 'Alt', AltRight: 'Right Alt', Space: 'Space', Tab: 'Tab', Home: 'Home', End: 'End',
    Backquote: '`', Minus: '-', Equal: '=', BracketLeft: '[', BracketRight: ']', Semicolon: ';', Quote: "'", Comma: ',', Period: '.', Slash: '/', Backslash: '\\', CapsLock: 'Caps Lock' }[c] || c.replace(/^Numpad/, 'Num ');
}
export const label = a => keyName(code(a));

// keys you can't bind: they're taken by the browser, the menus or number groups
const RESERVED = new Set(['Escape', 'Enter', 'F5', 'F11', 'F12', 'MetaLeft', 'MetaRight', ...'123456789'.split('').map(d => 'Digit' + d)]);
// bind an action to a key; if another action that applies in the same view has it, the two swap. Returns a message
export function bind(a, c) {
  if (RESERVED.has(c)) return `${keyName(c)} can't be bound`;
  const me = ACTIONS.find(x => x[0] === a), keys = { ...(S.keys || {}) };
  const clash = ACTIONS.find(x => x[0] !== a && code(x[0]) === c && (x[3] === 'both' || me[3] === 'both' || x[3] === me[3]));
  const was = code(a);
  keys[a] = c;
  if (clash) keys[clash[0]] = was;
  S.keys = keys; save();
  return clash ? `${keyName(c)} was ${clash[1].toLowerCase()}: that's now ${keyName(was)}` : '';
}
export function resetKeys() { S.keys = {}; save(); }

/* ---------- controller buttons (ADR 0040) ---------- */
// Standard-mapping button numbers. Start (9) is reserved: it pauses, so the settings panel can always be reached, and
// while paused the d-pad, A and B always navigate it whatever is bound, so a bad binding can't lock you out.
export const PB = { A: 0, B: 1, X: 2, Y: 3, LB: 4, RB: 5, LT: 6, RT: 7, BACK: 8, START: 9, LS: 10, RS: 11, UP: 12, DOWN: 13, LEFT: 14, RIGHT: 15 };
// [action, label, default button, view]. The same button can mean different things in the command view and the field
export const PAD_ACTIONS = [
  ['p_select', 'Select (hold to box)', PB.A, 'command'], ['p_order', 'Order', PB.X, 'command'], ['p_take', 'Take control', PB.Y, 'command'],
  ['p_clear', 'Clear / cancel', PB.B, 'command'], ['p_halt', 'Halt', PB.LT, 'command'], ['p_attack', 'Attack-move (hold with Order)', PB.RT, 'command'],
  ['p_prevGroup', 'Previous squad (hold: queue with Order, recall group with the d-pad)', PB.LB, 'command'], ['p_nextGroup', 'Next squad (hold: save group with the d-pad)', PB.RB, 'command'], ['p_alert', 'Jump to alert', PB.LS, 'command'],
  ['p_zoomIn', 'Zoom in', PB.UP, 'command'], ['p_zoomOut', 'Zoom out', PB.DOWN, 'command'], ['p_rotL', 'Rotate left', PB.LEFT, 'command'], ['p_rotR', 'Rotate right', PB.RIGHT, 'command'],
  ['p_fire', 'Fire', PB.RT, 'field'], ['p_aim', 'Aim', PB.LT, 'field'], ['p_reload', 'Reload', PB.X, 'field'], ['p_view', 'First / third person', PB.Y, 'field'],
  ['p_command', 'Command view', PB.B, 'field'], ['p_interact', 'Interact (board, capture, repair)', PB.A, 'field'], ['p_sprint', 'Sprint (click the stick)', PB.LS, 'field'],
  ['p_prev', 'Previous soldier', PB.LB, 'field'], ['p_next', 'Next soldier', PB.RB, 'field'], ['p_send', 'Send squad', PB.UP, 'field'], ['p_follow', 'Squad follows / holds', PB.DOWN, 'field'],
  ['p_mute', 'Mute', PB.BACK, 'both'],
];
const PDEF = Object.fromEntries(PAD_ACTIONS.map(a => [a[0], a[2]]));
export const btn = a => (S.pad && S.pad[a] !== undefined ? S.pad[a] : PDEF[a]);
// what a button is called: Xbox names, or PlayStation symbols when the controller says it's one
const XB = ['A', 'B', 'X', 'Y', 'LB', 'RB', 'LT', 'RT', 'View', 'Menu', 'LS', 'RS', 'D-pad up', 'D-pad down', 'D-pad left', 'D-pad right'];
const PS = ['✕', '○', '□', '△', 'L1', 'R1', 'L2', 'R2', 'Share', 'Options', 'L3', 'R3', 'D-pad up', 'D-pad down', 'D-pad left', 'D-pad right'];
let family = 'xbox';
export function setPadFamily(id) { family = /playstation|dualsense|dualshock|054c/i.test(id || '') ? 'ps' : 'xbox'; }
export const btnName = i => ((family === 'ps' ? PS : XB)[i] || `Button ${i}`);
// southpaw swaps the stick clicks along with the sticks, so sprint stays on the stick you move with. Bindings are kept
// as the standard layout's buttons; phys() turns one into the physical button (it's its own inverse)
export const phys = i => (S.southpaw && (i === PB.LS || i === PB.RS) ? (i === PB.LS ? PB.RS : PB.LS) : i);
export const padLabel = a => btnName(phys(btn(a)));
// bind an action to a button; a clash in the same view swaps the two. Returns a message
export function bindPad(a, b) {
  if (b === PB.START) return `${btnName(b)} can't be bound: it pauses`;
  const me = PAD_ACTIONS.find(x => x[0] === a), pad = { ...(S.pad || {}) };
  const clash = PAD_ACTIONS.find(x => x[0] !== a && btn(x[0]) === b && (x[3] === 'both' || me[3] === 'both' || x[3] === me[3]));
  const was = btn(a);
  pad[a] = b;
  if (clash) pad[clash[0]] = was;
  S.pad = pad; save();
  return clash ? `${btnName(phys(b))} was ${clash[1].toLowerCase()}: that's now ${btnName(phys(was))}` : '';
}
export function resetPad() { S.pad = {}; S.southpaw = false; save(); }
