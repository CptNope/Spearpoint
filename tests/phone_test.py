"""Phone layout test (ADR 0062): on real phone sizes, upright and sideways, the touch layout is there from the first
screen, no two panels overlap and nothing hangs off the edge, and scrolling a panel never presses a button in it.

    python3 tests/phone_test.py
"""
import asyncio
import sys

from playwright.async_api import async_playwright

from harness import open_game

G = 'window.__spearpoint'
failures = []


def check(ok, msg):
    print(('  ok   ' if ok else '  FAIL ') + msg)
    if not ok:
        failures.append(msg)


# every visible panel's box, pairs that overlap, and anything past the edge of the screen
LAYOUT = """() => { const ids = ['res', 'score', 'army', 'build', 'card', 'mini', 'tbar', 'tplace', 'me', 'fFire', 'fAim', 'fReload', 'fBack', 'fFollow'], r = [], bad = [];
  for (const id of ids) { const e = document.getElementById(id), b = e.getBoundingClientRect(); if (b.width && b.height && getComputedStyle(e).visibility !== 'hidden') r.push([id, b]); }
  for (const [id, b] of r) if (b.left < -1 || b.top < -1 || b.right > innerWidth + 1 || b.bottom > innerHeight + 1) bad.push(id + ' off screen');
  for (let i = 0; i < r.length; i++) for (let j = i + 1; j < r.length; j++) { const a = r[i][1], b = r[j][1]; if (Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1) bad.push(r[i][0] + ' over ' + r[j][0]); }
  return [r.map(x => x[0]).join(' '), bad]; }"""


async def main():
    async with async_playwright() as p:
        for w, h in ((844, 390), (667, 375), (390, 844), (360, 640)):
            print(f'{w} x {h}')
            browser, page, errors = await open_game(p, '', w, h, touch=True)
            keys = await page.evaluate("() => { const e = document.querySelector('.ctl'); return getComputedStyle(e).display; }")
            await page.tap('#deploy')
            await page.wait_for_timeout(1200)
            await page.evaluate(f"() => {{ {G}.players[0].credits = 20000; const s = {G}.squads.find(s => s.team === 0 && s.type === 'rifle'); {G}.squads.forEach(q => q.sel = q === s); }}")
            await page.wait_for_timeout(600)
            touch = await page.evaluate("() => document.body.classList.contains('dev-touch')")
            check(touch and keys == 'none', 'a tap on Deploy is enough: the match opens in the touch layout, and the start screen leaves out the keys')
            # the longest numbers a match gets to, in every strip along the top
            r = await page.evaluate("() => { const t = (i, x) => { document.querySelector(i).innerHTML = x; }; t('#cr', '99,999'); t('#inc', document.querySelector('#inc').innerHTML.replace('+0', '+9,999')); t('#pop', 'Army 100 / 100'); t('#pwn', '1,000 / 1,000'); return (" + LAYOUT + ")(); }")
            check(not r[1], f'a squad selected: nothing overlaps or hangs off the edge ({r[1] or r[0]})')
            card = await page.evaluate("() => document.querySelector('#card').textContent")
            check('lick' not in card, 'its hints talk about tapping, not clicking')
            await page.evaluate(f"() => {{ {G}.squads.forEach(q => q.sel = false); {G}.selB = {G}.buildings.find(b => b.team === 0 && b.type === 'hq'); }}")
            await page.wait_for_timeout(500)
            r = await page.evaluate(LAYOUT)
            check(not r[1], f'a structure selected: nothing overlaps or hangs off the edge ({r[1] or r[0]})')

            # one panel at a time; scrolling the build menu doesn't build, a tap does, and folds the menu away
            await page.tap('#army h2')
            await page.tap('#army h2')
            await page.tap('#build h2')
            open_ = await page.evaluate("() => ['army', 'build'].map(i => !document.getElementById(i).classList.contains('collapsed'))")
            await page.wait_for_timeout(300)
            cdp = await page.context.new_cdp_session(page)
            b = await page.evaluate("() => { const r = document.querySelector('[data-build=barracks]').getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }")
            for kind, dy in (('touchStart', 0), ('touchMove', -20), ('touchMove', -40), ('touchEnd', None)):
                await cdp.send('Input.dispatchTouchEvent', {'type': kind, 'touchPoints': [] if dy is None else [{'x': b[0], 'y': b[1] + dy, 'id': 1}]})
                await page.wait_for_timeout(40)
            scrolled = await page.evaluate(f'() => !!{G}.placing')
            b = await page.evaluate("() => { const r = document.querySelector('[data-build=barracks]').getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }")
            await page.touchscreen.tap(*b)
            await page.wait_for_timeout(500)
            r = await page.evaluate(f"() => [{G}.placing && {G}.placing.type, document.querySelector('#build').classList.contains('collapsed')]")
            check(open_ == [False, True] and not scrolled and r == ['barracks', True], f'dragging the build menu scrolls it, and a tap picks the barracks and folds it ({open_}, {scrolled}, {r})')
            r = await page.evaluate(LAYOUT)
            check(not r[1] and 'tplace' in r[0], f'placing it: nothing overlaps or hangs off the edge ({r[1] or r[0]})')
            await page.dispatch_event('#tCancel', 'pointerdown')

            await page.dispatch_event('#tControl', 'pointerdown')
            await page.wait_for_timeout(1500)
            r = await page.evaluate(LAYOUT)
            check(not r[1] and 'fFire' in r[0], f'in the field: nothing overlaps or hangs off the edge ({r[1] or r[0]})')
            check(not errors, f'no page errors ({errors[:3]})')
            await browser.close()

    print(f'\n{"FAILED" if failures else "PHONE PASSED"}: {len(failures)} failure(s)')
    sys.exit(1 if failures else 0)


asyncio.run(main())
