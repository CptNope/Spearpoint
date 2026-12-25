// Map editor (ADR 0051): the page, its panels, mouse/touch/keyboard input, saving, files and play-testing. Edits
// themselves are in edit.js; drawing is in view.js.
import { THREE, renderer, scene, camera, sun, SUN, sky, resize, setShadow, clamp } from '../engine.js';
import { BUILTIN_MAPS, CUSTOM_MAPS_KEY, LINKED, LINK_ERROR } from '../config.js';
import { checkMap, encodeLink, SIZES } from '../mapdata.js';
import * as E from './edit.js';
import * as VW from './view.js';

const $ = s => document.querySelector(s);
// unsaved work: a draft per browser tab (sessionStorage remembers the tab across reloads), so two editor tabs never
// overwrite each other's work; drafts from other tabs or earlier visits can be recovered from Open
const DRAFTS_KEY = 'spearpoint.editor.drafts', OLD_DRAFT_KEY = 'spearpoint.editor.draft';
const TAB = (() => { try { return sessionStorage.getItem('spearpoint.editor.tab') || (sessionStorage.setItem('spearpoint.editor.tab', E.newId()), sessionStorage.getItem('spearpoint.editor.tab')); } catch (e) { return E.newId(); } })();
let S = null, tool = 'select', sels = [], draftOk = true, otherTab = false, clip = null, gridStep = 0;
const prim = () => sels[0] || null;
// every handler runs guarded: if an edit throws part-way, the map goes back to how it was before that edit (its undo
// step), the tools reset, a draft is kept, and you're told. The editor keeps running either way
const errors = (window.__editorErrors = []);
function recover(e, before) {
  console.error(e); errors.push(String(e && e.message || e));
  stroke = null; drag = null; ptr = null; bridgeStart = null;
  if (!S) return;
  let undone = false;
  const broken = () => { const m = E.mapOf(S); return !!checkMap(m) || S.T.G.some(v => !Number.isFinite(v)); };
  try {
    if ((before !== undefined && S.undo.length > before) || broken()) { if (E.undo(S)) { S.redo.pop(); undone = true; } }
    VW.refreshAll(); VW.showLine(null); select([]); VW.showBox(null);
  } catch (e2) { console.error(e2); }
  toast(undone ? `That edit hit a problem and was undone (${errors[errors.length - 1]}). Your map is as it was before it.` : `Something went wrong (${errors[errors.length - 1]}), but your map wasn't changed.`);
  try { saveDraft(); } catch (e3) { /* storage */ }
}
const guard = fn => function (...a) {
  const before = S ? S.undo.length : undefined;
  try { const r = fn.apply(this, a); if (r && typeof r.catch === 'function') r.catch(e => recover(e, before)); return r; } catch (e) { recover(e, before); }
};
const on = (el, ev, fn, o) => el.addEventListener(ev, guard(fn), o);
on(window, 'error', e => { if (!errors.length || errors[errors.length - 1] !== String(e.message)) { errors.push(String(e.message)); try { saveDraft(); } catch (x) { /* storage */ } } });

/* ---------- storage: players' maps live in the browser (config.js lists them in the game) ---------- */
const readJSON = k => { try { const v = JSON.parse(localStorage.getItem(k) || '{}'); return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; } catch (e) { return {}; } };
const readMine = () => readJSON(CUSTOM_MAPS_KEY);
function writeMine(all) {
  try { localStorage.setItem(CUSTOM_MAPS_KEY, JSON.stringify(all)); return true; }
  catch (e) { toast('The browser is out of room for maps: delete one you don\'t need, or export it to a file first.'); return false; }
}
const readDrafts = () => { const d = readJSON(DRAFTS_KEY); for (const [k, v] of Object.entries(d)) if (!v || checkMap(v.map)) delete d[k]; return d; };
function writeDrafts(d) {
  // keep this tab's and the six most recent others; an older clean one is just a copy of a saved map
  const keep = Object.entries(d).sort((a, b) => b[1].time - a[1].time).filter(([k, v], i) => k === TAB || (i < 7 && (v.dirty || Date.now() - v.time < 864e5)));
  localStorage.setItem(DRAFTS_KEY, JSON.stringify(Object.fromEntries(keep)));
}
function saveDraft() {
  if (!S) return;
  const d = readDrafts(); d[TAB] = { map: E.mapOf(S), id: S.id, from: S.from, dirty: S.dirty, rev: S.rev, sym: S.sym, time: Date.now() };
  try { writeDrafts(d); draftOk = true; }
  catch (e) {   // full: drop other tabs' clean drafts and try once more
    for (const [k, v] of Object.entries(d)) if (k !== TAB && !v.dirty) delete d[k];
    try { writeDrafts(d); draftOk = true; } catch (e2) { draftOk = false; }
  }
  state();
}
const dropDraft = k => { const d = readDrafts(); delete d[k]; try { writeDrafts(d); } catch (e) { /* nothing to free */ } };
// unsaved work from other tabs or earlier visits
const otherDrafts = () => Object.entries(readDrafts()).filter(([k, v]) => k !== TAB && v.dirty).sort((a, b) => b[1].time - a[1].time);

/* ---------- opening maps ---------- */
function open(map, opts = {}) {
  S = E.openMap(map, opts); sels = []; bridgeStart = null;
  VW.makeView(S);
  $('#eName').value = S.m.name || ''; $('#eBlurb').value = S.m.blurb || '';
  if (opts.sym) E.setSymmetry(S, opts.sym); else if (opts.mirror !== undefined) E.toggleMirror(S, opts.mirror);   // otherwise whatever the map already follows
  $('#eSym').value = S.sym;
  $('#eLevel').value = S.waterLevel; showLevel(); poolSig = ''; showPools();
  if (opts.dirty) S.dirty = true;
  if (opts.rev !== undefined) S.rev = opts.rev;
  otherTab = false;
  VW.showSelection(null); VW.showLine(null);
  S.paint = +$('#ePaint').value; S.plateauRise = +$('#eRise').value; S.cliffEdges = $('#eCliffEdges').checked;
  check(); state(); saveDraft(); VW.showGrid(gridStep); select([]);
  VW.cam.x = clamp(VW.cam.x, -S.T.HALF, S.T.HALF); VW.cam.z = clamp(VW.cam.z, -S.T.HALF, S.T.HALF); VW.cam.dist = Math.min(VW.cam.dist, S.T.SIZE * 0.85);
}
function boot() {
  const q = new URLSearchParams(location.search), key = q.get('map');
  // the single draft of earlier versions becomes an unsaved draft like any other
  try { const old = JSON.parse(localStorage.getItem(OLD_DRAFT_KEY) || 'null'); if (old && !checkMap(old.map)) { const d = readDrafts(); d['old'] = { ...old, time: Date.now() - 1 }; writeDrafts(d); } localStorage.removeItem(OLD_DRAFT_KEY); } catch (e) { /* nothing to carry over */ }
  const others = otherDrafts().length;
  if (others) setTimeout(() => toast(`${others === 1 ? 'A map' : others + ' maps'} with unsaved changes from another tab or an earlier visit can be recovered: Open → Unsaved work.`), 0);
  // a map link (ADR 0052) opens as a new, unsaved map
  if (LINKED) { open(LINKED.map, { dirty: true }); try { history.replaceState(null, '', location.pathname); } catch (e) { /* cosmetic */ } toast(`Opened "${LINKED.map.name}" from a link. Save it to keep it.`); return; }
  if (LINK_ERROR) setTimeout(() => toast(`That map link couldn't be opened: ${LINK_ERROR}.`), 0);
  // this tab's own draft comes back on a reload, unless it was clean and another map was asked for
  const mine = readDrafts()[TAB];
  if (mine && (mine.dirty || !key)) { open(mine.map, { id: mine.id, from: mine.from, dirty: mine.dirty, rev: mine.rev, sym: mine.sym }); return; }
  if (key && key in BUILTIN_MAPS) return open(BUILTIN_MAPS[key], { from: key });
  if (key && key.startsWith('custom:')) { const m = readMine()[key.slice(7)]; if (m && !checkMap(m)) return open(m, { id: key.slice(7) }); }
  open(E.blankMap('hills'), { dirty: false });
}
// another tab saved, changed or deleted the map this tab is editing
on(window, 'storage', e => {
  if (e.key !== CUSTOM_MAPS_KEY || !S || !S.id) return;
  const m = readMine()[S.id], was = otherTab;
  otherTab = !m || (m.rev || 0) !== S.rev;
  if (otherTab && !was) toast(m ? `"${m.name}" was just saved in another tab. Saving here will ask before replacing it.` : 'This map was deleted in another tab. Saving here keeps it.');
  state();
});

/* ---------- the panels ---------- */
function buildTools() {
  const box = $('#etools'); let group = '';
  for (const [k, t] of Object.entries(E.TOOLS)) {
    if (t.group !== group) { group = t.group; box.insertAdjacentHTML('beforeend', `<h4>${group}</h4>`); }
    box.insertAdjacentHTML('beforeend', `<button data-tool="${k}" title="${t.help.replace(/"/g, '&quot;')}">${t.name}<kbd>${t.key}</kbd></button>`);
  }
  on(box, 'click', e => { const b = e.target.closest('[data-tool]'); if (b) setTool(b.dataset.tool); });
}
function setTool(k) {
  tool = k; bridgeStart = null; VW.showLine(null);
  document.querySelectorAll('#etools [data-tool]').forEach(b => b.classList.toggle('on', b.dataset.tool === k));
  const t = E.TOOLS[k];
  $('#eopts').classList.toggle('nobrush', !t.brush);
  document.querySelector('.strengthrow').classList.toggle('gone', !['raise', 'lower', 'smooth', 'flatten', 'roughen', 'plateau'].includes(k));
  $('#ePaintRow').classList.toggle('gone', k !== 'paint'); $('#ePlateauRow').classList.toggle('gone', k !== 'plateau');
  if (k === 'ramp') $('#eopts').classList.remove('nobrush');   // a ramp is as wide as the brush
  $('#eHelp').textContent = t.help + (S && S.mirror && k !== 'select' ? ` Copied to its twin spot (${E.SYMS[S.sym].name.toLowerCase()}).` : '');
  if (k !== 'select') select([]);
  VW.showBox(null); regionStart = null;
}
const brushR = () => +$('#eSize').value, strength = () => +$('#eStr').value;
function showLevel() { const v = +$('#eLevel').value; $('#eLevelV').textContent = (v < 0 ? '−' : '') + Math.abs(v) + ' m'; }
// the water levels to pick from (rebuilt only when they change)
let poolSig = '';
function showPools() {
  if (!S) return; S.T.compactLevels();
  const m = v => (v < 0 ? '−' : '') + Math.abs(v) + ' m', sig = S.T.levels.join(',') + '|' + E.pickedLevel(S), sel = $('#ePool');
  if (sig === poolSig) return; poolSig = sig;
  sel.innerHTML = S.T.levels.map((v, k) => `<option value="${k}">Level ${k + 1}: ${m(v)}</option>`).join('') + `<option value="-1">${S.T.levels.length >= 8 ? 'New level (the map has 8)' : 'New level'}</option>`;
  sel.value = String(E.pickedLevel(S));
}
function state() {
  if (!S) return;
  showPools();
  const st = $('#eState');
  st.textContent = (S.dirty ? 'Unsaved' : S.id ? 'Saved in this browser' : S.from ? 'Shipped map: save to keep a copy' : '')
    + (otherTab ? ' · changed in another tab' : '') + (!draftOk && S.dirty ? ' · no backup: browser storage is full' : '');
  st.classList.toggle('unsaved', S.dirty || otherTab || !draftOk);
  $('#eUndo').disabled = !S.undo.length; $('#eRedo').disabled = !S.redo.length;
}
let checkT = 0, lastCheck = { errors: [], warnings: [] };
function check() {
  lastCheck = E.validate(S);
  VW.showBlocked(S.clr, E.FIT, $('#eBlocked').checked);
  const li = (c, t) => `<li class="${c}">${esc(t)}</li>`;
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
  const mine = Object.entries(readMine()).filter(([, m]) => !checkMap(m)).sort((a, b) => (b[1].saved || 0) - (a[1].saved || 0)), drafts = otherDrafts();
  const kb = k => { try { return ((localStorage.getItem(k) || '').length * 2) / 1024; } catch (e) { return 0; } }, used = kb(CUSTOM_MAPS_KEY) + kb(DRAFTS_KEY);
  const when = t => t ? new Date(t).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : '';
  dialog('Open a map', (drafts.length ? `<h4>Unsaved work</h4><div class="list">${drafts.map(([k, d]) => `<div class="item"><div class="grow"><b>${esc(d.map.name)}</b><small>Unsaved changes from another tab or an earlier visit · ${when(d.time)}</small></div><button data-rec="${esc(k)}">Recover</button><button class="del" data-drop="${esc(k)}">Discard</button></div>`).join('')}</div>` : '')
    + `<h4>Shipped maps</h4><div class="list">${Object.entries(BUILTIN_MAPS).map(([k, m]) => `<div class="item"><div class="grow"><b>${esc(m.name)}</b><small>${esc(m.blurb)}</small></div><button data-ship="${k}">Edit</button></div>`).join('')}</div>
    <p>Saving a shipped map keeps your version as one of your maps; the original stays as it is. Export it as a game file to replace the original in the game's source.</p>
    <h4>Your maps</h4><div class="list">${mine.length ? mine.map(([id, m]) => `<div class="item"><div class="grow"><b>${esc(m.name)}</b><small>${m.draft ? 'Draft: the map check lists problems · ' : ''}${m.saved ? 'Saved ' + when(m.saved) + ' · ' : ''}${esc(m.blurb || '')}</small></div><button data-mine="${esc(id)}">Open</button><button class="del" data-del="${esc(id)}">Delete</button></div>`).join('') : '<p>None yet. Save a map to keep it here.</p>'}</div>
    <p>Your maps and unsaved work take ${used < 1024 ? Math.ceil(used) + ' KB' : (used / 1024).toFixed(1) + ' MB'} of this browser's storage. Browsers keep about 5 MB per site, roughly a hundred maps; export maps you want to keep safe as files.</p>`, b => {
    on(b, 'click', e => {
      const t = e.target;
      if (t.dataset.rec && leaveOk()) { const d = readDrafts()[t.dataset.rec]; if (d) { open(d.map, { id: d.id, from: d.from, dirty: true, rev: d.rev, sym: d.sym }); dropDraft(t.dataset.rec); saveDraft(); } closeDialog(); }
      if (t.dataset.drop) { if (t.dataset.sure !== '1') { t.dataset.sure = '1'; t.textContent = 'Discard it?'; return; } dropDraft(t.dataset.drop); openDialog(); }
      if (t.dataset.ship && leaveOk()) { open(BUILTIN_MAPS[t.dataset.ship], { from: t.dataset.ship }); closeDialog(); }
      if (t.dataset.mine && leaveOk()) { const m = readMine()[t.dataset.mine]; if (m && !checkMap(m)) open(m, { id: t.dataset.mine }); else toast('That map is gone or damaged: it may have been deleted in another tab.'); closeDialog(); }
      if (t.dataset.del) {
        if (t.dataset.sure !== '1') { t.dataset.sure = '1'; t.textContent = 'Delete it?'; return; }
        const all = readMine(); delete all[t.dataset.del]; writeMine(all);
        if (S.id === t.dataset.del) { S.id = null; S.rev = 0; S.dirty = true; state(); }
        openDialog();
      }
    });
  });
}
function newDialog() {
  const sizes = Object.entries(SIZES).map(([k, z]) => `<label><input type="radio" name="nsize" value="${k}"${k === 'standard' ? ' checked' : ''}> ${z.name}</label>`).join('');
  dialog('New map', `<h4>Size</h4><div class="sizes">${sizes}</div><p>Small maps make short, close matches; large ones leave room to manoeuvre. The size is fixed once the map is made.</p><div class="list">
    <div class="item"><div class="grow"><b>Rolling hills</b><small>Gentle hills, the usual bases, points and ore</small></div><button data-new="hills">Create</button></div>
    <div class="item"><div class="grow"><b>Flat field</b><small>Level ground to shape from scratch</small></div><button data-new="flat">Create</button></div>
    <div class="item"><div class="grow"><b>From a shipped map</b><small>Start from Valley, River crossing or Mountain pass (standard size)</small></div><button data-new="ship">Choose</button></div></div>`, b => {
    on(b, 'click', e => {
      const k = e.target.dataset.new; if (!k) return;
      if (k === 'ship') return openDialog();
      if (!leaveOk()) return;
      const size = (b.querySelector('input[name=nsize]:checked') || {}).value || 'standard';
      open(E.blankMap(k, size), { mirror: true, dirty: true }); closeDialog(); VW.cam.x = 0; VW.cam.z = 0; VW.cam.dist = S.T.SIZE * 0.75;
    });
  });
}
function exportDialog() {
  const key = S.from || slug(S.m.name);
  dialog('Export', `<div class="list">
    <div class="item"><div class="grow"><b>Map file</b><small>A .json file you can share, back up, or import on another browser</small></div><button data-x="json">Download</button></div>
    <div class="item"><div class="grow"><b>Game file</b><small>src/maps/${esc(key)}.js: replaces${S.from ? '' : ' or adds'} a shipped map in the game's source code</small></div><button data-x="js">Download</button></div></div>`, b => {
    on(b, 'click', e => {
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
  const code = await encodeLink(E.mapOf(S));
  // inside itch.io's frame the address belongs to one upload and stops working after the next, so links go to the site
  const base = /(^|\.)itch\.(io|zone)$/.test(location.hostname) ? 'https://cptnope.github.io/Spearpoint/' : location.href.split(/[?#]/)[0].replace(/[^/]*$/, '');
  const play = `${base}index.html#map=${code}`, edit = `${base}editor.html#map=${code}`, kb = (play.length / 1024).toFixed(1);
  dialog('Share', `<p>These links carry the whole map (${kb} KB), so whoever opens one gets exactly this map: no upload, no account.</p>
    <div class="list">
    <div class="item"><div class="grow"><b>Play link</b><small>Opens the game on this map</small></div><button data-copy="play">Copy</button></div>
    <div class="item"><div class="grow"><b>Editor link</b><small>Opens this map in the editor, to change or build on it</small></div><button data-copy="edit">Copy</button></div></div>
    ${play.length > 2000 ? '<p>Too long for a Discord message (2,000 characters) or a post on X. There, send the map file instead (Export → Map file): it loads from the game\'s start screen with Load map file.</p>' : ''}`, b => {
    on(b, 'click', async e => {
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
// saving: the map goes into your maps with a revision number. If another tab saved it since this tab opened it, you
// choose: replace that version, keep both (this one as a copy), or cancel
function save(force) {
  S.m.name = ($('#eName').value.trim() || 'Untitled map').slice(0, 32); $('#eName').value = S.m.name;
  const m = E.mapOf(S), err = checkMap(m); if (err) { toast(`Can't save: ${err}.`); return false; }
  check(); if (lastCheck.errors.length) m.draft = true;   // a map that can't be played yet stays out of the game's list
  const all = readMine(), theirs = S.id && all[S.id];
  if (theirs && (theirs.rev || 0) !== S.rev && !force) {
    dialog('Save over the other version?', `<p>"${esc(theirs.name)}" was saved in another tab or window after you opened it here. Saving now would replace that version.</p>
      <div class="list"><div class="item"><div class="grow"><b>Replace it</b><small>Keep only what's in this tab</small></div><button data-c="over">Replace</button></div>
      <div class="item"><div class="grow"><b>Keep both</b><small>Save this one as a copy, named "${esc(S.m.name)} (copy)"</small></div><button data-c="copy">Save a copy</button></div></div>`, b => {
      on(b, 'click', e => {
        const c = e.target.dataset.c; if (!c) return; closeDialog();
        if (c === 'copy') { S.id = null; S.rev = 0; $('#eName').value = `${S.m.name} (copy)`.slice(0, 32); }
        save(true);
      });
    });
    return false;
  }
  const id = S.id || E.newId(); m.rev = (theirs ? theirs.rev || 0 : S.rev) + 1; m.saved = Date.now(); all[id] = m;
  if (!writeMine(all)) return false;
  S.id = id; S.rev = m.rev; S.dirty = false; otherTab = false; state(); saveDraft();
  toast(lastCheck.errors.length ? 'Saved as a draft: it joins the game\'s map list once the map check passes.' : 'Saved. It\'s in the map list on the game\'s start screen.');
  return true;
}
function playTest() {
  check();
  if (lastCheck.errors.length) return toast(`Fix the map check first: ${lastCheck.errors[0]}.`);
  if (!save()) return;
  S.dirty = false; location.href = `index.html?map=custom:${S.id}`;
}

/* ---------- precise editing (ADR 0054) ---------- */
// the selection: rings under every object, and the properties panel for one, or a summary for several
function select(list) { sels = list.filter(Boolean); reselect(); showProps(); }
function reselect() { const all = E.objects(S); sels = sels.map(o => all.find(q => q.kind === o.kind && q.i === o.i)).filter(Boolean); VW.showSelections(sels); }
const NAMES = { base: 'Base', point: 'Capture point', ore: 'Ore field', bags: 'Sandbag arc', rocks: 'Rock', trees: 'Tree', bridge: 'Bridge', vs2base: '1v2 base', vs2ore: '1v2 ore field' };
const LABELS = { x: 'East–west (x)', z: 'North–south (z)', x0: 'Start x', z0: 'Start z', x1: 'End x', z1: 'End z', w: 'Half-width (m)', face: 'Facing (°)', s: 'Size', turn: 'Turn (°)' };
function showProps() {
  const box = $('#eProps'); if (!box) return;
  if (!sels.length) { box.classList.add('gone'); box.innerHTML = ''; return; }
  box.classList.remove('gone');
  if (sels.length > 1) {
    const counts = {}; for (const o of sels) counts[NAMES[o.kind]] = (counts[NAMES[o.kind]] || 0) + 1;
    box.innerHTML = `<h3>${sels.length} selected</h3><p class="sub">${esc(Object.entries(counts).map(([k, n]) => `${n} ${k.toLowerCase()}${n > 1 ? 's' : ''}`).join(', '))}</p>
      <p class="sub">Drag any of them to move them together, or nudge with the arrow keys (Shift: 10 m). Ctrl+C copies, Ctrl+X cuts.</p><button data-act="del">Delete</button>`;
    return;
  }
  const o = prim(), p = E.props(S, o), name = o.kind === 'point' ? `Capture point ${S.m.points[o.i].n}` : o.kind === 'base' ? `Base ${o.i + 1}` : NAMES[o.kind];
  const tw = E.twin(S, o);
  box.innerHTML = `<h3>${esc(name)}</h3>${tw ? '<p class="sub">Its twin follows.</p>' : ''}<div class="fields">${Object.entries(p).map(([k, v]) => `<label>${LABELS[k]}<input type="number" step="${k === 'face' || k === 'turn' ? 5 : k === 's' ? 0.1 : 1}" data-p="${k}" value="${v}"></label>`).join('')}</div>`
    + (['ore', 'bags', 'rocks', 'trees', 'bridge'].includes(o.kind) ? '<button data-act="del">Delete</button>' : '');
}
function setFromPanel(k, v) {
  const o = prim(); if (!o) return;
  E.snapshot(S);
  if (!E.setProp(S, o, k, v)) { S.undo.pop(); toast(k.startsWith('x') || k.startsWith('z') ? 'A bridge is 8–200 m long and stays on the map.' : 'That value isn\'t allowed here.'); showProps(); return; }
  if (['base', 'point', 'vs2base'].includes(o.kind)) E.levelUnder(S, o);
  reselect(); VW.refreshAll(); touched(); showProps();
}
function deleteSelection() {
  E.snapshot(S);
  const n = E.removeGroup(S, sels);
  if (!n) { S.undo.pop(); toast('Bases and capture points can be moved but not removed, and a map keeps at least two ore fields.'); return; }
  select([]); VW.refreshBridges(); VW.refreshObjects(); touched();
}
function nudge(dx, dz) { E.snapshot(S); E.moveGroup(S, sels, E.startOf(S, sels), dx, dz); reselect(); VW.refreshBridges(); VW.refreshObjects(); touched(); showProps(); }
function pasteAt(g) {
  if (!clip) return toast('Nothing copied yet: select objects and press Ctrl+C, or use Copy region.');
  if (!g) return toast('Point at the ground where it should go, then press Ctrl+V.');
  const p = snapped(g, {}); E.snapshot(S);
  const n = E.paste(S, clip, p.x, p.z);
  if (!n && !clip.terrain) { S.undo.pop(); return toast('Nothing fitted there: too close to the edge, or the map is full.'); }
  VW.refreshAll(); touched(); toast(`Pasted ${clip.terrain ? 'the region' : n + ' object' + (n > 1 ? 's' : '')}${S.mirror ? ', and at the twin spot' : ''}.`);
}
// the grid: positions snap to it while it's shown (hold Ctrl to place freely)
const snapped = (g, e) => gridStep && !(e && (e.ctrlKey || e.metaKey)) ? { ...g, x: E.snap(g.x, gridStep), z: E.snap(g.z, gridStep) } : g;
// box-select: a rectangle drawn over the view while Shift-dragging
let boxSel = null, regionStart = null;
function drawBoxSel() {
  const el = $('#eBoxSel'); if (!boxSel) { el.classList.add('gone'); return; }
  const r = cv.getBoundingClientRect(), b = boxSel;
  Object.assign(el.style, { left: r.left + Math.min(b.x0, b.x1) + 'px', top: r.top + Math.min(b.y0, b.y1) + 'px', width: Math.abs(b.x1 - b.x0) + 'px', height: Math.abs(b.y1 - b.y0) + 'px' }); el.classList.remove('gone');
}
// the top-down view (F): straight down, north up; F again goes back
let lastPitch = null;
function topView() {
  if (lastPitch === null) { lastPitch = VW.cam.pitch; VW.cam.pitch = 1.5699; VW.cam.yaw = 0; toast('Top-down view: F goes back.'); }
  else { VW.cam.pitch = lastPitch; lastPitch = null; }
  $('#eTop').classList.toggle('on', lastPitch !== null);
}

/* ---------- input ---------- */
const cv = renderer.domElement;
let ptr = null, hover = null, stroke = null, drag = null, bridgeStart = null;
const touches = new Map();
let gesture = null;
function ground(e) { const r = cv.getBoundingClientRect(); return VW.groundAt(camera, ((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1); }
on(cv, 'contextmenu', e => e.preventDefault());
on(cv, 'pointerdown', e => {
  cv.setPointerCapture(e.pointerId);
  if (e.pointerType === 'touch') { touches.set(e.pointerId, { x: e.clientX, y: e.clientY }); if (touches.size === 2) { endStroke(); gesture = gestureState(); return; } }
  if (e.button === 2 || e.button === 1 || (e.button === 0 && e.altKey)) { ptr = { x: e.clientX, y: e.clientY, mode: e.button === 1 || e.shiftKey ? 'pan' : 'turn' }; return; }
  if (e.button !== 0) return;
  const g = ground(e); if (!g) return;
  hover = g;
  const t = E.TOOLS[tool];
  if (tool === 'select') {
    const o = E.pick(S, g.x, g.z), has = o && sels.some(q => q.kind === o.kind && q.i === o.i);
    if (e.shiftKey) {   // Shift: click adds or removes; drag from open ground draws a selection box
      if (o) select(has ? sels.filter(q => !(q.kind === o.kind && q.i === o.i)) : [...sels, o]);
      else { const r = cv.getBoundingClientRect(); boxSel = { x0: e.clientX - r.left, y0: e.clientY - r.top, x1: e.clientX - r.left, y1: e.clientY - r.top }; drawBoxSel(); }
      return;
    }
    if (!o) { select([]); return; }
    if (!has) select([o]);
    // a drag moves the selection: one object (by the grab point) or all of them together
    drag = sels.length > 1 ? { group: true, start: E.startOf(S, sels), g0: g, moved: false } : { o: prim(), dx: o.x - g.x, dz: o.z - g.z, moved: false, tw: E.twin(S, o) };
    return;
  }
  if (tool === 'region') { regionStart = g; return; }
  if (tool === 'ramp') {   // bottom, then top
    if (!bridgeStart) { bridgeStart = g; return; }
    E.snapshot(S);
    if (E.ramp(S, bridgeStart.x, bridgeStart.z, g.x, g.z, brushR())) { VW.refreshAll(); touched(); }
    else { S.undo.pop(); toast('A ramp needs its two ends at least 4 m apart.'); }
    bridgeStart = null; VW.showLine(null); return;
  }
  if (tool === 'bridge') {
    const gs = snapped(g, e);
    if (!bridgeStart) { bridgeStart = gs; return; }
    E.snapshot(S);
    if (E.place(S, 'bridge', 0, 0, { x0: bridgeStart.x, z0: bridgeStart.z, x1: gs.x, z1: gs.z })) { VW.refreshBridges(); VW.refreshObjects(); touched(); }
    else { S.undo.pop(); toast('A bridge needs to be at least 8 m long.'); }
    bridgeStart = null; VW.showLine(null); return;
  }
  E.snapshot(S);
  if (t.brush) { stroke = { x: g.x, z: g.z, target: S.T.hgt(g.x, g.z), acc: 0, any: false, snap: S.undo.length - 1, box: [g.x, g.z, g.x, g.z] }; return; }
  const gs = snapped(g, e);
  if (E.place(S, tool, gs.x, gs.z)) { VW.refreshObjects(); touched(); }
  else S.undo.pop();
});
on(cv, 'pointermove', e => {
  if (e.pointerType === 'touch' && touches.has(e.pointerId)) { touches.set(e.pointerId, { x: e.clientX, y: e.clientY }); if (gesture) { applyGesture(); return; } }
  if (ptr) {
    const dx = e.clientX - ptr.x, dy = e.clientY - ptr.y; ptr.x = e.clientX; ptr.y = e.clientY;
    if (ptr.mode === 'turn') { VW.cam.yaw -= dx * 0.005; VW.cam.pitch = clamp(VW.cam.pitch + dy * 0.004, 0.25, 1.5699); lastPitch = null; $('#eTop').classList.remove('on'); }
    else pan(-dx, -dy);
    return;
  }
  const g = ground(e); hover = g;
  if (g) $('#eCoord').textContent = `x ${snapped(g, e).x.toFixed(0)}  z ${snapped(g, e).z.toFixed(0)}  height ${S.T.hgt(g.x, g.z).toFixed(1)} m${S.T.terrainBlocked(g.x, g.z) ? '  · impassable' : S.T.levelAt(g.x, g.z) !== null && S.T.hgt(g.x, g.z) < S.T.levelAt(g.x, g.z) ? `  · ford (water at ${S.T.levelAt(g.x, g.z)} m)` : ''}`;
  if (stroke && g) { stroke.x = g.x; stroke.z = g.z; const b = stroke.box; b[0] = Math.min(b[0], g.x); b[1] = Math.min(b[1], g.z); b[2] = Math.max(b[2], g.x); b[3] = Math.max(b[3], g.z); }
  if (boxSel) { const r = cv.getBoundingClientRect(); boxSel.x1 = e.clientX - r.left; boxSel.y1 = e.clientY - r.top; drawBoxSel(); }
  if (regionStart && g) VW.showBox(regionStart, g);
  if (drag && g) {
    if (!drag.moved) { E.snapshot(S); drag.moved = true; }
    if (drag.group) { const t = snapped({ x: g.x - drag.g0.x, z: g.z - drag.g0.z }, e); E.moveGroup(S, sels, drag.start, t.x, t.z); }
    else { const t = snapped({ x: g.x + drag.dx, z: g.z + drag.dz }, e); E.moveTo(S, drag.o, t.x, t.z, drag.tw); }
    reselect();
    if (sels.some(o => o.kind === 'bridge')) VW.refreshBridges();
    VW.refreshObjects(); touched();
  }
  if (bridgeStart && g) VW.showLine(bridgeStart, g);   // a bridge or a ramp being drawn
});
function pointerUp(e) {
  touches.delete(e.pointerId); if (touches.size < 2) gesture = null;
  if (ptr) { ptr = null; return; }
  if (drag) {
    if (drag.moved && sels.map(o => E.levelUnder(S, o)).some(Boolean)) { VW.refreshGround(); VW.refreshWaterMesh(); VW.refreshBridges(); VW.refreshObjects(); touched(); }
    drag = null; showProps();
  }
  if (boxSel) {   // everything whose spot is inside the box joins the selection
    const r = cv.getBoundingClientRect(), b = boxSel, xa = Math.min(b.x0, b.x1), xb = Math.max(b.x0, b.x1), ya = Math.min(b.y0, b.y1), yb = Math.max(b.y0, b.y1);
    const inside = E.within(S, (x, z) => { const p = VW.onScreen(camera, x, z, r.width, r.height); return p && p[0] >= xa && p[0] <= xb && p[1] >= ya && p[1] <= yb; });
    const key = o => o.kind + ':' + o.i, have = new Set(sels.map(key));
    boxSel = null; drawBoxSel(); select([...sels, ...inside.filter(o => !have.has(key(o)))]);
  }
  if (regionStart) {
    const g = ground(e) || hover; VW.showBox(null);
    if (g) { const c = E.copyRegion(S, regionStart.x, regionStart.z, g.x, g.z); if (c) { clip = c; toast(`Copied a ${Math.round(Math.abs(g.x - regionStart.x))} × ${Math.round(Math.abs(g.z - regionStart.z))} m region with ${c.objs.length} object${c.objs.length === 1 ? '' : 's'}: Ctrl+V pastes it at the cursor.`); } else toast('Drag a box at least 8 m across to copy a region.'); }
    regionStart = null;
  }
  endStroke();
}
on(cv, 'pointerup', pointerUp);
on(cv, 'pointercancel', pointerUp);
on(cv, 'wheel', e => { e.preventDefault(); VW.cam.dist = clamp(VW.cam.dist * Math.exp(e.deltaY * 0.0012), 25, 520); }, { passive: false });
function endStroke() {
  if (!stroke) return;
  if (!stroke.any) { S.undo.pop(); if (tool === 'water' && S.T.levels.length >= 8) toast('A map has at most 8 water levels: paint at one of the levels it already has.'); }
  else {
    if (tool === 'plateau' && S.cliffEdges) { const R = brushR(), b = stroke.box; E.cliffSteep(S, b[0] - R - 4, b[1] - R - 4, b[2] + R + 4, b[3] + R + 4); VW.refreshGround(); }   // its steep sides become cliffs
    VW.refreshWaterMesh(); VW.refreshBridges(); VW.refreshObjects(); touched();
  }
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
  if (window.__editorBoom) { window.__editorBoom = false; throw new Error('test failure'); }   // tests: a failure part-way through an edit
  if (!span) return;
  stroke.any = true; S.dirty = true; S.version++;
  VW.refreshGround(span);
  if ((tool === 'water' || tool === 'dry' || S.T.levels.length) && performance.now() - waterT > 150) { waterT = performance.now(); VW.refreshWaterMesh(); }
}
// move the view: px pixels to the right on screen, py down
function pan(px, py) {
  const k = VW.cam.dist * 0.0016, fx = Math.sin(VW.cam.yaw), fz = Math.cos(VW.cam.yaw), rx = -fz, rz = fx;
  VW.cam.x = clamp(VW.cam.x + (rx * px - fx * py) * k, -S.T.HALF - 20, S.T.HALF + 20);
  VW.cam.z = clamp(VW.cam.z + (rz * px - fz * py) * k, -S.T.HALF - 20, S.T.HALF + 20);
}
function gestureState() { const [a, b] = [...touches.values()]; return { cx: (a.x + b.x) / 2, cy: (a.y + b.y) / 2, d: Math.hypot(a.x - b.x, a.y - b.y) }; }
function applyGesture() {
  const n = gestureState(); pan(-(n.cx - gesture.cx), -(n.cy - gesture.cy));
  VW.cam.dist = clamp(VW.cam.dist * gesture.d / Math.max(20, n.d), 25, 520); gesture = n;
}
const keys = new Set();
const typing = () => ['INPUT', 'TEXTAREA'].includes(document.activeElement && document.activeElement.tagName) && document.activeElement.type !== 'range' && document.activeElement.type !== 'checkbox';
on(window, 'keydown', e => {
  if (!$('#edlg').classList.contains('gone')) { if (e.key === 'Escape') closeDialog(); return; }
  if (typing()) { if (e.key === 'Escape' || e.key === 'Enter') document.activeElement.blur(); return; }
  const k = e.key.length === 1 ? e.key.toUpperCase() : e.key;
  if ((e.ctrlKey || e.metaKey) && k === 'Z') { e.preventDefault(); doUndo(e.shiftKey); return; }
  if ((e.ctrlKey || e.metaKey) && k === 'Y') { e.preventDefault(); doUndo(true); return; }
  if ((e.ctrlKey || e.metaKey) && k === 'S') { e.preventDefault(); save(); return; }
  if ((e.ctrlKey || e.metaKey) && (k === 'C' || k === 'X')) { if (!sels.length) return; const c = E.copyObjects(S, sels); if (!c) return toast('Bases and capture points can\'t be copied: they\'re part of every map.'); clip = c; e.preventDefault(); if (k === 'X') { deleteSelection(); toast(`Cut ${c.objs.length} object${c.objs.length > 1 ? 's' : ''}: Ctrl+V pastes at the cursor.`); } else toast(`Copied ${c.objs.length} object${c.objs.length > 1 ? 's' : ''}: Ctrl+V pastes at the cursor.`); return; }
  if ((e.ctrlKey || e.metaKey) && k === 'V') { e.preventDefault(); pasteAt(hover); return; }
  if ((e.ctrlKey || e.metaKey) && k === 'A' && tool === 'select') { e.preventDefault(); select(E.objects(S).filter(o => !['trees', 'rocks'].includes(o.kind))); return; }
  if (e.ctrlKey || e.metaKey) return;
  if (k === 'Delete' || k === 'Backspace') { if (sels.length) deleteSelection(); return; }
  if (k === 'R' && prim() && prim().kind === 'bags') { E.snapshot(S); E.turn(S, prim(), e.shiftKey ? -Math.PI / 6 : Math.PI / 6); VW.refreshObjects(); touched(); showProps(); return; }
  if (k.startsWith('Arrow') && sels.length && tool === 'select') { const d = e.shiftKey ? 10 : 1, [dx, dz] = { ArrowLeft: [-d, 0], ArrowRight: [d, 0], ArrowUp: [0, -d], ArrowDown: [0, d] }[k]; nudge(dx, dz); e.preventDefault(); return; }
  if (k === 'F') { topView(); return; }
  if (k === 'M') { const o = ['rotate', 'mirror', 'off']; $('#eSym').value = o[(o.indexOf($('#eSym').value) + 1) % 3]; mirror(); return; }
  if (k === 'P') { $('#eBlocked').checked = !$('#eBlocked').checked; check(); return; }
  if (k === '[' || k === ']') { $('#eSize').value = +$('#eSize').value + (k === ']' ? 2 : -2); $('#eSizeV').textContent = brushR() + ' m'; return; }
  if (k === 'Escape') { bridgeStart = null; VW.showLine(null); regionStart = null; VW.showBox(null); select([]); return; }
  const t = Object.entries(E.TOOLS).find(([, v]) => v.key === k);
  if (t) { setTool(t[0]); return; }
  keys.add(k);
});
on(window, 'keyup', e => keys.delete(e.key.length === 1 ? e.key.toUpperCase() : e.key));
on(window, 'blur', () => keys.clear());
function doUndo(re) {
  if (!(re ? E.redo(S) : E.undo(S))) return;
  select([]);
  $('#eName').value = S.m.name || ''; VW.refreshAll(); touched();
}
function mirror() {
  E.snapshot(S); E.setSymmetry(S, $('#eSym').value); VW.refreshObjects(); VW.refreshGround(); touched(); setTool(tool);
  if (S.mirror && !E.isMirrored(S)) toast(`${E.SYMS[S.sym].name} applies to new edits. What's already on the map stays as it is.`);
  else if (!S.mirror) toast('Symmetry is off: edits happen in one place only, and the map check will note that the map isn\'t symmetric.');
}

/* ---------- wiring ---------- */
on($('#eSize'), 'input', () => { $('#eSizeV').textContent = brushR() + ' m'; });
on($('#eStr'), 'input', () => { $('#eStrV').textContent = Math.round(strength() * 100) + '%'; });
let levelSnap = false;
on($('#eLevel'), 'input', () => { if (!levelSnap) { E.snapshot(S); levelSnap = true; } E.setWaterLevel(S, +$('#eLevel').value); showLevel(); showPools(); VW.refreshGround(); VW.refreshWaterMesh(); E.changed(S); touched(); });
on($('#eLevel'), 'change', () => { levelSnap = false; });
on($('#ePool'), 'change', () => { E.pickLevel(S, +$('#ePool').value); $('#eLevel').value = S.waterLevel; showLevel(); showPools(); });
on($('#eSym'), 'change', mirror);
on($('#ePads'), 'change', () => { S.levelPads = $('#ePads').checked; });
on($('#eBlocked'), 'change', check);
on($('#eGrid'), 'change', () => { gridStep = +$('#eGrid').value; VW.showGrid(gridStep); });
on($('#ePaint'), 'change', () => { S.paint = +$('#ePaint').value; });
on($('#eRise'), 'input', () => { S.plateauRise = +$('#eRise').value; $('#eRiseV').textContent = S.plateauRise + ' m'; });
on($('#eCliffEdges'), 'change', () => { S.cliffEdges = $('#eCliffEdges').checked; });
on($('#eTop'), 'click', topView);
on($('#eProps'), 'change', e => { const k = e.target.dataset.p; if (k) setFromPanel(k, parseFloat(e.target.value)); });
on($('#eProps'), 'click', e => { if (e.target.dataset.act === 'del') deleteSelection(); });
on($('#eName'), 'input', () => { S.m.name = $('#eName').value; E.changed(S); touched(); });
on($('#eBlurb'), 'input', () => { S.m.blurb = $('#eBlurb').value; E.changed(S); touched(); });
on($('#eNew'), 'click', newDialog);
on($('#eOpen'), 'click', openDialog);
on($('#eSave'), 'click', save);
on($('#eUndo'), 'click', () => doUndo(false));
on($('#eRedo'), 'click', () => doUndo(true));
on($('#eShare'), 'click', shareDialog);
on($('#eExport'), 'click', exportDialog);
on($('#eImport'), 'click', () => $('#eFile').click());
on($('#eFile'), 'change', e => { const f = e.target.files[0]; if (f) importFile(f); e.target.value = ''; });
on($('#ePlay'), 'click', playTest);
on($('#edlgX'), 'click', closeDialog);
on($('#edlg'), 'click', e => { if (e.target.id === 'edlg') closeDialog(); });
on(window, 'beforeunload', e => { if (S && S.dirty) { saveDraft(); e.preventDefault(); e.returnValue = ''; } });

/* ---------- loop ---------- */
$('#app').appendChild(renderer.domElement);
scene.fog.near = 500; scene.fog.far = 1300;
resize(); addEventListener('resize', () => resize());
buildTools(); boot(); setTool('select');
// the tool list takes the height above the options panel (which grows and shrinks with each tool's help)
// the tool list fits the space above the options panel; when it would have to scroll on a wide screen, it goes to two columns
const fitTools = () => {
  const el = $('#etools'), o = $('#eopts').getBoundingClientRect(), t = el.getBoundingClientRect();
  el.style.maxHeight = Math.max(140, o.top - t.top - 10) + 'px';
  el.classList.remove('two', 'three'); el.style.width = '';
  if (innerWidth <= 900 || el.scrollHeight <= el.clientHeight + 2) return;
  for (const c of ['two', 'three']) { el.classList.remove('two', 'three'); el.classList.add(c); if (el.scrollWidth <= el.clientWidth + 2) return; }
  el.classList.remove('two', 'three');   // too short even for three: one column that scrolls
};
try { new ResizeObserver(fitTools).observe($('#eopts')); } catch (e) { /* older browsers: the CSS limit applies */ }
on(window, 'resize', fitTools); fitTools();
let last = performance.now();
function frame(now) {
  requestAnimationFrame(frame);   // first, so the loop never stops
  try { step(now); } catch (e) { recover(e, stroke ? stroke.snap : undefined); }
}
function step(now) {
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
  VW.showBrush(hover ? hover.x : 0, hover ? hover.z : 0, brushR(), !!(t.brush && hover), hover && S.mirror ? E.SYMS[S.sym].pt(hover.x, hover.z) : null);
  VW.placeCamera(camera, sun, SUN); sky.position.copy(camera.position); setShadow(clamp(VW.cam.dist * 0.75, 70, 260));
  renderer.render(scene, camera);
}
requestAnimationFrame(frame);
// for tests
window.__editor = { get S() { return S; }, E, VW, open, save, check: () => (check(), lastCheck), setTool, readMine, readDrafts, TAB, errors };
window.__ecam = camera; window.__ethree = THREE;
