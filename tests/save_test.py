"""Save and load test (v1.0, ADR 0044).

A loaded game carries on exactly as the original would have: saved mid-match and continued, the state matches the
original tick for tick (valley 1v1, and river 1v2 with two enemy commanders). Then the menus: saving to a slot from the
pause panel, the start screen's list and Continue, loading back into the match with the soldier you were driving,
the address tidied after loading, autosave, saves from another version ignored, and a refused save reported.

Run:  python3 tests/save_test.py
"""
import asyncio
import json
import sys

from playwright.async_api import async_playwright

from harness import open_game
from determinism_test import STATE


async def continues_exactly(p, query, N, M):
    """Run to tick N, snapshot, continue to N+M; then load the snapshot in a fresh browser and run to N+M too."""
    browser, page, errors = await open_game(p, f'?auto=1&fast=1&speed=24&seed=4242{query}')
    await page.evaluate(f'() => {{ window.__spearpoint.haltAt = {N}; }}')
    await page.click('#deploy')
    await page.wait_for_function(f'() => window.__spearpoint.tick >= {N}', timeout=120000, polling=200)
    text = await page.evaluate("async () => JSON.stringify((await import('./src/save.js')).snapshot())")
    await page.evaluate(f'() => {{ const G = window.__spearpoint; G.haltAt = {N + M}; G.frozen = false; }}')
    await page.wait_for_function(f'() => window.__spearpoint.tick >= {N + M} || window.__spearpoint.over', timeout=120000, polling=200)
    a = await page.evaluate(STATE)
    await browser.close()
    S = json.loads(text)
    init = "if (!sessionStorage.getItem('seeded')) { localStorage.setItem('spearpoint.save.1', " + json.dumps(text) + "); sessionStorage.setItem('seeded', '1'); }"
    browser, page, errors2 = await open_game(p, f'?auto=1&fast=1&speed=24&load=1&map={S["map"]}&vs={S["vs"]}&haltAt={N + M}', init_script=init)
    await page.wait_for_function(f'() => window.__spearpoint.tick >= {N + M} || window.__spearpoint.over', timeout=120000, polling=200)
    b = await page.evaluate(STATE)
    await browser.close()
    return a == b, len(text), errors + errors2


async def main():
    failures = []

    def check(cond, msg):
        print(('  ok   ' if cond else '  FAIL ') + msg)
        if not cond:
            failures.append(msg)

    async with async_playwright() as p:
        same, size, errs = await continues_exactly(p, '', 3600, 900)
        check(same and not errs, f'valley 1v1: saved at 2:00, the loaded game matches the original at 2:30, tick for tick ({size // 1024} KB)')
        same, size, errs = await continues_exactly(p, '&map=river&vs=1v2', 10800, 900)
        check(same and not errs, f'river 1v2: saved at 6:00 with two enemy commanders, the loaded game matches the original at 6:30 ({size // 1024} KB)')

        # ---------- the menus ----------
        browser, page, errors = await open_game(p, '?map=pass')
        r = await page.evaluate("() => [document.querySelector('#startSaves').textContent.trim(), getComputedStyle(document.querySelector('#continue')).display === 'none']")
        check(r == ['', True], f'with no saves, the start screen lists none and offers no Continue ({r})')
        await page.click('#deploy')
        await page.wait_for_function('() => window.__spearpoint.started')
        await page.evaluate("() => { const G = window.__spearpoint, D = window.__spearpointDebug; const s = G.squads.find(q => q.team === 0 && q.type === 'rifle'); D.possess(s.units[2]); G.mode = 'tp'; G.players[0].credits = 1234; G.groups[4] = [s.id]; }")
        await page.keyboard.press('KeyP')
        await page.wait_for_function("() => !document.querySelector('#settings').classList.contains('gone')")
        r = await page.evaluate("() => [...document.querySelectorAll('#settings .saverow')].map(r => r.dataset.slot)")
        check(r == ['1', '2', '3'], f'the pause panel offers three save slots ({r})')
        await page.click('#settings [data-save="2"]')
        r = await page.evaluate("() => [document.querySelector('#settings .savemsg').textContent, document.querySelector('#settings [data-slot=\"2\"] .sinfo').textContent, !!document.querySelector('#settings [data-load=\"2\"]')]")
        check(r[0] == 'Saved to Slot 2' and 'Mountain pass · 1v1 · Normal' in r[1] and r[2], f'saving fills the slot with the map, mode and difficulty ({r[1][:50]!r})')
        pid = await page.evaluate('() => window.__spearpoint.P.id')

        # the start screen lists it and offers Continue
        await page.goto('http://spearpoint.test/index.html')
        await page.wait_for_function('() => !!window.__spearpoint')
        r = await page.evaluate("() => [[...document.querySelectorAll('#startSaves .saverow')].map(r => r.dataset.slot), getComputedStyle(document.querySelector('#continue')).display === 'none']")
        check(r == [['2'], False], f'the start screen lists the save and offers Continue ({r})')
        async with page.expect_navigation():
            await page.click('#continue')
        await page.wait_for_function('() => window.__spearpoint && window.__spearpoint.started', timeout=20000)
        r = await page.evaluate("""async () => { const G = window.__spearpoint, c = await import('./src/config.js');
          return [c.MAP_KEY, Math.round(G.players[0].credits), G.P ? G.P.id : null, G.mode, location.search, document.querySelector('#start').classList.contains('gone'), JSON.stringify(G.groups)]; }""")
        check(r[0] == 'pass' and abs(r[1] - 1234) <= 20 and r[5], f'Continue loads the match on its map, credits and all ({r[:2]})')
        check(r[2] == pid and r[3] == 'tp', f'you\'re back in control of the same soldier ({r[2]} = {pid}, {r[3]})')
        check(r[6] != '{}' and len(r[6]) > 6, f'control groups come back ({r[6]})')
        check('load' not in r[4] and 'map' not in r[4], f'the address is tidied, so a refresh doesn\'t reload the save ({r[4]!r})')

        # autosave: three minutes of play
        r = await page.evaluate("""async () => { const G = window.__spearpoint, sv = await import('./src/save.js'); sv.remove('auto');
          G.time += 181; G.frozen = false; await new Promise(res => setTimeout(res, 600)); return !!sv.read('auto'); }""")
        check(r, 'the game autosaves after three minutes of play')

        # a save from another version is ignored; a refused save is reported
        r = await page.evaluate("""async () => { const sv = await import('./src/save.js'); const S = sv.read('2'); S.version = 0; localStorage.setItem('spearpoint.save.3', JSON.stringify(S));
          const old = sv.read('3'); const set = Storage.prototype.setItem; Storage.prototype.setItem = () => { throw new Error('full'); };
          const res = sv.save('1'); Storage.prototype.setItem = set; return [old === null, res.ok, res.error]; }""")
        check(r[0], 'a save from another version is ignored')
        check(r[1] is False and 'refused' in r[2], f'a save the browser won\'t store is reported, not lost silently ({r[2]!r})')
        check(not errors, f'no page errors ({errors[:3]})')
        await browser.close()

    print(f'\n{"FAILED" if failures else "SAVE PASSED"}: {len(failures)} failure(s)')
    sys.exit(1 if failures else 0)


asyncio.run(main())
