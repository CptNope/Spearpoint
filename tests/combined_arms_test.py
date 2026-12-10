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

    async def until(js, ms=5000):
        # the HUD and the game loop run on their own timers: poll for a condition rather than waiting a fixed time
        try:
            await page.wait_for_function(js, timeout=ms)
        except Exception:
            pass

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
        await until("() => document.querySelector('#card .tip.warn')")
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
        await until("() => document.querySelector('#card .tag.pw') && document.querySelector('#card [data-q=\"upgrade:\"]')")
        r = await page.evaluate("() => [window.__spearpoint.players[0].power.supply, document.querySelector('#card .tag.pw').textContent, document.querySelector('#card [data-q=\"upgrade:\"]').textContent]")
        check(r[0] == 80 and '+30 power (damaged: half output)' in r[1], f'a plant below half health gives half its supply ({r[:2]})')
        check('Power supplied 60 → 80' in r[2], f'the plant upgrade states its extra supply ({r[2][:80]!r})')
        await page.evaluate(f'() => {{ {JS} PL.hp = PL.maxhp; G.selB = null; D.step(0.05, 2); }}')

        # ---------- engineers ----------
        await page.evaluate(f"""() => {{ {JS} G.selB = BR; }}""")
        await until("() => document.querySelector('#card [data-q=\"squad:eng\"]')")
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
        st = await page.evaluate("() => document.querySelector('#card .ch .tag:last-of-type').textContent")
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
        # the hand-off runs in the live game loop; the other engineer is made tough so the enemy base can't kill him meanwhile
        await page.evaluate('() => { for (const u of PE.units) if (u.alive) u.hp = u.maxhp = 1e6; window.__spearpoint.frozen = false }')
        await until("() => window.__spearpoint.P && window.__spearpoint.P.alive")
        r = await page.evaluate("() => { const G = window.__spearpoint; G.frozen = true; return [G.P && G.P.alive, G.P && G.P.sq === PE] }")
        check(r == [True, True], f'control passes to the other engineer ({r})')
        await page.keyboard.press('Tab')
        await page.wait_for_timeout(1200)

        # ---------- APC: board by right-click, orders go to the APC, unload from the card, F to board and unload ----------
        if await page.evaluate("() => window.__spearpoint.mode !== 'cmd'"):
            await page.keyboard.press('Tab')
        await page.wait_for_timeout(1200)
        await page.evaluate(f"""() => {{ {JS} G.frozen = true; G.selB = null;
          const fa = G.buildings.find(b => b.alive && b.team === 0 && b.type === 'factory'); window.FA = fa;
          const ap = D.spawnVehicle(0, 'apc', HQ0.x + 30, HQ0.z + 40, 0); window.AP = ap.units[0];
          const s = D.spawnSquad(0, 'rifle', HQ0.x + 24, HQ0.z + 30, 0); window.RS = s;
          for (const q of G.squads) q.sel = false; s.sel = true; Object.assign(G.cmd, {{ x: AP.p.x, z: AP.p.z - 20, yaw: 0, dist: 60 }}); G.trans = 1; }}""")
        await page.wait_for_timeout(700)
        await page.evaluate(f"""() => {{ {JS} G.selB = FA; }}""")
        await until("() => document.querySelector('#card [data-q=\"veh:apc\"]')")
        ab = await page.evaluate("() => { const b = document.querySelector('#card [data-q=\"veh:apc\"]'); return b && b.textContent }")
        check(bool(ab) and 'APC' in ab, f'the vehicle factory builds APCs ({ab!r})')
        await page.evaluate("() => { window.__spearpoint.selB = null; RS.sel = true; }")
        await page.wait_for_timeout(300)
        xy = await page.evaluate(f'() => {{ {JS} return D.project(AP.p.x, AP.p.y + 1.5, AP.p.z) }}')
        await page.mouse.click(xy[0], xy[1], button='right')
        await page.wait_for_timeout(200)
        r = await page.evaluate(f"""async () => {{ {JS} const o = RS.order && RS.order.type; D.step(0.05, 300); const st = await import('./src/state.js'), ent = await import('./src/entities.js');
          const out = [o, !!RS.inApc, AP.cargo === RS, G.units.includes(RS.leader)]; const p1 = st.pop(0); ent.unload(AP); const p2 = st.pop(0); ent.board(RS, AP); return [...out, p1, p2]; }}""")
        check(r[:4] == ['board', True, True, False], f'right-clicking the APC with a squad selected boards it; the soldiers leave the field ({r[:4]})')
        check(r[4] == r[5], f'passengers still count toward the army size (aboard {r[4]}, unloaded {r[5]})')
        await page.wait_for_timeout(500)
        st = await page.evaluate("() => [...document.querySelectorAll('#army .sq')].map(e => e.textContent).find(t => t.includes(RS.call)) || ''")
        check('Riding in' in st, f'the army list shows the squad riding ({st!r})')
        # orders to the mounted squad move the APC
        gx = await page.evaluate(f'() => {{ {JS} return D.project(AP.p.x, D.groundY(AP.p.x, AP.p.z + 22), AP.p.z + 22) }}')
        await page.mouse.click(gx[0], gx[1], button='right')
        r = await page.evaluate(f"() => {{ {JS} const o = AP.sq.order && AP.sq.order.type; const z0 = AP.p.z; D.step(0.05, 200); return [o, Math.round(AP.p.z - z0), Math.round(Math.hypot(RS.leader.p.x - AP.p.x, RS.leader.p.z - AP.p.z))] }}")
        check(r[0] == 'move' and r[1] > 10 and r[2] <= 1, f'a move order to the riding squad drives the APC, passengers with it ({r})')
        await page.wait_for_timeout(500)
        ub = await page.evaluate("() => { const b = document.querySelector('#card [data-unload]'); if (!b) return null; const r = b.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2, b.textContent] }")
        check(ub is not None and 'Unload' in ub[2], f'the card offers Unload ({ub and ub[2]!r})')
        if ub: await page.mouse.click(ub[0], ub[1])
        await page.wait_for_timeout(300)
        r = await page.evaluate("() => [!RS.inApc, !AP.cargo, RS.units.filter(u => u.alive && window.__spearpoint.units.includes(u) && u.m.g.visible).length, Math.max(...RS.units.filter(u => u.alive).map(u => Math.hypot(u.p.x - AP.p.x, u.p.z - AP.p.z)))]")
        check(r[:3] == [True, True, 6] and r[3] < 9, f'Unload puts the squad out behind the APC ({r})')
        # a destroyed APC: passengers bail out hurt
        r = await page.evaluate(f"""async () => {{ {JS} const ent = await import('./src/entities.js'); ent.board(RS, AP); ent.kill(AP); D.step(0.05, 2);
          const al = RS.units.filter(u => u.alive); return [!RS.inApc, al.length > 0, al.every(u => u.hp < u.maxhp), al.every(u => G.units.includes(u))]; }}""")
        check(r == [True, True, True, True], f'passengers of a destroyed APC bail out hurt ({r})')
        # firing ports (#47): riflemen aboard shoot from the hull, four at a time, and can't be shot back; rockets stay quiet
        r = await page.evaluate(f"""async () => {{ {JS} const ent = await import('./src/entities.js');
          const ap = D.spawnVehicle(0, 'apc', HQ0.x - 40, HQ0.z + 90, 0).units[0], s = D.spawnSquad(0, 'rifle', HQ0.x - 40, HQ0.z + 86, 0); ent.board(s, ap);
          const e = D.spawnSquad(1, 'rifle', HQ0.x - 40, HQ0.z + 118, Math.PI); for (const u of e.units) u.W = null;   // targets that don't shoot back, so only the ports fire
          const hp0 = e.units.reduce((n, u) => n + u.hp, 0), mine0 = s.units.reduce((n, u) => n + u.hp, 0);
          D.step(0.05, 120); const ports = s.units.filter(u => u.port).length;
          const hp1 = e.units.reduce((n, u) => n + Math.max(0, u.hp), 0), mine1 = s.units.reduce((n, u) => n + u.hp, 0);
          const at = D.spawnSquad(0, 'at', HQ0.x - 20, HQ0.z + 86, 0), ap2 = D.spawnVehicle(0, 'apc', HQ0.x - 20, HQ0.z + 90, 0).units[0]; ent.board(at, ap2);
          const e2 = D.spawnSquad(1, 'rifle', HQ0.x - 20, HQ0.z + 118, Math.PI); for (const u of e2.units) u.W = null;
          D.step(0.05, 120);
          return {{ ports, dealt: Math.round(hp0 - hp1), mineHurt: Math.round(mine0 - mine1), atPorts: at.units.filter(u => u.port && u.W && u.W.proj).length, atRifles: at.units.filter(u => u.port && !u.W.proj).length, rockets: at.units.filter(u => u.W && u.W.proj).length, aboard: !!s.inApc }}; }}""")
        check(r['aboard'] and r['ports'] == 4 and r['dealt'] > 60, f'riflemen in an APC fire from four ports and hit what\'s in range ({r})')
        check(r['mineHurt'] == 0, 'the soldiers inside can\'t be shot while they ride')
        check(r['rockets'] > 0 and r['atPorts'] == 0, f'rocket soldiers don\'t fire from inside (an AT squad\'s riflemen do: {r["atRifles"]})')
        # F: a squad leader you control boards an empty APC and takes the wheel; F again unloads and steps out
        await page.evaluate(f"""() => {{ {JS} const a = D.spawnVehicle(0, 'apc', HQ0.x + 40, HQ0.z + 50, 0); window.AQ = a.units[0];
          const s = D.spawnSquad(0, 'rifle', HQ0.x + 40, HQ0.z + 45, 0); window.RT = s; D.possess(s.leader); s.leader.p.set(AQ.p.x, s.leader.p.y, AQ.p.z - 4.5); }}""")
        await page.wait_for_timeout(1500)
        sub = await page.evaluate("() => document.querySelector('#meSub').textContent")
        check(sub.startswith('F: board'), f'the HUD offers F to board ({sub!r})')
        await page.keyboard.press('f'); await page.wait_for_timeout(600)
        r = await page.evaluate("() => [window.__spearpoint.P === AQ, AQ.cargo === RT, document.querySelector('#meSub').textContent]")
        check(r[:2] == [True, True] and r[2].startswith('F: unload'), f'F boards and you drive the APC ({r})')
        await page.keyboard.press('f'); await page.wait_for_timeout(600)
        r = await page.evaluate("() => [!AQ.cargo, window.__spearpoint.P && window.__spearpoint.P.sq === RT, window.__spearpoint.P && window.__spearpoint.P.m.g.visible]")
        check(r[:2] == [True, True], f'F again unloads and you step out with the squad ({r})')

        check(not errors, 'no console errors' + (f': {errors[:3]}' if errors else ''))
        await browser.close()
    print('\nCOMBINED ARMS ' + ('PASSED' if not failures else f'FAILED ({len(failures)})'))
    sys.exit(1 if failures else 0)


asyncio.run(main())
