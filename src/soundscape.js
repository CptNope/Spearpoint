// The soundscape (ADR 0035): continuous layers under the one-shot effects in fx.js.
//  - engines: four voices, given each frame to the nearest vehicles (the one you drive first); pitch follows speed
//  - ambience: wind that grows with the camera's height, and a distant battle rumble that follows how much shooting
//    there is anywhere on the map
//  - voice lines: short announcements ("Unit ready", "Base under attack") through the browser's speech synthesis
// Everything is procedural, like the gunfire (ADR 0021): no audio files.
import { camera } from './engine.js';
import { G } from './state.js';
import { audio } from './fx.js';

let lastT = null, ready = false, amb = null, eng = null, wind = null, rumble = null, ambLevel = 0.6;
const VOICES = [];
const ENGINE = { tank: [34, 0.9], arty: [32, 0.9], apc: [52, 0.75], scout: [68, 0.6], harvester: [40, 0.8] };   // base Hz, loudness

function loopNoise(AC, NB, type, freq, q) {
  const s = AC.createBufferSource(); s.buffer = NB; s.loop = true;
  const f = AC.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
  const g = AC.createGain(); g.gain.value = 0;
  s.connect(f); f.connect(g); s.start(); return { s, f, g };
}
function build() {
  const a = audio(); if (!a) return false;
  const { AC, NB, master } = a;
  amb = AC.createGain(); amb.gain.value = ambLevel; amb.connect(master);
  eng = AC.createGain(); eng.gain.value = ambLevel * 1.4; eng.connect(master);
  wind = loopNoise(AC, NB, 'bandpass', 420, 0.6); wind.g.connect(amb);
  rumble = loopNoise(AC, NB, 'lowpass', 140, 0.7); rumble.g.connect(amb);
  for (let i = 0; i < 4; i++) {
    const o = AC.createOscillator(); o.type = 'sawtooth'; o.frequency.value = 40;
    const sub = AC.createOscillator(); sub.type = 'square'; sub.frequency.value = 20;
    const f = AC.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 400; f.Q.value = 1.2;
    const sg = AC.createGain(); sg.gain.value = 0.35;
    const g = AC.createGain(); g.gain.value = 0;
    o.connect(f); sub.connect(sg); sg.connect(f); f.connect(g); g.connect(eng); o.start(); sub.start();
    VOICES.push({ o, sub, f, g, u: null });
  }
  return true;
}
export function setAmbience(v) { ambLevel = v; if (amb) { amb.gain.value = v; eng.gain.value = v * 1.4; } }   // one slider: engines and ambience


const ease = (param, v, AC, k = 0.08) => param.setTargetAtTime(v, AC.currentTime, k);
export function updateSoundscape(dt) {
  if (!ready) { if (!G.started || !audio()) return; ready = build(); if (!ready) return; }
  const { AC } = audio(), off = G.muted || G.paused || G.over ? 0 : 1;
  // real seconds from the audio clock: the game's frame step is clamped, so on a slow machine it would stretch the fade
  const now = AC.currentTime, real = Math.min(1, Math.max(0, now - (lastT ?? now))); lastT = now;
  const heat = G.shotHeat = Math.max(0, (G.shotHeat || 0) - real * 3);   // fx.js adds to it for every shot, heard or not
  // wind: louder high above the field (the command view), gentle on the ground, with a slow gust
  const h = Math.max(0, camera.position.y - 4), gust = 0.75 + 0.25 * Math.sin(G.time * 0.37) * Math.sin(G.time * 0.11 + 1);
  ease(wind.g.gain, off * (0.05 + Math.min(0.22, h / 500)) * gust, AC, 0.5);
  ease(wind.f.frequency, 320 + Math.min(500, h * 2) * gust, AC, 0.5);
  // distant battle: a low roll that swells with how much shooting there is
  ease(rumble.g.gain, off * Math.min(0.5, heat / 60), AC, 0.6);
  // engines: the vehicle you drive, then the nearest vehicles within 90 m of the listener. In the command view the
  // listener is the spot the camera looks at (you hear what you're watching); in the field it's the camera
  const cam = G.mode === 'cmd' ? { x: G.cmd.x, z: G.cmd.z } : camera.position, near = [];
  for (const u of G.units) {
    if (!u.alive || u.kind !== 'veh' || !u.m.g.visible) continue;
    const d = Math.hypot(u.p.x - cam.x, u.p.z - cam.z); if (d < 90 || u === G.P) near.push([u === G.P ? -1 : d, u]);
  }
  near.sort((a, b) => a[0] - b[0]);
  VOICES.forEach((v, i) => {
    const pick = near[i]; v.u = pick ? pick[1] : null;
    if (!v.u) { ease(v.g.gain, 0, AC, 0.15); return; }
    const u = v.u, [base, loud] = ENGINE[u.type] || [45, 0.7], sp = Math.min(1, (u.spd || 0) / (u.V.speed || 6));
    const d = Math.max(0, pick[0]), mine = u === G.P;
    ease(v.o.frequency, base * (1 + sp * 0.9), AC); ease(v.sub.frequency, base * 0.5 * (1 + sp * 0.9), AC);
    ease(v.f.frequency, 260 + sp * 700 + (mine ? 300 : 0), AC);
    ease(v.g.gain, off * loud * (0.06 + sp * 0.1) * (mine ? 1.6 : Math.max(0, 1 - d / 90) ** 2), AC, 0.12);
  });
}

/* ---------- voice lines ---------- */
let voiceOn = true, lastSaid = {};
export function setVoice(on) { voiceOn = on; if (!on && window.speechSynthesis) speechSynthesis.cancel(); }
// throttled per line; an urgent line (an attack) interrupts a routine one
export function say(line, every = 8, urgent = false) {
  if (!voiceOn || G.muted || !window.speechSynthesis || typeof SpeechSynthesisUtterance === 'undefined') return false;
  if (G.time - (lastSaid[line] ?? -99) < every) return false;
  if (speechSynthesis.speaking && !urgent) return false;
  if (urgent) speechSynthesis.cancel();
  lastSaid[line] = G.time;
  try {
    const u = new SpeechSynthesisUtterance(line); u.rate = 1.15; u.pitch = 0.85; u.volume = Math.min(1, (audio() ? audio().volume : 0.8) * 1.1);
    speechSynthesis.speak(u); return true;
  } catch (e) { return false; }
}

// for tests: what each layer is doing right now
export function soundState() {
  if (!ready) return { ready: false };
  return { ready: true, wind: wind.g.gain.value, rumble: rumble.g.gain.value, heat: G.shotHeat || 0, amb: amb.gain.value, eng: eng.gain.value,
    voices: VOICES.map(v => ({ type: v.u ? v.u.type : null, mine: v.u === G.P, gain: v.g.gain.value, hz: v.o.frequency.value })) };
}
