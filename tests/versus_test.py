"""1v2 test (v0.7, ADR 0042).

Two allied enemy commanders: three teams on two sides. Their bases sit side by side with refineries facing their own
ore; allies don't shoot each other but both fight you; they share sight and gates; a capture point pays its side,
split between the commanders still standing; each enemy's income is cut in 1v2 (and only in 1v2); you win only when
both are beaten. The setup panel's Opponents row reloads into 1v2.

Run:  python3 tests/versus_test.py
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
        browser, page, errors = await open_game(p, '?vs=1v2')
        await page.click('#deploy')
        await page.wait_for_function('() => window.__spearpoint.started')
        r = await page.evaluate("""async () => { const G = window.__spearpoint, c = await import('./src/config.js');
          const hq = t => G.buildings.find(b => b.team === t && b.type === 'hq'), ref = t => G.buildings.find(b => b.team === t && b.type === 'refinery');
          const nearOre = t => Math.min(...c.MAP.ore.map(o => Math.hypot(o.x - ref(t).x, o.z - ref(t).z)));
          return { teams: c.TEAMS, players: G.players.length, hq: [0, 1, 2].map(t => [Math.round(hq(t).x), Math.round(hq(t).z)]), ore: [0, 1, 2].map(nearOre).map(Math.round),
            foe: [c.foe(0, 1), c.foe(0, 2), c.foe(1, 2)], squads: [0, 1, 2].map(t => G.squads.filter(s => s.team === t).length) }; }""")
        check(r['teams'] == 3 and r['players'] == 3 and r['hq'] == [[0, -170], [-110, 165], [110, 165]], f'three teams; the enemy bases sit side by side ({r["hq"]})')
        check(max(r['ore']) < 40, f'each refinery faces its own ore field (nearest ore {r["ore"]} m)')
        check(r['foe'] == [True, True, False] and min(r['squads']) >= 2, f'you against both; the two enemies are allies ({r["foe"]})')

        # allies hold fire on each other but both engage you
        r = await page.evaluate("""async () => { const G = window.__spearpoint, D = window.__spearpointDebug; G.frozen = true;
          const a = D.spawnSquad(1, 'rifle', 0, 60, 0), b = D.spawnSquad(2, 'rifle', 8, 60, 0);
          const hp = () => [...a.units, ...b.units].reduce((n, u) => n + u.hp, 0), h0 = hp();
          D.step(undefined, 150); const allied = h0 - hp();
          // which enemy teams shoot at it over 5 s (checked each step: the squad can be wiped before the end)
          const me = D.spawnSquad(0, 'rifle', 4, 30, 0), by = new Set();
          for (let i = 0; i < 150; i++) { D.step(undefined, 1); [...a.units, ...b.units].forEach(u => { if (u.alive && u.tgt && u.tgt.team === 0) by.add(u.team); }); }
          return [allied, me.units.reduce((n, u) => n + u.maxhp - Math.max(0, u.hp), 0), [...by].sort()]; }""")
        check(r[0] == 0, f'allied squads side by side don\'t shoot each other (damage {r[0]})')
        check(r[1] > 0 and r[2] == [1, 2], f'both enemies engage your squad (damage {r[1]:.0f}, targeted by teams {r[2]})')

        # shared sight: what team 2 sees, team 1 sees
        r = await page.evaluate("""async () => { const G = window.__spearpoint, D = window.__spearpointDebug, f = await import('./src/fog.js');
          const s = D.spawnSquad(2, 'rifle', 150, 0, 0); f.stamp(1); return [f.visibleTo(2, 150, 10), f.visibleTo(1, 150, 10), f.visibleTo(0, 150, 10)]; }""")
        check(r == [True, True, False], f'the enemies share sight; you don\'t see it ({r})')

        # a capture point pays its side, split between the commanders still standing
        r = await page.evaluate("""async () => { const G = window.__spearpoint, D = window.__spearpointDebug, w = await import('./src/world.js');
          G.units.filter(u => u.alive && u.kind === 'inf' && w.POINTS.some(p => Math.hypot(u.p.x - p.x, u.p.z - p.z) < 12)).forEach(u => u.p.set(0, u.p.y, -120));
          const P = w.POINTS[0]; P.own = 1; P.prog = -1; const c = G.players.map(q => q.credits);
          D.step(undefined, 30); const d = G.players.map((q, i) => +(q.credits - c[i]).toFixed(2)); P.own = -1; P.prog = 0; return d; }""")
        check(r[0] == 0 and r[1] > 0 and abs(r[1] - r[2]) < 0.01, f'a point held by the enemies pays them half each ({r})')

        r = await page.evaluate("async () => { const sk = await import('./src/skirmish.js'); return [sk.incomeFactor(0), sk.incomeFactor(1), sk.incomeFactor(2), sk.VS_INCOME]; }")
        check(r[0] == 1 and r[1] == r[2] == r[3] < 1, f'each enemy\'s ore is worth {r[3]:.0%} in 1v2; yours isn\'t cut ({r[:3]})')

        # you win only when both are beaten
        r = await page.evaluate("""() => { const G = window.__spearpoint, D = window.__spearpointDebug; G.frozen = false;
          G.buildings.filter(b => b.team === 1 && ['hq', 'barracks', 'factory'].includes(b.type)).forEach(b => D.destroyBuilding(b));
          return [G.players[1].defeated, G.players[2].defeated]; }""")
        await page.wait_for_timeout(1500)
        over1 = await page.evaluate('() => window.__spearpoint.over')
        check(r == [True, False] and not over1, f'with one enemy beaten, the match goes on ({r}, over={over1})')
        await page.evaluate("() => window.__spearpoint.buildings.filter(b => b.team === 2 && ['hq', 'barracks', 'factory'].includes(b.type)).forEach(b => window.__spearpointDebug.destroyBuilding(b))")
        await page.wait_for_function("() => !document.querySelector('#end').classList.contains('gone')", timeout=15000)
        r = await page.evaluate("() => [document.querySelector('#endT').textContent, document.querySelector('#endS').textContent]")
        check(r[0] == 'Victory' and 'Both enemy bases' in r[1] and 'Balanced and Balanced' in r[1], f'beating both wins, and the end screen names both ({r[1][:80]!r})')
        check(not errors, f'no page errors ({errors[:3]})')
        await browser.close()

        # 1v1 is untouched; the setup panel's Opponents row reloads into 1v2
        browser, page, errors = await open_game(p, '')
        r = await page.evaluate("async () => { const c = await import('./src/config.js'), sk = await import('./src/skirmish.js'); return [c.TEAMS, c.VERSUS, sk.incomeFactor(1), [...document.querySelectorAll('#skirmish [data-k=\"vs\"]')].map(b => b.textContent)]; }")
        check(r[:2] == [2, '1v1'] and r[3] == ['One', 'Two'], f'by default it\'s 1v1, and the panel offers One or Two opponents ({r})')
        async with page.expect_navigation():
            await page.click('#skirmish [data-v="1v2"]')
        await page.wait_for_function('() => window.__spearpoint && window.__spearpointDebug', timeout=20000)
        r = await page.evaluate("async () => [(await import('./src/config.js')).TEAMS, document.querySelector('#skirmish [data-k=\"vs\"].on').textContent]")
        check(r == [3, 'Two'], f'picking Two reloads into 1v2 ({r})')
        check(not errors, f'no page errors ({errors[:3]})')
        await browser.close()

        # the two enemy commanders attack together (#61): an AI-vs-AI 1v2 run to 12 minutes
        browser, page, errors = await open_game(p, '?vs=1v2&auto=1&fast=1&speed=48&seed=7')
        await page.evaluate('() => { window.__spearpoint.aiDebug = [{}, {}, {}]; window.__spearpoint.haltAt = 21600; }')
        await page.click('#deploy')
        await page.wait_for_function('() => window.__spearpoint.tick >= 21600 || window.__spearpoint.over', timeout=180000, polling=500)
        log = await page.evaluate('() => window.__spearpoint.aiLog || []')
        launches = [l for l in log if ' launch ' in l and (' T1 ' in l or ' T2 ' in l)]
        joined = [l for l in launches if ' with T' in l]
        targets = {l.split(' at ')[1].split(' ')[0] for l in joined}
        check(len(launches) >= 4 and len(joined) >= len(launches) // 2 and any(' T1 ' in l for l in joined) and any(' T2 ' in l for l in joined),
              f'the two enemy commanders launch together on a shared target: {len(joined)} of {len(launches)} launches ({sorted(targets)[:3]})')
        check(not errors, f'no page errors ({errors[:3]})')
        await browser.close()

    print(f'\n{"FAILED" if failures else "VERSUS PASSED"}: {len(failures)} failure(s)')
    sys.exit(1 if failures else 0)


asyncio.run(main())
