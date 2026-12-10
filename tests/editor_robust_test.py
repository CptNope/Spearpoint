"""Map editor robustness test (ADR 0053).

Symmetry modes: rotate and mirror north-south copy every edit to the twin spot; objects near their own twin spot snap
onto it; a map built in either mode is recognised as that mode.

Fuzzing: thousands of seeded random edits in each mode (brushes, placing, moving, removing, turning, levelling, water
level, undo and redo), mixed with hostile input (NaN, infinities, far off the map, negative sizes). After every batch the
map must still be valid, have no NaN or out-of-range heights, keep everything on the map, and, under a symmetry, still
follow it. Undo then redo returns exactly the same map.

Saving: two tabs editing the same map can't silently overwrite each other (the second save asks; "keep both" saves a
copy); a tab is told when its map is saved elsewhere; each tab keeps its own draft, recoverable from Open in another tab;
a full browser storage is reported, not fatal.

Errors: an edit that throws part-way is rolled back to before it, the editor keeps running, and the map is untouched.

Hostile maps: a map whose name is markup shows as text everywhere (start screen, saved games, editor) and runs nothing;
damaged maps are refused with a reason.

Run:  python3 tests/editor_robust_test.py
"""
import asyncio
import json
import os
import sys
import tempfile

from playwright.async_api import async_playwright

from harness import open_game

ED = dict(page_file='editor.html', ready='() => !!(window.__editor && window.__editor.S)')

FUZZ = """async ([mode, n, seed, every = 50, size = 'standard']) => {
  const { E } = window.__editor, md = await import('./src/mapdata.js');
  let s = seed >>> 0; const R = () => ((s = (s + 0x6D2B79F5) >>> 0, (() => { let t = s; t = Math.imul(t ^ t >>> 15, t | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61); return ((t ^ t >>> 14) >>> 0) / 4294967296; })()));
  Math.random = R;   // planting and rock sizes, reproducible
  const m = E.blankMap('flat', size), W = m.size;
  const k = W / 440; if (mode === 'mirror') m.ore = [{ x: 58 * k, z: -148 * k }, { x: 58 * k, z: 148 * k }, { x: -66 * k, z: -62 * k }, { x: -66 * k, z: 62 * k }];
  const S = E.openMap(m); E.setSymmetry(S, mode);
  const xy = () => R() < 0.06 ? [[NaN, 0], [Infinity, 5], [1e9, -1e9], [-0, -0], [220, 220], [-300, 50]][Math.floor(R() * 6)] : [(R() - 0.5) * W, (R() - 0.5) * W];
  const tools = ['raise', 'lower', 'smooth', 'flatten', 'water', 'dry', 'cliff', 'uncliff', 'roughen', 'plateau', 'paint'], kinds = ['ore', 'bags', 'rocks', 'trees'];
  const problems = [], t0 = performance.now(); let ops = 0, last = '';
  const verify = when => {
    const map = E.mapOf(S), err = md.checkMap(map); if (err) return problems.push(`${when}: map check: ${err}`);
    const G = S.T.G; for (let k = 0; k < G.length; k++) if (!Number.isFinite(G[k]) || G[k] < -30 || G[k] > 60) return problems.push(`${when}: height ${G[k]} at ${k}`);
    const E2 = S.T.HALF; for (const t of [...S.m.trees, ...S.m.rocks, ...S.m.bags]) if (!(Math.abs(t[0]) <= E2 && Math.abs(t[1]) <= E2)) return problems.push(`${when}: object off the map ${t}`);
    if (mode !== 'off' && !E.isMirrored(S, mode)) return problems.push(`${when}: no longer ${mode}-symmetric`);
  };
  for (let i = 0; i < n; i++) {
    const r = R(), [x, z] = xy(); ops++;
    try {
      if (r < 0.32) { const tl = tools[Math.floor(R() * tools.length)]; last = `brush ${tl} ${x},${z}`; E.snapshot(S); S.paint = Math.floor(R() * 5); S.plateauRise = 2 + R() * 18; E.brush(S, tl, x, z, R() < 0.03 ? -5 : 3 + R() * 30, R(), 0.05 + R() * 0.2, R() < 0.03 ? NaN : (R() - 0.5) * 20); }
      else if (r < 0.48) { const k = kinds[Math.floor(R() * 4)]; last = `place ${k} ${x},${z}`; E.snapshot(S); E.place(S, k, x, z, { s: R() * 6 }); }
      else if (r < 0.52) { const [x1, z1] = xy(); last = `bridge`; E.snapshot(S); E.place(S, 'bridge', 0, 0, { x0: x, z0: z, x1, z1, w: R() * 14 }); }
      else if (r < 0.58) { last = `plant ${x},${z}`; E.snapshot(S); E.plant(S, x, z, 4 + R() * 20); }
      else if (r < 0.62) { last = `erase ${x},${z}`; E.snapshot(S); E.eraseScenery(S, x, z, 2 + R() * 20); }
      else if (r < 0.74) { const os = E.objects(S), o = os[Math.floor(R() * os.length)]; last = `move ${o.kind} ${o.i} -> ${x},${z}`; E.snapshot(S); E.moveTo(S, o, x, z); if (R() < 0.3) E.levelUnder(S, E.objects(S).find(q => q.kind === o.kind && q.i === o.i) || o); }
      else if (r < 0.80) { const os = E.objects(S), o = os[Math.floor(R() * os.length)]; last = `remove ${o.kind} ${o.i}`; E.snapshot(S); E.remove(S, o); }
      else if (r < 0.83) { const os = E.objects(S).filter(o => o.kind === 'bags'); if (os.length) { last = 'turn'; E.snapshot(S); E.turn(S, os[Math.floor(R() * os.length)], R() < 0.1 ? NaN : (R() - 0.5) * 7); } }
      else if (r < 0.86) { last = 'level'; E.snapshot(S); if (R() < 0.4) E.pickLevel(S, Math.floor(R() * 10) - 1); E.setWaterLevel(S, R() < 0.1 ? NaN : (R() - 0.5) * 100); }
      else if (r < 0.88) {   // ADR 0055: ramps, and cliffs along steep sides
        E.snapshot(S); if (R() < 0.6) { const [x1, z1] = xy(); last = `ramp ${x},${z} -> ${x1},${z1}`; E.ramp(S, x, z, x1, z1, R() < 0.03 ? -3 : 3 + R() * 12); }
        else { last = `cliffSteep ${x},${z}`; E.cliffSteep(S, x, z, x + R() * 80, z + R() * 80); }
      }
      else if (r < 0.91) {   // precise editing (ADR 0054): properties, groups, copy and paste
        const os = E.objects(S), pickN = k => Array.from({ length: k }, () => os[Math.floor(R() * os.length)]), q = R(); E.snapshot(S);
        if (q < 0.25) { const o = os[Math.floor(R() * os.length)], ks = Object.keys(E.props(S, o)), k = ks[Math.floor(R() * ks.length)]; last = `setProp ${o.kind} ${k}`; E.setProp(S, o, k, R() < 0.05 ? NaN : (R() - 0.5) * 500); }
        else if (q < 0.45) { const g = pickN(1 + Math.floor(R() * 6)); last = `moveGroup ${g.length}`; E.moveGroup(S, g, E.startOf(S, g), (R() - 0.5) * 80, (R() - 0.5) * 80); }
        else if (q < 0.6) { const g = pickN(1 + Math.floor(R() * 6)); last = `removeGroup ${g.length}`; E.removeGroup(S, g); }
        else if (q < 0.8) { const c = E.copyObjects(S, pickN(1 + Math.floor(R() * 5))); last = `paste objects ${x},${z}`; E.paste(S, c, x, z); }
        else { const [a, b] = xy(); const c = E.copyRegion(S, a, b, a + (R() - 0.5) * 80, b + (R() - 0.5) * 80); last = `paste region ${x},${z}`; E.paste(S, c, x, z); }
      }
      else if (r < 0.96) { last = 'undo'; E.undo(S); }
      else { last = 'redo'; E.redo(S); }
    } catch (e) { problems.push(`op ${i} (${last}) threw: ${e.message}`); break; }
    if (i % every === every - 1) { verify(`after op ${i} (${last})`); if (problems.length) break; }
  }
  verify('at the end');
  // undo then redo: exactly the same map
  const before = JSON.stringify(E.mapOf(S)); let u = 0; while (u < 25 && E.undo(S)) u++; for (let k = 0; k < u; k++) E.redo(S);
  const same = JSON.stringify(E.mapOf(S)) === before;
  return { ops, ms: Math.round(performance.now() - t0), problems: problems.slice(0, 3), same, undone: u,
    counts: { trees: S.m.trees.length, rocks: S.m.rocks.length, bags: S.m.bags.length, ore: S.m.ore.length, bridges: S.m.bridges.length, wet: S.T.WET.reduce((a, b) => a + b, 0), cliff: S.T.CLIFF.reduce((a, b) => a + b, 0) } };
}"""


async def main():
    failures = []

    def check(cond, msg):
        print(('  ok   ' if cond else '  FAIL ') + msg)
        if not cond:
            failures.append(msg)

    async with async_playwright() as p:
        browser, page, errors = await open_game(p, '?map=valley', 1280, 800, **ED)

        # ---------- symmetry modes ----------
        r = await page.evaluate("""() => { const { E } = window.__editor, m = E.blankMap('flat');
          m.ore = [{ x: 58, z: -148 }, { x: 58, z: 148 }, { x: -66, z: -62 }, { x: -66, z: 62 }];
          const S = E.openMap(m); E.setSymmetry(S, 'mirror'); const T = S.T, h = (x, z) => +T.hgt(x, z).toFixed(2);
          for (let i = 0; i < 20; i++) E.brush(S, 'raise', 80, -90, 12, 1, 0.05);
          E.place(S, 'ore', 40, -120); const ore = S.m.ore.slice(-2);
          E.place(S, 'bags', 30, -40); const bags = S.m.bags.slice(-2);
          E.place(S, 'rocks', 70, 0.7); const rock = S.m.rocks.slice(-1);
          const A = S.m.points.findIndex(p => p.n === 'A'); E.moveTo(S, { kind: 'point', i: A }, -90, 30); const a = S.m.points[A];
          E.moveTo(S, { kind: 'base', i: 0 }, 20, -165); const bases = S.m.bases.map(b => [b.x, b.z]);
          return { raised: [h(80, -90), h(80, 90), h(-80, 90), h(-80, -90)], ore, bags, rock, a: [a.x, a.z], bases, mirrored: E.isMirrored(S, 'mirror'), rotated: E.isMirrored(S, 'rotate'),
            detect: E.detectSymmetry(E.openMap(E.mapOf(S))) }; }""")
        check(r['raised'][0] > 4 and abs(r['raised'][0] - r['raised'][1]) < 0.01 and r['raised'][2] < 1.1 and r['raised'][3] < 1.1, f'mirror north-south: raising at (80, -90) raises (80, 90) too, and nothing at (-80, ±90) ({r["raised"]})')
        check(r['ore'] == [{'x': 40, 'z': -120}, {'x': 40, 'z': 120}] and r['bases'] == [[20, -165], [20, 165]], f'mirror: ore and bases twin across the midline ({r["ore"]}, {r["bases"]})')
        check(abs(r['bags'][0][2] + r['bags'][1][2] - 3.1416) < 0.02 or abs(r['bags'][0][2] + r['bags'][1][2] - 3.1416 - 6.2832) < 0.02, f'mirror: a sandbag arc\'s twin faces the mirrored way ({r["bags"]})')
        check(r['rock'][0][1] == 0, f'mirror: a rock placed just off the midline snaps onto it ({r["rock"]})')
        check(r['a'] == [-90, 0], f'mirror: point A, its own twin, stays on the midline ({r["a"]})')
        check(r['mirrored'] and not r['rotated'] and r['detect'] == 'mirror', f'a map built in mirror mode is recognised as mirrored, not rotated ({r["detect"]})')
        r = await page.evaluate("""() => { const S = window.__editor.S; return [S.sym, document.querySelector('#eSym').value]; }""")
        check(r == ['rotate', 'rotate'], f'a shipped map opens with its own symmetry, rotate ({r})')

        # ---------- fuzzing ----------
        for mode, seed, size in (('rotate', 7, 'standard'), ('mirror', 11, 'standard'), ('off', 13, 'standard'), ('rotate', 17, 'small'), ('mirror', 19, 'large')):
            r = await page.evaluate(FUZZ, [mode, 3000, seed, 50, size])
            mode = mode if size == 'standard' else f'{mode} ({size})'
            check(not r['problems'], f'fuzz {mode}: {r["ops"]} random and hostile edits keep the map valid, in range, on the map{" and " + mode.split()[0] + "-symmetric" if mode != "off" else ""} ({r["problems"] or r["counts"]})')
            check(r['same'], f'fuzz {mode}: undoing {r["undone"]} steps and redoing them gives exactly the same map')
            check(r['ms'] / r['ops'] < 25, f'fuzz {mode}: {r["ms"] / r["ops"]:.1f} ms an edit on average')
        check(not errors, f'fuzz: no page errors ({errors[:3]})')

        # ---------- an edit that throws part-way is undone ----------
        await page.evaluate("() => window.__editor.setTool('raise')")
        box = await page.evaluate("() => { const r = document.querySelector('#app canvas').getBoundingClientRect(); return [r.width, r.height]; }")
        before = await page.evaluate("() => Array.from(window.__editor.S.T.G.slice(0, 12321)).reduce((a, b) => a + b, 0)")
        await page.evaluate("() => { window.__editorBoom = true; }")
        await page.mouse.move(box[0] / 2 + 150, box[1] / 2 + 100); await page.mouse.down(); await page.wait_for_timeout(500); await page.mouse.up()
        await page.wait_for_timeout(200)
        r = await page.evaluate("() => ({ sum: Array.from(window.__editor.S.T.G).reduce((a, b) => a + b, 0), errs: window.__editor.errors.slice(), toast: document.querySelector('#etoast').textContent, redo: window.__editor.S.redo.length })")
        check(abs(r['sum'] - before) < 1e-3 and 'test failure' in ' '.join(r['errs']), f'an edit that fails part-way is rolled back, heights exactly as before ({r["toast"]!r})')
        await page.mouse.move(box[0] / 2 + 150, box[1] / 2 + 100); await page.mouse.down(); await page.wait_for_timeout(400); await page.mouse.up()
        after = await page.evaluate("() => Array.from(window.__editor.S.T.G).reduce((a, b) => a + b, 0)")
        check(after > before + 1, 'and the editor keeps working: the next stroke raises the ground')
        page_errors_from_boom = [e for e in errors if 'test failure' not in e]
        check(not page_errors_from_boom, f'no other page errors ({page_errors_from_boom[:3]})')

        # ---------- saving across tabs ----------
        ctx = page.context
        await page.evaluate("() => { const ed = window.__editor; ed.E.snapshot(ed.S); document.querySelector('#eName').value = 'Shared work'; ed.save(); }")
        mid = await page.evaluate('() => window.__editor.S.id')
        page2 = await ctx.new_page()
        await page2.goto(page.url.split('?')[0] + f'?map=custom:{mid}')
        await page2.wait_for_function('() => window.__editor && window.__editor.S')
        r = await page2.evaluate("() => { const ed = window.__editor; return [ed.S.id, ed.S.m.name, ed.TAB]; }")
        tab1 = await page.evaluate('() => window.__editor.TAB')
        check(r[0] == mid and r[1] == 'Shared work' and r[2] != tab1, f'a second tab opens the same saved map, as a different tab ({r[1]})')
        # tab 2 changes and saves; tab 1 is told, and its save asks before replacing
        await page2.evaluate("() => { const ed = window.__editor; ed.E.place(ed.S, 'ore', 100, -100); ed.save(); }")
        await page.wait_for_function("() => /another tab/.test(document.querySelector('#eState').textContent)", timeout=5000)
        check(True, 'tab 1 is told its map was saved in another tab')
        await page.evaluate("() => { const ed = window.__editor; ed.E.place(ed.S, 'rocks', -100, 60); ed.save(); }")
        r = await page.evaluate("() => [document.querySelector('#edlgT').textContent, !document.querySelector('#edlg').classList.contains('gone')]")
        check(r[1] and 'other version' in r[0], f'saving over it asks first ({r[0]!r})')
        await page.click('[data-c="copy"]')
        r = await page.evaluate("() => { const ed = window.__editor, all = ed.readMine(); return { names: Object.values(all).map(m => m.name).sort(), id: ed.S.id, orig: all[" + json.dumps(mid) + "].ore.length }; }")
        check('Shared work' in r['names'] and 'Shared work (copy)' in r['names'] and r['id'] != mid, f'"keep both" saves this tab\'s work as a copy and leaves the other version alone ({r["names"]})')
        # drafts: tab 2 makes unsaved changes; tab 1 can recover them from Open
        await page2.evaluate("() => { const ed = window.__editor; ed.E.place(ed.S, 'ore', 120, -40); document.querySelector('#eName').value = 'Unsaved in tab 2'; ed.S.m.name = 'Unsaved in tab 2'; ed.E.changed(ed.S); document.querySelector('#eName').dispatchEvent(new Event('input')); }")
        await page2.wait_for_timeout(1200)
        await page.click('#eOpen')
        r = await page.evaluate("() => [...document.querySelectorAll('[data-rec]')].map(b => b.closest('.item').querySelector('b').textContent)")
        check('Unsaved in tab 2' in r, f'another tab\'s unsaved work is listed under Open → Unsaved work ({r})')
        await page.evaluate("() => { window.confirm = () => true; }")
        await page.click('[data-rec]')
        r = await page.evaluate("() => { const S = window.__editor.S; return [S.m.name, S.dirty]; }")
        check(r == ['Unsaved in tab 2', True], f'and recovered there, unsaved ({r})')
        # a reload brings this tab's own draft straight back
        await page.reload(); await page.wait_for_function('() => window.__editor && window.__editor.S')
        r = await page.evaluate("() => [window.__editor.S.m.name, window.__editor.S.dirty]")
        check(r == ['Unsaved in tab 2', True], f'reloading the tab brings its own unsaved work back ({r})')
        await page2.close()

        # ---------- full storage ----------
        r = await page.evaluate("""() => { const ed = window.__editor, real = Storage.prototype.setItem;
          Storage.prototype.setItem = function (k, v) { if (k.startsWith('spearpoint.')) throw new DOMException('full', 'QuotaExceededError'); return real.call(this, k, v); };
          ed.E.place(ed.S, 'ore', -120, -30); const saved = ed.save(); const toast = document.querySelector('#etoast').textContent;
          document.querySelector('#eName').dispatchEvent(new Event('input'));
          return new Promise(res => setTimeout(() => { const st = document.querySelector('#eState').textContent; Storage.prototype.setItem = real; res({ saved, toast, st }); }, 1200)); }""")
        check(r['saved'] is False and 'out of room' in r['toast'], f'a full browser storage: saving says so instead of failing silently ({r["toast"]!r})')
        check('storage is full' in r['st'], f'and the editor shows the work has no backup ({r["st"]!r})')
        check(not [e for e in errors if 'test failure' not in e], f'saving and drafts: no page errors ({errors[:3]})')
        await browser.close()

        # ---------- hostile maps ----------
        browser, page, errors = await open_game(p, '')
        evil = '<img src=x onerror=window.__pwned=1>Evil'   # 40 characters: a valid name
        r = await page.evaluate("""async (evil) => { const c = await import('./src/config.js'), md = await import('./src/mapdata.js'), v = c.BUILTIN_MAPS.valley, out = {};
          const bad = { ...v, name: evil };
          out.ok = md.checkMap(bad);
          const tries = { 'points named X': { ...v, points: [{ n: 'X', x: 0, z: 0 }, ...v.points.slice(1)] }, 'short terrain': { ...v, heights: v.heights.slice(0, 400) },
            'terrain not base64': { ...v, heights: '%%%%' }, 'huge height': (() => { const H = md.unpackHeights(v.heights, 12321); H[5] = 900; return { ...v, heights: md.packHeights(H) }; })(),
            'NaN tree': { ...v, trees: [[NaN, 0, 1, 0]] }, 'giant tree': { ...v, trees: [[0, 0, 99, 0]] }, 'too many trees': { ...v, trees: Array.from({ length: 4001 }, (_, i) => [i % 400 - 200, 0, 1, 0]) },
            'wide bridge': { ...v, bridges: [{ x0: 0, z0: 0, x1: 0, z1: 20, w: 50 }] }, 'water level NaN': { ...v, water: { level: NaN, wet: '' } }, 'an array': [], 'no name': { ...v, name: '' } };
          for (const [k, m] of Object.entries(tries)) out[k] = md.checkMap(m);
          localStorage.setItem(c.CUSTOM_MAPS_KEY, JSON.stringify({ evil: bad }));
          localStorage.setItem('spearpoint.save.1', JSON.stringify({ version: 1, map: 'custom:evil', vs: '1v1', savedAt: Date.now() }));
          return out; }""", evil)
        check(r['ok'] is None, 'a map whose name is markup is still a valid map (names are just text)')
        refused = {k: v for k, v in r.items() if k != 'ok'}
        check(all(refused.values()), f'damaged or hostile maps are refused with a reason ({ {k: (v or "ACCEPTED")[:40] for k, v in refused.items()} })')
        await page.reload(); await page.wait_for_function('() => window.__spearpoint')
        await page.wait_for_timeout(300)
        r = await page.evaluate("""(evil) => ({ pwned: !!window.__pwned, imgs: document.querySelectorAll('#start img, #skirmish img, .saverow img').length,
          shown: [...document.querySelectorAll('#skirmish [data-k="map"]')].some(b => b.textContent === evil) })""", evil)
        check(not r['pwned'] and r['imgs'] == 0 and r['shown'], f'the start screen shows that name as text and runs nothing ({r})')
        await page.goto(page.url.split('?')[0].replace('index.html', '') + 'editor.html?map=custom:evil')
        await page.wait_for_function('() => window.__editor && window.__editor.S')
        await page.click('#eOpen'); await page.wait_for_timeout(200)
        r = await page.evaluate("() => ({ pwned: !!window.__pwned, imgs: document.querySelectorAll('#edlg img, #eIssues img').length })")
        check(not r['pwned'] and r['imgs'] == 0, f'and so does the editor ({r})')
        check(not errors, f'hostile maps: no page errors ({errors[:3]})')
        await browser.close()

        # ---------- damaged saved games ----------
        browser, page, errors = await open_game(p, '')
        await page.evaluate("() => localStorage.setItem('spearpoint.save.2', JSON.stringify({ version: 1, map: 'valley', vs: '1v1', savedAt: Date.now() }))")
        await page.reload(); await page.wait_for_function('() => window.__spearpoint', timeout=30000)
        r = await page.evaluate("() => document.querySelectorAll('#startSaves [data-load]').length")
        check(not errors, f'a saved game of the wrong shape reads as an empty slot and the start screen still loads ({errors[:2]})')
        await page.click('#deploy'); await page.wait_for_function('() => window.__spearpoint.started')
        await page.evaluate("async () => { window.__spearpointDebug.step(undefined, 300); const sv = await import('./src/save.js'); sv.save(3); const S = JSON.parse(localStorage.getItem('spearpoint.save.3')); S.squads[0].units = 'garbage'; S.units[0].d.sq = { '#ref': 'nonsense' }; localStorage.setItem('spearpoint.save.3', JSON.stringify(S)); sv.load(3); }")
        await page.wait_for_url('**loadfailed=1**', timeout=30000)
        await page.wait_for_function('() => window.__spearpoint && window.__spearpointDebug', timeout=30000)
        r = await page.evaluate("() => document.querySelector('#linkNote').textContent")
        check('couldn\'t be loaded' in r, f'a save damaged inside starts a fresh match on its map, with a note ({r!r})')
        await browser.close()

    print(f'\n{"FAILED" if failures else "EDITOR ROBUSTNESS PASSED"}: {len(failures)} failure(s)')
    sys.exit(1 if failures else 0)


if __name__ == "__main__":
    asyncio.run(main())
