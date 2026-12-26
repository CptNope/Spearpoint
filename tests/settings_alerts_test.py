"""Settings and alerts test (v0.6, ADR 0033).

Run:  python3 tests/settings_alerts_test.py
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

        # ---------- settings from the start screen ----------
        await page.click('#openSettings')
        await until("() => !document.querySelector('#settings').classList.contains('gone')")
        r = await page.evaluate("() => [!document.querySelector('#settings').classList.contains('gone'), document.querySelector('#setT').textContent, document.querySelectorAll('#settings [data-k]').length]")
        check(r == [True, 'Settings', 11], f'Settings on the start screen opens the panel with 11 controls, southpaw included ({r})')

        async def set_range(k, v):
            await page.evaluate(f"""() => {{ const el = document.querySelector('#settings [data-k="{k}"]'); el.value = {v}; el.dispatchEvent(new Event('input')); }}""")
        await set_range('mouseSens', 1.5)
        await set_range('renderScale', 0.5)
        await set_range('volume', 0.25)
        await page.click('#settings [data-k="invertY"]')
        await page.select_option('#settings [data-k="shadows"]', 'off')
        r = await page.evaluate("""async () => { const s = await import('./src/settings.js'), e = await import('./src/engine.js');
          return [s.S.mouseSens, s.S.invertY, s.S.shadows, s.S.renderScale, s.S.volume, e.sun.castShadow, +(e.renderer.getPixelRatio() / Math.min(devicePixelRatio, 1.75)).toFixed(2), s.pitchSign(), document.querySelector('#settings [data-o="mouseSens"]').textContent]; }""")
        check(r[:5] == [1.5, True, 'off', 0.5, 0.25], f'the controls change the settings ({r[:5]})')
        check(r[5] is False and r[6] == 0.5 and r[7] == -1, f'and they apply at once: no shadows, half render scale, inverted look ({r[5:8]})')
        check(r[8] == '150%', f'the value beside a slider updates ({r[8]!r})')
        # kept for next time
        await page.reload()
        await page.wait_for_function('() => window.__spearpoint && window.__spearpointDebug', timeout=20000)
        r = await page.evaluate("""async () => { const s = await import('./src/settings.js'), e = await import('./src/engine.js'); return [s.S.mouseSens, s.S.invertY, s.S.shadows, s.S.renderScale, s.S.volume, e.sun.castShadow]; }""")
        check(r == [1.5, True, 'off', 0.5, 0.25, False], f'settings are kept after a reload ({r})')
        await page.click('#openSettings')
        await until("() => !document.querySelector('#settings').classList.contains('gone')")
        r = await page.evaluate("() => [document.querySelector('#settings [data-k=\"mouseSens\"]').value, document.querySelector('#settings [data-k=\"invertY\"]').checked]")
        check(r == ['1.5', True], f'the panel shows the saved values ({r})')
        await page.click('#setReset')
        r = await page.evaluate("""async () => { const s = await import('./src/settings.js'), e = await import('./src/engine.js'); return [s.S.mouseSens, s.S.invertY, s.S.shadows, e.sun.castShadow, document.querySelector('#settings [data-k="shadows"]').value]; }""")
        check(r == [1, False, 'high', True, 'high'], f'Restore defaults resets everything, panel included ({r})')
        await page.click('#setClose')
        await until("() => document.querySelector('#settings').classList.contains('gone')")
        check(await page.evaluate("() => document.querySelector('#settings').classList.contains('gone')"), 'Close hides the panel')

        # ---------- pausing opens it in game ----------
        await page.click('#deploy')
        await page.wait_for_timeout(800)
        await page.keyboard.press('p')
        await until("() => !document.querySelector('#settings').classList.contains('gone')")
        r = await page.evaluate("() => [window.__spearpoint.paused, document.querySelector('#setT').textContent, document.querySelector('#setClose').textContent]")
        check(r == [True, 'Paused', 'Resume'], f'P pauses and shows the panel ({r})')
        await page.click('#setClose')
        await until("() => document.querySelector('#settings').classList.contains('gone')")
        check(await page.evaluate("() => !window.__spearpoint.paused"), 'Resume unpauses')

        # ---------- alerts ----------
        await page.evaluate(f"""async () => {{ {JS} G.frozen = true; const ent = await import('./src/entities.js');
          const br = G.buildings.find(b => b.team === 0 && b.type === 'barracks'); window.BR = br; Object.assign(G.cmd, {{ x: 120, z: 60 }});
          ent.damage(br, 50, null); }}""")
        await page.wait_for_timeout(200)
        r = await page.evaluate("() => { const G = window.__spearpoint, a = G.alerts[0]; return [a && a.msg, a && Math.round(a.x) === Math.round(BR.x), document.querySelector('#toasts .t.at') && document.querySelector('#toasts .t.at').textContent] }")
        check(r[0] == 'Barracks under attack' and r[1] and r[2] == 'Barracks under attack', f'a structure under attack raises an alert with a place ({r})')
        await page.keyboard.press(' ')
        await page.wait_for_timeout(150)
        r = await page.evaluate("() => [Math.round(window.__spearpoint.cmd.x - BR.x), Math.round(window.__spearpoint.cmd.z - BR.z)]")
        check(r == [0, 0], f'Space takes the camera to it ({r})')
        # a second alert: Space goes to the newest, then the older one
        await page.evaluate(f"""async () => {{ {JS} const ent = await import('./src/entities.js'); const s = D.spawnSquad(0, 'rifle', -120, -40, 0); window.SQ = s; ent.damage(s.units[2], 10, null); ent.damage(s.units[3], 10, null); }}""")
        r = await page.evaluate("() => window.__spearpoint.alerts.filter(a => /under fire/.test(a.msg)).length")
        check(r == 1, f'a squad under fire raises one alert, not one per hit ({r})')
        await page.keyboard.press(' ')
        await page.wait_for_timeout(100)
        a = await page.evaluate("() => [Math.round(window.__spearpoint.cmd.x), Math.round(window.__spearpoint.cmd.z)]")
        await page.keyboard.press(' ')
        await page.wait_for_timeout(100)
        b = await page.evaluate("() => [Math.round(window.__spearpoint.cmd.x - BR.x), Math.round(window.__spearpoint.cmd.z - BR.z)]")
        check(abs(a[0] + 120) < 6 and abs(a[1] + 40) < 6 and b == [0, 0], f'Space goes to the newest alert, then the older one ({a}, then {b} from the barracks)')
        # with a mouse, alert toasts let clicks through (they'd block orders at the top of the screen); on touch you tap them
        r = await page.evaluate("() => getComputedStyle(document.querySelector('#toasts .t.at')).pointerEvents")
        check(r == 'none', f'with a mouse, alert toasts don\'t catch clicks meant for the map ({r})')
        await page.evaluate("() => { document.body.classList.add('dev-touch'); window.__spearpoint.cmd.x = 150; window.__spearpoint.cmd.z = 150; }")
        await page.click('#toasts .t.at >> nth=0', timeout=3000)
        r = await page.evaluate("() => { document.body.classList.remove('dev-touch'); return [Math.round(window.__spearpoint.cmd.x), Math.round(window.__spearpoint.cmd.z)] }")
        check(abs(r[0] + 120) < 6 and abs(r[1] + 40) < 6, f'on touch, tapping the newest alert goes to it ({r})')
        # with no recent alerts Space centres on the selection again
        await page.evaluate(f"() => {{ {JS} G.time += 120; for (const s of G.squads) s.sel = false; SQ.sel = true; G.cmd.x = 0; G.cmd.z = 0; }}")
        await page.keyboard.press(' ')
        await page.wait_for_timeout(100)
        r = await page.evaluate("() => [Math.round(window.__spearpoint.cmd.x), Math.round(window.__spearpoint.cmd.z)]")
        check(abs(r[0] + 120) < 6 and abs(r[1] + 40) < 6, f'with no recent alerts, Space centres on the selection ({r})')
        # minimap pings for four seconds
        r = await page.evaluate("""async () => { const G = window.__spearpoint, ent = await import('./src/entities.js'); const hud = await import('./src/hud.js'); G.alerts.length = 0;
          hud.alert('Test', 'bad', 0, 0); return [G.alerts.length, G.alerts[0].t === G.time]; }""")
        check(r == [1, True], f'alerts are recorded with their time for the minimap ping ({r})')

        # on the start screen Escape closes the panel, as it does the encyclopedia
        b2, page2, errors2 = await open_game(p, '')
        gone = "() => document.querySelector('#settings').classList.contains('gone')"
        await page2.click('#openSettings')
        await page2.wait_for_timeout(300)
        was = await page2.evaluate(gone)
        await page2.keyboard.press('Escape')
        await page2.wait_for_timeout(300)
        check(not was and await page2.evaluate(gone), 'Escape closes Settings on the start screen')
        errors += errors2
        await b2.close()

        check(not errors, 'no console errors' + (f': {errors[:3]}' if errors else ''))
        await browser.close()
    print('\nSETTINGS AND ALERTS ' + ('PASSED' if not failures else f'FAILED ({len(failures)})'))
    sys.exit(1 if failures else 0)


asyncio.run(main())
