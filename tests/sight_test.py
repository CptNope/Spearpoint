"""Sight over terrain test (v0.7, ADR 0041).

Hills, the mountain ridge, river banks and woods block sight on the fog grid: a soldier at the foot of the ridge sees none of
the far side; across the river he sees the water and the far bank; a soldier just behind a crest can't see the hollow
beyond it, but one standing on the crest can; a tower sees further over the same crest than a soldier; ground right
around an eye is always visible; and an enemy hidden behind the ridge can't be targeted. Stamping stays cheap.

Run:  python3 tests/sight_test.py
"""
import asyncio
import sys

from playwright.async_api import async_playwright

from harness import open_game

SETUP = """async () => { const G = window.__spearpoint, D = window.__spearpointDebug; G.frozen = true;
  window.__f = await import('./src/fog.js'); window.__w = await import('./src/world.js');
  const s = G.squads.find(q => q.team === 0 && q.type === 'rifle'); window.__u = s.leader;
  // park every other blue eye far away in a corner, so only the test eye counts
  for (const u of G.units) if (u.team === 0 && u !== s.leader) u.p.set(-190, D.groundY(-190, -190), -190);
  for (const b of G.buildings) if (b.team === 0) { b._x = b.x; b._z = b.z; }
  return true; }"""
# what a single soldier standing at (x, z) sees, with structures out of the picture
SEE = """([x, z]) => { const G = window.__spearpoint, D = window.__spearpointDebug, f = window.__f, u = window.__u;
  u.p.set(x, D.groundY(x, z), z); const keep = G.buildings.filter(b => b.team === 0); keep.forEach(b => { b.alive = false; });
  f.stamp(0); keep.forEach(b => { b.alive = true; }); return true; }"""


async def main():
    failures = []

    def check(cond, msg):
        print(('  ok   ' if cond else '  FAIL ') + msg)
        if not cond:
            failures.append(msg)

    async with async_playwright() as p:
        # ---------- mountain pass: the ridge hides the far side ----------
        browser, page, errors = await open_game(p, '?map=pass')
        await page.click('#deploy')
        await page.wait_for_function('() => window.__spearpoint.started')
        await page.evaluate(SETUP)
        r = await page.evaluate("""async () => { const midZ = x => /map=pass/.test(location.search) ? -10 * Math.sin(x * 0.0125) : -12 * Math.sin(x * 0.0125) + 7 * Math.sin(x * 0.035);   // the river's (or ridge's) centre line, as the shipped maps were drawn
  const w = window.__w, f = window.__f; const x = 60; let z = midZ(x) - 6; while (w.terrainBlocked(x, z)) z -= 1; z -= 4;
          window.__foot = [x, z]; return [x, z]; }""")
        await page.evaluate(SEE, r)
        r2 = await page.evaluate("""() => { const midZ = x => /map=pass/.test(location.search) ? -10 * Math.sin(x * 0.0125) : -12 * Math.sin(x * 0.0125) + 7 * Math.sin(x * 0.035);   // the river's (or ridge's) centre line, as the shipped maps were drawn
  const w = window.__w, f = window.__f, [x, z] = window.__foot; let near = 0, nearT = 0, far = 0, farT = 0;
          for (let a = 0; a < 90; a++) for (let d = 6; d < 58; d += 3) { const px = x + Math.cos(a / 90 * 6.283) * d, pz = z + Math.sin(a / 90 * 6.283) * d;
            if (pz > midZ(px) + 20) { farT++; if (f.visibleTo(0, px, pz)) far++; } else if (pz < z) { nearT++; if (f.visibleTo(0, px, pz)) near++; } }
          return [near / nearT, far, farT]; }""")
        check(r2[1] == 0 and r2[2] > 20, f'pass: at the foot of the ridge, none of the far side is visible (0 of {r2[2]} samples)')
        check(r2[0] > 0.85, f'pass: the open ground behind him is visible ({r2[0]:.0%})')
        r3 = await page.evaluate("""() => { const f = window.__f, [x, z] = window.__foot; return [[0, 0], [4, 0], [0, 4], [-4, 0], [0, -4]].every(([a, b]) => f.visibleTo(0, x + a, z + b)); }""")
        check(r3, 'pass: the ground right around an eye is always visible')
        # an enemy behind the ridge isn't a target: fog says no, and so does the shot's line of sight
        r4 = await page.evaluate("""() => { const midZ = x => /map=pass/.test(location.search) ? -10 * Math.sin(x * 0.0125) : -12 * Math.sin(x * 0.0125) + 7 * Math.sin(x * 0.035);   // the river's (or ridge's) centre line, as the shipped maps were drawn
  const G = window.__spearpoint, D = window.__spearpointDebug, w = window.__w, f = window.__f, [x, z] = window.__foot;
          const e = D.spawnSquad(1, 'rifle', x, midZ(x) + 34, 0), v = e.units[0];
          return [f.visibleTo(0, v.p.x, v.p.z), w.los({ x, y: D.groundY(x, z), z }, v.p)]; }""")
        check(r4 == [False, False], f'pass: an enemy over the ridge is neither seen nor in line of fire ({r4})')
        r5 = await page.evaluate("async () => { const f = window.__f, G = window.__spearpoint; f.stats.ms = 0; G.frozen = true; const t = performance.now(); for (let i = 0; i < 10; i++) { f.stamp(0); f.stamp(1); } return (performance.now() - t) / 10; }")
        check(r5 < 8, f'pass: stamping both sides takes {r5:.2f} ms (under 8)')
        check(not errors, f'pass: no page errors ({errors[:3]})')
        await browser.close()

        # ---------- river: sight skims the water to the far bank ----------
        browser, page, errors = await open_game(p, '?map=river')
        await page.click('#deploy')
        await page.wait_for_function('() => window.__spearpoint.started')
        await page.evaluate(SETUP)
        r = await page.evaluate("() => { const midZ = x => -12 * Math.sin(x * 0.0125) + 7 * Math.sin(x * 0.035), w = window.__w, x = 60; let z = midZ(x); while (w.terrainBlocked(x, z)) z -= 1; return [x, z - 8]; }")
        await page.evaluate(SEE, r)
        r2 = await page.evaluate("""([x, z]) => { const midZ = x => /map=pass/.test(location.search) ? -10 * Math.sin(x * 0.0125) : -12 * Math.sin(x * 0.0125) + 7 * Math.sin(x * 0.035);   // the river's (or ridge's) centre line, as the shipped maps were drawn
  const w = window.__w, f = window.__f; const mid = midZ(x); return [f.visibleTo(0, x, mid), f.visibleTo(0, x, mid + 20)]; }""", r)
        check(r2 == [True, True], f'river: from the bank, the water and the far bank are visible ({r2})')
        check(not errors, f'river: no page errors ({errors[:3]})')
        await browser.close()

        # ---------- valley: a crest hides the hollow beyond, a higher eye sees over it ----------
        browser, page, errors = await open_game(p, '?map=valley')
        await page.click('#deploy')
        await page.wait_for_function('() => window.__spearpoint.started')
        await page.evaluate(SETUP)
        # find a crest: a point higher than the ground 10 m before and after it along some line, with a hollow behind
        r = await page.evaluate("""() => { const w = window.__w, h = w.hgt;
          for (let x = -150; x <= 150; x += 6) for (let z = -120; z <= 120; z += 6) for (const [dx, dz] of [[1, 0], [0, 1], [0.7, 0.7], [-0.7, 0.7]]) {
            const c = h(x, z), back = h(x - dx * 12, z - dz * 12), hol = h(x + dx * 24, z + dz * 24);
            if (c - back > 1.5 && c - hol > 3 && !w.terrainBlocked(x - dx * 12, z - dz * 12)) return { crest: [x, z], behind: [x - dx * 12, z - dz * 12], hollow: [x + dx * 24, z + dz * 24] }; }
          return null; }""")
        check(r is not None, f'valley: found a crest to test against ({r})')
        if r:
            await page.evaluate(SEE, r['behind'])
            hid = await page.evaluate("([x, z]) => window.__f.visibleTo(0, x, z)", r['hollow'])
            await page.evaluate(SEE, r['crest'])
            top = await page.evaluate("([x, z]) => window.__f.visibleTo(0, x, z)", r['hollow'])
            check(not hid and top, f'valley: below the crest the hollow beyond is hidden; from the crest it shows ({hid}, {top})')
            r2 = await page.evaluate("""async (q) => { const G = window.__spearpoint, D = window.__spearpointDebug, f = window.__f, u = window.__u;
              u.p.set(-190, D.groundY(-190, -190), -190); const [x, z] = q.behind;
              const t = D.placeBuilding(0, 'gtower', x, z, true); G.buildings.filter(b => b.team === 0 && b !== t).forEach(b => { b.alive = false; });
              f.stamp(0); const seen = f.visibleTo(0, q.hollow[0], q.hollow[1]); G.buildings.filter(b => b.team === 0 && b !== t).forEach(b => { b.alive = true; }); return [f.eyeOf(t), seen]; }""", r)
            check(r2[1], f'valley: a gun tower in the same spot sees over the crest (eye {r2[0]:.1f} m)')
        check(not errors, f'valley: no page errors ({errors[:3]})')
        await browser.close()

        # ---------- woods (#59): a few metres in, not through; a lone tree doesn't hide what's behind it; from a plateau
        # above the canopy you see over the wood ----------
        MAKE = """async () => { const c = await import('./src/config.js'), md = await import('./src/mapdata.js'), v = c.BUILTIN_MAPS.valley;
          const H = md.unpackHeights(v.heights, 111 * 111);
          for (let j = 0; j < 111; j++) for (let i = 0; i < 111; i++) { const x = i * 4 - 220, z = j * 4 - 220; H[j * 111 + i] = 2 + (x > 120 && x < 180 && z < -99 && z > -150 ? 16 : 0); }   // flat, with a plateau
          const trees = [[-100, 0, 1, 0]];   // a lone tree
          for (let x = 40; x <= 80; x += 4) for (let z = -80; z <= -48; z += 4) trees.push([x, z, 1.1, 0]);       // a dense wood, 32 m deep
          for (let x = 130; x <= 170; x += 4) for (let z = -92; z <= -64; z += 4) trees.push([x, z, 1.1, 0]);     // a wood below the plateau
          localStorage.setItem(c.CUSTOM_MAPS_KEY, JSON.stringify({ wood: { ...v, name: 'Woods', heights: md.packHeights(H), trees, rocks: [], bags: [], water: null, cliff: '' } })); }"""
        browser, page, errors = await open_game(p, '')
        await page.evaluate(MAKE)
        await page.goto(page.url.split('?')[0] + '?map=custom:wood')
        await page.wait_for_function('() => window.__spearpoint && window.__spearpointDebug', timeout=30000)
        await page.click('#deploy')
        await page.wait_for_function('() => window.__spearpoint.started')
        await page.evaluate(SETUP)
        await page.evaluate(SEE, [60, -110])
        r = await page.evaluate("() => { const f = window.__f; return { edge: f.visibleTo(0, 60, -79), in1: f.visibleTo(0, 60, -73), deep: f.visibleTo(0, 60, -62), beyond: f.visibleTo(0, 60, -55), open: f.visibleTo(0, 20, -78), leaf: f.leafAt(60, -64) }; }")
        check(r['edge'] and r['in1'], f'woods: you see the edge of a wood and a few metres in ({r})')
        check(not r['deep'] and not r['beyond'], 'woods: but not deep into it, nor through it')
        check(r['open'], 'woods: open ground beside the wood at the same distance stays visible')
        await page.evaluate(SEE, [-100, -20])
        r = await page.evaluate("() => [window.__f.visibleTo(0, -100, 10), window.__f.visibleTo(0, -100, 30)]")
        check(all(r), f'woods: a lone tree doesn\'t hide the ground behind it ({r})')
        await page.evaluate(SEE, [150, -100.5])
        r = await page.evaluate("() => { const w = window.__w; return [window.__f.visibleTo(0, 150, -60), window.__f.visibleTo(0, 150, -55), +(w.hgt(150, -100.5) - w.hgt(150, -60)).toFixed(1)]; }")
        check(r[0] and r[1], f'woods: from a plateau {r[2]} m above, you see over the canopy to the far side ({r[:2]})')
        await page.evaluate(SEE, [90, -110])
        r = await page.evaluate("""() => { const G = window.__spearpoint, D = window.__spearpointDebug, f = window.__f; const e = G.squads.find(q => q.team === 1 && q.type === 'rifle').leader;
          e.p.set(60, D.groundY(60, -60), -60); const hidden = !f.visibleTo(0, 60, -60); return hidden; }""")
        check(r, 'woods: an enemy standing deep in a wood is hidden from outside it')
        check(not errors, f'woods: no page errors ({errors[:3]})')
        await browser.close()

    print(f'\n{"FAILED" if failures else "SIGHT PASSED"}: {len(failures)} failure(s)')
    sys.exit(1 if failures else 0)


asyncio.run(main())
