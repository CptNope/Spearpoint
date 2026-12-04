"""Regenerates the screenshots in docs/img/ from a mid-game AI-vs-AI match.

Run:  python3 tests/screenshots.py
Writes base, battle, soldiers, map, build, tank, third-person and first-person JPEGs at 1280x720,
plus touch-command and touch-field at a phone-sized 900x420.
"""
import asyncio
import os

from playwright.async_api import async_playwright

from harness import ROOT, open_game

OUT = os.path.join(ROOT, 'docs', 'img')
G = 'window.__spearpoint'


async def shot(page, name):
    await page.add_style_tag(content='#lockhint{display:none!important}')
    await page.screenshot(path=os.path.join(OUT, name + '.jpg'), type='jpeg', quality=84)
    print('wrote', name)


async def main():
    os.makedirs(OUT, exist_ok=True)
    async with async_playwright() as p:
        browser, page, errors = await open_game(p, '?auto=1&speed=16')
        await page.click('#deploy')
        await page.wait_for_function(f"() => {G}.time > 360", timeout=400000, polling=2000)
        await page.evaluate(f'() => {{ {G}.paused = true }}')
        await page.evaluate(f"() => {{ Object.assign({G}.cmd, {{x: 0, z: -150, yaw: 0.35, dist: 110}}); {G}.squads.forEach(s => s.sel = false); const s = {G}.squads.find(s => s.team === 0 && !s.dead && s.type === 'rifle'); if (s) s.sel = true }}")
        await page.wait_for_timeout(2500)
        await shot(page, 'base')
        battle = await page.evaluate(f"""() => {{ let best = null, bd = 1e9; for (const a of {G}.units) {{ if (!a.alive || a.team) continue;
            for (const e of {G}.units) {{ if (!e.alive || !e.team) continue; const d = Math.hypot(a.p.x - e.p.x, a.p.z - e.p.z); if (d < bd) {{ bd = d; best = [(a.p.x + e.p.x) / 2, (a.p.z + e.p.z) / 2]; }} }} }} return best; }}""")
        if battle:
            await page.evaluate(f'(p) => {{ Object.assign({G}.cmd, {{x: p[0], z: p[1], yaw: 0.6, dist: 55}}); {G}.paused = false }}', battle)
            await page.wait_for_timeout(1500)
            await page.evaluate(f'() => {{ {G}.paused = true }}')
            await page.wait_for_timeout(1200)
            await shot(page, 'battle')
        # close-up of a full-strength squad
        await page.evaluate(f"""() => {{ const s = {G}.squads.filter(s => s.team === 0 && !s.dead && s.type === 'rifle' && s.units.every(u => u.alive))[0] || {G}.squads.find(s => s.team === 0 && !s.dead && s.type !== 'veh');
            if (!s) return; {G}.squads.forEach(q => q.sel = false); Object.assign({G}.cmd, {{x: s.leader.p.x, z: s.leader.p.z + 2, yaw: 2.9, dist: 16}}) }}""")
        await page.wait_for_timeout(2500)
        await shot(page, 'soldiers')
        await page.evaluate(f'() => Object.assign({G}.cmd, {{x: 0, z: -20, yaw: 0, dist: 200}})')
        await page.wait_for_timeout(2500)
        await shot(page, 'map')
        await page.evaluate(f"() => {{ const f = {G}.buildings.find(b => b.alive && b.team === 0 && b.type === 'factory'); if (!f) return; {G}.squads.forEach(s => s.sel = false); {G}.selB = f; Object.assign({G}.cmd, {{x: f.x, z: f.z - 10, yaw: 0.2, dist: 70}}) }}")
        await page.wait_for_timeout(2500)
        await shot(page, 'build')
        await page.evaluate(f'() => {{ {G}.paused = false; {G}.selB = null }}')
        await page.wait_for_function(f"() => {G}.units.some(u => u.alive && u.team === 0 && u.type === 'tank')", timeout=400000, polling=2000)
        await page.evaluate(f'() => {{ {G}.speed = 1 }}')   # real time while controlling units
        face = f'() => {{ const P = {G}.P; if (P) {{ {G}.yaw = Math.atan2(-P.p.x * 0.3, 40); {G}.pitch = -0.02 }} }}'
        await page.evaluate(f"() => {{ const u = {G}.units.find(u => u.alive && u.team === 0 && u.type === 'tank'); {G}.squads.forEach(s => s.sel = s === u.sq) }}")
        await page.keyboard.press('f')
        await page.wait_for_timeout(1200)
        await page.evaluate(face)
        await page.wait_for_timeout(2500)
        await shot(page, 'tank')
        await page.keyboard.press('Tab')
        await page.wait_for_timeout(1500)
        await page.evaluate(f"() => {{ const c = {G}.squads.filter(s => !s.team && !s.dead && s.type !== 'veh' && s.leader && s.units.every(u => u.alive)); const s = c.sort((a, b) => a.leader.p.z - b.leader.p.z)[0] || {G}.squads.find(s => !s.team && !s.dead && s.type !== 'veh'); {G}.squads.forEach(q => q.sel = q === s) }}")
        await page.keyboard.press('f')
        await page.wait_for_timeout(1200)
        await page.evaluate(face)
        await page.wait_for_timeout(2500)
        await shot(page, 'third-person')
        await page.keyboard.press('v')
        await page.wait_for_timeout(3000)
        await shot(page, 'first-person')
        await browser.close()
        if errors:
            print('console errors:', errors[:5])
        # phone-sized touch layout
        browser, page, errors = await open_game(p, '', 900, 420, touch=True)
        await page.tap('#deploy')
        await page.wait_for_timeout(1000)
        await page.touchscreen.tap(450, 120)
        await page.evaluate(f"() => {{ const s = {G}.squads.find(s => s.team === 0 && s.type === 'rifle'); {G}.squads.forEach(q => q.sel = q === s) }}")
        await page.wait_for_timeout(1500)
        await shot(page, 'touch-command')
        await page.dispatch_event('#tControl', 'pointerdown')
        await page.wait_for_timeout(2500)
        await shot(page, 'touch-field')
        await browser.close()


asyncio.run(main())
