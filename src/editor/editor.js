// Map editor (ADR 0051): the page, its panels, mouse/touch/keyboard input, saving, files and play-testing. Edits
// themselves are in edit.js; drawing is in view.js.
import { THREE, renderer, scene, camera, sun, SUN, sky, resize, setShadow, clamp } from '../engine.js';
import { BUILTIN_MAPS, CUSTOM_MAPS_KEY, LINKED, LINK_ERROR } from '../config.js';
import { checkMap, encodeLink } from '../mapdata.js';
import * as E from './edit.js';
import * as VW from './view.js';

const $ = s => document.querySelector(s);
const DRAFT_KEY = 'spearpoint.editor.draft';
let S = null, tool = 'select', sel = null;

/* ---------- storage: players' maps live in the browser (config.js lists them in the game) ---------- */
const readMine = () => { try { return JSON.parse(localStorage.getItem(CUSTOM_MAPS_KEY) || '{}') || {}; } catch (e) { return {}; } };
function writeMine(all) {
  try { localStorage.setItem(CUSTOM_MAPS_KEY, JSON.stringify(all)); return true; }
  catch (e) { toast('The browser is out of room for maps: delete one you don\'t need, or export it to a file first.'); return false; }
}
function saveDraft() { try { localStorage.setItem(DRAFT_KEY, JSON.stringify({ map: E.mapOf(S), id: S.id, from: S.from, dirty: S.dirty })); } catch (e) { /* the draft is a convenience */ } }

/* ---------- opening maps ---------- */
function open(map, opts = {}) {
  S = E.openMap(map, opts); sel = null; bridgeStart = null;
  VW.makeView(S);
  $('#eName').value = S.m.name || ''; $('#eBlurb').value = S.m.blurb || '';
  $('#eMirror').checked = S.mirror = opts.mirror ?? E.isMirrored(S);
  $('#eLevel').value = S.waterLevel; showLevel();
  if (opts.dirty) S.dirty = true;
  VW.showSelection(null); VW.showLine(null);
  check(); state(); saveDraft();
}
function boot() {
  const q = new URLSearchParams(location.search), key = q.get('map');
  // a map link (ADR 0052) opens as a new, unsaved map
  if (LINKED) { open(LINKED.map, { dirty: true }); try { history.replaceState(null, '', location.pathname); } catch (e) { /* cosmetic */ } toast(`Opened "${LINKED.map.name}" from a link. Save it to keep it.`); return; }
  if (LINK_ERROR) setTimeout(() => toast(`That map link couldn't be opened: ${LINK_ERROR}.`), 0);
  // unsaved work comes back first, wherever the editor was opened from
  try {
    const d = JSON.parse(localStorage.getItem(DRAFT_KEY) || 'null');
    if (d && !checkMap(d.map) && (d.dirty || !key)) { open(d.map, { id: d.id, from: d.from, dirty: d.dirty }); if (d.dirty && key) toast(`Your unsaved changes to "${d.map.name}" are back. Save them, or use Open for another map.`); return; }
  } catch (e) { /* no draft */ }
  if (key && key in BUILTIN_MAPS) return open(BUILTIN_MAPS[key], { from: key });
  if (key && key.startsWith('custom:')) { const m = readMine()[key.slice(7)]; if (m && !checkMap(m)) return open(m, { id: key.slice(7) }); }
  open(E.blankMap('hills'), { dirty: false });
}

/* ---------- the panels ---------- */
function buildTools() {
  const box = $('#etools'); let group = '';
  for (const [k, t] of Object.entries(E.TOOLS)) {
    if (t.group !== group) { group = t.group; box.insertAdjacentHTML('beforeend', `<h4>${group}</h4>`); }
    box.insertAdjacentHTML('beforeend', `<button data-tool="${k}" title="${t.help.replace(/"/g, '&quot;')}">${t.name}<kbd>${t.key}</kbd></button>`);
  }
  box.addEventListener('click', e => { const b = e.target.closest('[data-tool]'); if (b) setTool(b.dataset.tool); });
}
function setTool(k) {
  tool = k; bridgeStart = null; VW.showLine(null);
  document.querySelectorAll('#etools [data-tool]').forEach(b => b.classList.toggle('on', b.dataset.tool === k));
  const t = E.TOOLS[k];
  $('#eopts').classList.toggle('nobrush', !t.brush);
  document.querySelector('.strengthrow').classList.toggle('gone', !['raise', 'lower', 'smooth', 'flatten'].includes(k));
  $('#eHelp').textContent = t.help + (S && S.mirror && k !== 'select' ? ' Mirrored through the centre.' : '');
  if (k !== 'select') { sel = null; VW.showSelection(null); }
}
const brushR = () => +$('#eSize').value, strength = () => +$('#eStr').value;
function showLevel() { const v = +$('#eLevel').value; $('#eLevelV').textContent = (v < 0 ? '−' : '') + Math.abs(v) + ' m'; }
function state() {
  const st = $('#eState');
  st.textContent = S.dirty ? 'Unsaved' : S.id ? 'Saved in this browser' : S.from ? 'Shipped map: save to keep a copy' : '';
  st.classList.toggle('unsaved', S.dirty);
  $('#eUndo').disabled = !S.undo.length; $('#eRedo').disabled = !S.redo.length;
}
let checkT = 0, lastCheck = { errors: [], warnings: [] };
function check() {
  lastCheck = E.validate(S);
  VW.showBlocked(S.clr, E.FIT, $('#eBlocked').checked);
  const li = (c, t) => `<li class="${c}">${t}</li>`;
  $('#eIssues').innerHTML = lastCheck.errors.map(t => li('err', t)).join('') + lastCheck.warnings.map(t => li('warn', t)).join('') || li('ok', 'Ready to play: bases, points and ore can all be reached.');
}
let toastT = 0;
function toast(t) { const el = $('#etoast'); el.textContent = t; el.classList.remove('gone'); clearTimeout(toastT); toastT = setTimeout(() => el.classList.add('gone'), 3600); }
// after any change: mark unsaved, re-check the map soon, keep a draft
let draftT = 0;
function touched() { state(); clearTimeout(checkT); checkT = setTimeout(check, 400); clearTimeout(draftT); draftT = setTimeout(saveDraft, 800); }

/* ---------- dialogs ---------- */
function dialog(title, html, wire) {
  $('#edlgT').textContent = title; $('#edlgB').innerHTML = html; $('#edlg').classList.remove('gone');
  wire && wire($('#edlgB'));
}
const closeDialog = () => $('#edlg').classList.add('gone');
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
function leaveOk() { return !S.dirty || confirm('This map has unsaved changes. Leave it anyway?'); }
function openDialog() {
  const mine = Object.entries(readMine()).filter(([, m]) => !checkMap(m));
  dialog('Open a map', `<h4>Shipped maps</h4><div class="list">${Object.entries(BUILTIN_MAPS).map(([k, m]) => `<div class="item"><div class="grow"><b>${esc(m.name)}</b><small>${esc(m.blurb)}</small></div><button data-ship="${k}">Edit</button></div>`).join('')}</div>
    <p>Saving a shipped map keeps your version as one of your maps; the original stays as it is. Export it as a game file to replace the original in the game's source.</p>
    <h4>Your maps</h4><div class="list">${mine.length ? mine.map(([id, m]) => `<div class="item"><div class="grow"><b>${esc(m.name)}</b><small>${m.draft ? 'Draft: the map check lists problems · ' : ''}${esc(m.blurb || '')}</small></div><button data-mine="${id}">Open</button><button class="del" data-del="${id}">Delete</button></div>`).join('') : '<p>None yet. Save a map to keep it here.</p>'}</div>`, b => {
    b.addEventListener('click', e => {
      const t = e.target;
      if (t.dataset.ship && leaveOk()) { open(BUILTIN_MAPS[t.dataset.ship], { from: t.dataset.ship }); closeDialog(); }
      if (t.dataset.mine && leaveOk()) { open(readMine()[t.dataset.mine], { id: t.dataset.mine }); closeDialog(); }
      if (t.dataset.del) {
        if (t.dataset.sure !== '1') { t.dataset.sure = '1'; t.textContent = 'Delete it?'; return; }
        const all = readMine(); delete all[t.dataset.del]; writeMine(all);
        if (S.id === t.dataset.del) { S.id = null; S.dirty = true; state(); }
        openDialog();
      }
    });
  });
}
function newDialog() {
  dialog('New map', `<div class="list">
    <div class="item"><div class="grow"><b>Rolling hills</b><small>Gentle mirrored hills, the usual bases, points and ore</small></div><button data-new="hills">Create</button></div>
    <div class="item"><div class="grow"><b>Flat field</b><small>Level ground to shape from scratch</small></div><button data-new="flat">Create</button></div>
    <div class="item"><div class="grow"><b>From a shipped map</b><small>Start from Valley, River crossing or Mountain pass</small></div><button data-new="ship">Choose</button></div></div>`, b => {
    b.addEventListener('click', e => {
      const k = e.target.dataset.new; if (!k) return;
      if (k === 'ship') return openDialog();
      if (!leaveOk()) return;
      open(E.blankMap(k), { mirror: true, dirty: true }); closeDialog();
    });
  });
}
function exportDialog() {
  const key = S.from || slug(S.m.name);
  dialog('Export', `<div class="list">
    <div class="item"><div class="grow"><b>Map file</b><small>A .json file you can share, back up, or import on another browser</small></div><button data-x="json">Download</button></div>
    <div class="item"><div class="grow"><b>Game file</b><small>src/maps/${esc(key)}.js: replaces${S.from ? '' : ' or adds'} a shipped map in the game's source code</small></div><button data-x="js">Download</button></div></div>`, b => {
    b.addEventListener('click', e => {
      const k = e.target.dataset.x; if (!k) return;
      const m = E.mapOf(S);
      if (k === 'json') download(`${slug(m.name)}.spearpoint-map.json`, JSON.stringify(m), 'application/json');
      else download(`${key}.js`, `// ${m.name}: map data (ADR 0050), made in the map editor\nexport default ${JSON.stringify(m)};\n`, 'text/javascript');
      closeDialog();
    });
  });
}
// links that carry the whole map (ADR 0052): one that plays it, one that opens it here. Too long for a Discord message
// (2,000 characters), where the map file does the job instead
async function shareDialog() {
  check();
  if (lastCheck.errors.length) return toast(`Fix the map check before sharing: ${lastCheck.errors[0]}.`);
  S.m.name = ($('#eName').value.trim() || 'Untitled map').slice(0, 32);
  const code = await encodeLink(E.mapOf(S)), base = location.href.split(/[?#]/)[0].replace(/[^/]*$/, '');
  const play = `${base}index.html#map=${code}`, edit = `${base}editor.html#map=${code}`, kb = (play.length / 1024).toFixed(1);
  dialog('Share', `<p>These links carry the whole map (${kb} KB), so whoever opens one gets exactly this map: no upload, no account.</p>
    <div class="list">
    <div class="item"><div class="grow"><b>Play link</b><small>Opens the game on this map</small></div><button data-copy="play">Copy</button></div>
    <div class="item"><div class="grow"><b>Editor link</b><small>Opens this map in the editor, to change or build on it</small></div><button data-copy="edit">Copy</button></div></div>
    ${play.length > 2000 ? '<p>Too long for a Discord message (2,000 characters) or a post on X. There, send the map file instead (Export → Map file): it loads from the game\'s start screen with Load map file.</p>' : ''}`, b => {
    b.addEventListener('click', async e => {
      const k = e.target.dataset.copy; if (!k) return;
      const text = k === 'play' ? play : edit;
      try { await navigator.clipboard.writeText(text); e.target.textContent = 'Copied'; }
      catch (err) { const t = document.createElement('textarea'); t.value = text; document.body.appendChild(t); t.select(); const ok = document.execCommand('copy'); t.remove(); e.target.textContent = ok ? 'Copied' : 'Copy failed'; }
    });
  });
  window.__lastLinks = { play, edit };
}
const slug = s => (String(s || 'map').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'map');
function download(name, text, type) {
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name; document.body.appendChild(a); a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
}
function importFile(file) {
  const r = new FileReader();
  r.onload = () => {
    let m; try { m = JSON.parse(r.result); } catch (e) { return toast('That file isn\'t a map: it isn\'t JSON.'); }
    const err = checkMap(m); if (err) return toast(`That file can't be opened: ${err}.`);
    if (!leaveOk()) return;
    open(m, { dirty: true }); toast(`Imported "${m.name}". Save to keep it.`);
  };
  r.readAsText(file);
}
function save() {
  S.m.name = ($('#eName').value.trim() || 'Untitled map').slice(0, 32); $('#eName').value = S.m.name;
  const m = E.mapOf(S), err = checkMap(m); if (err) { toast(`Can't save: ${err}.`); return false; }
  check(); if (lastCheck.errors.length) m.draft = true;   // a map that can't be played yet stays out of the game's list
  const all = readMine(), id = S.id || E.newId(); all[id] = m;
  if (!writeMine(all)) return false;
  S.id = id; S.dirty = false; state(); saveDraft();
  toast(lastCheck.errors.length ? 'Saved as a draft: it joins the game\'s map list once the map check passes.' : 'Saved. It\'s in the map list on the game\'s start screen.');
  return true;
}
function playTest() {
  check();
  if (lastCheck.errors.length) return toast(`Fix the map check first: ${lastCheck.errors[0]}.`);
  if (!save()) return;
  S.dirty = false; location.href = `index.html?map=custom:${S.id}`;
}

/* ---------- input ---------- */
const cv = renderer.domElement;
let ptr = null, hover = null, stroke = null, drag = null, bridgeStart = null;
const touches = new Map();
let gesture = null;
function ground(e) { const r = cv.getBoundingClientRect(); return VW.groundAt(camera, ((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1); }
cv.addEventListener('contextmenu', e => e.preventDefault());
cv.addEventListener('pointerdown', e => {
  cv.setPointerCapture(e.pointerId);
  if (e.pointerType === 'touch') { touches.set(e.pointerId, { x: e.clientX, y: e.clientY }); if (touches.size === 2) { endStroke(); gesture = gestureState(); return; } }
  if (e.button === 2 || e.button === 1 || (e.button === 0 && e.altKey)) { ptr = { x: e.clientX, y: e.clientY, mode: e.button === 1 || e.shiftKey ? 'pan' : 'turn' }; return; }
  if (e.button !== 0) return;
  const g = ground(e); if (!g) return;
  hover = g;
  const t = E.TOOLS[tool];
  if (tool === 'select') {
    const o = E.pick(S, g.x, g.z); sel = o; VW.showSelection(o);
    if (o) drag = { o, dx: o.x - g.x, dz: o.z - g.z, moved: false, tw: E.twin(S, o) };
    return;
  }
  if (tool === 'bridge') {
    if (!bridgeStart) { bridgeStart = g; return; }
    E.snapshot(S);
    if (E.place(S, 'bridge', 0, 0, { x0: bridgeStart.x, z0: bridgeStart.z, x1: g.x, z1: g.z })) { VW.refreshBridges(); VW.refreshObjects(); touched(); }
    else { S.undo.pop(); toast('A bridge needs to be at least 8 m long.'); }
    bridgeStart = null; VW.showLine(null); return;
  }
  E.snapshot(S);
  if (t.brush) { stroke = { x: g.x, z: g.z, target: S.T.hgt(g.x, g.z), acc: 0, any: false }; return; }
  if (E.place(S, tool, g.x, g.z)) { VW.refreshObjects(); touched(); }
  else S.undo.pop();
});
cv.addEventListener('pointermove', e => {
  if (e.pointerType === 'touch' && touches.has(e.pointerId)) { touches.set(e.pointerId, { x: e.clientX, y: e.clientY }); if (gesture) { applyGesture(); return; } }
  if (ptr) {
    const dx = e.clientX - ptr.x, dy = e.clientY - ptr.y; ptr.x = e.clientX; ptr.y = e.clientY;
    if (ptr.mode === 'turn') { VW.cam.yaw -= dx * 0.005; VW.cam.pitch = clamp(VW.cam.pitch + dy * 0.004, 0.25, 1.45); }
    else pan(-dx, -dy);
    return;
  }
  const g = ground(e); hover = g;
  if (g) $('#eCoord').textContent = `x ${g.x.toFixed(0)}  z ${g.z.toFixed(0)}  height ${S.T.hgt(g.x, g.z).toFixed(1)} m${S.T.terrainBlocked(g.x, g.z) ? '  · impassable' : S.T.level !== null && S.T.wetAt(g.x, g.z) && S.T.hgt(g.x, g.z) < S.T.level ? '  · ford' : ''}`;
  if (stroke && g) { stroke.x = g.x; stroke.z = g.z; }
  if (drag && g) {
    if (!drag.moved) { E.snapshot(S); drag.moved = true; }
    E.moveTo(S, drag.o, g.x + drag.dx, g.z + drag.dz, drag.tw);
    const o = E.objects(S).find(q => q.kind === drag.o.kind && q.i === drag.o.i); sel = o; VW.showSelection(o);
    if (drag.o.kind === 'bridge') VW.refreshBridges();
    VW.refreshObjects(); touched();
  }
  if (bridgeStart && g) VW.showLine(bridgeStart, g);
});
function pointerUp(e) {
  touches.delete(e.pointerId); if (touches.size < 2) gesture = null;
  if (ptr) { ptr = null; return; }
  if (drag) {
    if (drag.moved && E.levelUnder(S, drag.o)) { VW.refreshGround(); VW.refreshWaterMesh(); VW.refreshBridges(); VW.refreshObjects(); touched(); }
    drag = null;
  }
  endStroke();
}
cv.addEventListener('pointerup', pointerUp);
cv.addEventListener('pointercancel', pointerUp);
cv.addEventListener('wheel', e => { e.preventDefault(); VW.cam.dist = clamp(VW.cam.dist * Math.exp(e.deltaY * 0.0012), 25, 520); }, { passive: false });
function endStroke() {
  if (!stroke) return;
  if (!stroke.any) S.undo.pop();
  else { VW.refreshWaterMesh(); VW.refreshBridges(); VW.refreshObjects(); touched(); }
  stroke = null;
}
// one step of the held brush
let waterT = 0;
function applyStroke(dt) {
  if (!stroke) return;
  const R = brushR();
  if (tool === 'trees') { stroke.acc += dt; if (stroke.acc > 0.09) { stroke.acc = 0; if (E.plant(S, stroke.x, stroke.z, R)) { stroke.any = true; VW.refreshObjects(); } } return; }
  if (tool === 'erase') { if (E.eraseScenery(S, stroke.x, stroke.z, R)) { stroke.any = true; VW.refreshObjects(); } return; }
  const span = E.brush(S, tool, stroke.x, stroke.z, R, strength(), dt, stroke.target);
  if (!span) return;
  stroke.any = true; S.dirty = true; S.version++;
  VW.refreshGround(span);
  if ((tool === 'water' || tool === 'dry' || S.T.level !== null) && performance.now() - waterT > 150) { waterT = performance.now(); VW.refreshWaterMesh(); }
}
// move the view: px pixels to the right on screen, py down
function pan(px, py) {
  const k = VW.cam.dist * 0.0016, fx = Math.sin(VW.cam.yaw), fz = Math.cos(VW.cam.yaw), rx = -fz, rz = fx;
  VW.cam.x = clamp(VW.cam.x + (rx * px - fx * py) * k, -240, 240);
  VW.cam.z = clamp(VW.cam.z + (rz * px - fz * py) * k, -240, 240);
}
function gestureState() { const [a, b] = [...touches.values()]; return { cx: (a.x + b.x) / 2, cy: (a.y + b.y) / 2, d: Math.hypot(a.x - b.x, a.y - b.y) }; }
function applyGesture() {
  const n = gestureState(); pan(-(n.cx - gesture.cx), -(n.cy - gesture.cy));
  VW.cam.dist = clamp(VW.cam.dist * gesture.d / Math.max(20, n.d), 25, 520); gesture = n;
}
const keys = new Set();
const typing = () => ['INPUT', 'TEXTAREA'].includes(document.activeElement && document.activeElement.tagName) && document.activeElement.type !== 'range' && document.activeElement.type !== 'checkbox';
addEventListener('keydown', e => {
  if (!$('#edlg').classList.contains('gone')) { if (e.key === 'Escape') closeDialog(); return; }
  if (typing()) { if (e.key === 'Escape' || e.key === 'Enter') document.activeElement.blur(); return; }
  const k = e.key.length === 1 ? e.key.toUpperCase() : e.key;
  if ((e.ctrlKey || e.metaKey) && k === 'Z') { e.preventDefault(); doUndo(e.shiftKey); return; }
  if ((e.ctrlKey || e.metaKey) && k === 'Y') { e.preventDefault(); doUndo(true); return; }
  if ((e.ctrlKey || e.metaKey) && k === 'S') { e.preventDefault(); save(); return; }
  if (e.ctrlKey || e.metaKey) return;
  if (k === 'Delete' || k === 'Backspace') { if (sel) { E.snapshot(S); if (E.remove(S, sel)) { sel = null; VW.showSelection(null); VW.refreshBridges(); VW.refreshObjects(); touched(); } else { S.undo.pop(); toast('Bases and capture points can be moved but not removed, and a map keeps at least two ore fields.'); } } return; }
  if (k === 'R' && sel && sel.kind === 'bags') { E.snapshot(S); E.turn(S, sel, e.shiftKey ? -Math.PI / 6 : Math.PI / 6); VW.refreshObjects(); touched(); return; }
  if (k === 'M') { $('#eMirror').checked = !$('#eMirror').checked; mirror(); return; }
  if (k === 'P') { $('#eBlocked').checked = !$('#eBlocked').checked; check(); return; }
  if (k === '[' || k === ']') { $('#eSize').value = +$('#eSize').value + (k === ']' ? 2 : -2); $('#eSizeV').textContent = brushR() + ' m'; return; }
  if (k === 'Escape') { bridgeStart = null; VW.showLine(null); sel = null; VW.showSelection(null); return; }
  const t = Object.entries(E.TOOLS).find(([, v]) => v.key === k);
  if (t) { setTool(t[0]); return; }
  keys.add(k);
});
addEventListener('keyup', e => keys.delete(e.key.length === 1 ? e.key.toUpperCase() : e.key));
addEventListener('blur', () => keys.clear());
function doUndo(re) {
  if (!(re ? E.redo(S) : E.undo(S))) return;
  sel = null; VW.showSelection(null);
  $('#eName').value = S.m.name || ''; VW.refreshAll(); touched();
}
function mirror() {
  E.snapshot(S); E.toggleMirror(S, $('#eMirror').checked); VW.refreshObjects(); VW.refreshGround(); touched(); setTool(tool);
  if (S.mirror && !E.isMirrored(S)) toast('Mirroring is on for new edits. What\'s already on the map stays as it is.');
}

/* ---------- wiring ---------- */
$('#eSize').addEventListener('input', () => { $('#eSizeV').textContent = brushR() + ' m'; });
$('#eStr').addEventListener('input', () => { $('#eStrV').textContent = Math.round(strength() * 100) + '%'; });
let levelSnap = false;
$('#eLevel').addEventListener('input', () => { if (!levelSnap) { E.snapshot(S); levelSnap = true; } E.setWaterLevel(S, +$('#eLevel').value); showLevel(); VW.refreshGround(); VW.refreshWaterMesh(); E.changed(S); touched(); });
$('#eLevel').addEventListener('change', () => { levelSnap = false; });
$('#eMirror').addEventListener('change', mirror);
$('#ePads').addEventListener('change', () => { S.levelPads = $('#ePads').checked; });
$('#eBlocked').addEventListener('change', check);
$('#eName').addEventListener('input', () => { S.m.name = $('#eName').value; E.changed(S); touched(); });
$('#eBlurb').addEventListener('input', () => { S.m.blurb = $('#eBlurb').value; E.changed(S); touched(); });
$('#eNew').addEventListener('click', newDialog);
$('#eOpen').addEventListener('click', openDialog);
$('#eSave').addEventListener('click', save);
$('#eUndo').addEventListener('click', () => doUndo(false));
$('#eRedo').addEventListener('click', () => doUndo(true));
$('#eShare').addEventListener('click', shareDialog);
$('#eExport').addEventListener('click', exportDialog);
$('#eImport').addEventListener('click', () => $('#eFile').click());
$('#eFile').addEventListener('change', e => { const f = e.target.files[0]; if (f) importFile(f); e.target.value = ''; });
$('#ePlay').addEventListener('click', playTest);
$('#edlgX').addEventListener('click', closeDialog);
$('#edlg').addEventListener('click', e => { if (e.target.id === 'edlg') closeDialog(); });
addEventListener('beforeunload', e => { if (S && S.dirty) { saveDraft(); e.preventDefault(); e.returnValue = ''; } });

/* ---------- loop ---------- */
$('#app').appendChild(renderer.domElement);
scene.fog.near = 500; scene.fog.far = 1300;
resize(); addEventListener('resize', () => resize());
buildTools(); boot(); setTool('select');
let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  const sp = VW.cam.dist * 0.9 * dt;
  if (keys.has('W') || keys.has('ArrowUp')) pan(0, -sp / (VW.cam.dist * 0.0016));
  if (keys.has('S') || keys.has('ArrowDown')) pan(0, sp / (VW.cam.dist * 0.0016));
  if (keys.has('A') || keys.has('ArrowLeft')) pan(-sp / (VW.cam.dist * 0.0016), 0);
  if (keys.has('D') || keys.has('ArrowRight')) pan(sp / (VW.cam.dist * 0.0016), 0);
  if (keys.has('Q')) VW.cam.yaw += dt * 1.4;
  if (keys.has('E')) VW.cam.yaw -= dt * 1.4;
  applyStroke(dt);
  const t = E.TOOLS[tool];
  VW.showBrush(hover ? hover.x : 0, hover ? hover.z : 0, brushR(), !!(t.brush && hover), S.mirror);
  VW.placeCamera(camera, sun, SUN); sky.position.copy(camera.position); setShadow(clamp(VW.cam.dist * 0.75, 70, 260));
  renderer.render(scene, camera);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
// for tests
window.__editor = { get S() { return S; }, E, VW, open, save, check: () => (check(), lastCheck), setTool, readMine };
window.__ecam = camera; window.__ethree = THREE;
