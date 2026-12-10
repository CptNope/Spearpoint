"""Tutorial test (v1.0, ADR 0046).

Plays the tutorial through, with real keyboard and mouse input where a step teaches it: the start screen's Tutorial
button starts it on the Valley without the start screen; ten steps in order (look, select, move, build a power plant,
train, take B, take control, back to command, clear C, take C), each advancing when it's done; instructions follow the
device; "More about this" opens the step's encyclopedia entry and pauses; the enemy commander doesn't play; saving is
off; the finish screen leads to a skirmish; Leave goes back to the start screen.

Run:  python3 tests/tutorial_test.py
"""
import asyncio
import sys

from playwright.async_api import async_playwright

from harness import open_game

STEP = "async () => (await import('./src/tutorial.js')).tutorialStep()"


async def main():
    failures = []

    def check(cond, msg):
        print(('  ok   ' if cond else '  FAIL ') + msg)
        if not cond:
            failures.append(msg)

    async with async_playwright() as p:
        browser, page, errors = await open_game(p, '')
        step = lambda: page.evaluate(STEP)

        async def until(sid, timeout=60000):
            try:
                await page.wait_for_function(f"() => window.__spearpoint.tutStep === '{sid}'", timeout=timeout, polling=100)
            except Exception:
                pass
            return await step()

        r = await page.evaluate("() => [...document.querySelectorAll('#start .startbtns button')].filter(b => getComputedStyle(b).display !== 'none').map(b => b.textContent)")
        check(r == ['Deploy', 'Tutorial', 'Encyclopedia', 'Settings', 'Load map file'], f'the start screen offers the tutorial (and no Continue without saves) ({r})')
        async with page.expect_navigation():
            await page.click('#tutorialBtn')
        await page.wait_for_function('() => window.__spearpoint && window.__spearpoint.started', timeout=20000)
        await page.wait_for_timeout(600)
        r = await page.evaluate("""async () => { const c = await import('./src/config.js'), G = window.__spearpoint;
          return [c.MAP_KEY, c.TEAMS, document.querySelector('#start').classList.contains('gone'), document.querySelector('#tut .tuthead span').textContent, G.squads.some(s => s.sel), G.players[0].credits]; }""")
        check(r[:3] == ['valley', 2, True] and r[3] == 'Tutorial · step 1 of 10' and not r[4] and r[5] == 2000, f'it starts on the Valley, 1v1, straight into step 1 of 10 with nothing selected ({r})')
        enemy0 = await page.evaluate("() => window.__spearpoint.buildings.filter(b => b.team === 1).length")

        # instructions follow the device
        await page.evaluate("() => { window.__spearpoint.input.device = 'pad'; }")
        await page.wait_for_timeout(400)
        pad = await page.evaluate("() => document.querySelector('#tut p').textContent")
        await page.evaluate("() => { window.__spearpoint.input.device = 'touch'; }")
        await page.wait_for_timeout(400)
        touch = await page.evaluate("() => document.querySelector('#tut p').textContent")
        await page.evaluate("() => { window.__spearpoint.input.device = 'kbm'; }")
        await page.wait_for_timeout(400)
        kbm = await page.evaluate("() => document.querySelector('#tut p').textContent")
        check('RS' in pad and 'pinch' in touch and 'WASD' in kbm, f'instructions for controller, touch and keyboard ({pad[:30]!r} / {touch[:30]!r} / {kbm[:30]!r})')

        # 1 look: pan with D
        await page.keyboard.down('KeyD'); await page.wait_for_timeout(700); await page.keyboard.up('KeyD')
        r = await until('select', 5000)
        check(r == 'select', f'panning the view completes "Look around" ({r})')
        # 2 select: press 1
        await page.keyboard.press('Digit1')
        r = await until('move', 5000)
        check(r == 'move', f'pressing 1 selects Alpha and completes the step ({r})')
        ring = await page.evaluate("() => window.__spearpoint.objective")
        check(ring == {'x': 0, 'z': 0}, f'point B is marked as the objective ({ring})')

        # "More about this": the step's encyclopedia entry, paused until closed
        await page.dispatch_event('#tut [data-tut="more"]', 'pointerdown')
        await page.wait_for_timeout(200)
        r = await page.evaluate("() => [document.querySelector('#codex .cxnav .on').dataset.cx, window.__spearpoint.paused]")
        await page.keyboard.press('Escape')
        await page.wait_for_timeout(200)
        r2 = await page.evaluate('() => window.__spearpoint.paused')
        check(r == ['rule-points', True] and r2 is False, f'"More about this" opens the capture points entry and pauses until closed ({r}, then paused {r2})')

        # 3 move: right-click on point B with the camera over it
        await page.evaluate("() => { const c = window.__spearpoint.cmd; c.x = 0; c.z = -30; c.yaw = 0; c.dist = 95; }")
        await page.wait_for_timeout(400)
        xy = await page.evaluate("() => { const D = window.__spearpointDebug; return D.project(0, D.groundY(0, 0), 0); }")
        await page.mouse.click(xy[0], xy[1], button='right')
        r = await until('power', 5000)
        check(r == 'power', f'right-clicking point B sends Alpha there ({r})')
        # 4 power plant
        await page.evaluate("() => { const G = window.__spearpoint, b = G.buildings.find(x => x.team === 0 && x.type === 'hq'); window.__spearpointDebug.placeBuilding(0, 'power', b.x - 26, b.z - 14); }")
        r = await until('train', 5000)
        check(r == 'train', f'placing a power plant completes the step ({r})')
        # 5 train: select the barracks and press Rifle squad in its card
        await page.evaluate("() => { const G = window.__spearpoint; G.squads.forEach(s => s.sel = false); G.selB = G.buildings.find(b => b.team === 0 && b.type === 'barracks'); }")
        await page.wait_for_selector('#card [data-q="squad:rifle"]', timeout=3000)
        await page.dispatch_event('#card [data-q="squad:rifle"]', 'pointerdown')
        r = await until('capture', 5000)
        check(r == 'capture', f'queuing a rifle squad completes the step ({r})')
        # 6 take B: let Alpha walk there and capture it, at 8× speed
        await page.evaluate('() => { window.__spearpoint.speed = 8; }')
        r = await until('possess', 60000)
        own = await page.evaluate("async () => (await import('./src/world.js')).POINTS.find(p => p.n === 'B').own")
        check(r == 'possess' and own == 0, f'Alpha takes point B ({r}, owner {own})')
        await page.evaluate('() => { window.__spearpoint.speed = 1; }')
        # 7 take control: select Alpha and press F
        await page.evaluate("() => { const G = window.__spearpoint; G.selB = null; G.squads.forEach(s => s.sel = false); }")
        await page.keyboard.press('Digit1')
        await page.wait_for_timeout(150)
        await page.keyboard.press('KeyF')
        r = await until('back', 5000)
        mode = await page.evaluate('() => window.__spearpoint.mode')
        check(r == 'back' and mode != 'cmd', f'F takes control of a soldier ({r}, {mode})')
        # 8 back to command with Tab
        await page.keyboard.press('Tab')
        r = await until('attack', 5000)
        ring = await page.evaluate("() => window.__spearpoint.objective")
        check(r == 'attack' and ring['x'] > 100, f'Tab returns to command, and point C becomes the objective ({r}, {ring})')
        # 9 clear C: both squads attack-move there
        await page.evaluate("""async () => { const G = window.__spearpoint, C = (await import('./src/world.js')).POINTS.find(p => p.n === 'C');
          G.squads.filter(s => s.team === 0 && s.type === 'rifle').forEach(s => { s.order = { type: 'amove', x: C.x, z: C.z }; s.queue = []; }); G.speed = 8; }""")
        r = await until('hold', 90000)
        check(r == 'hold', f'clearing the enemy AT team from C completes the step ({r})')
        # 10 take C
        r = await until('finished', 60000)
        await page.wait_for_timeout(400)
        end = await page.evaluate("() => [document.querySelector('#end').classList.contains('gone'), document.querySelector('#endT').textContent, document.querySelector('#again').textContent]")
        check(r == 'finished' and end == [False, 'Tutorial complete', 'Play a skirmish'], f'taking C finishes the tutorial ({r}, {end})')

        r = await page.evaluate("() => [window.__spearpoint.buildings.filter(b => b.team === 1).length, window.__spearpoint.squads.filter(s => s.team === 1 && !s.dead && s.type !== 'veh').length]")
        check(r[0] == enemy0, f'the enemy commander didn\'t play: still {enemy0} enemy structures ({r})')
        r = await page.evaluate("async () => { const G = window.__spearpoint; G.over = false; G.time += 200; await new Promise(res => setTimeout(res, 500)); G.over = true; return localStorage.getItem('spearpoint.save.auto'); }")
        check(r is None, 'no autosave in the tutorial')
        await page.keyboard.press('KeyP')
        check(not errors, f'no page errors ({errors[:3]})')

        async with page.expect_navigation():
            await page.click('#again')
        await page.wait_for_function('() => !!window.__spearpoint')
        r = await page.evaluate("() => [location.search, document.querySelector('#start').classList.contains('gone'), !!window.__spearpoint.tutorial]")
        check(r == ['', False, False], f'"Play a skirmish" goes to the start screen ({r})')
        await browser.close()

        # Leave, and no saving from the pause panel
        browser, page, errors = await open_game(p, '?tutorial=1&map=valley&vs=1v1&credits=2000')
        await page.wait_for_function('() => window.__spearpoint.started', timeout=20000)
        await page.keyboard.press('KeyP')
        await page.wait_for_function("() => !document.querySelector('#settings').classList.contains('gone')")
        r = await page.evaluate("() => document.querySelectorAll('#settings [data-save]').length")
        check(r == 0, f'the pause panel offers no saving in the tutorial ({r} save buttons)')
        await page.keyboard.press('KeyP')
        await page.wait_for_timeout(300)
        async with page.expect_navigation():
            await page.dispatch_event('#tut [data-tut="leave"]', 'pointerdown')
        await page.wait_for_function('() => !!window.__spearpoint')
        r = await page.evaluate("() => [location.search, document.querySelector('#start').classList.contains('gone')]")
        check(r == ['', False], f'Leave goes back to the start screen ({r})')
        check(not errors, f'no page errors ({errors[:3]})')
        await browser.close()

    print(f'\n{"FAILED" if failures else "TUTORIAL PASSED"}: {len(failures)} failure(s)')
    sys.exit(1 if failures else 0)


asyncio.run(main())
