"""Skirmish setup test (v0.7, ADR 0038).

The setup panel on the start screen: its three rows, picking options, the hint text, keeping the choice for the next
match. Starting a match applies it: starting credits, the enemy's plan from its personality and difficulty, its fire
handicap and income. Random picks one of the four and the end screen reveals it. URL overrides for soak runs.

Run:  python3 tests/skirmish_test.py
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
        browser, page, errors = await open_game(p, '')

        r = await page.evaluate("""() => [...document.querySelectorAll('#skirmish .skrow')].map(row => [row.dataset.row, row.querySelectorAll('button').length, (row.querySelector('button.on') || {}).textContent])""")
        check(r == [['map', 3, 'Valley'], ['vs', 2, 'One'], ['diff', 4, 'Normal'], ['ai', 5, 'Balanced'], ['credits', 3, 'Standard']], f'the panel offers 3 maps, 1 or 2 opponents, 4 difficulties, 5 commanders and 3 credit levels, set to the defaults ({r})')

        await page.click('#skirmish [data-v="hard"]')
        await page.click('#skirmish [data-v="turtle"]')
        await page.click('#skirmish [data-v="5000"]')
        r = await page.evaluate("""() => [[...document.querySelectorAll('#skirmish button.on')].map(b => b.textContent), [...document.querySelectorAll('#skirmish .skhint')].map(h => h.textContent), document.querySelectorAll('#skirmish [aria-checked="true"]').length]""")
        check(r[0] == ['Valley', 'One', 'Hard', 'Turtle', 'Rich'] and r[2] == 5, f'clicking an option selects it, one per row ({r[0]})')
        check('20% more' in r[1][2] and 'towers' in r[1][3] and '5,000' in r[1][4], f'each row explains the current choice ({r[1]})')

        await page.reload()
        await page.wait_for_function('() => window.__spearpoint && window.__spearpointDebug', timeout=20000)
        r = await page.evaluate("() => [...document.querySelectorAll('#skirmish button.on')].map(b => b.textContent)")
        check(r == ['Valley', 'One', 'Hard', 'Turtle', 'Rich'], f'the choice is kept for the next match ({r})')

        await page.click('#deploy')
        await page.wait_for_function('() => window.__spearpoint.started')
        r = await page.evaluate("""async () => { const G = window.__spearpoint, sk = await import('./src/skirmish.js'), C = await import('./src/config.js');
          const A = sk.aiParams(1), B = sk.aiParams(0);
          return { credits: G.players.map(p => p.credits), sides: G.sk.sides.map(s => s.diff + '/' + s.ai),
            think: A.thinkEvery, wave: A.firstWaveAt, build: A.buildOrder[1], blueBuild: B.buildOrder[1], wantWave: C.PERSONALITIES.turtle.firstWaveAt * C.DIFFICULTY.hard.waves,
            fire: [sk.fireFactor(0), sk.fireFactor(1)], income: [sk.incomeFactor(0), sk.incomeFactor(1)] }; }""")
        check(r['credits'] == [5000, 5000], f'both sides start with the chosen credits ({r["credits"]})')
        check(r['sides'] == ['normal/balanced', 'hard/turtle'], f'the enemy is hard/turtle; your side is unaffected ({r["sides"]})')
        check(r['think'] == 1.5 and abs(r['wave'] - r['wantWave']) < 1e-6, f'difficulty sets how often it thinks and scales its first wave ({r["think"]} s, {r["wave"]:.0f} s)')
        check(r['build'] != r['blueBuild'] or r['wave'] != 300, 'the personality replaces the standard plan')
        check(r['fire'] == [1, 1.0] and r['income'] == [1, 1.2], f'hard: no fire handicap, 20% more per load; your side unchanged ({r["fire"]}, {r["income"]})')

        r = await page.evaluate("""async () => { const G = window.__spearpoint, D = window.__spearpointDebug, { ECON } = await import('./src/config.js');
          G.frozen = true; const h = G.units.find(u => u.alive && u.team === 1 && u.type === 'harvester'), ref = G.buildings.find(b => b.team === 1 && b.type === 'refinery');
          h.sq.order = null; h.hs = 'unload'; h.carry = 300; h.p.set(ref.dock.x, h.p.y, ref.dock.z); h.vel = 0; h.spd = 0; const c0 = G.players[1].credits;
          D.step(undefined, Math.ceil(ECON.unloadTime * 30) + 3); return G.players[1].credits - c0; }""")
        check(r == 360, f'a hard enemy gets 360 for a 300 load ({r})')
        check(not errors, f'no page errors ({errors[:3]})')
        await browser.close()

        # random: picks one of the four when the match starts, revealed at the end
        browser, page, errors = await open_game(p, '?ai=random&diff=easy&seed=11')
        await page.click('#deploy')
        await page.wait_for_function('() => window.__spearpoint.started')
        r = await page.evaluate("""async () => { const G = window.__spearpoint, sk = await import('./src/skirmish.js');
          const s = G.sk.sides[1]; G.players[0].defeated = false;
          G.buildings.filter(b => b.team === 1 && ['hq', 'barracks', 'factory'].includes(b.type)).forEach(b => window.__spearpointDebug.destroyBuilding(b));
          return [s.ai, s.diff, s.hidden, sk.describeEnemy()]; }""")
        check(r[0] in ['balanced', 'turtle', 'rusher', 'tech'] and r[1] == 'easy' and r[2], f'random picks one of the four, kept hidden; the URL sets difficulty ({r[:3]})')
        await page.wait_for_function("() => !document.querySelector('#end').classList.contains('gone')", timeout=15000)
        end = await page.evaluate("() => document.querySelector('#endS').textContent")
        check('Easy' in end and '(it was random)' in end and r[3].split(' · ')[1].split(' ')[0] in end, f'the end screen reveals who you fought ({end[:80]!r})')
        check(not errors, f'no page errors ({errors[:3]})')
        await browser.close()

    print(f'\n{"FAILED" if failures else "SKIRMISH PASSED"}: {len(failures)} failure(s)')
    sys.exit(1 if failures else 0)


asyncio.run(main())
