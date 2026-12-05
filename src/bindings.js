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
