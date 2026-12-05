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

        check(not errors, 'no console errors' + (f': {errors[:3]}' if errors else ''))
        await browser.close()
    print('\nCOMBINED ARMS ' + ('PASSED' if not failures else f'FAILED ({len(failures)})'))
    sys.exit(1 if failures else 0)


asyncio.run(main())
