"""Key rebinding and battle feedback test (v0.6, ADR 0036).

Rebinding: the Keyboard section of the settings panel, swaps on a clash, reserved keys, Escape to cancel,
the new key working in play and in the help line, kept after a reload, and Restore defaults.
Feedback: scorch marks where big blasts land, rubble where a structure falls, soldiers falling away from what
killed them and thrown by blasts, and wrecked vehicles jolting or losing a turret.

Run:  python3 tests/feedback_test.py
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

        async def ev(body):
            return await page.evaluate('() => { ' + JS + body + ' }')

        async def btn(a):
            return await page.evaluate(f"() => document.querySelector('#settings [data-bind=\"{a}\"]').textContent")

        async def msg():
            return await page.evaluate("() => document.querySelector('#settings .keymsg').textContent")

        async def rebind(a, key):
            await page.click(f'#settings [data-bind="{a}"]')
            await until(f"() => document.querySelector('#settings [data-bind=\"{a}\"]').textContent.includes('Press')", 2000)
            await page.keyboard.press(key)
            await until(f"() => !document.querySelector('#settings [data-bind=\"{a}\"]').textContent.includes('Press')", 2000)

        # ---------- the Keyboard section ----------
        await page.click('#openSettings')
        await until("() => !document.querySelector('#settings').classList.contains('gone')")
        r = await page.evaluate("() => [document.querySelectorAll('#settings [data-bind]').length, document.querySelector('#settings [data-bind=\"forward\"]').textContent, document.querySelector('#settings [data-bind=\"command\"]').textContent]")
        check(r == [18, 'W', 'Tab'], f'the settings panel lists 18 rebindable actions with their keys ({r})')

        await rebind('forward', 'KeyI')
        r = [await btn('forward'), await msg(), await page.evaluate("async () => (await import('./src/settings.js')).S.keys.forward")]
        check(r[0] == 'I' and r[2] == 'KeyI' and 'I' in r[1], f'pressing a key binds it and says so ({r})')

        await rebind('reload', 'KeyF')
        r = [await btn('reload'), await btn('interact'), await msg()]
        check(r[:2] == ['F', 'R'] and 'now R' in r[2], f'a key another action uses swaps the two, with a message ({r})')

        await rebind('send', 'KeyH')   # halt is command-view only, send is field only: both can have H
        r = [await btn('send'), await btn('halt'), await msg()]
        check(r[:2] == ['H', 'H'] and 'was' not in r[2], f'actions that never apply in the same view can share a key ({r})')

        await rebind('view', 'Digit3')
        r = [await btn('view'), await msg()]
        check(r[0] == 'V' and "can't be bound" in r[1], f'reserved keys (number groups, Escape, Enter...) are refused ({r})')

        await rebind('mute', 'Escape')
        r = [await btn('mute'), await page.evaluate("() => !document.querySelector('#settings').classList.contains('gone')")]
        check(r == ['M', True], f'Escape cancels without closing the panel or changing the key ({r})')

        # ---------- kept for next time ----------
        await page.reload()
        await page.wait_for_function('() => window.__spearpoint && window.__spearpointDebug', timeout=20000)
        r = await page.evaluate("async () => { const b = await import('./src/bindings.js'); return ['forward', 'reload', 'interact', 'send'].map(b.label); }")
        check(r == ['I', 'F', 'R', 'H'], f'bindings are kept after a reload ({r})')

        # ---------- the new keys in play ----------
        await page.click('#deploy')
        await until('() => window.__spearpoint.started')
        await ev("const s = G.squads.find(q => q.team === 0 && q.type === 'rifle'); D.possess(s.leader); G.mode = 'tp';")
        await page.wait_for_timeout(300)
        help_txt = await page.evaluate("() => document.querySelector('#help').textContent")
        check('F reload' in help_txt and 'H send' in help_txt, f'the help line shows the bound keys ({help_txt[:90]!r})')

        async def moved(key):
            a = await ev("return [G.P.p.x, G.P.p.z];")
            await page.keyboard.down(key)
            await page.wait_for_timeout(700)
            await page.keyboard.up(key)
            b = await ev("return [G.P.p.x, G.P.p.z];")
            return ((a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2) ** 0.5

        d_i, d_w, d_up = await moved('KeyI'), await moved('KeyW'), await moved('ArrowUp')
        check(d_i > 1 and d_w < 0.3 and d_up > 1, f'I now walks forward, W does nothing, the arrow still works ({d_i:.2f}, {d_w:.2f}, {d_up:.2f})')

        await ev("G.P.mag = 1; G.P.rl = 0;")
        await page.keyboard.press('KeyF')
        r = await ev("return G.P.rl > 0;")
        check(r, 'F reloads now that reload is on F')

        # ---------- Restore defaults ----------
        await page.keyboard.press('KeyP')
        await until("() => !document.querySelector('#settings').classList.contains('gone')")
        await page.click('#setReset')
        r = await page.evaluate("async () => { const b = await import('./src/bindings.js'); return ['forward', 'reload', 'interact', 'send'].map(b.label).concat([document.querySelector('#settings [data-bind=\"forward\"]').textContent]); }")
        check(r == ['W', 'R', 'F', 'T', 'W'], f'Restore defaults puts every key back ({r})')
        await page.click('#setClose')
        await until("() => document.querySelector('#settings').classList.contains('gone')")

        # ---------- scorch marks ----------
        r = await page.evaluate("""async () => { const fx = await import('./src/fx.js'), { V } = await import('./src/engine.js'), G = window.__spearpoint, D = window.__spearpointDebug;
          const x = G.P.p.x + 30, z = G.P.p.z, a = fx.fxStats().scorch;
          fx.explosion(V(x, D.groundY(x, z) + 0.5, z), 1.7);          // a howitzer shell
          const b = fx.fxStats().scorch;
          fx.explosion(V(x, D.groundY(x, z) + 0.5, z), 0.6);          // a rocket: too small
          fx.explosion(V(x, D.groundY(x, z) + 9, z), 1.7);            // an air burst: nothing to mark
          return [a, b, fx.fxStats().scorch]; }""")
        check(r[1] == r[0] + 1 and r[2] == r[1], f'a big blast on the ground leaves a scorch mark; a small one or an air burst does not ({r})')

        # ---------- rubble ----------
        r = await ev("""const bs = G.buildings.filter(b => b.alive && b.team === 0 && !b.B.wall && b.B.name !== 'Headquarters');
          window.__r0 = D.fxStats().rubble; D.destroyBuilding(bs[0]); D.destroyBuilding(bs[1], null, true); return [bs.length >= 2, window.__r0];""")
        await until("() => window.__spearpointDebug.fxStats().rubble > window.__r0", 4000)
        await page.wait_for_timeout(1500)
        r2 = await page.evaluate("() => window.__spearpointDebug.fxStats()")
        check(r[0] and r2['rubble'] == r[1] + 1 and r2['chunks'] >= 3, f'a destroyed structure leaves a rubble pile; a sold one does not ({r2})')

        # ---------- deaths ----------
        r = await ev("""const x = G.P.p.x + 20, z = G.P.p.z + 20;
          const e = D.spawnSquad(1, 'rifle', x, z, 0); const c = { x: e.units[0].p.x, z: e.units[0].p.z };
          const shooter = { p: { x: c.x + 30, z: c.z } };             // a rifleman due east
          e.units.forEach((u, i) => i < 3 ? D.damage(u, 999, shooter) : D.damage(u, 999, null, { x: u.p.x - 2, z: u.p.z }));
          window.__dead = e.units;
          return e.units.map(u => [!!u.die.toss, u.die.dir, +u.die.h.toFixed(2)]);""")
        # shot from the east: they fall west. dir -1 (on the back) means facing east (h = +pi/2); dir +1 means facing west (-pi/2)
        import math

        def falls_west(d):
            face = d[2] % (2 * math.pi)
            want = math.pi / 2 if d[1] == -1 else 3 * math.pi / 2
            return abs((face - want + math.pi) % (2 * math.pi) - math.pi) < 0.15
        check(all(not d[0] for d in r[:3]) and all(falls_west(d) for d in r[:3]), f'soldiers shot from the east fall to the west, on back or front ({r[:3]})')
        check(all(d[0] for d in r[3:]), f'soldiers killed by a blast are thrown ({r[3:]})')
        await until("() => window.__dead.every(u => u.dead > (u.die.toss ? u.die.toss.T : 0.5) + 0.1)", 8000)
        r = await page.evaluate("""() => window.__dead.map(u => [+Math.abs(u.m.g.rotation.x).toFixed(2), +(u.m.g.position.x - u.p.x).toFixed(1)])""")
        check(all(a > 1.3 for a, _ in r), f'they end up lying down ({[a for a, _ in r]})')
        check(all(dx > 0.5 for _, dx in r[3:]) and all(abs(dx) < 0.05 for _, dx in r[:3]), f'the thrown land away from the blast (east of it); the shot stay put ({[dx for _, dx in r]})')

        r = await ev("""const out = [];
          for (let i = 0; i < 12; i++) { const v = D.spawnVehicle(1, 'tank', G.P.p.x - 30 - i * 9, G.P.p.z + 30, 0); const t = v.units ? v.units[0] : v; D.damage(t, 99999, null, t.p); out.push(t.die); }
          return [out.every(d => d && (d.pop || d.jolt)), out.filter(d => d.pop).length];""")
        check(r[0] and 0 < r[1] < 12, f'wrecked tanks jolt or lose their turret ({r[1]} of 12 popped)')
        await ev("window.__pop = G.units.find(u => u.die && u.die.pop); window.__peak = 0;")
        await until("() => { const t = window.__pop, d = t.die.pop; if (d.y0 !== undefined) window.__peak = Math.max(window.__peak, t.m.turret.position.y - d.y0); return window.__peak > 0.5; }", 5000)
        r = await ev("return +window.__peak.toFixed(2);")
        check(r > 0.5, f'a popped turret goes up ({r} m)')
        await until("() => { const t = window.__pop; return t.dead > 2 * t.die.pop.vy / 16 + 0.1; }", 8000)
        r = await ev("const t = window.__pop; return +(t.m.turret.position.y - t.die.pop.y0).toFixed(2);")
        check(r is not None and abs(r) < 0.05, f'a popped turret comes back down onto the hull ({r})')

        check(not errors, f'no page errors ({errors[:3]})')
        await browser.close()

    print(f'\n{"FAILED" if failures else "PASSED"}: {len(failures)} failure(s)')
    sys.exit(1 if failures else 0)


asyncio.run(main())
