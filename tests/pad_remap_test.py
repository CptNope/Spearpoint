"""Controller remapping test (v0.7, ADR 0040).

The Controller section of the settings panel: every action listed with its button, binding by pressing a button on an
(emulated) controller, a swap when another action in the same view has it, Start refused and cancelling, PlayStation
labels for a PlayStation pad, bindings kept after a reload, the new button working in play, southpaw swapping the
sticks, the help line following the bindings, and Restore defaults.

Run:  python3 tests/pad_remap_test.py
"""
import asyncio
import sys

from playwright.async_api import async_playwright

from harness import open_game

FAKE_PAD = """
window.__pad = { id: 'Test pad (STANDARD GAMEPAD)', index: 0, connected: true, mapping: 'standard', timestamp: 0,
  axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, touched: false, value: 0 })) };
navigator.getGamepads = () => [window.__pad];
"""
A, B, X, Y, LB, RB, LT, RT, BACK, START, LS, RS, UP, DOWN, LEFT, RIGHT = range(16)


async def main():
    failures = []

    def check(cond, msg):
        print(('  ok   ' if cond else '  FAIL ') + msg)
        if not cond:
            failures.append(msg)

    async with async_playwright() as p:
        browser, page, errors = await open_game(p, '', init_script=FAKE_PAD)

        async def press(i, hold=120):
            await page.evaluate(f'() => {{ window.__pad.buttons[{i}] = {{ pressed: true, touched: true, value: 1 }} }}')
            await page.wait_for_timeout(hold)
            await page.evaluate(f'() => {{ window.__pad.buttons[{i}] = {{ pressed: false, touched: false, value: 0 }} }}')
            await page.wait_for_timeout(120)

        async def label(a):
            return await page.evaluate(f"() => document.querySelector('#settings [data-pad=\"{a}\"]').textContent")

        async def msg():
            return await page.evaluate("() => document.querySelector('#settings .padmsg').textContent")

        await page.click('#openSettings')
        await page.wait_for_function("() => !document.querySelector('#settings').classList.contains('gone')")
        r = await page.evaluate("() => [document.querySelectorAll('#settings [data-pad]').length, ...['p_select', 'p_order', 'p_fire', 'p_reload', 'p_mute'].map(a => document.querySelector(`#settings [data-pad=\"${a}\"]`).textContent)]")
        check(r == [25, 'A', 'X', 'RT', 'X', 'View'], f'the Controller section lists 25 actions with their buttons ({r})')

        await page.click('#settings [data-pad="p_reload"]')
        r = await label('p_reload')
        await press(Y)
        r2 = [await label('p_reload'), await label('p_view'), await msg()]
        check('Press' in r and r2[:2] == ['Y', 'X'] and 'now X' in r2[2], f'pressing a pad button binds it; the field action that had it swaps ({r2})')
        check(await label('p_take') == 'Y', 'the command view\'s Y (take control) is unaffected: views keep separate buttons')

        await page.click('#settings [data-pad="p_fire"]')
        await press(START)
        r = [await label('p_fire'), await msg()]
        check(r == ['RT', 'Cancelled'], f'Start cancels and leaves the binding alone ({r})')

        # a controller user works the panel with the pad alone: focus a row with the d-pad, A to listen, then a button
        await page.evaluate("() => document.querySelector('#settings [data-pad=\"p_send\"]').focus()")
        await press(A)
        await press(RS)
        r = [await label('p_send'), await page.evaluate("() => document.activeElement && document.activeElement.dataset.pad")]
        check(r == ['RS', 'p_send'], f'with the pad alone: A on a row, then a button, binds it and keeps the focus there ({r})')

        await page.click('#settings [data-k="southpaw"]')
        await page.reload()
        await page.wait_for_function('() => window.__spearpoint && window.__spearpointDebug', timeout=20000)
        r = await page.evaluate("async () => { const b = await import('./src/bindings.js'), s = await import('./src/settings.js'); return [b.padLabel('p_reload'), b.padLabel('p_view'), b.padLabel('p_send'), s.S.southpaw]; }")
        check(r == ['Y', 'X', 'LS', True], f'bindings and southpaw are kept after a reload; with southpaw the stick clicks swap too, so the RS binding is now on LS ({r})')

        # in play: Y reloads now, the right stick moves the soldier (southpaw), and the help line says so
        await page.click('#deploy')
        await page.wait_for_function('() => window.__spearpoint.started')
        await page.evaluate("() => { const G = window.__spearpoint, D = window.__spearpointDebug; const s = G.squads.find(q => q.team === 0 && q.type === 'rifle'); D.possess(s.leader); G.mode = 'tp'; G.P.mag = 1; G.P.rl = 0; }")
        await press(A)   # any press makes the pad the active device
        await page.wait_for_timeout(300)
        await press(Y)
        r = await page.evaluate("() => window.__spearpoint.P.rl > 0")
        check(r, 'Y now reloads')
        a = await page.evaluate("() => [window.__spearpoint.P.p.x, window.__spearpoint.P.p.z]")
        await page.evaluate('() => { window.__pad.axes = [0, 0, 0, -1]; }')
        await page.wait_for_timeout(800)
        await page.evaluate('() => { window.__pad.axes = [0, 0, 0, 0]; }')
        b = await page.evaluate("() => [window.__spearpoint.P.p.x, window.__spearpoint.P.p.z]")
        moved = ((a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2) ** 0.5
        check(moved > 1, f'southpaw: the right stick moves the soldier ({moved:.2f} m)')
        h = await page.evaluate("() => document.querySelector('#help').textContent")
        check('Y reload' in h and 'X view' in h and 'RS move (RS sprint)' in h and 'LS look' in h, f'the help line shows the bound buttons; southpaw moves sprint to the moving stick ({h[:80]!r})')

        # Start pauses; Restore defaults puts everything back
        await press(START)
        await page.wait_for_function('() => window.__spearpoint.paused')
        await page.click('#setReset')
        r = await page.evaluate("async () => { const b = await import('./src/bindings.js'), s = await import('./src/settings.js'); return [b.padLabel('p_reload'), b.padLabel('p_view'), b.padLabel('p_send'), s.S.southpaw]; }")
        check(r == ['X', 'Y', 'D-pad up', False], f'Restore defaults puts every button and the sticks back ({r})')
        check(not errors, f'no page errors ({errors[:3]})')
        await browser.close()

        # a PlayStation pad gets PlayStation names
        browser, page, errors = await open_game(p, '', init_script=FAKE_PAD.replace('Test pad (STANDARD GAMEPAD)', 'DualSense Wireless Controller (STANDARD GAMEPAD Vendor: 054c Product: 0ce6)'))
        await page.wait_for_timeout(300)   # polled every frame, so the controller's name is known before any press
        await page.click('#openSettings')
        r = await page.evaluate("() => ['p_select', 'p_order', 'p_fire', 'p_view'].map(a => document.querySelector(`#settings [data-pad=\"${a}\"]`).textContent)")
        check(r == ['✕', '□', 'R2', '△'], f'a PlayStation controller shows PlayStation buttons ({r})')
        check(not errors, f'no page errors ({errors[:3]})')
        await browser.close()

    print(f'\n{"FAILED" if failures else "PAD REMAP PASSED"}: {len(failures)} failure(s)')
    sys.exit(1 if failures else 0)


asyncio.run(main())
