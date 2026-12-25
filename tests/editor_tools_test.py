"""Map editor tools and sizes test (ADR 0055).

Sizes: small (320 m) and large (560 m) maps are valid, open cleanly in the editor with a clear map check, scale their
bases, points, ore and 1v2 spots, survive a link, and play in the game (with the right terrain and fog sizes).
Water levels: two pools at different heights each block and ford by their own level, save in the several-levels form,
survive saving, links and reopening, and draw at both heights in the game; one level keeps the older form; the level
slider moves the water when there is only one level; a ninth level is refused.
Paint: painting changes the ground's colour at the brush and its twin, saves, and loads in the game; erasing clears it.
Roughen keeps the map symmetric. A plateau rises to its height with a flat top, and cliff edges wall it in; a ramp up
its side cuts through and makes the top reachable again. The New map dialog makes a small map.

Run:  python3 tests/editor_tools_test.py
"""
import asyncio
import sys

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
        browser, page, errors = await open_game(p, '?map=valley', 1400, 860, **ED)

        # ---------- sizes ----------
        r = await page.evaluate("""async () => { const { E, check } = window.__editor, md = await import('./src/mapdata.js'), out = {};
          for (const k of ['small', 'large']) {
            const m = E.blankMap('hills', k), S = E.openMap(m), v = E.validate(S), code = await md.encodeLink(E.mapOf(S)), back = await md.decodeLink(code), v2 = md.vs2Default(m.size);
            out[k] = { size: m.size, err: md.checkMap(m), errors: v.errors, warnings: v.warnings, base: m.bases[1].z, pointA: m.points[0].x, vs2: v2.bases[0], link: back.heights === E.mapOf(S).heights && back.size === m.size, sym: E.isMirrored(S) };
          }
          return out; }""")
        for k, half in (('small', 160), ('large', 280)):
            v = r[k]
            check(v['err'] is None and not v['errors'] and v['sym'], f'a new {k} map ({v["size"]} m) is valid, symmetric and passes the map check ({v["errors"]}; warnings {v["warnings"]})')
            check(abs(v['base']) < half - 24 and abs(v['vs2']['z']) < half - 24 and v['link'], f'{k}: bases (z {v["base"]}), points (A at x {v["pointA"]}) and 1v2 spots ({v["vs2"]}) fit the map, and its link round-trips')

        # ---------- water at two levels ----------
        r = await page.evaluate("""async () => { const { E } = window.__editor, md = await import('./src/mapdata.js');
          const S = E.openMap(E.blankMap('flat')); E.setSymmetry(S, 'rotate'); const T = S.T;
          for (let i = 0; i < 40; i++) E.brush(S, 'lower', -100, -60, 14, 1, 0.05);   // a low pit
          for (let i = 0; i < 60; i++) E.brush(S, 'raise', 100, -140, 22, 1, 0.05); for (let i = 0; i < 90; i++) E.brush(S, 'lower', 100, -140, 9, 1, 0.05);   // a pit in a hill
          E.setWaterLevel(S, -2.5); E.brush(S, 'water', -100, -60, 16, 1, 0.05);
          E.pickLevel(S, -1); E.setWaterLevel(S, 6.5); E.brush(S, 'water', 100, -140, 12, 1, 0.05);
          const lv = [T.levelAt(-100, -60), T.levelAt(100, -140), T.levelAt(-100, 140), T.levelAt(0, 0)];
          const deep = [T.terrainBlocked(-100, -60), T.terrainBlocked(100, -140), T.terrainBlocked(100, 60)];
          const m = E.mapOf(S), err = md.checkMap(m), back = await md.decodeLink(await md.encodeLink(m)), S2 = E.openMap(back);
          const same = [S2.T.levelAt(-100, -60), S2.T.levelAt(100, -140)];
          // one level: the older form, and the slider moves it
          const S3 = E.openMap(E.blankMap('flat')); E.setWaterLevel(S3, -1); E.brush(S3, 'water', 0, -100, 10, 1, 0.05); E.setWaterLevel(S3, 2); const one = E.mapOf(S3).water, oneLevel = S3.T.levelAt(0, -100);
          // with two levels: "new level" leaves the water alone; picking a level moves only its water
          E.pickLevel(S, -1); E.setWaterLevel(S, 0); const kept = [T.levelAt(-100, -60), T.levelAt(100, -140)];
          E.pickLevel(S, 0); E.setWaterLevel(S, -3); const moved = [T.levelAt(-100, -60), T.levelAt(100, -140)];
          // a ninth level
          const S4 = E.openMap(E.blankMap('flat')); E.setSymmetry(S4, 'off'); let refused = null;
          for (let k = 0; k < 9; k++) { E.pickLevel(S4, -1); E.setWaterLevel(S4, k); const sp = E.brush(S4, 'water', -150 + k * 35, 0, 5, 1, 0.05); if (k === 8) refused = sp === null; }
          return { lv, deep, form: Object.keys(m.water).sort(), levels: m.water.levels, err, same, one: Object.keys(one).sort(), oneLevel, kept, moved, refused, levels4: S4.T.levels.length }; }""")
        check(r['lv'][:3] == [-2.5, 6.5, 6.5] and r['lv'][3] is None, f'two pools hold water at their own levels, each with its twin ({r["lv"]})')
        check(all(r['deep']), f'both are deep enough to block, by their own level ({r["deep"]})')
        check(r['form'] == ['at', 'levels'] and r['err'] is None and r['same'] == [-2.5, 6.5], f'several levels save in their own form and survive a link and reopening ({r["levels"]})')
        check(r['one'] == ['level', 'wet'] and r['oneLevel'] == 2, f'a map with one level keeps the older form, and the slider moves its water ({r["one"]}, {r["oneLevel"]} m)')
        check(r['kept'] == [-2.5, 6.5] and r['moved'] == [-3, 6.5], f'with "New level" picked the slider leaves the water alone; with a level picked it moves only that water ({r["moved"]})')
        check(r['refused'] and r['levels4'] == 8, f'a ninth water level is refused ({r["levels4"]} levels)')

        # ---------- paint, roughen, plateau, ramp ----------
        r = await page.evaluate("""() => { const { E } = window.__editor, S = E.openMap(E.blankMap('flat')), T = S.T, c = new (window.__ethree.Color)(), col = (x, z) => T.groundColor(x, z, T.hgt(x, z), c).getHexString();
          const before = col(60, 60), v = (x, z) => T.PAINT[Math.round((z + T.HALF) / 4) * T.N1 + Math.round((x + T.HALF) / 4)];
          S.paint = 1; E.brush(S, 'paint', 60, 60, 8, 1, 0.1); const road = col(60, 60), twin = [v(60, 60), v(-60, -60)], m = E.mapOf(S);
          S.paint = 0; E.brush(S, 'paint', 60, 60, 8, 1, 0.1); const gone = col(60, 60);
          // roughen
          for (let i = 0; i < 10; i++) E.brush(S, 'roughen', -80, 40, 20, 1, 0.1); const rough = Array.from({ length: 9 }, (_, k) => T.hgt(-80 + (k % 3 - 1) * 8, 40 + (Math.floor(k / 3) - 1) * 8)); const spread = Math.max(...rough) - Math.min(...rough);
          return { before, road, twin, painted: !!m.paint, gone, spread: +spread.toFixed(2), sym: E.isMirrored(S) }; }""")
        check(r['road'] != r['before'] and r['twin'] == [1, 1] and r['painted'], f'painting a road changes the ground\'s colour there and at the twin spot, and saves ({r["before"]} -> {r["road"]})')
        check(r['gone'] == r['before'], 'Erase paint puts the ground back')
        check(r['spread'] > 0.5 and r['sym'], f'roughen makes bumps ({r["spread"]} m) and keeps the map symmetric')
        r = await page.evaluate("""() => { const { E } = window.__editor, S = E.openMap(E.blankMap('flat')), T = S.T; S.plateauRise = 8; S.cliffEdges = true;
          const h0 = T.hgt(70, -60); E.snapshot(S); for (let i = 0; i < 120; i++) E.brush(S, 'plateau', 70 + Math.cos(i) * 4, -60 + Math.sin(i) * 4, 18, 1, 0.05, h0);
          E.cliffSteep(S, 40, -90, 100, -30);
          const top = [T.hgt(70, -60), T.hgt(74, -56), T.hgt(66, -64)], rim = [0, 1, 2, 3, 4, 5, 6, 7].filter(k => { const a = k * Math.PI / 4; for (let d = 8; d < 22; d += 2) if (T.cliffAt(70 + Math.cos(a) * d, -60 + Math.sin(a) * d)) return true; return false; }).length;
          const twinCliff = [0, 1, 2, 3].filter(k => { const a = k * Math.PI / 2; for (let d = 8; d < 22; d += 2) if (T.cliffAt(-70 + Math.cos(a) * d, 60 + Math.sin(a) * d)) return true; return false; }).length;
          // an ore field on top can't be reached until a ramp goes up
          S.m.ore.push({ x: 70, z: -60 }, { x: -70, z: 60 }); E.syncTerrain(S);
          const walled = E.validate(S).warnings.filter(w => /Ore field/.test(w)).length;
          E.ramp(S, 70, -110, 70, -62, 6);
          const slope = [T.hgt(70, -100), T.hgt(70, -86), T.hgt(70, -74)], open = E.validate(S).warnings.filter(w => /Ore field/.test(w)).length;
          return { h0, top, rim, twinCliff, walled, open, slope, sym: E.isMirrored(S) }; }""")
        check(all(abs(t - r['h0'] - 8) < 0.3 for t in r['top']), f'a plateau rises 8 m with a flat top ({r["h0"]:.1f} m -> {[round(t, 2) for t in r["top"]]})')
        check(r['rim'] == 8 and r['twinCliff'] == 4, f'with cliff edges, cliffs ring it on every side, and its twin ({r["rim"]} of 8 directions)')
        check(r['walled'] >= 1, f'an ore field on top is out of harvesters\' reach ({r["walled"]} warnings)')
        check(r['slope'][0] < r['slope'][1] < r['slope'][2] and r['open'] == 0 and r['sym'], f'a ramp up its side slopes evenly, cuts through the cliff and makes the top reachable, keeping symmetry ({[round(v, 2) for v in r["slope"]]})')

        # ---------- the New map dialog makes a small map ----------
        await page.click('#eNew'); await page.check('input[name=nsize][value=small]')
        await page.evaluate("() => { window.confirm = () => true; }")
        await page.click('[data-new="hills"]')
        r = await page.evaluate("() => { const S = window.__editor.S; return [S.m.size, S.T.HALF, window.__editor.check().errors]; }")
        check(r[0] == 320 and r[1] == 160 and not r[2], f'New map → Small makes a 320 m map ({r})')
        await page.set_viewport_size({'width': 1280, 'height': 720}); await page.wait_for_timeout(400)
        r = await page.evaluate("() => { const e = document.querySelector('#etools'), q = e.getBoundingClientRect(), bs = [...e.querySelectorAll('button')]; return [bs.filter(b => { const r = b.getBoundingClientRect(); return r.bottom <= q.bottom + 1 && r.right <= q.right + 1 && r.top >= q.top - 1; }).length, bs.length, e.className]; }")
        check(r[0] == r[1] == 20, f'at 1280 x 720 every tool shows without scrolling ({r[0]} of {r[1]}, {r[2]})')
        # the game's own models stand on the map (ADR 0061), each in two weights: close and far
        r = await page.evaluate("""async () => { const VW = await import('./src/editor/view.js'), { scene } = await import('./src/engine.js'), { camera, sun, SUN } = await import('./src/engine.js'); await VW.artReady; VW.refreshObjects();
          const count = () => { let near = 0, far = 0; scene.traverse(o => { if (o.isInstancedMesh && o.visible && o.userData.near !== undefined) o.userData.near ? near++ : far++; }); return [near, far]; };
          const was = VW.cam.dist; VW.cam.dist = 60; VW.placeCamera(camera, sun, SUN); const close = count(); VW.cam.dist = 330; VW.placeCamera(camera, sun, SUN); const away = count(); VW.cam.dist = was; return [close, away]; }""")
        check(r[0][0] > 0 and r[0][1] == 0 and r[1][0] == 0 and r[1][1] == r[0][0], f"the game's models stand on the map, lighter from far away ({r})")
        check(not errors, f'tools: no page errors ({errors[:3]})')
        await browser.close()

        # ---------- the game plays them ----------
        browser, page, errors = await open_game(p, '', 1280, 760, **ED)
        await page.evaluate("""() => { const { E } = window.__editor, out = {};
          for (const k of ['small', 'large']) { const S = E.openMap(E.blankMap('hills', k)); S.paint = 1; E.brush(S, 'paint', 0, -40, 10, 1, 0.1); out[k] = { ...E.mapOf(S), name: k + ' test' }; }
          const S = E.openMap(E.blankMap('flat'));
          for (let i = 0; i < 40; i++) E.brush(S, 'lower', -100, -60, 14, 1, 0.05);
          for (let i = 0; i < 60; i++) E.brush(S, 'raise', 100, -140, 22, 1, 0.05); for (let i = 0; i < 90; i++) E.brush(S, 'lower', 100, -140, 9, 1, 0.05);
          E.setWaterLevel(S, -2.5); E.brush(S, 'water', -100, -60, 16, 1, 0.05); E.pickLevel(S, -1); E.setWaterLevel(S, 6.5); E.brush(S, 'water', 100, -140, 12, 1, 0.05);
          out.pools = { ...E.mapOf(S), name: 'Two pools' };
          localStorage.setItem('spearpoint.maps.v1', JSON.stringify(out)); }""")
        base = page.url.split('editor.html')[0]
        for key, half in (('small', 160), ('large', 280), ('pools', 220)):
            await page.goto(base + f'index.html?map=custom:{key}')
            await page.wait_for_function('() => window.__spearpoint && window.__spearpointDebug', timeout=30000)
            await page.click('#deploy'); await page.wait_for_function('() => window.__spearpoint.started')
            await page.evaluate('() => window.__spearpointDebug.step(undefined, 600)')
            r = await page.evaluate("""async () => { const w = await import('./src/world.js'), f = await import('./src/fog.js'), G = window.__spearpoint;
              return { half: w.HALF, nf: f.NF, squads: G.squads.length, bld: G.buildings.filter(b => b.alive).length, lv: [w.levelAt(-100, -60), w.levelAt(100, -140)], paint: w.T.PAINT.some(v => v) }; }""")
            ok = r['half'] == half and r['nf'] == half * 2 // 4 and r['squads'] > 0 and r['bld'] > 4
            extra = (r['lv'] == [-2.5, 6.5]) if key == 'pools' else r['paint']
            check(ok and extra, f'the game plays the {key} map: {half * 2} m, fog grid {r["nf"]} cells, {r["squads"]} squads and {r["bld"]} buildings after 20 s, {"water at both levels" if key == "pools" else "its paint"} ({r["lv"] if key == "pools" else r["paint"]})')
        check(not errors, f'game on the new maps: no page errors ({errors[:3]})')
        await browser.close()

    print(f'\n{"FAILED" if failures else "EDITOR TOOLS PASSED"}: {len(failures)} failure(s)')
    sys.exit(1 if failures else 0)


asyncio.run(main())
