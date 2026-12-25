"""Smoke test: the core player loop works end to end with no console errors.

Steps: deploy, place a vehicle factory, wait for it, upgrade to level 2, build a tank,
take control of it, drive and fire, switch to first person, back to command,
take control of an infantry squad, check the harvester has mined.

Run:  python3 tests/smoke.py
"""
import asyncio
import sys

from playwright.async_api import async_playwright

from harness import BASE, open_game

G = 'window.__spearpoint'


async def main():
    failures = []

    def check(cond, msg):
        print(('  ok   ' if cond else '  FAIL ') + msg)
        if not cond:
            failures.append(msg)

    async with async_playwright() as p:
        browser, page, errors = await open_game(p, '?speed=6')
        await page.click('#deploy')
        await page.wait_for_timeout(1000)
        await page.evaluate(f'() => {{ {G}.players[0].credits = 20000 }}')   # test money

        # place a factory left of the HQ
        await page.click('#buildlist [data-build=factory]')
        await page.mouse.move(380, 300)
        await page.wait_for_timeout(500)
        await page.mouse.move(400, 310)
        await page.wait_for_timeout(500)
        await page.mouse.click(400, 310)
        await page.wait_for_timeout(500)
        placed = await page.evaluate(f"() => {G}.buildings.some(b => b.team === 0 && b.type === 'factory')")
        check(placed, 'factory placed from the build menu')
        await page.wait_for_function(f"() => {G}.buildings.some(b => b.team === 0 && b.type === 'factory' && b.built >= 1)", timeout=120000)
        check(True, 'factory finished construction')

        # select it, upgrade, build a tank
        await page.evaluate(f"() => {{ {G}.selB = {G}.buildings.find(b => b.team === 0 && b.type === 'factory') }}")
        await page.wait_for_timeout(600)
        await page.dispatch_event('#card [data-q="upgrade:"]', 'pointerdown')
        await page.wait_for_function(f"() => {G}.buildings.find(b => b.team === 0 && b.type === 'factory').lvl >= 2", timeout=150000)
        check(True, 'factory upgraded to level 2')
        await page.wait_for_timeout(600)
        await page.dispatch_event('#card [data-q="veh:tank"]', 'pointerdown')
        await page.wait_for_function(f"() => {G}.units.some(u => u.alive && u.team === 0 && u.type === 'tank')", timeout=150000)
        check(True, 'battle tank built')

        # take control of the tank
        await page.evaluate(f"() => {{ const u = {G}.units.find(u => u.alive && u.team === 0 && u.type === 'tank'); {G}.selB = null; {G}.squads.forEach(s => s.sel = s === u.sq) }}")
        await page.keyboard.press('f')
        await page.wait_for_timeout(1500)
        check(await page.evaluate(f"() => {G}.P && {G}.P.type === 'tank' && {G}.mode === 'tp'"), 'possessed the tank in third person')
        before = await page.evaluate(f'() => [{G}.P.p.x, {G}.P.p.z]')
        await page.keyboard.down('w')
        await page.wait_for_timeout(2500)
        await page.keyboard.up('w')
        after = await page.evaluate(f'() => [{G}.P.p.x, {G}.P.p.z]')
        check(abs(after[0] - before[0]) + abs(after[1] - before[1]) > 1, 'tank drives with W')
        await page.mouse.move(640, 360)
        await page.mouse.down()
        await page.wait_for_timeout(300)
        await page.mouse.up()
        check(await page.evaluate(f'() => {G}.P.cool > 0 || {G}.projectiles.length > 0'), 'tank fired its cannon')
        await page.keyboard.press('v')
        await page.wait_for_timeout(1200)
        check(await page.evaluate(f"() => {G}.mode === 'fp'"), 'V switches to first person')
        await page.keyboard.press('Tab')
        await page.wait_for_timeout(1200)
        check(await page.evaluate(f"() => {G}.mode === 'cmd' && !{G}.P"), 'Tab returns to command view')

        # infantry possession
        await page.evaluate(f"() => {{ const s = {G}.squads.find(s => s.team === 0 && !s.dead && s.type === 'rifle'); {G}.squads.forEach(q => q.sel = q === s) }}")
        await page.keyboard.press('f')
        await page.wait_for_timeout(1500)
        check(await page.evaluate(f"() => {G}.P && {G}.P.kind === 'inf' && {G}.P.sq.leader === {G}.P"), 'possessed soldier becomes squad leader')
        # turn around in place: the formation should swing behind the new facing
        await page.evaluate(f'() => {{ {G}.yaw += Math.PI }}')
        await page.wait_for_timeout(4000)
        behind = await page.evaluate(f"""() => {{ const P = {G}.P, fx = Math.sin({G}.yaw), fz = Math.cos({G}.yaw);
            const f = P.sq.units.filter(u => u.alive && u !== P); if (!f.length) return true;
            return f.reduce((a, u) => a + (u.p.x - P.p.x) * fx + (u.p.z - P.p.z) * fz, 0) / f.length < 0; }}""")
        check(behind, 'formation swings behind you after turning in place')
        await page.keyboard.press('Tab')
        await page.wait_for_timeout(800)

        # selling needs two clicks
        await page.evaluate(f"() => {{ {G}.squads.forEach(s => s.sel = false); {G}.selB = {G}.buildings.find(b => b.alive && b.team === 0 && b.type === 'factory') }}")
        await page.wait_for_timeout(600)
        await page.dispatch_event('#card [data-sell]', 'pointerdown')
        await page.wait_for_timeout(500)
        check(await page.evaluate(f"() => {G}.buildings.some(b => b.alive && b.team === 0 && b.type === 'factory')"), 'first Sell click only arms the button')
        await page.dispatch_event('#card [data-sell]', 'pointerdown')
        await page.wait_for_timeout(300)
        check(await page.evaluate(f"() => !{G}.buildings.some(b => b.alive && b.team === 0 && b.type === 'factory')"), 'second Sell click sells the structure')

        # economy
        await page.wait_for_function(f'() => {G}.players[0].mined > 0', timeout=120000)
        check(True, 'harvester delivered ore')

        # the icon exists on both pages (a missing one is a console error in real browsers, though not in this one), and Deploy is on screen at once
        for name in ('index.html', 'editor.html'):
            tab = await page.context.new_page(); await tab.goto(BASE + name)
            r = await tab.evaluate("() => Promise.all([...document.querySelectorAll('link[rel*=icon]')].map(l => fetch(l.href).then(r => r.status)))")
            check(r == [200, 200], f'{name}: its icons load ({r})')
            if name == 'index.html':
                await tab.set_viewport_size({'width': 1280, 'height': 640})
                r = await tab.evaluate("() => { const b = document.querySelector('#deploy').getBoundingClientRect(); return [b.top >= 0 && b.bottom <= innerHeight, document.elementFromPoint(b.x + 9, b.y + 9)?.id]; }")
                check(r == [True, 'deploy'], f'Deploy is in view without scrolling at 1280x640 ({r})')
            await tab.close()

        check(not errors, 'no console errors' + ('' if not errors else ': ' + '; '.join(errors[:5])))
        await browser.close()

    print('\nSMOKE ' + ('PASSED' if not failures else f'FAILED ({len(failures)})'))
    sys.exit(1 if failures else 0)


asyncio.run(main())
