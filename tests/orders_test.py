"""Orders test: waypoint queues, control groups, number keys, stances and the exact upgrade text, with real input.

Run:  python3 tests/orders_test.py
"""
import asyncio
import sys

from playwright.async_api import async_playwright

from harness import open_game

JS = 'const G = window.__spearpoint, D = window.__spearpointDebug;'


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
        # a second and third squad of our own beside the first, and a known screen position near them
        await page.evaluate(f"""() => {{ {JS} G.frozen = true;
          const a = G.squads.find(s => s.team === 0 && s.type === 'rifle');
          window.T = {{ a, b: D.spawnSquad(0, 'rifle', a.leader.p.x + 12, a.leader.p.z, 0), t: D.spawnVehicle(0, 'tank', a.leader.p.x - 14, a.leader.p.z, 0) }};
          Object.assign(G.cmd, {{ x: a.leader.p.x, z: a.leader.p.z + 10, yaw: 0, dist: 70 }}); G.trans = 1; }}""")
        await page.wait_for_timeout(600)
        pt = lambda dx, dz: page.evaluate(f"() => {{ {JS} const L = T.a.leader.p, s = D.project(L.x + {dx}, L.y, L.z + {dz}); return s; }}")

        # --- number keys follow the army list order: 1 = first infantry squad, 3 = the tank (vehicles come after infantry)
        await page.keyboard.press('Digit3')
        sel = await page.evaluate("() => window.__spearpoint.squads.filter(s => s.sel).map(s => s.id)")
        tid = await page.evaluate('() => T.t.id')
        check(sel == [tid], 'number key 3 selects the third squad in the army list (the tank, after two infantry squads)')

        # --- waypoint queue: Shift + right-click appends
        await page.keyboard.press('Digit1')
        a1, a2, a3 = await pt(0, 25), await pt(20, 30), await pt(25, 5)
        await page.mouse.click(a1[0], a1[1], button='right')
        await page.keyboard.down('Shift')
        await page.mouse.click(a2[0], a2[1], button='right')
        await page.mouse.click(a3[0], a3[1], button='right')
        await page.keyboard.up('Shift')
        q = await page.evaluate('() => [T.a.order && T.a.order.type, T.a.queue.length]')
        check(q == ['move', 2], f'Shift + right-click queues orders (order and queue: {q})')
        await page.wait_for_timeout(500)   # the army list refreshes five times a second
        status = await page.evaluate("() => document.querySelector('#armylist .sq.on .st').textContent")
        check('(+2)' in status, f'army list shows the queued count ({status!r})')
        await page.evaluate(f'() => {{ {JS} D.step(0.05, 900) }}')   # 45 s: walk all three legs
        q2 = await page.evaluate('() => [T.a.order && T.a.order.type, T.a.queue.length, Math.round(Math.hypot(T.a.leader.p.x - T.a.post.x, T.a.leader.p.z - T.a.post.z))]')
        check(q2[0] is None and q2[1] == 0, f'the squad works through its queue and stops ({q2})')
        await page.mouse.click(a1[0], a1[1], button='right')
        check(await page.evaluate('() => T.a.queue.length') == 0, 'a plain right-click replaces the queue')
        await page.keyboard.press('h')
        check(await page.evaluate('() => !T.a.order && T.a.queue.length === 0'), 'H halts and clears the queue')

        # --- control groups: Alt + 4 saves the selection, 4 recalls it, groups outlive casualties
        await page.evaluate('() => { window.__spearpoint.squads.forEach(s => s.sel = s === T.a || s === T.b) }')
        await page.keyboard.press('Alt+Digit4')
        g = await page.evaluate('() => window.__spearpoint.groups[4]')
        ids = await page.evaluate('() => [T.a.id, T.b.id]')
        check(g == ids, f'Alt + 4 saves the two selected squads as group 4 ({g})')
        await page.keyboard.press('Escape')
        await page.keyboard.press('Digit4')
        sel = await page.evaluate("() => window.__spearpoint.squads.filter(s => s.sel).map(s => s.id)")
        check(sorted(sel) == sorted(ids), 'pressing 4 recalls group 4')
        await page.evaluate("() => { for (const u of T.b.units) u.alive = false; T.b.dead = true; }")
        await page.keyboard.press('Escape')
        await page.keyboard.press('Digit4')
        sel = await page.evaluate("() => window.__spearpoint.squads.filter(s => s.sel).map(s => s.id)")
        check(sel == [ids[0]], 'a group survives losing one of its squads')
        await page.evaluate('() => new Promise(r => setTimeout(r, 400))')
        key = await page.evaluate("() => { const b = document.querySelector('#armylist .sq[data-s=\"' + T.a.id + '\"] .k b'); return b && b.textContent }")
        check(key == '4', f'the army list shows the group number ({key!r})')

        # --- stances from the command card
        await page.evaluate('() => { window.__spearpoint.squads.forEach(s => s.sel = s === T.a) }')
        await page.wait_for_timeout(400)
        check(await page.evaluate("() => T.a.stance") == 'defensive', 'new squads start defensive')
        await page.dispatch_event('#card [data-stance=hold]', 'pointerdown')
        check(await page.evaluate("() => T.a.stance") == 'hold', 'the Hold fire button sets the stance')
        # hold fire: an enemy squad in range draws no shots
        shots = await page.evaluate(f"""() => {{ {JS} const L = T.a.leader.p, e = D.spawnSquad(1, 'rifle', L.x, L.z + 30, Math.PI);
          for (const u of e.units) {{ u.seen = true; u.W = null; }} window.E = e;   // the enemy can't shoot back
          const before = T.a.units.filter(u => u.alive).reduce((n, u) => n + u.mag, 0); D.step(0.05, 80);
          return [before, T.a.units.filter(u => u.alive).reduce((n, u) => n + u.mag, 0)]; }}""")
        check(shots[0] == shots[1], f'hold fire: no shots at an enemy 30 m away (ammo {shots})')
        # defensive: chases the enemy, then returns to its post
        await page.dispatch_event('#card [data-stance=defensive]', 'pointerdown')
        d = await page.evaluate(f"""() => {{ {JS} const post = {{ ...T.a.post }}; let chased = false, far = 0;
          for (let k = 0; k < 60; k++) {{ D.step(0.05, 10); if (T.a.order && T.a.order.auto === 'chase') chased = true; far = Math.max(far, Math.hypot(T.a.leader.p.x - post.x, T.a.leader.p.z - post.z)); }}
          for (const u of E.units) u.alive = false; E.dead = true;
          D.step(0.05, 600);
          return [chased, Math.round(far), Math.round(Math.hypot(T.a.leader.p.x - post.x, T.a.leader.p.z - post.z))]; }}""")
        check(d[0] and d[2] < 6, f'defensive: chases the enemy, then returns to its post (chased, furthest m, final m: {d})')

        # --- upgrade buttons state exact effects
        await page.evaluate(f"""() => {{ {JS} const b = D.placeBuilding(0, 'gtower', T.a.leader.p.x + 30, T.a.leader.p.z - 20, true) || G.buildings[G.buildings.length - 1];
          G.squads.forEach(s => s.sel = false); G.selB = G.buildings.find(x => x.team === 0 && x.type === 'gtower'); G.selB.built = 1; }}""")
        try:   # the card refreshes on its own timer: wait for the button rather than a fixed time
            await page.wait_for_function("() => document.querySelector('#card [data-q=\"upgrade:\"]')", timeout=5000)
        except Exception:
            pass
        txt = await page.evaluate("() => document.querySelector('#card [data-q=\"upgrade:\"]').textContent")
        check('Health 900 → 1,350' in txt and 'Range 50 m → 56 m' in txt and 'repairs 25%' in txt, f'gun tower upgrade states exact numbers ({txt[:90]!r}…)')

        # --- unlock buttons follow the real requirement: locked at level 1, available at level 2 (the bug: always locked)
        async def locked(sel, want):
            # the card refreshes on the HUD's cycle: wait up to 2 s for the expected lock state, then report what's there
            r = None
            for _ in range(10):
                await page.wait_for_timeout(200)
                r = await page.evaluate(f"() => {{ const b = document.querySelector('#card {sel}'); return b && [b.getAttribute('aria-disabled') === 'true', b.title || ''] }}")
                if r and r[0] == want: break
            return r
        await page.evaluate(f"""() => {{ {JS} G.players[0].credits = 20000; const a = T.a.leader.p;
          D.placeBuilding(0, 'factory', a.x - 40, a.z - 30, true); const f = G.buildings.find(x => x.team === 0 && x.type === 'factory'); f.built = 1;
          G.squads.forEach(s => s.sel = false); G.selB = f; window.F = f; }}""")
        l1 = await locked('[data-q="veh:tank"]', True)
        check(l1 and l1[0] and 'level 2' in l1[1], f'battle tank button is locked at factory level 1, with the reason ({l1})')
        await page.evaluate(f'() => {{ {JS} F.lvl = 2 }}')
        l2 = await locked('[data-q="veh:tank"]', False)
        check(l2 and not l2[0], f'battle tank button is available at factory level 2 ({l2})')
        await page.evaluate(f"""() => {{ {JS} const br = G.buildings.find(x => x.team === 0 && x.type === 'barracks'); br.lvl = 2; G.selB = br; }}""")
        l3 = await locked('[data-q="squad:at"]', False)
        check(l3 and not l3[0], f'AT team button is available at barracks level 2 ({l3})')
        await page.evaluate('() => { window.__spearpoint.players[0].credits = 100 }')
        l4 = await locked('[data-q="squad:at"]', True)
        check(l4 and l4[0] and 'credits' in l4[1], f'and locked with a reason when you can\'t afford it ({l4})')

        # --- structure repair: the button states exact numbers, costs credits per health point, stops when full
        await page.evaluate(f"""() => {{ {JS} G.players[0].credits = 5000; const t = G.buildings.find(x => x.team === 0 && x.type === 'gtower');
          t.hp = t.maxhp * 0.5; G.selB = t; window.TW = t; }}""")
        await page.wait_for_timeout(500)
        txt = await page.evaluate("() => { const b = document.querySelector('#card [data-repair]'); return b && b.textContent }")
        check(bool(txt) and 'Restores 18 health per second (2%) for 4.5 credits per second' in txt and 'Full repair: 112.5 credits in 25 s' in txt, f'repair button states exact rate and cost ({txt!r})')
        await page.dispatch_event('#card [data-repair]', 'pointerdown')
        r = await page.evaluate(f"""() => {{ {JS} for (const u of G.units) if (u.type === 'harvester') u.carry = 0, u.hs = 'idle';   // no ore income while we measure
          const c0 = G.players[0].credits, h0 = TW.hp; D.step(0.05, 100);
          const used = c0 - G.players[0].credits, healed = TW.hp - h0; D.step(0.05, 800);
          return [Math.round(healed), +(used / healed).toFixed(3), Math.round(TW.hp), TW.maxhp, TW.repairing]; }}""")
        check(abs(r[0] - 90) <= 1 and r[1] == 0.25, f'repair restores 2% a second at 0.25 credits per health point (healed, credits per hp: {r[:2]})')
        check(r[2] == r[3] and r[4] is False, f'repair stops by itself at full health ({r[2:]})')

        check(not errors, 'no console errors' + (f': {errors[:3]}' if errors else ''))
        await browser.close()
    print('\nORDERS ' + ('PASSED' if not failures else f'FAILED ({len(failures)})'))
    sys.exit(1 if failures else 0)


asyncio.run(main())
