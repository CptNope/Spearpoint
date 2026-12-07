"""Fog of war and artillery test (v0.5, ADR 0032).

Run:  python3 tests/fog_artillery_test.py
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

        async def until(js, ms=5000):
            try:
                await page.wait_for_function(js, timeout=ms)
            except Exception:
                pass

        await page.click('#deploy')
        await page.wait_for_timeout(800)
        await page.evaluate(f'() => {{ {JS} G.frozen = true; G.players[0].credits = 20000; D.step(0.05, 8); }}')

        # ---------- fog of war ----------
        r = await page.evaluate("""async () => { const f = await import('./src/fog.js'), G = window.__spearpoint;
          const hq0 = G.buildings.find(b => b.team === 0 && b.type === 'hq'), hq1 = G.buildings.find(b => b.team === 1 && b.type === 'hq');
          const px = (x, z) => { const i = Math.floor((x + 220) / 4), j = Math.floor((z + 220) / 4); return f.fogTex.image.data[(j * f.NF + i) * 4]; };
          return [px(hq0.x, hq0.z), px(hq1.x, hq1.z), f.visibleTo(0, hq1.x, hq1.z), f.visibleTo(1, hq0.x, hq0.z), hq1.m.g.visible, hq1.known]; }""")
        check(r[0] == 255 and r[1] == 0, f'the ground is clear at your base and shrouded at the enemy\'s (fog texture {r[0]}, {r[1]})')
        check(r[2] is False and r[3] is False, 'neither side can see the other\'s HQ at the start')
        check(r[4] is False and r[5] is False, f'the enemy HQ isn\'t drawn until you find it (visible {r[4]}, known {r[5]})')
        r = await page.evaluate("""async () => { const f = await import('./src/fog.js'); const c = f.fogMinimap(); const d = c.getContext('2d').getImageData(0, 0, f.NF, f.NF).data;
          const G = window.__spearpoint, hq1 = G.buildings.find(b => b.team === 1 && b.type === 'hq'), hq0 = G.buildings.find(b => b.team === 0 && b.type === 'hq');
          const a = (x, z) => { const i = Math.floor((x + 220) / 4), j = Math.floor((z + 220) / 4); return d[((f.NF - 1 - j) * f.NF + i) * 4 + 3]; };
          return [a(hq0.x, hq0.z), a(hq1.x, hq1.z)]; }""")
        check(r[0] == 0 and r[1] > 180, f'the minimap is clear over your base and dark over unexplored ground (alpha {r})')
        # sight: a rifle squad sees 60 m, a scout car 95 m; anything seen stays explored
        r = await page.evaluate(f"""() => {{ {JS} const s = D.spawnSquad(0, 'rifle', -150, 0, 0), e = D.spawnSquad(1, 'rifle', -150, 80, 0); window.E = e;
          D.step(0.05, 8); const a = e.units[0].seen; const sc = D.spawnVehicle(0, 'scout', -150, 2, 0); window.SC = sc; D.step(0.05, 8); return [a, e.units[0].seen]; }}""")
        check(r == [False, True], f'an enemy 80 m away is hidden from a rifle squad but seen by a scout car ({r})')
        r = await page.evaluate(f"""async () => {{ {JS} const f = await import('./src/fog.js'); SC.units[0].p.set(-150, 0, 160); D.step(0.05, 8);
          return [f.visibleTo(0, -150, 2), f.exploredBy(0, -150, 80), f.visibleTo(0, -150, 160)]; }}""")
        check(r[1] is True and r[2] is True, f'ground you\'ve seen stays explored after you move on ({r})')
        # finding the enemy base: its structures appear and stay remembered
        r = await page.evaluate(f"""() => {{ {JS} const hq1 = G.buildings.find(b => b.team === 1 && b.type === 'hq'); SC.units[0].p.set(hq1.x, 0, hq1.z - 50); D.step(0.05, 8);
          const found = [hq1.known, hq1.seen]; SC.units[0].p.set(hq1.x, 0, hq1.z - 200); D.step(0.05, 8); return [...found, hq1.known, hq1.seen]; }}""")
        check(r == [True, True, True, False], f'an enemy structure, once found, stays known while out of sight (known, seen; then known, seen: {r})')

        # ---------- artillery ----------
        await page.evaluate(f'() => {{ {JS} G.selB = G.buildings.find(b => b.team === 0 && b.type === "factory") || D.placeBuilding(0, "factory", -40, -130, true); window.FA = G.selB; }}')
        await until("() => document.querySelector('#card [data-q=\"veh:arty\"]')")
        r = await page.evaluate("() => { const b = document.querySelector('#card [data-q=\"veh:arty\"]'); return b && [b.textContent, b.getAttribute('aria-disabled')] }")
        check(bool(r) and 'Artillery' in r[0] and r[1] == 'true', f'artillery is locked at a level 1 vehicle factory ({r})')
        r = await page.evaluate(f"""async () => {{ {JS} const ent = await import('./src/entities.js'); G.selB = null;
          for (const u of G.units) if (u.team === 1 && u.alive && u.kind === 'inf') ent.kill(u);
          const br = G.buildings.find(b => b.team === 1 && b.type === 'barracks'); window.BR = br;
          ent.kill(SC.units[0]); for (const b of G.buildings) if (b.team === 1) {{ b.spotted[0] = false; b.known = false; }}   // forget what the scout found
          const a = D.spawnVehicle(0, 'arty', br.x, br.z - 130, 0).units[0]; window.A = a;
          const h0 = br.hp; D.step(0.05, 200); const before = [Math.round(h0 - br.hp), !!A.tgt];
          br.spotted[0] = true; br.known = true; const h1 = br.hp; D.step(0.05, 600);
          return [...before, Math.round(h1 - br.hp), A.tgt === br]; }}""")
        check(r[0] == 0 and r[1] is False, f'artillery holds fire on a structure your side hasn\'t spotted ({r[:2]})')
        check(r[2] > 400 and r[3] is True, f'once spotted, it shells it from 130 m with no line of sight ({r[2]} damage in 30 s)')
        r = await page.evaluate(f"""() => {{ {JS} const t = D.spawnVehicle(1, 'scout', A.p.x + 15, A.p.z, 0).units[0]; window.T = t; t.hp = t.maxhp = 1e5; D.step(0.05, 20);
          return [A.tgt === t, Math.round(Math.hypot(t.p.x - A.p.x, t.p.z - A.p.z))]; }}""")
        check(r[0] is False, f'it can\'t fire at an enemy inside its 35 m minimum range ({r})')

        # you control the artillery: the camera's pitch sets the range, a marker shows where shells land
        await page.evaluate(f'() => {{ {JS} T.alive = false; D.possess(A); }}')
        await page.wait_for_timeout(1500)
        r = await page.evaluate(f"""async () => {{ {JS} const pl = await import('./src/player.js'); G.pitch = -0.1; const lo = pl.artyAim(A).d; G.pitch = 0.35; const hi = pl.artyAim(A).d; G.pitch = 0.12; return [lo, hi, pl.artyAim(A).d]; }}""")
        check(r[0] == 35 and r[1] == 150, f'looking down aims at 35 m, looking up at 150 m ({r})')
        await page.wait_for_timeout(500)
        sub = await page.evaluate("() => document.querySelector('#meSub').textContent")
        check(sub.startswith('Range '), f'the HUD shows the range ({sub[:60]!r})')
        r = await page.evaluate(f"""async () => {{ {JS} const pl = await import('./src/player.js'); const aim = pl.artyAim(A); A.cool = 0; A.mag = 1;
          // shells it fired on its own may still be in the air: look for a new one from this gun, not a longer list
          const old = new Set(G.projectiles), mine = () => G.projectiles.find(p => p.src === A && !old.has(p));
          G.fireQueued = true; G.frozen = false; for (let i = 0; i < 30 && !mine(); i++) await new Promise(r => setTimeout(r, 100)); G.frozen = true;   // up to 3 s to line up and fire
          const pr = mine(); return [!!pr, pr ? Math.round(Math.hypot(pr.to.x - aim.x, pr.to.z - aim.z)) : null]; }}""")
        check(r[0] and r[1] is not None and r[1] <= 4, f'firing sends a shell to the marked spot (scatter {r[1]} m)')

        # scorch marks and rubble made out of your side's sight wait until it sees the spot (#53)
        r = await page.evaluate("""async () => { const G = window.__spearpoint, D = window.__spearpointDebug, fx = await import('./src/fx.js'), fog = await import('./src/fog.js');
          const hq = G.buildings.find(b => b.team === 1 && b.type === 'hq'), x = hq.x + 30, z = hq.z;   // beside the enemy base, unseen
          const seen0 = fog.visibleTo(0, x, z, 4), n0 = fx.unseenMarks(), c0 = D.fxStats().scorch;
          fx.scorch(x, z, 4); fx.rubble(x + 8, z, 5);
          const hidden = [fx.unseenMarks() - n0, D.fxStats().scorch - c0];
          const s = D.spawnSquad(0, 'rifle', x, z - 6, 0); G.frozen = false; await new Promise(r => setTimeout(r, 1500)); G.frozen = true;
          const seen1 = fog.visibleTo(0, x, z, 4), after = [fx.unseenMarks() - n0, D.fxStats().scorch - c0];
          s.units.forEach(u => { u.alive = false; });
          return { seen0, hidden, seen1, after }; }""")
        check(not r['seen0'] and r['hidden'] == [2, 0], f'a scorch mark and rubble made out of sight are held back, not drawn ({r["hidden"]} held, drawn)')
        check(r['seen1'] and r['after'][0] <= 0 and r['after'][1] >= 2,   # earlier marks waiting elsewhere may be revealed too
               f'they appear once your side sees the spot ({r["after"]} held, drawn)')

        check(not errors, 'no console errors' + (f': {errors[:3]}' if errors else ''))
        await browser.close()
    print('\nFOG AND ARTILLERY ' + ('PASSED' if not failures else f'FAILED ({len(failures)})'))
    sys.exit(1 if failures else 0)


asyncio.run(main())
