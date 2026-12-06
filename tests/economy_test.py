"""Economy test (v0.7, known issue #55).

Harvesters bring back full loads. Since the fixed 30 Hz tick (ADR 0037), a harvester that reached its spot still rolling
just above the mining speed braked below it in the same tick, read as "not mining" and drove home with a sliver of a load:
income fell by almost half and matches dragged. This checks an AI match's unloads, and a harvester staged arriving fast.

Run:  python3 tests/economy_test.py
"""
import asyncio
import sys

from playwright.async_api import async_playwright

from harness import open_game


async def main():
    failures = []

    def check(cond, msg):
        print(('  ok   ' if cond else '  FAIL ') + msg)
        if not cond:
            failures.append(msg)

    async with async_playwright() as p:
        browser, page, errors = await open_game(p, '?auto=1&fast=1&speed=24&seed=3')
        await page.evaluate('() => { window.__spearpoint.haltAt = 30 * 300; }')
        await page.click('#deploy')
        await page.wait_for_function('() => window.__spearpoint.tick >= 30 * 300', timeout=120000, polling=250)
        r = await page.evaluate("""async () => { const G = window.__spearpoint, { ECON } = await import('./src/config.js');
          return [ECON.harvesterLoad, G.players.map(p => p.incomeLog.map(x => x[1])), G.players.map(p => p.mined)]; }""")
        load, logs, mined = r
        loads = [v for log in logs for v in log]
        check(len(loads) >= 2 and min(loads) >= load * 0.9, f'the latest unloads at 5 minutes are all full loads of {load} ({sorted(loads)[:6]}...)')
        check(min(mined) >= 4000, f'each side mines at least 4,000 in the first 5 minutes ({mined})')
        check(not errors, f'no page errors ({errors[:3]})')
        await browser.close()

        browser, page, errors = await open_game(p, '')
        await page.click('#deploy')
        await page.wait_for_function('() => window.__spearpoint.started')
        r = await page.evaluate("""async () => { const G = window.__spearpoint, D = window.__spearpointDebug, { ORE } = await import('./src/world.js');
          G.frozen = true; const u = G.units.find(x => x.alive && x.team === 0 && x.type === 'harvester'), f = ORE.find(o => o.amt > 2000);
          u.p.set(f.x, D.groundY(f.x, f.z), f.z); u.hs = 'mine'; u.vel = 1.6; u.spd = 1.6; u.carry = 30; u.sq.order = null;
          D.step(undefined, 6); const mid = [u.hs, Math.round(u.carry)]; D.step(undefined, 90); return [mid, u.hs, Math.round(u.carry)]; }""")
        check(r[0][0] == 'mine' and r[2] > 30, f'a harvester that reaches the ore still rolling brakes and mines, instead of leaving with a partial load ({r})')
        check(not errors, f'no page errors ({errors[:3]})')
        await browser.close()

    print(f'\n{"FAILED" if failures else "ECONOMY PASSED"}: {len(failures)} failure(s)')
    sys.exit(1 if failures else 0)


asyncio.run(main())
