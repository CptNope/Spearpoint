"""Queued orders and control groups on controller and touch (#38), and the compact armory card on phones (#37).

Controller (emulated): RB tapped alone steps to the next squad on release; LB + X queues an order behind the current
one; RB + d-pad up saves the selection as group 1 and LB + d-pad up recalls it; with LB or RB held the d-pad doesn't
zoom, and releasing a modifier after a combination doesn't step through squads.
Touch (900x420, emulated touches): Queue makes the next taps queue up; long-pressing group 2 saves the selection,
tapping it recalls it; the armory's four research buttons fit on the card without scrolling.

Run:  python3 tests/parity_test.py
"""
import asyncio
import sys

from playwright.async_api import async_playwright

from harness import open_game

G = 'window.__spearpoint'
FAKE_PAD = """
window.__pad = { id: 'Test pad (STANDARD GAMEPAD)', index: 0, connected: true, mapping: 'standard', timestamp: 0,
  axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, touched: false, value: 0 })) };
navigator.getGamepads = () => [window.__pad];
"""
A, B, X, Y, LB, RB = 0, 1, 2, 3, 4, 5
UP = 12
SEL = f"() => {G}.squads.filter(s => s.sel).map(s => s.call)"
ALPHA_SCREEN = f"""() => {{ const s = {G}.squads.find(q => q.team === 0 && q.type === 'rifle'), u = s.leader;
  return window.__spearpointDebug.project(u.p.x, u.p.y + 1, u.p.z); }}"""


async def main():
    failures = []

    def check(cond, msg):
        print(('  ok   ' if cond else '  FAIL ') + msg)
        if not cond:
            failures.append(msg)

    async with async_playwright() as p:
        # ---------- controller ----------
        browser, page, errors = await open_game(p, '', init_script=FAKE_PAD)

        async def down(i):
            await page.evaluate(f'() => {{ window.__pad.buttons[{i}] = {{ pressed: true, touched: true, value: 1 }} }}')
            await page.wait_for_timeout(120)

        async def up(i):
            await page.evaluate(f'() => {{ window.__pad.buttons[{i}] = {{ pressed: false, touched: false, value: 0 }} }}')
            await page.wait_for_timeout(120)

        async def press(i):
            await down(i)
            await up(i)

        await press(A)
        await page.wait_for_function(f'() => {G}.started')
        await page.evaluate(f"() => {{ {G}.squads.forEach(s => s.sel = false); Object.assign({G}.cmd, {{ dist: 60 }}); }}")
        await page.wait_for_timeout(800)
        await down(RB)
        mid = await page.evaluate(SEL)
        await up(RB)
        after = await page.evaluate(SEL)
        check(mid == [] and len(after) == 1, f'RB steps to a squad on release, not on press ({mid} → {after})')
        await page.evaluate(f"() => {{ const G = {G}; G.squads.forEach(s => s.sel = false); G.squads.find(q => q.team === 0 && q.type === 'rifle').sel = true; }}")
        # two open points in the middle of the screen, clear of every HUD panel
        await page.evaluate("() => Object.assign(window.__spearpointDebug.padCursor, {x: 760, y: 250})")
        await press(X)
        await page.evaluate("() => Object.assign(window.__spearpointDebug.padCursor, {x: 560, y: 220})")
        await down(LB)
        await press(X)
        await up(LB)
        r = await page.evaluate(f"() => {{ const s = {G}.squads.find(q => q.team === 0 && q.type === 'rifle'); return [s.order && s.order.type, s.queue.length, {G}.squads.filter(q => q.sel).map(q => q.call)]; }}")
        check(r[0] == 'move' and r[1] == 1, f'X orders a move and LB + X queues a second stop behind it ({r[:2]})')
        check(r[2] == ['Alpha'], f'releasing LB after LB + X doesn\'t step to another squad ({r[2]})')

        d0 = await page.evaluate(f'() => {G}.cmd.dist')
        await down(RB)
        await down(UP)
        await page.wait_for_timeout(300)
        await up(UP)
        await up(RB)
        r = await page.evaluate(f"() => [JSON.stringify({G}.groups[1] || null), {G}.cmd.dist, {G}.squads.filter(q => q.sel).map(q => q.call)]")
        alpha_id = await page.evaluate(f"() => {G}.squads.find(q => q.team === 0 && q.type === 'rifle').id")
        check(r[0] == f'[{alpha_id}]', f'RB + d-pad up saves the selection as group 1 ({r[0]})')
        check(abs(r[1] - d0) < 0.5, f'the d-pad doesn\'t zoom while RB is held ({d0:.1f} → {r[1]:.1f})')
        check(r[2] == ['Alpha'], f'releasing RB after RB + d-pad doesn\'t step to another squad ({r[2]})')
        await press(B)
        cleared = await page.evaluate(SEL)
        await down(LB)
        await press(UP)
        await up(LB)
        r = await page.evaluate(SEL)
        check(cleared == [] and r == ['Alpha'], f'B clears the selection, LB + d-pad up recalls group 1 ({cleared} → {r})')
        help_ = await page.evaluate("() => document.querySelector('#help').textContent")
        check('queue' in help_ and 'save group' in help_, 'the controller help line lists queueing and groups')
        check(not errors, f'no page errors ({errors[:3]})')
        await browser.close()

        # ---------- touch ----------
        browser, page, errors = await open_game(p, '', 900, 420, touch=True)
        await page.tap('#deploy')
        await page.wait_for_timeout(800)
        await page.evaluate(f'() => {{ {G}.players[0].credits = 20000; Object.assign({G}.cmd, {{dist: 60}}) }}')
        await page.wait_for_timeout(1200)
        pos = await page.evaluate(ALPHA_SCREEN)
        await page.touchscreen.tap(pos[0], pos[1])
        await page.wait_for_timeout(500)
        sel = await page.evaluate(SEL)
        await page.tap('#tMore')   # Queue, groups and Clear are behind More on a phone (ADR 0062)
        await page.tap('#tQueue')
        on = await page.evaluate("() => [document.querySelector('#tQueue').classList.contains('on'), document.querySelector('#tQueue').getAttribute('aria-pressed')]")
        await page.touchscreen.tap(pos[0] + 120, pos[1] - 40)
        await page.wait_for_timeout(500)
        await page.touchscreen.tap(pos[0] - 120, pos[1] - 60)
        await page.wait_for_timeout(500)
        await page.touchscreen.tap(pos[0] + 40, pos[1] - 90)
        await page.wait_for_timeout(300)
        r = await page.evaluate(f"() => {{ const s = {G}.squads.find(q => q.team === 0 && q.type === 'rifle'); return [s.order && s.order.type, s.queue.length]; }}")
        check(sel == ['Alpha'] and on == [True, 'true'] and r[0] == 'move' and r[1] >= 1, f'with Queue on, taps queue stops behind the current order ({sel}, {on}, {r})')
        await page.tap('#tQueue')
        await page.touchscreen.tap(pos[0] + 200, pos[1] + 20)
        await page.wait_for_timeout(300)
        r = await page.evaluate(f"() => {G}.squads.find(q => q.team === 0 && q.type === 'rifle').queue.length")
        check(r == 0, f'with Queue off again, a tap replaces the route ({r} queued)')

        # group 2: long press saves, tap recalls
        box = await page.evaluate("() => { const r = document.querySelector('#tbar [data-g=\"2\"]').getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }")
        await page.dispatch_event('#tbar [data-g="2"]', 'pointerdown')
        await page.wait_for_timeout(750)
        await page.dispatch_event('#tbar [data-g="2"]', 'pointerup')
        r = await page.evaluate(f"() => JSON.stringify({G}.groups[2] || null)")
        alpha_id = await page.evaluate(f"() => {G}.squads.find(q => q.team === 0 && q.type === 'rifle').id")
        check(r == f'[{alpha_id}]', f'long-pressing group 2 saves the selection ({r})')
        await page.tap('#tClear')
        cleared = await page.evaluate(SEL)
        await page.dispatch_event('#tbar [data-g="2"]', 'pointerdown')
        await page.wait_for_timeout(100)
        await page.dispatch_event('#tbar [data-g="2"]', 'pointerup')
        r = await page.evaluate(SEL)
        check(cleared == [] and r == ['Alpha'], f'tapping group 2 recalls it ({cleared} → {r})')
        check(box[1] < 420, f'the Queue and group buttons are on screen ({box})')

        # the armory card fits its research on a phone
        await page.evaluate(f"""() => {{ const G = {G}, D = window.__spearpointDebug, hq = G.buildings.find(b => b.team === 0 && b.type === 'hq');
          const a = D.placeBuilding(0, 'armory', hq.x + 22, hq.z - 22, true); G.squads.forEach(s => s.sel = false); G.selB = a; }}""")
        await page.wait_for_timeout(700)
        r = await page.evaluate("""() => { const c = document.querySelector('#card').getBoundingClientRect(), bs = [...document.querySelectorAll('#card [data-q^="research:"]')];
          return [bs.length, bs.every(b => b.getBoundingClientRect().bottom <= c.bottom + 1), bs.map(b => b.querySelector('.sum') && getComputedStyle(b.querySelector('.sum')).display !== 'none')]; }""")
        check(r[0] == 4 and r[1] and all(r[2]), f'on a phone all four research buttons fit on the armory card, with a one-line summary each ({r})')
        check(not errors, f'no page errors ({errors[:3]})')
        await browser.close()

    print(f'\n{"FAILED" if failures else "PARITY PASSED"}: {len(failures)} failure(s)')
    sys.exit(1 if failures else 0)


asyncio.run(main())
