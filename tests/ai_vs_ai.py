"""Soak test: two AIs play a full match at 16x speed.

Passes if the match finishes within 60 minutes of game time with no console errors (a hard stall or a crash fails).
Match length is reported as a pacing metric: past the 25-minute design target it prints a warning, not a failure.

Logs economy, structures and armies roughly once per game minute.

Run:  python3 tests/ai_vs_ai.py [max_real_seconds=900]
"""
import asyncio
import json
import sys

from playwright.async_api import async_playwright

from harness import STATE_JS, open_game


async def main():
    budget = int(sys.argv[1]) if len(sys.argv) > 1 else 900
    async with async_playwright() as p:
        browser, page, errors = await open_game(p, '?auto=1&speed=16')
        await page.click('#deploy')
        state, waited, last_min = None, 0, -1
        while waited < budget:
            await page.wait_for_timeout(5000)
            waited += 5
            state = await page.evaluate(STATE_JS)
            if state['time'] // 60 != last_min:
                last_min = state['time'] // 60
                print(json.dumps(state))
            if state['over'] or errors:
                break
        await browser.close()

    finished = bool(state and state['over'])
    winner = 'blue' if state and state['defeated'][1] else 'red' if state and state['defeated'][0] else 'none'
    m, s = divmod(state['time'] if state else 0, 60)
    print(f'\nresult: finished={finished} winner={winner} game_time={m}:{s:02d} errors={len(errors)}')
    for e in errors[:10]:
        print('  ' + e)
    ok = finished and not errors and state['time'] <= 60 * 60
    if ok and state['time'] > 25 * 60:
        print('WARNING: match ran past the 25-minute design target (balance signal, see docs/BALANCE.md)')
    print('SOAK ' + ('PASSED' if ok else 'FAILED'))
    sys.exit(0 if ok else 1)


asyncio.run(main())
