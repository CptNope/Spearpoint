"""Personality tactics (#45, #48, #50): fast AI-vs-AI matches against a Balanced commander, red playing each personality.

  - the Turtle walls in: an arc of wall segments with a gate, across the approach to its base, ends open
  - the Rusher rides a squad in: an APC loads one squad of a wave and drops it close to the target
  - the Tech commander spots for its artillery: a scout car parks out of tower range during a siege, and its artillery
    fires; hurt cars hand over rather than die, so it builds at most eight scout cars in the run (ordinary production included)
  - Balanced does none of these

Run:  python3 tests/tactics_test.py
"""
import asyncio
import sys

from playwright.async_api import async_playwright

from harness import open_game


async def run(p, ai, ticks, seed):
    browser, page, errors = await open_game(p, f'?auto=1&fast=1&speed=48&seed={seed}&ai1={ai}')
    await page.evaluate(f'() => {{ window.__spearpoint.aiDebug = [{{}}, {{}}]; window.__spearpoint.haltAt = {ticks}; }}')
    await page.click('#deploy')
    await page.wait_for_function(f'() => window.__spearpoint.tick >= {ticks} || window.__spearpoint.over', timeout=240000, polling=500)
    log = await page.evaluate('() => window.__spearpoint.aiLog || []')
    walls = await page.evaluate("""() => { const G = window.__spearpoint, hq = G.buildings.find(b => b.team === 1 && b.type === 'hq'), w = G.buildings.filter(b => b.team === 1 && b.B.wall);
      return { segs: w.filter(b => b.type === 'wall').length, gates: w.filter(b => b.type === 'gate').length, dist: hq && w.length ? Math.round(Math.min(...w.map(b => Math.hypot(b.x - hq.x, b.z - hq.z)))) : 0 }; }""")
    await browser.close()
    red = [l for l in log if ' T1 ' in l]
    return red, walls, errors


async def main():
    failures = []

    def check(cond, msg):
        print(('  ok   ' if cond else '  FAIL ') + msg)
        if not cond:
            failures.append(msg)

    async with async_playwright() as p:
        # whole-match behaviour depends on how the match goes, so each tactic gets seeds that show it. The simulation is
        # deterministic, so a seed that shows a tactic keeps showing it until the AI's play changes; when it does (a new
        # opening, say), re-pick them by running seeds 1-8: in 1.0.0-alpha.12 the Rusher dropped by APC by 14:00 in 3 of 8
        # seeds and the Tech commander spotted with 5+ shells by 16:00 in 2 of 8
        for seed in (3, 5):
            red, walls, errs = await run(p, 'turtle', 30 * 60 * 12, seed)
            ok = any('walled in' in l for l in red) and walls['segs'] >= 15 and walls['gates'] == 1 and walls['dist'] >= 40 and not errs
            if ok: break
        check(ok, f'the Turtle walls in by 12:00 (seed {seed}): {walls["segs"]} segments and {walls["gates"]} gate, {walls["dist"]} m out ({[l for l in red if "wall" in l][:1]})')

        for seed in (3, 5):
            red, walls, errs = await run(p, 'rusher', 30 * 60 * 14, seed)
            drops = [l for l in red if 'dropped' in l]
            ok = any('boarding' in l for l in red) and drops and walls['segs'] == 0 and not errs
            if ok: break
        check(ok, f'the Rusher rides a squad in by APC by 14:00 (seed {seed}): {len(drops)} drops ({drops[:1]})')

        for seed in (3, 5):
            red, walls, errs = await run(p, 'tech', 30 * 60 * 16, seed)
            spots, shells = [l for l in red if 'spotting' in l], [l for l in red if l.endswith(' shell')]
            cars = max([int(l.split('Scout car ')[1].split(' ')[0]) for l in spots] or [0])   # the highest-numbered car it has built
            ok = spots and len(shells) >= 5 and cars <= 8 and not errs   # cars counts every scout built, a quarter of vehicle buys among them
            if ok: break
        check(ok, f'the Tech commander spots for its artillery by 16:00 (seed {seed}): {len(spots)} spotting turns (hurt cars hand over), {len(shells)} shells, {cars} scout cars built in all')

        red, walls, errs = await run(p, 'balanced', 30 * 60 * 14, 3)
        check(not any(k in l for l in red for k in ('walled', 'dropped', 'spotting')) and walls['segs'] == 0 and not errs, 'Balanced uses none of them')

    print(f'\n{"FAILED" if failures else "TACTICS PASSED"}: {len(failures)} failure(s)')
    sys.exit(1 if failures else 0)


asyncio.run(main())
