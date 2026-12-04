"""Soak test: two AIs play full matches.

By default each match runs with ?fast=1 (no rendering, fixed 50 ms steps, 48x speed), so a whole match takes
10-60 seconds of real time and several can be compared. --render plays one match the old way, drawn at 16x,
as a check that the rendered game behaves the same.

Fails on a console error or a match that doesn't finish within 60 minutes of game time.
Pacing (the 10-25 minute design target) is reported, and --strict also fails on any match outside it.

Run:  python3 tests/ai_vs_ai.py [--runs 3] [--strict] [--render] [--log]
      --log prints economy, structures, armies and siege phases once per game minute.
"""
import argparse
import asyncio
import json
import statistics

from playwright.async_api import async_playwright

from harness import STATE_JS, open_game

SIEGE_JS = "() => (window.__spearpoint.aiDebug || []).map(d => d.phase || '-')"


async def match(p, render, log):
    query = '?auto=1&speed=16' if render else '?auto=1&fast=1&speed=48'
    browser, page, errors = await open_game(p, query)
    await page.evaluate('() => { window.__spearpoint.aiDebug = [{}, {}] }')   # turns on siege phase reporting
    await page.click('#deploy')
    state, last_min, waited, budget = None, -1, 0, 1500 if render else 300
    while waited < budget:
        await page.wait_for_timeout(5000 if render else 1000)
        waited += 5 if render else 1
        state = await page.evaluate(STATE_JS)
        if log and state['time'] // 60 != last_min:
            last_min = state['time'] // 60
            state['siege'] = await page.evaluate(SIEGE_JS)
            print('   ', json.dumps(state))
        if state['over'] or errors or state['time'] > 3600:
            break
    await browser.close()
    return state, errors


async def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--runs', type=int, default=3)
    ap.add_argument('--strict', action='store_true', help='fail when any match is outside 10-25 minutes')
    ap.add_argument('--render', action='store_true', help='one rendered match at 16x instead of fast mode')
    ap.add_argument('--log', action='store_true')
    a = ap.parse_args()
    runs = 1 if a.render else a.runs
    results, ok = [], True
    async with async_playwright() as p:
        for i in range(runs):
            state, errors = await match(p, a.render, a.log)
            finished = bool(state and state['over'])
            winner = 'blue' if state['defeated'][1] else 'red' if state['defeated'][0] else 'none'
            minutes = state['time'] / 60
            m, s = divmod(state['time'], 60)
            pace = 'on target' if 10 <= minutes <= 25 else 'OUTSIDE 10-25 min'
            print(f'match {i + 1}: finished={finished} winner={winner} game_time={m}:{s:02d} ({pace}) errors={len(errors)}')
            for e in errors[:10]:
                print('  ' + e)
            if not finished or errors or state['time'] > 3600 or (a.strict and not 10 <= minutes <= 25):
                ok = False
            results.append(minutes)
    on = sum(10 <= x <= 25 for x in results)
    print(f'\npacing: {on}/{len(results)} matches in 10-25 min, median {statistics.median(results):.1f} min, range {min(results):.1f}-{max(results):.1f}')
    print('SOAK ' + ('PASSED' if ok else 'FAILED'))
    raise SystemExit(0 if ok else 1)


asyncio.run(main())
