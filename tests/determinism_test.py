"""Fixed timestep and determinism test (v0.6, ADR 0037).

The same seed plays the same AI-vs-AI match: run twice without drawing, and once drawn at whatever frame rate the
browser manages, every unit, building, credit and the random generator itself match on the same tick. A different
seed plays differently. Fire rates hold at 30 Hz, frames drawn between ticks are interpolated, and game time is
exactly ticks / 30.

Run:  python3 tests/determinism_test.py
"""
import asyncio
import hashlib
import sys

from playwright.async_api import async_playwright

from harness import open_game

HALT = 30 * 150   # 2.5 minutes of game time: both sides building, training, harvesting and fighting over the points

STATE = """async () => { const G = window.__spearpoint, rng = await import('./src/rng.js'), { POINTS } = await import('./src/world.js'), r = x => Math.round(x * 1000);
  return JSON.stringify({ tick: G.tick, time: r(G.time), rng: rng.rngState(),
    units: G.units.map(u => [u.id, u.type, r(u.p.x), r(u.p.z), r(u.h), r(u.hp), u.alive]),
    buildings: G.buildings.map(b => [b.id, b.type, b.team, r(b.hp), r(b.built || 0), b.lvl]),
    players: G.players.map(p => [r(p.credits), Object.keys(p.research || {}).sort().join()]),
    points: POINTS.map(p => [p.own, r(p.prog)]) }); }"""


async def run(p, query, label):
    browser, page, errors = await open_game(p, query)
    await page.evaluate(f'() => {{ window.__spearpoint.haltAt = {HALT}; }}')
    await page.click('#deploy')
    try:
        await page.wait_for_function(f'() => window.__spearpoint.tick >= {HALT} || window.__spearpoint.over', timeout=240000, polling=500)
    except Exception:
        pass
    s = await page.evaluate(STATE)
    info = await page.evaluate('() => [window.__spearpoint.tick, window.__spearpoint.units.length, window.__spearpoint.seed]')
    await browser.close()
    print(f'       {label}: tick {info[0]}, {info[1]} units, seed {info[2]}, state {hashlib.sha1(s.encode()).hexdigest()[:12]}')
    return s, errors


async def main():
    failures = []

    def check(cond, msg):
        print(('  ok   ' if cond else '  FAIL ') + msg)
        if not cond:
            failures.append(msg)

    async with async_playwright() as p:
        a, ea = await run(p, '?auto=1&fast=1&speed=48&seed=777', 'fast, seed 777')
        b, eb = await run(p, '?auto=1&fast=1&speed=48&seed=777', 'fast, seed 777 again')
        c, ec = await run(p, '?auto=1&speed=16&seed=777', 'drawn, seed 777')
        d, ed = await run(p, '?auto=1&fast=1&speed=48&seed=778', 'fast, seed 778')
        check(f'"tick":{HALT}' in a, f'the match reached tick {HALT} without ending early')
        check(a == b, 'the same seed plays the same match twice')
        check(a == c, 'drawn at the browser\'s own frame rate, it is still the same match, tick for tick')
        check(a != d, 'a different seed plays a different match')
        check(not (ea or eb or ec or ed), f'no page errors ({(ea + eb + ec + ed)[:3]})')

        # ---------- fire rate, interpolation, game time ----------
        browser, page, errors = await open_game(p, '')
        await page.click('#deploy')
        await page.wait_for_function('() => window.__spearpoint.started')
        r = await page.evaluate("""async () => { const G = window.__spearpoint, D = window.__spearpointDebug, { TICK } = await import('./src/sim.js');
          G.frozen = true; const s = G.squads.find(q => q.team === 0 && q.type === 'rifle'), u = s.units.find(x => x.type === 'gunner');
          D.possess(u); G.mode = 'tp'; G.trans = 1; u.mag = u.W.mag; u.cool = 0; u.rl = 0; G.pitch = -0.3;
          G.firing = true; D.step(TICK, 90); G.firing = false;
          return [u.W.mag - u.mag, u.W.rof]; }""")
        check(abs(r[0] - 3 / r[1]) <= 1, f'a machine gunner fires {r[0]} rounds in 3 s at a {r[1]} s rate: the rate holds at 30 Hz')

        r = await page.evaluate("""async () => { const G = window.__spearpoint, sim = await import('./src/sim.js');
          const u = G.units.find(x => x.alive && x.kind === 'inf' && x !== G.P);
          sim.snapshot(); const q = [u.p.x, u.p.z]; u.p.x += 1; u.p.z -= 0.6;
          sim.renderSync(0.25, 0); const g = u.m.g.position, mid = [g.x, g.z];
          sim.renderSync(1, 0); const end = [u.m.g.position.x, u.m.g.position.z];
          u.p.x += 30; sim.renderSync(0.25, 0); const jump = u.m.g.position.x - u.p.x;
          return [+(mid[0] - q[0]).toFixed(3), +(mid[1] - q[1]).toFixed(3), +(end[0] - q[0]).toFixed(3), +jump.toFixed(3)]; }""")
        check(r[:3] == [0.25, -0.15, 1.0], f'a frame drawn a quarter of the way to the next tick shows a quarter of the move ({r[:3]})')
        check(r[3] == 0, f'a jump (leaving an APC, a teleport) is drawn where it lands, not slid across ({r[3]})')

        await page.evaluate('() => { window.__spearpoint.frozen = false; window.__spearpoint.speed = 4; }')
        await page.wait_for_timeout(1500)
        r = await page.evaluate("() => { const G = window.__spearpoint; return [G.tick, G.time]; }")
        check(r[0] > 30 and abs(r[1] - r[0] / 30) < 1e-6, f'game time is exactly ticks / 30 ({r[0]} ticks, {r[1]:.4f} s)')
        check(not errors, f'no page errors ({errors[:3]})')
        await browser.close()

    print(f'\n{"FAILED" if failures else "DETERMINISM PASSED"}: {len(failures)} failure(s)')
    sys.exit(1 if failures else 0)


if __name__ == "__main__":
    asyncio.run(main())
