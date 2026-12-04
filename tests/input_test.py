"""Touch and controller test: drives the game with emulated touches and an emulated gamepad.

Run:  python3 tests/input_test.py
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
failures = []


def check(cond, msg):
    print(('  ok   ' if cond else '  FAIL ') + msg)
    if not cond:
        failures.append(msg)


async def leader_screen(page):
    return await page.evaluate(f"""() => {{ const s = {G}.squads.find(s => s.team === 0 && s.type === 'rifle' && !s.dead);
        const L = s.leader; return window.__spearpointDebug.project(L.p.x, L.p.y + 1.1, L.p.z); }}""")


async def touch_test(p):
    print('touch')
    browser, page, errors = await open_game(p, '', 900, 420, touch=True)
    cdp = await page.context.new_cdp_session(page)

    async def touch(kind, points):
        await cdp.send('Input.dispatchTouchEvent', {'type': kind, 'touchPoints': [{'x': x, 'y': y, 'id': i} for i, (x, y) in enumerate(points)]})

    async def drag(a, b, steps=8, hold=0):
        await touch('touchStart', [a])
        for k in range(1, steps + 1):
            await touch('touchMove', [(a[0] + (b[0] - a[0]) * k / steps, a[1] + (b[1] - a[1]) * k / steps)])
            await page.wait_for_timeout(16)
        await page.wait_for_timeout(hold)
        await touch('touchEnd', [])

    await page.tap('#deploy')
    await page.wait_for_timeout(800)
    await page.evaluate(f'() => {{ {G}.players[0].credits = 20000; Object.assign({G}.cmd, {{dist: 60}}) }}')
    await page.wait_for_timeout(1500)
    pos = await leader_screen(page)
    await page.touchscreen.tap(pos[0], pos[1])
    await page.wait_for_timeout(300)
    check(await page.evaluate("() => document.body.classList.contains('dev-touch')"), 'first touch switches the HUD to touch mode')
    check(await page.evaluate(f"() => {G}.squads.some(s => s.sel && s.type === 'rifle')"), 'tap selects a squad')
    await page.wait_for_timeout(500)
    await page.touchscreen.tap(pos[0] + 120, pos[1] - 40)
    await page.wait_for_timeout(300)
    check(await page.evaluate(f"() => {G}.squads.some(s => s.sel && s.order && s.order.type === 'move')"), 'tap on the ground orders a move')
    await touch('touchStart', [(pos[0] - 120, pos[1] - 30)])
    await page.wait_for_timeout(700)
    await touch('touchEnd', [])
    check(await page.evaluate(f"() => {G}.squads.some(s => s.sel && s.order && s.order.type === 'amove')"), 'long-press orders an attack-move')
    d0 = await page.evaluate(f'() => {G}.cmd.dist')
    await touch('touchStart', [(400, 200), (500, 200)])
    for k in range(1, 9):
        await touch('touchMove', [(400 - k * 12, 200), (500 + k * 12, 200)])
        await page.wait_for_timeout(16)
    await touch('touchEnd', [])
    d1 = await page.evaluate(f'() => {G}.cmd.dist')
    check(d1 < d0 * 0.8, f'pinch zooms in ({d0:.0f} → {d1:.0f})')
    c0 = await page.evaluate(f'() => [{G}.cmd.x, {G}.cmd.z]')
    await drag((450, 110), (450, 180))
    c1 = await page.evaluate(f'() => [{G}.cmd.x, {G}.cmd.z]')
    check(abs(c1[0] - c0[0]) + abs(c1[1] - c0[1]) > 2, 'one-finger drag pans the camera')
    # double-tap a soldier to take control
    await page.evaluate(f"() => {{ const s = {G}.squads.find(s => s.team === 0 && s.type === 'rifle'); s.order = null; Object.assign({G}.cmd, {{x: s.leader.p.x, z: s.leader.p.z, dist: 50}}) }}")
    await page.wait_for_timeout(1500)
    pos = await leader_screen(page)
    # two touch taps in one go: the software renderer is too slow for real-time double-tap timing
    await page.evaluate('''(p) => { const c = document.querySelector('#app canvas');
        for (let i = 0; i < 2; i++) for (const t of ['pointerdown', 'pointerup'])
          c.dispatchEvent(new PointerEvent(t, { pointerId: 50 + i, pointerType: 'touch', clientX: p[0], clientY: p[1], bubbles: true, isPrimary: true })); }''', pos)
    await page.wait_for_timeout(1500)
    check(await page.evaluate(f"() => !!{G}.P && {G}.mode !== 'cmd'"), 'double-tap takes control of a soldier')
    check(await page.is_visible('#fFire'), 'field buttons appear in direct control')
    p0 = await page.evaluate(f'() => [{G}.P.p.x, {G}.P.p.z]')
    await touch('touchStart', [(150, 300)])
    for k in range(1, 6):
        await touch('touchMove', [(150, 300 - k * 12)])
        await page.wait_for_timeout(16)
    await page.wait_for_timeout(1500)
    await touch('touchEnd', [])
    p1 = await page.evaluate(f'() => [{G}.P.p.x, {G}.P.p.z]')
    check(abs(p1[0] - p0[0]) + abs(p1[1] - p0[1]) > 1, 'virtual stick moves the soldier')
    y0 = await page.evaluate(f'() => {G}.yaw')
    await drag((650, 200), (560, 200))
    y1 = await page.evaluate(f'() => {G}.yaw')
    check(abs(y1 - y0) > 0.2, 'dragging on the right side looks around')
    m0 = await page.evaluate(f'() => {G}.P.mag')
    await page.dispatch_event('#fFire', 'pointerdown')
    await page.wait_for_timeout(400)
    await page.dispatch_event('#fFire', 'pointerup')
    check(await page.evaluate(f'() => {G}.P.mag') < m0, 'Fire button shoots')
    await page.dispatch_event('#fBack', 'pointerdown')
    await page.wait_for_timeout(800)
    check(await page.evaluate(f"() => {G}.mode === 'cmd'"), 'Command button returns to command view')
    # build: expand the folded build panel, pick barracks, tap a spot, confirm
    if await page.evaluate("() => document.querySelector('#build').classList.contains('collapsed')"):
        await page.dispatch_event('#build h2', 'pointerdown')
    await page.wait_for_timeout(500)
    await page.dispatch_event('#buildlist [data-build=gtower]', 'pointerdown')
    await page.evaluate(f"() => {{ const h = {G}.buildings.find(b => b.team === 0 && b.type === 'hq'); Object.assign({G}.cmd, {{x: h.x, z: h.z + 30, dist: 70}}) }}")
    await page.wait_for_timeout(1500)
    n0 = await page.evaluate(f"() => {G}.buildings.filter(b => b.team === 0).length")
    await page.touchscreen.tap(450, 230)
    await page.wait_for_timeout(400)
    check(await page.is_visible('#tPlace'), 'placement shows Place / Cancel buttons')
    await page.dispatch_event('#tPlace', 'pointerdown')
    await page.wait_for_timeout(400)
    n1 = await page.evaluate(f"() => {G}.buildings.filter(b => b.team === 0).length")
    check(n1 == n0 + 1, 'Place here builds the structure')
    await page.screenshot(path='/tmp/touch_cmd.png')
    check(not errors, 'no console errors (touch)' + ('' if not errors else ': ' + '; '.join(errors[:3])))
    await browser.close()


async def pad_test(p):
    print('controller')
    browser, page, errors = await open_game(p, '', 1280, 720, init_script=FAKE_PAD)

    async def btn(i, ms=120):
        await page.evaluate(f'() => {{ window.__pad.buttons[{i}] = {{ pressed: true, touched: true, value: 1 }} }}')
        await page.wait_for_timeout(ms)
        await page.evaluate(f'() => {{ window.__pad.buttons[{i}] = {{ pressed: false, touched: false, value: 0 }} }}')
        await page.wait_for_timeout(120)

    async def axes(a, ms):
        await page.evaluate(f'() => {{ window.__pad.axes = {a} }}')
        await page.wait_for_timeout(ms)
        await page.evaluate('() => { window.__pad.axes = [0, 0, 0, 0] }')
        await page.wait_for_timeout(100)

    await btn(0)
    await page.wait_for_timeout(1000)
    check(await page.evaluate(f'() => {G}.started'), 'A starts the match')
    check(await page.evaluate("() => document.body.classList.contains('dev-pad')"), 'controller input switches the HUD to controller mode')
    await page.evaluate(f'() => {{ {G}.players[0].credits = 20000; Object.assign({G}.cmd, {{dist: 60}}) }}')
    await page.wait_for_timeout(1500)
    c0 = await page.evaluate('() => [window.__spearpointDebug.padCursor.x, window.__spearpointDebug.padCursor.y]')
    await axes('[0.9, 0, 0, 0]', 400)
    c1 = await page.evaluate('() => [window.__spearpointDebug.padCursor.x, window.__spearpointDebug.padCursor.y]')
    check(c1[0] > c0[0] + 50, 'left stick moves the cursor')
    pos = await leader_screen(page)
    await page.evaluate(f'(p) => Object.assign(window.__spearpointDebug.padCursor, {{x: p[0], y: p[1]}})', pos)
    await btn(0)
    check(await page.evaluate(f"() => {G}.squads.some(s => s.sel && s.type === 'rifle')"), 'A selects the squad under the cursor')
    await page.evaluate(f'(p) => Object.assign(window.__spearpointDebug.padCursor, {{x: p[0] + 150, y: p[1] - 60}})', pos)
    await btn(2)
    check(await page.evaluate(f"() => {G}.squads.some(s => s.sel && s.order && s.order.type === 'move')"), 'X orders a move')
    await btn(3)
    await page.wait_for_timeout(1200)
    check(await page.evaluate(f"() => !!{G}.P"), 'Y takes control')
    p0 = await page.evaluate(f'() => [{G}.P.p.x, {G}.P.p.z]')
    await axes('[0, -1, 0, 0]', 1500)
    p1 = await page.evaluate(f'() => [{G}.P.p.x, {G}.P.p.z]')
    check(abs(p1[0] - p0[0]) + abs(p1[1] - p0[1]) > 2, 'left stick moves the soldier')
    y0 = await page.evaluate(f'() => {G}.yaw')
    await axes('[0, 0, 0.8, 0]', 600)
    check(abs(await page.evaluate(f'() => {G}.yaw') - y0) > 0.3, 'right stick looks around')
    m0 = await page.evaluate(f'() => {G}.P.mag')
    await btn(7, 400)
    check(await page.evaluate(f'() => {G}.P.mag') < m0, 'RT fires')
    await btn(3)
    check(await page.evaluate(f"() => {G}.mode === 'fp'"), 'Y switches to first person')
    await btn(1)
    await page.wait_for_timeout(800)
    check(await page.evaluate(f"() => {G}.mode === 'cmd'"), 'B returns to command view')
    # build menu through the cursor
    box = await page.evaluate("() => { const r = document.querySelector('#buildlist [data-build=gtower]').getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }")
    await page.evaluate(f'(p) => Object.assign(window.__spearpointDebug.padCursor, {{x: p[0], y: p[1]}})', box)
    await btn(0)
    check(await page.evaluate(f"() => !!{G}.placing"), 'A on a Build menu button starts placement')
    await page.evaluate(f"() => {{ const h = {G}.buildings.find(b => b.team === 0 && b.type === 'hq'); Object.assign({G}.cmd, {{x: h.x, z: h.z + 30, dist: 70}}); Object.assign(window.__spearpointDebug.padCursor, {{x: 640, y: 330}}) }}")
    await page.wait_for_timeout(1500)
    n0 = await page.evaluate(f"() => {G}.buildings.filter(b => b.team === 0).length")
    for spot in [(640, 330), (520, 300), (760, 300), (640, 250), (520, 380)]:   # first spot the ghost accepts
        await page.evaluate(f'(p) => Object.assign(window.__spearpointDebug.padCursor, {{x: p[0], y: p[1]}})', spot)
        await page.wait_for_timeout(400)
        if await page.evaluate(f"() => {G}.placing && {G}.placing.ok"):
            break
    await btn(0)
    n1 = await page.evaluate(f"() => {G}.buildings.filter(b => b.team === 0).length")
    check(n1 == n0 + 1, 'A places the structure')
    await page.screenshot(path='/tmp/pad_cmd.png')
    check(not errors, 'no console errors (controller)' + ('' if not errors else ': ' + '; '.join(errors[:3])))
    await browser.close()


async def main():
    async with async_playwright() as p:
        await touch_test(p)
        await pad_test(p)
    print('\nINPUT ' + ('PASSED' if not failures else f'FAILED ({len(failures)})'))
    sys.exit(1 if failures else 0)


asyncio.run(main())
