"""Map editor test (ADR 0051).

The editor opens the shipped maps; terrain brushes, water and cliffs change the ground (mirrored through the centre
while mirroring is on) and undo puts it back; objects are placed and moved in mirrored pairs; the map check finds a
base walled in by cliffs; real mouse input drives a brush and a drag; a saved map is listed in the game and plays with
the edited terrain; files export and import; play-test opens the game on the map.

Run:  python3 tests/editor_test.py
"""
import asyncio
import json
import os
import sys
import tempfile

from playwright.async_api import async_playwright

from harness import open_game

ED = dict(page_file='editor.html', ready='() => !!(window.__editor && window.__editor.S)')


async def main():
    failures = []

    def check(cond, msg):
        print(('  ok   ' if cond else '  FAIL ') + msg)
        if not cond:
            failures.append(msg)

    async with async_playwright() as p:
        browser, page, errors = await open_game(p, '?map=river', 1400, 860, **ED)
        r = await page.evaluate("""() => { const { S, check } = window.__editor; return { name: S.m.name, from: S.from, mirror: S.mirror, issues: check(),
          tools: document.querySelectorAll('#etools [data-tool]').length, state: document.querySelector('#eState').textContent }; }""")
        check(r['name'] == 'River crossing' and r['from'] == 'river' and r['mirror'], f'the editor opens a shipped map, mirrored ({r["name"]}, {r["state"]!r})')
        check(not r['issues']['errors'] and not r['issues']['warnings'], f'a shipped map passes the map check ({r["issues"]})')
        check(r['tools'] == 20, f'the tool panel lists every tool ({r["tools"]})')

        # terrain brushes, mirrored, and undo
        r = await page.evaluate("""() => { const { S, E } = window.__editor, T = S.T, h0 = [T.hgt(80, -90), T.hgt(-80, 90), T.hgt(80, 90)];
          E.snapshot(S); for (let i = 0; i < 30; i++) E.brush(S, 'raise', 80, -90, 12, 1, 1 / 30);
          const h1 = [T.hgt(80, -90), T.hgt(-80, 90), T.hgt(80, 90)];
          E.undo(S); const h2 = [T.hgt(80, -90), T.hgt(-80, 90)];
          E.snapshot(S); for (let i = 0; i < 30; i++) E.brush(S, 'lower', 80, -90, 12, 1, 1 / 30); const low = T.hgt(80, -90);
          E.brush(S, 'water', 80, -90, 10, 1, 0.1); const wet = [T.terrainBlocked(80, -90), T.terrainBlocked(-80, 90), T.terrainBlocked(80, -60)];
          E.brush(S, 'cliff', 60, 60, 4, 1, 0.1); const cliff = [T.terrainBlocked(60, 60), T.terrainBlocked(-60, -60), T.cliffAt(60, 66)];
          E.undo(S); return { h0, h1, h2, low, wet, cliff, after: [T.terrainBlocked(80, -90), T.cliffAt(60, 60)] }; }""")
        rise = [b - a for a, b in zip(r['h0'], r['h1'])]
        check(rise[0] > 4 and abs(rise[0] - rise[1]) < 0.01 and abs(rise[2]) < 0.01, f'raising the ground lifts the brush spot and its mirror, nothing else ({[round(x, 2) for x in rise]} m)')
        check(all(abs(a - b) < 0.01 for a, b in zip(r['h0'], r['h2'])), 'undo puts the ground back')
        check(r['wet'][0] and r['wet'][1] and not r['wet'][2], f'water painted over lowered ground is deep and can\'t be crossed, on both sides ({r["wet"]})')
        check(r['cliff'][0] and r['cliff'][1] and not r['cliff'][2], f'cliffs block the brushed cells and their mirror ({r["cliff"]})')
        check(not r['after'][0] and not r['after'][1], f'undo removes the water, the cliff and the lowering together ({r["after"]})')

        # objects in mirrored pairs; B stays at the centre while mirroring
        r = await page.evaluate("""() => { const { S, E } = window.__editor, m = S.m, n = m.ore.length;
          E.place(S, 'ore', 40, -120); const ore = m.ore.slice(n);
          E.moveTo(S, { kind: 'base', i: 0 }, 20, -160); const bases = m.bases.map(b => [b.x, b.z]);
          const B = m.points.findIndex(p => p.n === 'B'); E.moveTo(S, { kind: 'point', i: B }, 30, 10); const b = [m.points[B].x, m.points[B].z];
          const A = m.points.findIndex(p => p.n === 'A'); E.moveTo(S, { kind: 'point', i: A }, -120, 50); const c = m.points.find(p => p.n === 'C');
          E.place(S, 'bags', 30, -40); const bags = m.bags.slice(-2);
          E.place(S, 'bridge', 0, 0, { x0: 150, z0: -20, x1: 150, z1: 20 }); const br = m.bridges.slice(-2);
          const t0 = m.trees.length; E.plant(S, 100, -40, 12); const planted = m.trees.length - t0;
          const sel = E.pick(S, 40, -120), gone = E.remove(S, sel), ore2 = m.ore.length;
          E.toggleMirror(S, false); E.place(S, 'rocks', 20, 20); const rocks1 = m.rocks.filter(t => Math.hypot(t[0] + 20, t[1] + 20) < 1).length;
          return { ore, bases, b, c: [c.x, c.z], bags, br, planted, odd: planted % 2, gone, ore2, n, rocks1 }; }""")
        check(r['ore'] == [{'x': 40, 'z': -120}, {'x': -40, 'z': 120}], f'an ore field is placed with its mirror ({r["ore"]})')
        check(r['bases'] == [[20, -160], [-20, 160]] and r['c'] == [120, -50], f'moving a base or point A moves its twin ({r["bases"]}, C {r["c"]})')
        check(r['b'] == [0, 0], f'point B stays at the centre while mirroring ({r["b"]})')
        check(len(r['bags']) == 2 and abs(r['bags'][0][2] - 3.14) < 0.2 and r['bags'][1][0] == -30, f'sandbags face the nearer base, mirrored ({r["bags"]})')
        check(len(r['br']) == 2 and r['br'][1]['x0'] == -150, f'a bridge gets a mirrored twin ({r["br"]})')
        check(r['planted'] > 0 and r['odd'] == 0, f'trees are planted in mirrored pairs ({r["planted"]})')
        check(r['gone'] and r['ore2'] == r['n'], 'deleting an ore field removes its twin too')
        check(r['rocks1'] == 0, 'with mirroring off, a rock is placed alone')

        # the map check: a base walled in by cliffs can't be reached
        r = await page.evaluate("""() => { const { S, E, check } = window.__editor; E.toggleMirror(S, false); E.snapshot(S);
          for (let a = 0; a < 6.3; a += 0.05) E.brush(S, 'cliff', -20 + Math.cos(a) * 40, 160 + Math.sin(a) * 40, 3, 1, 0.1);
          const c = check(); E.undo(S); return { c, after: check() }; }""")
        check(any('Base 2' in e for e in r['c']['errors']), f'the map check finds a base that can\'t be reached ({r["c"]["errors"]})')
        check(not any('Base 2' in e for e in r['after']['errors']), 'and clears it after undo')

        # reach as the game's pathfinding sees it: a 4 m gap in a cliff wall lets soldiers through but not vehicles;
        # a map saved with problems is a draft, kept out of the game's map list; the overlay shows the chokepoint
        r = await page.evaluate("""async () => { const { S, E, check, save, readMine } = window.__editor, c = await import('./src/config.js'); E.toggleMirror(S, false); E.snapshot(S);
          const wall = gap => { for (let x = -219; x <= 219; x += 2) if (Math.abs(x - 40) > gap / 2) E.brush(S, 'cliff', x, -110, 1.01, 1, 0.1); };   // one cell per step: an opening exactly `gap` m wide
          wall(4); const narrow = check();
          document.querySelector('#eBlocked').checked = true; document.querySelector('#eBlocked').dispatchEvent(new Event('change'));
          const amber = (() => { const N = S.T.CNN, C = S.clr; let n = 0; for (let x = 36; x <= 44; x += 2) { const k = Math.floor((-110 + 220) / 2) * N + Math.floor((x + 220) / 2); if (C[k] >= E.FIT.inf && C[k] < E.FIT.veh) n++; } return n; })();
          const overlay = window.__editor.VW && !!document.querySelector('#eBlocked').checked;
          document.querySelector('#eName').value = 'Draft wall'; save(); const id = S.id, rec = readMine()[id], listed = Object.keys(c.customMaps()).includes(id);
          E.undo(S); E.snapshot(S); wall(12); const wide = check(); E.undo(S);
          const all = readMine(); delete all[id]; localStorage.setItem(c.CUSTOM_MAPS_KEY, JSON.stringify(all)); S.id = null;
          return { narrow, wide, amber, overlay, draft: rec.draft, listed }; }""")
        check(any('Vehicles can' in e for e in r['narrow']['errors']) and not any('Soldiers' in e for e in r['narrow']['errors']), f'a 4 m gap: the map check says vehicles can\'t get through, soldiers can ({r["narrow"]["errors"]})')
        check(not any('Base 2' in e for e in r['wide']['errors']), f'a 12 m gap: vehicles get through ({r["wide"]["errors"]})')
        check(r['amber'] > 0 and r['overlay'], f'the overlay marks the gap as soldiers-only ({r["amber"]} cells)')
        check(r['draft'] is True and not r['listed'], 'a map saved with problems is a draft, not offered in the game')
        await page.evaluate("() => { const { S, E } = window.__editor; E.toggleMirror(S, true); document.querySelector('#eSym').value = 'rotate'; document.querySelector('#eBlocked').checked = false; }")

        # real input: a held brush, then dragging point A with the mouse
        await page.evaluate("() => { const { S, E, setTool } = window.__editor; E.toggleMirror(S, true); document.querySelector('#eSym').value = 'rotate'; setTool('raise'); document.querySelector('#eStr').value = 1; }")
        box = await page.evaluate("() => { const r = document.querySelector('#app canvas').getBoundingClientRect(); return [r.width, r.height]; }")
        cx, cy = box[0] / 2 + 160, box[1] / 2 + 120   # open ground on the near bank
        g0 = await page.evaluate(f"""() => {{ const {{ VW }} = window.__editor, c = document.querySelector('#app canvas').getBoundingClientRect(); const g = VW.groundAt((window.__ecam), {cx} / c.width * 2 - 1, -({cy} / c.height * 2 - 1)); return g && {{ x: g.x, z: g.z, y: window.__editor.S.T.hgt(g.x, g.z) }}; }}""")
        await page.mouse.move(cx, cy)
        u0 = await page.evaluate('() => window.__editor.S.undo.length')
        await page.mouse.down()
        await page.wait_for_timeout(1200)
        await page.mouse.up()
        r = await page.evaluate(f"() => {{ const S = window.__editor.S; return [S.undo.length, S.dirty, document.querySelector('#eState').textContent, {json.dumps(g0)}]; }}")
        g = r[3]
        rose = await page.evaluate(f"() => window.__editor.S.T.hgt({g['x']}, {g['z']}) - {g['y']}") if g else -1
        check(r[0] == u0 + 1 and r[1] and rose > 0.3, f'holding the mouse with a brush raises the ground under the cursor, as one undo step ({rose:.2f} m, {r[2]!r})')
        # drag point A by its screen position
        pa = await page.evaluate("""() => { const { S } = window.__editor, A = S.m.points.find(p => p.n === 'A'), v = new (window.__ethree.Vector3)(A.x, S.T.groundY(A.x, A.z), A.z).project(window.__ecam), c = document.querySelector('#app canvas').getBoundingClientRect();
          return [(v.x + 1) / 2 * c.width, (1 - v.y) / 2 * c.height, A.x, A.z]; }""")
        await page.keyboard.press('v')
        await page.mouse.move(pa[0], pa[1]); await page.mouse.down(); await page.mouse.move(pa[0] + 40, pa[1] + 10, steps=5); await page.mouse.up()
        r = await page.evaluate("() => { const m = window.__editor.S.m, A = m.points.find(p => p.n === 'A'), C = m.points.find(p => p.n === 'C'); return [A.x, A.z, C.x, C.z]; }")
        check(abs(r[0] - pa[2]) + abs(r[1] - pa[3]) > 3 and abs(r[0] + r[2]) < 0.05 and abs(r[1] + r[3]) < 0.05, f'dragging point A with the mouse moves it, and C mirrors it ({pa[2:]} -> {r})')

        # save, then the game lists it and plays its terrain
        await page.fill('#eName', 'Test ridge')
        await page.click('#eSave')
        r = await page.evaluate("() => { const { S, readMine } = window.__editor; return { id: S.id, dirty: S.dirty, mine: Object.values(readMine()).map(m => m.name), probe: [S.m.points[0].x, S.m.points[0].z, S.T.hgt(S.m.points[0].x, S.m.points[0].z)] }; }")
        check(r['id'] and not r['dirty'] and 'Test ridge' in r['mine'], f'saving keeps the map in the browser ({r["mine"]})')
        mid, probe = r['id'], r['probe']

        # export: a map file and a game file
        async with page.expect_download() as dl:
            await page.click('#eExport'); await page.click('[data-x="json"]')
        path = await (await dl.value).path()
        exported = json.load(open(path))
        async with page.expect_download() as dl2:
            await page.click('#eExport'); await page.click('[data-x="js"]')
        js = open(await (await dl2.value).path()).read()
        check(exported['name'] == 'Test ridge' and exported['format'] == 1 and len(exported['heights']) > 30000, f'exporting gives a map file ({exported["name"]}, {len(exported["heights"])} chars of heights)')
        check(js.startswith('// Test ridge') and 'export default {' in js and (await dl2.value).suggested_filename == 'river.js', f'and a game file for src/maps ({(await dl2.value).suggested_filename})')

        # import: a renamed copy opens as a new, unsaved map; a broken file is refused
        tmp = tempfile.mkdtemp()
        exported['name'] = 'Imported copy'
        good, bad = os.path.join(tmp, 'good.json'), os.path.join(tmp, 'bad.json')
        json.dump(exported, open(good, 'w')); json.dump({**exported, 'points': []}, open(bad, 'w'))
        await page.set_input_files('#eFile', bad)
        for _ in range(50):   # reading the file and drawing the page can take a few slow frames
            await page.wait_for_timeout(100)
            if 'three capture points' in await page.evaluate("() => document.querySelector('#etoast').textContent"):
                break
        t = await page.evaluate("() => document.querySelector('#etoast').textContent")
        check('three capture points' in t, f'a broken map file is refused with the reason ({t!r})')
        await page.set_input_files('#eFile', good)
        await page.wait_for_function("() => window.__editor.S.m.name === 'Imported copy'")
        r = await page.evaluate("() => { const S = window.__editor.S; return [S.id, S.dirty]; }")
        check(r[0] is None and r[1], 'an imported map opens as a new, unsaved map')
        check(not errors, f'editor: no page errors ({errors[:3]})')

        # play-test: back to the shipped copy we saved, then into the game on it
        await page.evaluate(f"() => {{ const ed = window.__editor; ed.open(ed.readMine()['{mid}'], {{ id: '{mid}' }}); }}")
        async with page.expect_navigation():
            await page.click('#ePlay')
        await page.wait_for_function('() => window.__spearpoint && window.__spearpointDebug', timeout=30000)
        r = await page.evaluate(f"""async () => {{ const c = await import('./src/config.js'), w = await import('./src/world.js');
          return {{ key: c.MAP_KEY, name: c.MAP.name, h: w.hgt({probe[0]}, {probe[1]}), list: [...document.querySelectorAll('#skirmish [data-k="map"]')].map(b => [b.textContent, b.classList.contains('mine')]),
            editor: document.querySelector('#openEditor').getAttribute('href') }}; }}""")
        check(r['key'] == f'custom:{mid}' and r['name'] == 'Test ridge', f'play-test opens the game on the saved map ({r["key"]})')
        check(abs(r['h'] - probe[2]) < 0.02, f'the game\'s terrain is the edited terrain ({r["h"]:.2f} m vs {probe[2]:.2f} m)')
        check(['Test ridge', True] in r['list'], f'the start screen lists it, marked as yours ({r["list"]})')
        check(r['editor'] == f'editor.html?map=custom%3A{mid}', f'the start screen\'s Map editor button opens this map ({r["editor"]})')
        await page.click('#deploy')
        await page.wait_for_function('() => window.__spearpoint.started')
        await page.evaluate('() => window.__spearpointDebug.step(undefined, 600)')
        r = await page.evaluate('() => [window.__spearpoint.squads.length, window.__spearpoint.buildings.filter(b => b.alive).length]')
        check(r[0] > 0 and r[1] > 4, f'a match runs on it ({r[0]} squads, {r[1]} buildings after 20 s)')
        check(not errors, f'game on the custom map: no page errors ({errors[:3]})')
        await browser.close()

    print(f'\n{"FAILED" if failures else "EDITOR PASSED"}: {len(failures)} failure(s)')
    sys.exit(1 if failures else 0)


asyncio.run(main())
