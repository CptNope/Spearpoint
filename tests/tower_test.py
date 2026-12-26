"""Tower duels (#56): staged one-on-one fights against a lone enemy tower on full power, the world frozen and stepped
without either commander, over three seeds each.

  - one level-1 cannon tower beats one battle tank
  - two battle tanks beat one cannon tower
  - one level-1 gun tower beats one rifle squad
  - either tower beats one AT team, and two AT teams beat either tower (ADR 0064: infantry can open a defended base)
  - one battle tank beats a gun tower (the cannon tower is the anti-vehicle defence)

Run:  python3 tests/tower_test.py
"""
import asyncio
import sys

from playwright.async_api import async_playwright

from harness import open_game

DUEL = """([tower, kind, n, seed]) => {
  const D = window.__spearpointDebug, tx = 0, tz = 40;
  D.placeBuilding(1, 'power', 120, 150, true); D.placeBuilding(1, 'power', 140, 150, true);   // a short side fires at half rate
  const b = D.placeBuilding(1, tower, tx, tz, true), us = [];
  for (let i = 0; i < n; i++) {
    const x = tx - 8 + i * 8 + (seed % 3), z = tz - 85;
    us.push(kind === 'tank' ? D.spawnVehicle(0, kind, x, z, 0) : D.spawnSquad(0, kind, x, z, 0));
  }
  for (const s of us) s.order = { type: 'attack', tgt: b };
  for (let t = 0; t < 240 && b.alive && us.some(s => s.units.some(u => u.alive)); t++) D.step(1 / 30, 30);
  return { tower: b.alive, towerHp: Math.round(b.hp), left: us.map(s => s.units.filter(u => u.alive).length) };
}"""
CASES = [
    ('ctower', 'tank', 1, True, 'one level-1 cannon tower beats one battle tank'),
    ('ctower', 'tank', 2, False, 'two battle tanks beat one cannon tower'),
    ('gtower', 'rifle', 1, True, 'one level-1 gun tower beats one rifle squad'),
    ('gtower', 'at', 1, True, 'one gun tower beats one AT team'),
    ('ctower', 'at', 1, True, 'one cannon tower beats one AT team'),
    ('gtower', 'at', 2, False, 'two AT teams beat a gun tower'),
    ('ctower', 'at', 2, False, 'two AT teams beat a cannon tower'),
    ('gtower', 'tank', 1, False, 'one battle tank beats a gun tower'),
]


async def main():
    failures = []

    def check(cond, msg):
        print(('  ok   ' if cond else '  FAIL ') + msg)
        if not cond:
            failures.append(msg)

    async with async_playwright() as p:
        for tower, kind, n, tower_wins, msg in CASES:
            out, errs = [], []
            for seed in (1, 2, 3):
                browser, page, errors = await open_game(p, f'?seed={seed}')
                await page.click('#deploy')
                await page.wait_for_function('() => window.__spearpoint.started')
                await page.evaluate('() => { window.__spearpoint.frozen = true; }')
                out.append(await page.evaluate(DUEL, [tower, kind, n, seed]))
                errs += errors
                await browser.close()
            check(all(r['tower'] == tower_wins for r in out) and not errs, f'{msg}, 3 of 3 ({[(r["towerHp"], r["left"]) for r in out]})')

    print(f'\n{"FAILED" if failures else "TOWERS PASSED"}: {len(failures)} failure(s)')
    sys.exit(1 if failures else 0)


asyncio.run(main())
