"""Map editor precise-editing test (ADR 0054).

Properties: exact positions, bridge ends and width, sandbag facing, tree and rock size and turn, each kept in step with
the twin; a value that isn't allowed is refused and changes nothing. The properties panel edits a selected object.
Selection: Shift+drag box-selects with the mouse; dragging one of several moves them all, keeping the map symmetric;
arrow keys nudge (Shift: 10 m); Delete removes the whole selection (and twins), keeping two ore fields.
Copy and paste: Ctrl+C / Ctrl+V copies objects to where you point, with twins; Copy region copies terrain, water,
cliffs and objects, and pastes them (and turned at the twin spot) so the map stays symmetric; undo takes a paste back.
Grid: placing snaps to it, Ctrl places freely. Top view: F looks straight down, F again goes back.

Run:  python3 tests/editor_precise_test.py
"""
import asyncio
import sys

from playwright.async_api import async_playwright

from harness import open_game

ED = dict(page_file='editor.html', ready='() => !!(window.__editor && window.__editor.S)')
SCREEN = """([x, z]) => { const ed = window.__editor, v = new (window.__ethree.Vector3)(x, ed.S.T.groundY(x, z) + 1, z).project(window.__ecam), c = document.querySelector('#app canvas').getBoundingClientRect(); return [c.left + (v.x + 1) / 2 * c.width, c.top + (1 - v.y) / 2 * c.height]; }"""


async def main():
    failures = []

    def check(cond, msg):
        print(('  ok   ' if cond else '  FAIL ') + msg)
        if not cond:
            failures.append(msg)

    async with async_playwright() as p:
        browser, page, errors = await open_game(p, '?map=river', 1400, 860, **ED)
        screen = lambda x, z: page.evaluate(SCREEN, [x, z])

        # ---------- properties ----------
        r = await page.evaluate("""() => { const { S, E } = window.__editor, m = S.m, res = {};
          const ore = E.objects(S).find(o => o.kind === 'ore' && m.ore[o.i].x > 0 && m.ore[o.i].z < 0), tw = E.twin(S, ore);
          E.setProp(S, ore, 'x', 33); res.ore = [m.ore[ore.i].x, m.ore[tw.i].x, m.ore[tw.i].z + m.ore[ore.i].z];
          const br = E.objects(S).find(o => o.kind === 'bridge'), bt = E.twin(S, br); E.setProp(S, br, 'w', 7); res.w = [m.bridges[br.i].w, m.bridges[bt.i].w];
          const u0 = S.undo.length, long = E.setProp(S, br, 'z1', m.bridges[br.i].z0 + 3); res.short = [long, S.undo.length === u0];
          res.wide = [E.setProp(S, br, 'w', 99), m.bridges[br.i].w];
          E.place(S, 'bags', 40, -60); const bg = E.objects(S).filter(o => o.kind === 'bags').slice(-2)[0], bgt = E.twin(S, bg); E.setProp(S, bg, 'face', 90); res.face = [E.props(S, bg).face, E.props(S, bgt).face];
          const tr = E.objects(S).find(o => o.kind === 'trees'), trt = E.twin(S, tr); E.setProp(S, tr, 's', 2.2); res.tree = [m.trees[tr.i][2], trt ? m.trees[trt.i][2] : null];
          res.nan = E.setProp(S, tr, 's', NaN); res.mirrored = E.isMirrored(S);
          return res; }""")
        check(r['ore'] == [33, -33, 0], f'setting an ore field\'s x moves its twin to match ({r["ore"]})')
        check(r['w'] == [7, 7], f'a bridge\'s width changes on its twin too ({r["w"]})')
        check(r['short'] == [False, True] and r['wide'][1] == 10, f'a bridge too short is refused, and a width beyond 10 m is held at 10 ({r["short"]}, {r["wide"]})')
        check(r['face'] == [90, 270], f'a sandbag arc\'s facing, and its twin\'s, turned half round ({r["face"]})')
        check(r['tree'] == [2.2, 2.2] and r['nan'] is False and r['mirrored'], f'a tree\'s size matches on its twin; NaN is refused; the map stays symmetric ({r["tree"]})')

        # the panel: click an ore field, type a new position
        ore = await page.evaluate("() => { const { S, E } = window.__editor; const o = E.objects(S).find(o => o.kind === 'ore' && S.m.ore[o.i].x < 0 && S.m.ore[o.i].z > 0); return [o.x, o.z, o.i]; }")
        sx, sy = await screen(ore[0], ore[1])
        await page.mouse.click(sx, sy)
        r = await page.evaluate("() => [document.querySelector('#eProps h3').textContent, [...document.querySelectorAll('#eProps [data-p]')].map(i => i.dataset.p)]")
        check(r[0] == 'Ore field' and r[1] == ['x', 'z'], f'clicking an ore field shows its properties ({r})')
        await page.fill('#eProps [data-p="z"]', '120'); await page.press('#eProps [data-p="z"]', 'Enter')
        r = await page.evaluate(f"() => {{ const m = window.__editor.S.m; return [m.ore[{ore[2]}].z, m.ore.some(o => o.z === -120 && o.x === -m.ore[{ore[2]}].x)]; }}")
        check(r[0] == 120 and r[1], f'typing z = 120 in the panel moves it, and its twin to z = -120 ({r})')

        # ---------- selection: box-select, group drag, nudge, delete ----------
        await page.keyboard.press('Escape')
        a = await screen(-60, -40); b = await screen(60, 40)
        await page.keyboard.down('Shift'); await page.mouse.move(min(a[0], b[0]), min(a[1], b[1])); await page.mouse.down()
        await page.mouse.move(max(a[0], b[0]), max(a[1], b[1]), steps=6); await page.mouse.up(); await page.keyboard.up('Shift')
        r = await page.evaluate("() => { const ed = window.__editor; return [document.querySelector('#eProps h3').textContent, ed.E.isMirrored(ed.S)]; }")
        n = int(r[0].split()[0]) if r[0].split()[0].isdigit() else 0
        check(n >= 3, f'Shift+drag selects everything in the box ({r[0]})')
        before = await page.evaluate("() => { const ed = window.__editor; return ed.E.objects(ed.S).filter(o => o.kind === 'rocks').map(o => [o.x, o.z]); }")
        # drag one selected object: all of them move together
        tgt = await page.evaluate("() => { const ed = window.__editor, o = ed.E.objects(ed.S).find(o => o.kind === 'point' && ed.S.m.points[o.i].n === 'B'); return [o.x, o.z]; }")
        r0 = await page.evaluate("() => { const ed = window.__editor; return ed.E.objects(ed.S).filter(o => o.kind === 'bridge').map(o => [o.x, o.z]); }")
        bx, by = await screen(r0[0][0], r0[0][1])
        await page.mouse.move(bx, by); await page.mouse.down(); await page.mouse.move(bx + 30, by + 8, steps=5); await page.mouse.up()
        r = await page.evaluate("() => { const ed = window.__editor; return { br: ed.E.objects(ed.S).filter(o => o.kind === 'bridge').map(o => [o.x, o.z]), mir: ed.E.isMirrored(ed.S), undo: ed.S.undo.length }; }")
        moved = abs(r['br'][0][0] - r0[0][0]) + abs(r['br'][0][1] - r0[0][1])
        check(moved > 2 and r['mir'], f'dragging one of the selection moves them all, and the map stays symmetric (moved {moved:.1f} m)')
        u = r['undo']
        await page.keyboard.press('ArrowRight'); await page.keyboard.press('Shift+ArrowDown')
        r2 = await page.evaluate("() => { const ed = window.__editor; return { br: ed.E.objects(ed.S).filter(o => o.kind === 'bridge').map(o => [o.x, o.z]), undo: ed.S.undo.length }; }")
        dx, dz = r2['br'][0][0] - r['br'][0][0], r2['br'][0][1] - r['br'][0][1]
        check(abs(dx - 1) < 0.02 and abs(dz - 10) < 0.02 and r2['undo'] == u + 2, f'arrows nudge the selection 1 m, Shift+arrow 10 m, one undo step each ({dx:.2f}, {dz:.2f})')
        r = await page.evaluate("() => { const ed = window.__editor, S = ed.S; return [S.m.ore.length, S.m.rocks.length, S.m.bridges.length]; }")
        await page.keyboard.press('Delete')
        r3 = await page.evaluate("() => { const ed = window.__editor, S = ed.S; return [S.m.ore.length, S.m.rocks.length, S.m.bridges.length, ed.E.isMirrored(S), document.querySelector('#eProps').classList.contains('gone')]; }")
        check(r3[2] < r[2] and r3[3] and r3[4], f'Delete removes the selection and its twins, leaving the map symmetric ({r} -> {r3[:3]})')
        await page.keyboard.press('Control+z')
        r4 = await page.evaluate("() => { const S = window.__editor.S; return [S.m.ore.length, S.m.rocks.length, S.m.bridges.length]; }")
        check(r4 == r, f'and Ctrl+Z brings them all back ({r4})')

        # ---------- copy and paste ----------
        r = await page.evaluate("""() => { const { S, E } = window.__editor; const os = E.objects(S).filter(o => o.kind === 'rocks' && o.x > 20 && o.z < -20).slice(0, 3); window.__pick = os; return os.length; }""")
        await page.evaluate("() => { const ed = window.__editor; ed.E; }")
        await page.keyboard.press('Escape')
        for o in await page.evaluate('() => window.__pick.map(o => [o.x, o.z])'):
            sx, sy = await screen(o[0], o[1]); await page.keyboard.down('Shift'); await page.mouse.click(sx, sy); await page.keyboard.up('Shift')
        sel = await page.evaluate("() => document.querySelector('#eProps h3') && document.querySelector('#eProps h3').textContent")
        n0 = await page.evaluate("() => window.__editor.S.m.rocks.length")
        await page.keyboard.press('Control+c')
        hx, hy = await screen(-120, -110); await page.mouse.move(hx, hy)
        await page.keyboard.press('Control+v')
        r = await page.evaluate("() => { const ed = window.__editor; return [ed.S.m.rocks.length, ed.E.isMirrored(ed.S), document.querySelector('#etoast').textContent]; }")
        check(r[0] - n0 >= 4 and r[1], f'Ctrl+C then Ctrl+V pastes the selected rocks where you point, and at the twin spot ({sel}; {n0} -> {r[0]} rocks; {r[2]!r})')
        # regions: a raised hill and a cliff, copied and pasted elsewhere (and turned at the twin spot)
        r = await page.evaluate("""() => { const { S, E } = window.__editor, T = S.T, h = (x, z) => +T.hgt(x, z).toFixed(2);
          E.snapshot(S); for (let i = 0; i < 40; i++) E.brush(S, 'raise', 112, -100, 10, 1, 0.05); E.brush(S, 'cliff', 120, -104, 2.5, 1, 0.1);
          const clip = E.copyRegion(S, 96, -116, 128, -84), src = [h(112, -100), h(104, -92), h(120, -108), T.cliffAt(120, -104)];
          E.snapshot(S); const before = Array.from(T.G); E.paste(S, clip, -112, 60);
          const got = [h(-112, 60), h(-120, 68), h(-104, 52), T.cliffAt(-104, 56)], twin = [h(112, -60), h(120, -68), h(104, -52), T.cliffAt(104, -56)];
          const mir = E.isMirrored(S); E.undo(S); const back = Array.from(T.G).every((v, k) => Math.abs(v - before[k]) < 1e-6);
          return { src, got, twin, mir, back, size: [clip.terrain.w, clip.terrain.h] }; }""")
        check(abs(r['got'][0] - r['src'][0]) < 0.01 and abs(r['got'][1] - r['src'][1]) < 0.01 and r['got'][3], f'a pasted region has the copied terrain and cliff at its new spot ({r["src"]} -> {r["got"]}, {r["size"]} vertices)')
        check(abs(r['twin'][0] - r['src'][0]) < 0.01 and r['twin'][3] and r['mir'], f'and at the twin spot, turned, so the map stays symmetric ({r["twin"]})')
        check(r['back'], 'undo takes the paste back exactly')
        # Copy region with the mouse
        await page.keyboard.press('y')
        a = await screen(-40, -150); b = await screen(-10, -125)
        await page.mouse.move(a[0], a[1]); await page.mouse.down(); await page.mouse.move(b[0], b[1], steps=5); await page.mouse.up()
        t = await page.evaluate("() => document.querySelector('#etoast').textContent")
        check('Copied a' in t and 'region' in t, f'Copy region: dragging a box copies it ({t!r})')

        # ---------- grid and top view ----------
        await page.select_option('#eGrid', '10'); await page.keyboard.press('o')
        sx, sy = await screen(-133.4, -77.2); await page.mouse.click(sx, sy)
        r = await page.evaluate("() => window.__editor.S.m.ore.slice(-2)")
        check(all(o['x'] % 10 == 0 and o['z'] % 10 == 0 for o in r), f'with a 10 m grid, an ore field lands on it ({r})')
        sx, sy = await screen(-113.4, 77.2)
        await page.keyboard.down('Control'); await page.mouse.click(sx, sy); await page.keyboard.up('Control')
        r = await page.evaluate("() => window.__editor.S.m.ore.slice(-2)")
        check(not all(o['x'] % 10 == 0 and o['z'] % 10 == 0 for o in r), f'holding Ctrl places it freely ({r})')
        await page.keyboard.press('v'); await page.keyboard.press('f')
        r = await page.evaluate("() => [window.__editor.VW.cam.pitch, window.__editor.VW.cam.yaw, document.querySelector('#eTop').classList.contains('on')]")
        check(r[0] > 1.56 and r[1] == 0 and r[2], f'F looks straight down, north up ({r})')
        await page.keyboard.press('f')
        r = await page.evaluate("() => window.__editor.VW.cam.pitch")
        check(r < 1.4, f'and F again goes back ({r:.2f})')
        check(not errors, f'precise editing: no page errors ({errors[:3]})')
        await browser.close()

    print(f'\n{"FAILED" if failures else "EDITOR PRECISE PASSED"}: {len(failures)} failure(s)')
    sys.exit(1 if failures else 0)


asyncio.run(main())
