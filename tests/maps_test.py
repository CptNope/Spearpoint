"""Maps test (v0.7, ADR 0039; map data, ADR 0050).

For each map: it loads by ?map=, the terrain and impassable ground mirror through the centre, a tank can drive from
base to base on open ground, the centre line has exactly three crossings, capture points and ore fields stand on open
ground, structures can't go on water or cliffs, and a soldier you drive stops at the water's edge or the cliff foot.
Then the setup panel: picking a map reloads into it, and the end screen names it.

Run:  python3 tests/maps_test.py
"""
import asyncio
import sys

from playwright.async_api import async_playwright

from harness import open_game

GEO = """async () => { const midZ = x => /map=pass/.test(location.search) ? -10 * Math.sin(x * 0.0125) : -12 * Math.sin(x * 0.0125) + 7 * Math.sin(x * 0.035);   // the river's (or ridge's) centre line, as the shipped maps were drawn
  const w = await import('./src/world.js'), c = await import('./src/config.js'), M = c.MAP;
  let asym = 0; for (let i = 0; i < 600; i++) { const x = Math.sin(i * 12.9898) * 190, z = Math.cos(i * 78.233) * 190;
    if (Math.abs(w.hgt(x, z) - w.hgt(-x, -z)) > 1e-6 || w.terrainBlocked(x, z) !== w.terrainBlocked(-x, -z)) asym++; }
  const path = w.findPath(M.bases[0].x, M.bases[0].z + 30, M.bases[1].x, M.bases[1].z - 30, 2.2);
  const runs = []; let open = false; for (let x = -190; x <= 190; x += 1) { const o = !w.terrainBlocked(x, midZ(x)); if (o && !open) runs.push([x, x]); if (o) runs[runs.length - 1][1] = x; open = o; }
  return { key: c.MAP_KEY, asym, path: path ? path.length : 0, wet: path ? path.filter(q => w.terrainBlocked(q.x, q.z)).length : -1,
    runs, points: M.points.filter(p => w.terrainBlocked(p.x, p.z)).length, ore: M.ore.filter(o => w.terrainBlocked(o.x, o.z)).length }; }"""


async def main():
    failures = []

    def check(cond, msg):
        print(('  ok   ' if cond else '  FAIL ') + msg)
        if not cond:
            failures.append(msg)

    async with async_playwright() as p:
        for key in ['valley', 'river', 'pass']:
            browser, page, errors = await open_game(p, f'?map={key}')
            r = await page.evaluate(GEO)
            widths = [b - a for a, b in r['runs']]
            check(r['key'] == key and r['asym'] == 0, f'{key}: loads, and its terrain mirrors through the centre ({r["asym"]} mismatches)')
            check(r['path'] > 1 and r['wet'] == 0, f'{key}: a tank can drive base to base on open ground ({r["path"]} waypoints)')
            if key == 'valley':
                check(len(widths) == 1, f'valley: the middle is open all the way across ({r["runs"]})')
            else:
                check(len(widths) == 3 and min(widths) >= 12, f'{key}: exactly three crossings, each at least 12 m wide ({r["runs"]})')
            check(r['points'] == 0 and r['ore'] == 0, f'{key}: capture points and ore fields are on open ground')
            if key != 'valley':
                r = await page.evaluate("""async () => { const midZ = x => /map=pass/.test(location.search) ? -10 * Math.sin(x * 0.0125) : -12 * Math.sin(x * 0.0125) + 7 * Math.sin(x * 0.035);   // the river's (or ridge's) centre line, as the shipped maps were drawn
  const G = window.__spearpoint, D = window.__spearpointDebug, w = await import('./src/world.js'), e = await import('./src/entities.js');
                  // a power plant at the near edge of the crossing zone, then try to build into the river / onto the ridge beside it
                  const x = 60; let zw = midZ(x); while (w.terrainBlocked(x, zw)) zw -= 0.5;   // zw: the near edge
                  D.placeBuilding(0, 'power', x, zw - 26, true);
                  return [e.canPlace(0, 'gtower', x, zw + 1), e.canPlace(0, 'gtower', x + 14, zw - 26)]; }""")
                check('water or cliffs' in str(r[0]) and not r[1], f'{key}: structures can\'t be placed on water or cliffs, but can on the bank ({r})')
                await page.click('#deploy')
                await page.wait_for_function('() => window.__spearpoint.started')
                r = await page.evaluate("""async () => { const midZ = x => /map=pass/.test(location.search) ? -10 * Math.sin(x * 0.0125) : -12 * Math.sin(x * 0.0125) + 7 * Math.sin(x * 0.035);   // the river's (or ridge's) centre line, as the shipped maps were drawn
  const G = window.__spearpoint, D = window.__spearpointDebug, w = await import('./src/world.js');
                  G.frozen = true; const s = G.squads.find(q => q.team === 0 && q.type === 'rifle'), u = s.leader; D.possess(u); G.mode = 'tp';
                  const x = 60, z0 = midZ(x); let z = z0 - 40; while (w.terrainBlocked(x, z + 3)) z -= 1; while (!w.terrainBlocked(x, z + 3)) z += 0.5;
                  u.p.set(x, D.groundY(x, z - 6), z - 6); G.yaw = 0; window.__u = u; return [+z.toFixed(1)]; }""")
                await page.keyboard.down('KeyW')
                await page.evaluate('() => window.__spearpointDebug.step(undefined, 150)')
                await page.keyboard.up('KeyW')
                r2 = await page.evaluate("""async () => { const w = await import('./src/world.js'), u = window.__u; return [+u.p.z.toFixed(3), w.terrainBlocked(u.p.x, u.p.z), w.groundBlocked(u.p.x, u.p.z), window.__spearpoint.P === u]; }""")
                check(not r2[1] and r2[3] and r2[0] > r[0] - 6, f'{key}: a soldier you drive walks up to the edge and stops there ({r2}, edge about {r[0] + 3} m)')
            if key == 'river':
                r = await page.evaluate("""async () => { const w = await import('./src/world.js'), e = await import('./src/entities.js'), c = await import('./src/config.js'), D = window.__spearpointDebug;
                  const dry = c.MAP.points.map(p => +(D.groundY(p.x, p.z) - w.WATER).toFixed(2));
                  // how far each flank point's capture circle stands from the river (the island's B is meant to be ringed by it)
                  const clear = c.MAP.points.filter(p => p.n !== 'B').map(p => { let d = 99; for (let a = 0; a < 6.283; a += 0.2) for (let r = 0; r < 40; r += 1) { const x = p.x + Math.sin(a) * r, z = p.z + Math.cos(a) * r; if (w.hgt(x, z) < w.WATER + 0.5 && !w.onBridge(x, z)) { d = Math.min(d, r); break; } } return d; });
                  const deck = [-35, -25, 25, 35].map(z => +(D.groundY(0, z) - w.WATER).toFixed(1)), under = +(w.hgt(0, -25) - w.WATER).toFixed(1);
                  const path = w.findPath(0, -70, 0, 0, 2.2), viaBridge = path ? path.some(q => w.onBridge(q.x, q.z)) : false;
                  const ford = w.findPath(-110, -60, -110, 60, 2.2);
                  let water = null; (await import('./src/engine.js')).scene.traverse(o => { if (o.material && o.material.isShaderMaterial && o.geometry.attributes.depth) water = o; });
                  return { dry, clear, deck, under, viaBridge, ford: !!ford, build: (D.placeBuilding(0, 'power', 26, -62, true), e.canPlace(0, 'gtower', 0, -30)), water: !!water, fogged: !!(water && water.material.uniforms.fogTex.value) }; }""")
                check(min(r['dry']) > 0.2, f'river: every capture point stands on dry ground above the water ({r["dry"]} m)')
                check(min(r['clear']) >= 15, f'river: A and C stand on the banks, at least 15 m from the water and the fords ({r["clear"]} m)')
                check(min(r['deck']) > 1 and r['under'] < -2, f'river: the bridges carry units above the deep channel (deck {r["deck"]} m over water {r["under"]} m deep)')
                check(r['viaBridge'] and r['ford'], f'river: the way onto B\'s island is over a bridge, and the fords cross on the flanks ({r["viaBridge"]}, {r["ford"]})')
                check('bridge' in str(r['build']), f'river: nothing can be built on a bridge ({r["build"]})')
                check(r['water'] and r['fogged'], f'river: the water is the depth-shaded surface, darkened by the fog of war ({r["water"]}, {r["fogged"]})')
            check(not errors, f'{key}: no page errors ({errors[:3]})')
            await browser.close()

        # map data (ADR 0050): the format round-trips, and a map kept in the browser is offered and played like a
        # shipped one; a broken one is left out, and a save on a map that's gone reads as empty
        browser, page, errors = await open_game(p, '')
        r = await page.evaluate("""async () => { const md = await import('./src/mapdata.js'), c = await import('./src/config.js');
          const h = new Float32Array([0, 1.25, -3.5, 327.66, -0.01]), back = md.unpackHeights(md.packHeights(h), 5), bits = [1, 0, 0, 1, 1, 0, 1, 0, 0, 1, 1];
          const ok = [...back].every((v, i) => Math.abs(v - h[i]) < 0.006) && md.unpackBits(md.packBits(bits), 11).join('') === bits.join('');
          const shipped = Object.entries(c.BUILTIN_MAPS).map(([k, m]) => [k, md.checkMap(m)]);
          const v = c.BUILTIN_MAPS.valley, H = md.unpackHeights(v.heights, 111 * 111);
          for (let j = 0; j < 111; j++) for (let i = 0; i < 111; i++) { const x = i * 4 - 220, z = j * 4 - 220; if (Math.hypot(x - 60, z + 40) < 20 || Math.hypot(x + 60, z - 40) < 20) H[j * 111 + i] += 9; }   // two mesas
          const mine = { ...v, name: 'Test mesas', blurb: 'Two mesas.', heights: md.packHeights(H), trees: [[60, -40, 1, 0], [-60, 40, 1, 0]], bases: [v.bases[0], { x: 150, z: 120 }] };   // the enemy base off the mirror line
          localStorage.setItem(c.CUSTOM_MAPS_KEY, JSON.stringify({ t1: mine, broken: { ...v, points: [] } }));
          localStorage.setItem('spearpoint.save.1', JSON.stringify({ version: 1, map: 'custom:gone', vs: '1v1', savedAt: 1 }));
          return { ok, shipped, bad: md.checkMap({ ...v, bases: [{ x: 0, z: 300 }, v.bases[1]] }) }; }""")
        check(r['ok'], 'map data: heights and bitsets survive packing')
        check(all(e is None for _, e in r['shipped']), f'map data: the three shipped maps pass the map check ({r["shipped"]})')
        check('on the map' in str(r['bad']), f'map data: a base off the map is refused ({r["bad"]})')
        await page.goto(page.url.split('?')[0] + '?map=custom:t1')
        await page.wait_for_function('() => window.__spearpoint && window.__spearpointDebug', timeout=20000)
        r = await page.evaluate("""async () => { const c = await import('./src/config.js'), w = await import('./src/world.js'), s = await import('./src/save.js');
          return { key: c.MAP_KEY, maps: [...document.querySelectorAll('#skirmish [data-k="map"]')].map(b => b.textContent), mesa: +(w.hgt(60, -40) - w.hgt(60, -80)).toFixed(1),
            tree: w.trees.some(t => t.x === 60 && t.z === -40), slot: s.read(1) }; }""")
        check(r['key'] == 'custom:t1' and 'Test mesas' in r['maps'] and len(r['maps']) == 4, f'a custom map is listed after the shipped ones and loads ({r["key"]}, {r["maps"]})')
        check(r['mesa'] > 6 and r['tree'], f'a custom map\'s terrain and scenery are what it says (mesa {r["mesa"]} m, tree {r["tree"]})')
        check(r['slot'] is None, 'a save on a map that no longer exists reads as an empty slot')
        # #41: on a map that isn't mirrored, the enemy's scout heads for your real start, not the mirror of its own
        await page.click('#deploy')
        await page.wait_for_function('() => window.__spearpoint.started')
        r = await page.evaluate("""() => { const G = window.__spearpoint, D = window.__spearpointDebug; let first = null;
          for (let i = 0; i < 40 && !first; i++) { D.step(undefined, 15); const s = G.squads.find(q => q.team === 1 && q.scouting && q.order); if (s) first = [Math.round(s.order.x), Math.round(s.order.z)]; }
          return first; }""")
        check(r and abs(r[0]) < 25 and abs(r[1] + 170) < 25, f'the enemy scout heads first for your real start at (0, -170), not the mirror spot (-150, -120) ({r})')
        check(not errors, f'custom maps: no page errors ({errors[:3]})')
        await browser.close()
        # 1v2 on the river: the two enemy bases get level pads of their own, clear of trees
        browser, page, errors = await open_game(p, '?map=river&vs=1v2')
        r = await page.evaluate("""async () => { const c = await import('./src/config.js'), w = await import('./src/world.js');
          return c.MAP.vs2bases.map(b => { let lo = 99, hi = -99; for (let a = 0; a < 6.28; a += 0.4) for (const d of [0, 15, 30]) { const h = w.hgt(b.x + Math.sin(a) * d, b.z + Math.cos(a) * d); lo = Math.min(lo, h); hi = Math.max(hi, h); }
            return [+(hi - lo).toFixed(2), w.trees.filter(t => Math.hypot(t.x - b.x, t.z - b.z) < 50).length, w.terrainBlocked(b.x, b.z)]; }); }""")
        check(all(d < 1.5 and n == 0 and not blk for d, n, blk in r), f'1v2: each enemy base stands on a level pad, clear of trees ([rise m, trees, blocked] {r})')
        check(not errors, f'1v2 river: no page errors ({errors[:3]})')
        await browser.close()

        # the setup panel: picking a map reloads into it; the end screen names it
        browser, page, errors = await open_game(p, '')
        r = await page.evaluate("() => [...document.querySelectorAll('#skirmish [data-k=\"map\"]')].map(b => b.textContent)")
        check(r == ['Valley', 'River crossing', 'Mountain pass'], f'the setup panel offers the three maps ({r})')
        async with page.expect_navigation():
            await page.click('#skirmish [data-v="river"]')
        await page.wait_for_function('() => window.__spearpoint && window.__spearpointDebug', timeout=20000)
        r = await page.evaluate("async () => [(await import('./src/config.js')).MAP_KEY, document.querySelector('#skirmish [data-k=\"map\"].on').textContent]")
        check(r == ['river', 'River crossing'], f'picking a map reloads into it and keeps it selected ({r})')
        await page.click('#deploy')
        await page.wait_for_function('() => window.__spearpoint.started')
        await page.evaluate("() => window.__spearpoint.buildings.filter(b => b.team === 1 && ['hq', 'barracks', 'factory'].includes(b.type)).forEach(b => window.__spearpointDebug.destroyBuilding(b))")
        await page.wait_for_function("() => !document.querySelector('#end').classList.contains('gone')", timeout=15000)
        end = await page.evaluate("() => document.querySelector('#endS').textContent")
        check('River crossing' in end, f'the end screen names the map ({end[:60]!r})')
        check(not errors, f'no page errors ({errors[:3]})')
        await browser.close()

    print(f'\n{"FAILED" if failures else "MAPS PASSED"}: {len(failures)} failure(s)')
    sys.exit(1 if failures else 0)


asyncio.run(main())
