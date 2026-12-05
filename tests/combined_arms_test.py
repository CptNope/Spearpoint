"""Combined arms test (v0.5): the power grid and engineers, with real clicks where the player would click.

Run:  python3 tests/combined_arms_test.py
"""
import asyncio
import sys

from playwright.async_api import async_playwright

from harness import open_game

JS = 'const G = window.__spearpoint, D = window.__spearpointDebug;'
TOASTS = "() => [...document.querySelectorAll('#toasts .t')].map(t => t.textContent).join(' | ')"


async def main():
    failures = []

    def check(cond, msg):
        print(('  ok   ' if cond else '  FAIL ') + msg)
        if not cond:
            failures.append(msg)

    async with async_playwright() as p:
        browser, page, errors = await open_game(p, '')
        await page.click('#deploy')
        await page.wait_for_timeout(800)
        await page.evaluate(f'() => {{ {JS} G.frozen = true; G.players[0].credits = 20000; for (const u of G.units) if (u.type === "harvester") u.hs = "idle"; }}')
        await page.wait_for_timeout(400)

        # ---------- power grid ----------
        pw = await page.evaluate("() => document.querySelector('#pwn').textContent")
        check(pw == '35 / 50', f'the power meter starts at 35 used / 50 supplied ({pw!r})')
        tags = await page.evaluate("""() => Object.fromEntries([...document.querySelectorAll('#buildlist .bt')].map(b => [b.dataset.build, b.querySelector('.pwr') ? b.querySelector('.pwr').className + ':' + b.querySelector('.pwr').textContent : '']))""")
        check(tags.get('power') == 'pwr:+60' and 'over' in tags.get('factory', '') and tags['factory'].endswith('−25') and 'over' not in tags.get('gtower', 'over'),
              f'build menu: plant +60, factory −25 marked as leaving you short, gun tower −10 fine ({tags})')
        await page.click('#buildlist [data-build="factory"]')
        await page.wait_for_timeout(400)
        tip = await page.evaluate("() => document.querySelector('#card .tip.warn') && document.querySelector('#card .tip.warn').textContent")
        check(bool(tip) and "you'd be 10 short" in tip, f'placing a factory warns it would leave you 10 short ({tip!r})')
        await page.keyboard.press('Escape')

        r = await page.evaluate(f"""() => {{ {JS} D.placeBuilding(0, 'factory', -40, -130, true); D.step(0.05, 2); return {{ ...G.players[0].power }}; }}""")
        check(r == {'supply': 50, 'draw': 60, 'f': 0.5}, f'a factory takes the base to 60 used / 50 supplied: short ({r})')
        await page.wait_for_timeout(400)
        st = await page.evaluate("() => [document.querySelector('#pw').classList.contains('short'), document.querySelector('#pwn').textContent]")
        toasts = await page.evaluate(TOASTS)
        check(st == [True, '60 / 50'] and 'Low power: 60 needed, 50 supplied' in toasts, f'meter turns red and a toast says so ({st}, {toasts!r})')
        r = await page.evaluate(f"""async () => {{ {JS} const sim = await import('./src/sim.js');
          const br = G.buildings.find(b => b.team === 0 && b.type === 'barracks'); window.BR = br;
          sim.enqueue(br, 'squad', 'rifle'); D.step(0.05, 100); return +br.queue[0].t.toFixed(2); }}""")
        check(r == 2.5, f'short power: 5 s of training makes 2.5 s of progress ({r})')
        r = await page.evaluate(f"""() => {{ {JS} window.PL = D.placeBuilding(0, 'power', 30, -205, true); D.step(0.05, 2);
          const t0 = BR.queue[0].t; D.step(0.05, 40); return [{{ ...G.players[0].power }}, +(BR.queue[0].t - t0).toFixed(2)]; }}""")
        check(r[0] == {'supply': 110, 'draw': 60, 'f': 1} and r[1] == 2.0, f'a power plant restores full speed ({r})')
        await page.wait_for_timeout(400)
        check('Power restored' in await page.evaluate(TOASTS), 'a toast says power is restored')

        await page.evaluate(f'() => {{ {JS} PL.hp = PL.maxhp * 0.4; D.step(0.05, 2); G.selB = PL; }}')
        await page.wait_for_timeout(500)
        r = await page.evaluate("() => [window.__spearpoint.players[0].power.supply, document.querySelector('#card .tag.pw').textContent, document.querySelector('#card [data-q=\"upgrade:\"]').textContent]")
        check(r[0] == 80 and '+30 power (damaged: half output)' in r[1], f'a plant below half health gives half its supply ({r[:2]})')
        check('Power supplied 60 → 80' in r[2], f'the plant upgrade states its extra supply ({r[2][:80]!r})')
        await page.evaluate(f'() => {{ {JS} PL.hp = PL.maxhp; G.selB = null; D.step(0.05, 2); }}')

        # ---------- engineers ----------
        await page.evaluate(f"""() => {{ {JS} G.selB = BR; }}""")
        await page.wait_for_timeout(600)
        eb = await page.evaluate("() => { const b = document.querySelector('#card [data-q=\"squad:eng\"]'); return b && [b.textContent, b.getAttribute('aria-disabled')] }")
        check(eb and 'Engineer team' in eb[0] and eb[1] is None, f'the barracks trains engineer teams ({eb})')

        # capture with a real right-click on a spotted enemy barracks (its defenders removed, so they can't shoot the engineers)
        await page.evaluate(f"""async () => {{ {JS} G.selB = null; const ent = await import('./src/entities.js');
          for (const u of G.units) if (u.team === 1 && u.alive && u.kind === 'inf') ent.kill(u);
          const eb = G.buildings.find(b => b.team === 1 && b.type === 'barracks'); eb.known = eb.seen = true; eb.spotted[0] = true;
          const e = D.spawnSquad(0, 'eng', eb.x + 16, eb.z + 16, 0); window.E = e; window.EB = eb;
          for (const s of G.squads) s.sel = false; e.sel = true;
          Object.assign(G.cmd, {{ x: eb.x, z: eb.z - 25, yaw: 0, dist: 80 }}); G.trans = 1; }}""")
        await page.wait_for_timeout(500)
        xy = await page.evaluate(f'() => {{ {JS} return D.project(EB.x, EB.y + 2, EB.z) }}')
        await page.mouse.click(xy[0], xy[1], button='right')
        await page.wait_for_timeout(300)
        r = await page.evaluate('() => E.order && E.order.type')
        toasts = await page.evaluate(TOASTS)
        check(r == 'capture' and 'once it drops below 50% health' in toasts, f'right-clicking a healthy enemy structure orders a capture that waits ({r}, {toasts!r})')
        r = await page.evaluate(f"() => {{ {JS} D.step(0.05, 300); return [EB.team, E.order && E.order.type, E.units.filter(u => u.alive).length] }}")
        check(r == [1, 'capture', 2], f'engineers wait beside it while it is above 50% ({r})')
        await page.wait_for_timeout(500)
        st = await page.evaluate("() => document.querySelector('#card .tag:last-child').textContent")
        check('Waiting to capture (' in st, f'status shows the wait ({st!r})')
        r = await page.evaluate(f"() => {{ {JS} EB.hp = EB.maxhp * 0.45; D.step(0.05, 20); return [EB.team, E.units.filter(u => u.alive).length, G.stats.captured, G.players[0].power.draw] }}")
        check(r[:3] == [0, 1, 1], f'below 50% one engineer goes in and the barracks is ours ({r[:3]})')
        check(r[3] == 60 + 15, f'the captured barracks draws 15 from our grid ({r[3]})')
        await page.wait_for_timeout(300)
        check('Enemy barracks captured' in await page.evaluate(TOASTS), 'a toast reports the capture')

        # the HQ can't be captured: engineers attack it instead
        await page.evaluate(f"""() => {{ {JS} const hq = G.buildings.find(b => b.team === 1 && b.type === 'hq'); hq.known = hq.seen = true; window.HQ = hq;
          E.order = null; Object.assign(G.cmd, {{ x: hq.x, z: hq.z - 30, yaw: 0, dist: 80 }}); }}""")
        await page.wait_for_timeout(500)
        xy = await page.evaluate(f'() => {{ {JS} return D.project(HQ.x, HQ.y + 3, HQ.z) }}')
        await page.mouse.click(xy[0], xy[1], button='right')
        await page.wait_for_timeout(300)
        r = await page.evaluate('() => E.order && E.order.type')
        check(r == 'attack' and "can't capture the enemy headquarters" in await page.evaluate(TOASTS), f'engineers can\'t capture the HQ ({r})')

        # repair a damaged friendly structure with a right-click: free
        await page.evaluate(f"""() => {{ {JS} const ref = G.buildings.find(b => b.team === 0 && b.type === 'refinery'); window.RF = ref; ref.hp = ref.maxhp * 0.5;
          const f = D.spawnSquad(0, 'eng', ref.x - 20, ref.z + 18, 0); window.F = f;
          for (const s of G.squads) s.sel = false; f.sel = true; Object.assign(G.cmd, {{ x: ref.x, z: ref.z - 25, yaw: 0, dist: 80 }}); }}""")
        await page.wait_for_timeout(500)
        xy = await page.evaluate(f'() => {{ {JS} return D.project(RF.x, RF.y + 2, RF.z) }}')
        await page.mouse.click(xy[0], xy[1], button='right')
        await page.wait_for_timeout(200)
        r = await page.evaluate(f"""() => {{ {JS} const o = F.order && F.order.type; D.step(0.05, 400); const c0 = G.players[0].credits, h0 = RF.hp;
          D.step(0.05, 100); return [o, Math.round(RF.hp - h0), G.players[0].credits - c0]; }}""")
        check(r[0] == 'repair' and r[1] == 150 and r[2] == 0, f'two engineers repair 15 health a second each, free (order, healed in 5 s, credits spent: {r})')

        # engineers with no orders repair damaged things nearby by themselves
        r = await page.evaluate(f"""() => {{ {JS} RF.hp = RF.maxhp; D.step(0.05, 40); F.order = null;
          const t = D.spawnVehicle(0, 'tank', F.leader.p.x + 10, F.leader.p.z, 0); const tk = t.units[0]; tk.hp = tk.maxhp * 0.5; const h0 = tk.hp;
          D.step(0.05, 300); return [Math.round(tk.hp - h0) > 0, F.order ? F.order.type : (F.units.some(u => u.fixing) ? 'fixing' : null)]; }}""")
        check(r[0], f'idle engineers walk over and repair a damaged tank nearby ({r})')

        # ---------- walls: two clicks lay 2 m segments ----------
        await page.evaluate(f"""() => {{ {JS} G.players[0].credits = 5000; for (const s of G.squads) s.sel = false; G.selB = null;
          const hq = G.buildings.find(b => b.team === 0 && b.type === 'hq'); window.HQ0 = hq; Object.assign(G.cmd, {{ x: hq.x - 64, z: hq.z + 30, yaw: 0, dist: 70 }}); G.trans = 1; }}""")
        await page.wait_for_timeout(600)
        pa = await page.evaluate(f'() => {{ {JS} return D.project(HQ0.x - 80, D.groundY(HQ0.x - 80, HQ0.z + 30), HQ0.z + 30) }}')
        pb = await page.evaluate(f'() => {{ {JS} return D.project(HQ0.x - 60, D.groundY(HQ0.x - 60, HQ0.z + 30), HQ0.z + 30) }}')
        await page.click('#buildlist [data-build="wall"]')
        await page.mouse.move(pa[0], pa[1]); await page.mouse.click(pa[0], pa[1])
        await page.mouse.move(pb[0], pb[1])
        await page.wait_for_timeout(800)
        tip = await page.evaluate("() => document.querySelector('#card .tip').textContent")
        c0 = await page.evaluate('() => window.__spearpoint.players[0].credits')
        await page.mouse.click(pb[0], pb[1])
        await page.wait_for_timeout(300)
        r = await page.evaluate("() => { const G = window.__spearpoint; return [G.buildings.filter(b => b.alive && b.team === 0 && b.type === 'wall').length, G.players[0].credits] }")
        check('segments' in tip and 'credits' in tip, f'while laying a wall the card counts segments and cost ({tip!r})')
        check(r[0] >= 10 and c0 - r[1] == r[0] * 20, f'two clicks lay a 20 m wall at 20 credits a segment (segments, credits spent: {r[0]}, {c0 - r[1]})')

        # a drag lays a wall too
        pc = await page.evaluate(f'() => {{ {JS} return D.project(HQ0.x - 80, D.groundY(HQ0.x - 80, HQ0.z + 44), HQ0.z + 44) }}')
        pd = await page.evaluate(f'() => {{ {JS} return D.project(HQ0.x - 64, D.groundY(HQ0.x - 64, HQ0.z + 44), HQ0.z + 44) }}')
        n0 = r[0]
        await page.click('#buildlist [data-build="wall"]')
        await page.mouse.move(pc[0], pc[1]); await page.mouse.down(); await page.mouse.move(pd[0], pd[1], steps=6); await page.mouse.up()
        await page.wait_for_timeout(300)
        n1 = await page.evaluate("() => window.__spearpoint.buildings.filter(b => b.alive && b.team === 0 && b.type === 'wall').length")
        check(n1 - n0 >= 8, f'dragging from start to end lays a wall ({n1 - n0} segments)')

        # a gate dropped on the first wall replaces the segments under it
        pg = await page.evaluate(f'() => {{ {JS} return D.project(HQ0.x - 70, D.groundY(HQ0.x - 70, HQ0.z + 30), HQ0.z + 30) }}')
        await page.click('#buildlist [data-build="gate"]')
        await page.mouse.move(pg[0], pg[1]); await page.wait_for_timeout(200); await page.mouse.click(pg[0], pg[1])
        await page.wait_for_timeout(300)
        r = await page.evaluate(f"""() => {{ {JS} const g = G.buildings.find(b => b.alive && b.team === 0 && b.type === 'gate'); window.GT = g; if (!g) return null;
          const under = G.buildings.filter(b => b.alive && b.type === 'wall' && Math.hypot(b.x - g.x, b.z - g.z) < 4).length;
          return [Math.round(Math.abs(g.z - (HQ0.z + 30)) * 10) / 10, under, G.buildings.filter(b => b.alive && b.team === 0 && b.type === 'wall').length]; }}""")
        check(r and r[0] <= 0.5 and r[1] == 0 and r[2] < n1, f'a gate snaps onto the wall line and replaces the segments under it (offset, walls under it, walls left: {r})')
        # gates: open to their own side, shut to the enemy, on the nav grid and to collision
        r = await page.evaluate(f"""async () => {{ {JS} const W = await import('./src/world.js'); GT.built = 1; D.step(0.05, 2);
          const a = [GT.x, GT.z + 9], b = [GT.x, GT.z - 9];
          return [W.reachable(a[0], a[1], b[0], b[1], 0.45, 0) || null, Math.round(W.clearance(GT.x, GT.z, 0) * 10) / 10, Math.round(W.clearance(GT.x, GT.z, 1) * 10) / 10]; }}""")
        check(r[1] >= 2.5 and r[2] == 0, f'the gate is open to our tanks and closed to the enemy on the nav grid (clearance ours, theirs: {r[1:]})')
        r = await page.evaluate(f"""() => {{ {JS} const e = D.spawnSquad(1, 'rifle', GT.x, GT.z + 1, 0).units[0], f = D.spawnSquad(0, 'rifle', GT.x + 0.5, GT.z - 1, 0).units[0];
          D.step(0.05, 2); return [Math.round(Math.hypot(e.p.x - GT.x, e.p.z - GT.z) * 10) / 10, Math.round(Math.hypot(f.p.x - GT.x, f.p.z - GT.z) * 10) / 10]; }}""")
        check(r[0] >= 3.6 and r[1] < 2, f'an enemy soldier is pushed out of the gate, ours can stand in it (distances: {r})')

        # walls that seal your production in are allowed, with a warning; new structures still place normally
        r = await page.evaluate(f"""async () => {{ {JS} const ent = await import('./src/entities.js'); const br = G.buildings.find(b => b.team === 0 && b.type === 'barracks' && b.alive && b.lvl === 1 && Math.abs(b.z - HQ0.z) < 30);
          for (let a = 0; a < 6.283; a += 2 / 16) D.placeBuilding(0, 'wall', br.x + Math.sin(a) * 16, br.z + Math.cos(a) * 16, true, -a);
          return [ent.sealedOff(0).map(b => b.type), ent.canPlace(0, 'gtower', HQ0.x + 22, HQ0.z + 30)]; }}""")
        check('barracks' in r[0], f'a ring of walls with no gate shows the barracks as sealed in ({r[0]})')
        check(r[1] == '', f'and other structures can still be placed in the base ({r[1]!r})')

        # ---------- an engineer you control captures with F ----------
        await page.evaluate(f"""() => {{ {JS} const ref = G.buildings.find(b => b.team === 1 && b.type === 'refinery'); window.ER = ref; ref.hp = ref.maxhp * 0.4;
          const e = D.spawnSquad(0, 'eng', ref.x + ref.r + 2.5, ref.z, 0); window.PE = e; D.possess(e.units[0]); }}""")
        await page.wait_for_timeout(1800)
        sub = await page.evaluate("() => document.querySelector('#meSub').textContent")
        check('F: capture the enemy refinery' in sub, f'the HUD offers F to capture ({sub!r})')
        await page.keyboard.press('f')
        await page.wait_for_timeout(300)
        r = await page.evaluate("() => [ER.team, PE.units.filter(u => u.alive).length]")
        check(r == [0, 1], f'F captures the structure and the engineer you controlled goes inside ({r})')
        await page.evaluate('() => { window.__spearpoint.frozen = false }')   # the hand-off runs in the live game loop
        await page.wait_for_timeout(1500)
        r = await page.evaluate("() => { const G = window.__spearpoint; G.frozen = true; return [G.P && G.P.alive, G.P && G.P.sq === PE] }")
        check(r == [True, True], f'control passes to the other engineer ({r})')
        await page.keyboard.press('Tab')
        await page.wait_for_timeout(1200)

        check(not errors, 'no console errors' + (f': {errors[:3]}' if errors else ''))
        await browser.close()
    print('\nCOMBINED ARMS ' + ('PASSED' if not failures else f'FAILED ({len(failures)})'))
    sys.exit(1 if failures else 0)


asyncio.run(main())
