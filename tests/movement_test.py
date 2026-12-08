"""Movement test (#8, #33): gaps between trees and crowds meeting head-on.

  - tree gaps: the nav grid measures clearance from each trunk's real edge, so gaps between trees that a soldier or a
    tank fits through stay open (before, every 2 m cell a trunk touched was blocked and 3.5 m gaps closed)
  - head-on in the open: three rifle squads each way cross through each other (before, they locked: none crossed in
    two minutes)
  - head-on through a 6 m gap in a wall: all 36 soldiers get through
  - four tanks, two each way, through a 10 m gap: vehicles keep straight steering and still get through

Run:  python3 tests/movement_test.py
"""
import asyncio
import sys

from playwright.async_api import async_playwright

from harness import open_game

GAPS = """async () => { const w = await import('./src/world.js'), T = w.OBS.filter(o => o.kind === 'tree'), out = { inf: 0, infOpen: 0, tank: 0, tankOpen: 0 };
  for (let i = 0; i < T.length; i++) for (let j = i + 1; j < T.length; j++) {
    const a = T[i], b = T[j], d = Math.hypot(a.x - b.x, a.z - b.z), gap = d - a.r - b.r;
    if (gap < 3 || gap > 8) continue;
    const mx = a.x + (b.x - a.x) * (a.r + gap / 2) / d, mz = a.z + (b.z - a.z) * (a.r + gap / 2) / d;
    if (w.OBS.some(o => o !== a && o !== b && Math.hypot(o.x - mx, o.z - mz) < o.r + gap / 2)) continue;
    out.inf++; if (w.walkable(mx, mz, 0.45)) out.infOpen++;
    if (gap > 5) { out.tank++; if (w.walkable(mx, mz, 1.6)) out.tankOpen++; }
  }
  return out; }"""
JAM = """([kind, gap]) => { const G = window.__spearpoint, D = window.__spearpointDebug, X = 60, Z = 30;
  if (gap) for (let x = -40; x <= 40; x += 2) if (Math.abs(x) > gap / 2 + 1) D.placeBuilding(0, 'wall', X + x, Z, true, 0);
  const sq = [];
  for (let i = 0; i < 3; i++) {
    if (kind === 'tank' && i === 2) break;
    const a = kind === 'tank' ? D.spawnVehicle(0, 'tank', X - 6 + i * 12, Z - 30, 0) : D.spawnSquad(0, 'rifle', X - 8 + i * 8, Z - 26, 0);
    const b = kind === 'tank' ? D.spawnVehicle(0, 'tank', X - 6 + i * 12, Z + 30, Math.PI) : D.spawnSquad(0, 'rifle', X - 8 + i * 8, Z + 26, Math.PI);
    a.order = { type: 'move', x: X - 8 + i * 8, z: Z + 30 }; b.order = { type: 'move', x: X - 8 + i * 8, z: Z - 30 }; sq.push(a, b);
  }
  const goal = sq.map(s => Math.sign(s.order.z - Z)), total = sq.reduce((n, s) => n + s.units.length, 0), g0 = G.nav.giveUps;
  const crossed = () => sq.reduce((n, s, i) => n + s.units.filter(u => u.alive && Math.sign(u.p.z - Z) === goal[i] && Math.abs(u.p.z - Z) > 6).length, 0);
  let t = 0; while (t < 90 && crossed() < total) { D.step(1 / 30, 15); t += 0.5; }
  return { t, crossed: crossed(), total, giveUps: G.nav.giveUps - g0 }; }"""


async def main():
    failures = []

    def check(cond, msg):
        print(('  ok   ' if cond else '  FAIL ') + msg)
        if not cond:
            failures.append(msg)

    async with async_playwright() as p:
        for m in ('valley', 'river', 'pass'):
            browser, page, errors = await open_game(p, f'?map={m}')
            r = await page.evaluate(GAPS)
            await browser.close()
            check(r['infOpen'] >= r['inf'] * 0.85 and r['tankOpen'] >= r['tank'] * 0.8 and not errors,
                  f'{m}: gaps between trees stay open: {r["infOpen"]} of {r["inf"]} 3–8 m gaps for a soldier, {r["tankOpen"]} of {r["tank"]} 5–8 m gaps for a tank')

        for kind, gap, limit, msg in (('rifle', 0, 30, 'three rifle squads each way cross head-on in the open'),
                                      ('rifle', 6, 30, 'three rifle squads each way get through a 6 m gap head-on'),
                                      ('tank', 10, 40, 'two tanks each way get through a 10 m gap')):
            browser, page, errors = await open_game(p, '?seed=1')
            await page.click('#deploy')
            await page.wait_for_function('() => window.__spearpoint.started')
            await page.evaluate('() => { window.__spearpoint.frozen = true; }')
            r = await page.evaluate(JAM, [kind, gap])
            await browser.close()
            check(r['crossed'] == r['total'] and r['t'] <= limit and not errors, f'{msg}: {r["crossed"]} of {r["total"]} in {r["t"]} s ({r["giveUps"]} give-ups)')

    print(f'\n{"FAILED" if failures else "MOVEMENT PASSED"}: {len(failures)} failure(s)')
    sys.exit(1 if failures else 0)


asyncio.run(main())
