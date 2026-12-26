"""Encyclopedia test (v1.0, ADR 0045).

The encyclopedia lists every squad, vehicle, structure and research, and the rules, with numbers taken from config.js.
Checks: it opens from the start screen and the pause panel; the four tabs and their entries; every entry renders with
its name and no missing numbers; the numbers match config (costs, health, requirements, upgrade text); keyboard and
controller navigation; the command card's "?" opens the selected squad's or structure's entry, pausing the match until
it's closed; and on a phone-sized screen it fits the width.

Run:  python3 tests/codex_test.py
"""
import asyncio
import sys

from playwright.async_api import async_playwright

from harness import open_game

FAKE_PAD = """
window.__pad = { id: 'Test pad (STANDARD GAMEPAD)', index: 0, connected: true, mapping: 'standard', timestamp: 0,
  axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, touched: false, value: 0 })) };
navigator.getGamepads = () => [window.__pad];
"""
B, UP, DOWN, LEFT, RIGHT = 1, 12, 13, 14, 15


async def main():
    failures = []

    def check(cond, msg):
        print(('  ok   ' if cond else '  FAIL ') + msg)
        if not cond:
            failures.append(msg)

    async with async_playwright() as p:
        browser, page, errors = await open_game(p, '', init_script=FAKE_PAD)
        shown = lambda: page.evaluate("() => !document.querySelector('#codex').classList.contains('gone')")
        current = lambda: page.evaluate("() => [document.querySelector('#codex .cxtabs .on').dataset.cat, document.querySelector('#codex .cxnav .on').dataset.cx, document.querySelector('#codex .cxdetail h2').textContent]")

        await page.click('#openCodex')
        check(await shown(), 'the start screen\'s Encyclopedia button opens it')
        r = await page.evaluate("""async () => { const c = await import('./src/codex.js'), E = c.entries();
          return [c.CATS.map(x => x[1]), ...c.CATS.map(([k]) => E.filter(e => e.cat === k).length)]; }""")
        check(r == [['Units', 'Structures', 'Research', 'How it works'], 8, 10, 4, 9], f'four tabs: 8 units, 10 structures, 4 research, 9 rules ({r})')

        # every entry renders, named, with no missing values
        r = await page.evaluate("""async () => { const c = await import('./src/codex.js'), bad = [];
          for (const [k] of c.CATS) { c.tab(k); for (const e of c.entries().filter(x => x.cat === k)) { c.select(e.id);
            const t = document.querySelector('#codex .cxdetail').textContent;
            if (document.querySelector('#codex .cxdetail h2').textContent !== e.name || /undefined|NaN|null|\\[object/.test(t) || t.length < 120) bad.push(e.id); } }
          return bad; }""")
        check(r == [], f'all 31 entries render with their name and no missing values ({r})')

        # numbers come from config
        r = await page.evaluate("""async () => { const c = await import('./src/codex.js'), cfg = await import('./src/config.js'), E = c.entries(), bad = [];
          const fact = (id, k) => (E.find(e => e.id === id).facts.find(f => f[0] === k) || [])[1];
          const n = v => v.toLocaleString('en-US') + ' credits';
          for (const [k, Q] of Object.entries(cfg.SQUADS)) if (fact('sq-' + k, 'Cost') !== n(Q.cost)) bad.push('sq-' + k);
          for (const [k, V] of Object.entries(cfg.VEHICLES)) if (fact('veh-' + k, 'Cost') !== n(V.cost) || fact('veh-' + k, 'Health') !== V.hp.toLocaleString('en-US')) bad.push('veh-' + k);
          for (const k of cfg.BUILD_MENU.filter(k => k !== 'wall')) if (fact('bld-' + k, 'Cost') !== n(cfg.BUILDINGS[k].cost)) bad.push('bld-' + k);
          for (const [k, R] of Object.entries(cfg.RESEARCH)) if (fact('res-' + k, 'Cost') !== n(R.cost)) bad.push('res-' + k);
          return bad; }""")
        check(r == [], f'every cost and vehicle\'s health matches config.js ({r})')
        r = await page.evaluate("""async () => { const c = await import('./src/codex.js'), E = c.entries(), f = (id, k) => E.find(e => e.id === id).facts.find(x => x[0] === k)[1];
          return [f('veh-tank', 'Needs'), f('sq-at', 'Needs'), f('veh-arty', 'Range'), E.find(e => e.id === 'bld-barracks').lists.map(l => l.title.split(':')[0]), E.find(e => e.id === 'bld-barracks').lists[0].items.includes('Unlocks the AT team'),
            E.find(e => e.id === 'sq-rifle').members.map(m => m.count + ' ' + m.name), E.find(e => e.id === 'res-infArmor').lists[0].items[1]]; }""")
        check(r[0] == 'Vehicle factory level 2' and r[1] == 'Barracks level 2', f'requirements: tank {r[0]!r}, AT team {r[1]!r}')
        check(r[2] == '35–150 m', f'artillery range includes its minimum ({r[2]!r})')
        check(r[3] == ['Level 2', 'Level 3'] and r[4], f'barracks upgrades: two levels, level 2 unlocks the AT team ({r[3]})')
        check(r[5] == ['4 Rifleman', '1 Gunner', '1 Marksman'], f'rifle squad roster ({r[5]})')
        check(r[6] == 'Rifleman health: 100 → 120', f'research lists exact changes ({r[6]!r})')
        r = await page.evaluate("async () => (await import('./src/codex.js')).entries().find(e => e.id === 'veh-tank').bars.map(b => [b.label, b.w > 0 && b.w <= 1])")
        check([x[1] for x in r] == [True] * 4, f'firepower bars against infantry, vehicles, structures and towers, scaled 0–1 ({r})')

        # keyboard
        await page.click('#codex [data-cat="units"]')
        await page.keyboard.press('ArrowDown')
        r1 = await current()
        await page.keyboard.press('ArrowRight')
        r2 = await current()
        await page.keyboard.press('Escape')
        check(r1[1] == 'sq-at' and r2[:2] == ['structures', 'bld-hq'] and not await shown(), f'keyboard: Down moves to the next entry, Right to the next tab, Esc closes ({r1[1]}, {r2[:2]})')

        # controller
        await page.click('#openCodex')

        async def press(i, hold=120):
            await page.evaluate(f'() => {{ window.__pad.buttons[{i}] = {{ pressed: true, touched: true, value: 1 }} }}')
            await page.wait_for_timeout(hold)
            await page.evaluate(f'() => {{ window.__pad.buttons[{i}] = {{ pressed: false, touched: false, value: 0 }} }}')
            await page.wait_for_timeout(120)
        await press(LEFT)
        r1 = await current()
        await press(DOWN); await press(DOWN); await press(UP)
        r2 = await current()
        await press(B)
        check(r1[0] == 'units' and r2[1] == 'sq-at' and not await shown(), f'controller: the d-pad moves through tabs and entries, B closes ({r1[0]}, {r2[1]})')
        check(await page.evaluate("() => document.querySelector('#start') && !document.querySelector('#start').classList.contains('gone') && !window.__spearpoint.started"), 'closing it from the start screen leaves the start screen as it was')

        # in a match: the command card's "?" opens the selected squad's entry and pauses until it's closed
        await page.click('#deploy')
        await page.wait_for_function('() => window.__spearpoint.started')
        await page.evaluate("async () => { const G = window.__spearpoint; const s = G.squads.find(q => q.team === 0 && q.type === 'rifle'); (await import('./src/input.js')).selectSquad(s); }")
        await page.wait_for_selector('#card .info', timeout=3000)
        await page.dispatch_event('#card .info', 'pointerdown')
        await page.wait_for_timeout(200)
        r = await current()
        paused = await page.evaluate('() => window.__spearpoint.paused')
        check(await shown() and r[1] == 'sq-rifle' and paused, f'the card\'s "?" opens the rifle squad\'s entry and pauses the match ({r[1]}, paused {paused})')
        await page.click('#cxClose')
        await page.wait_for_timeout(250)
        r = await page.evaluate("() => [window.__spearpoint.paused, document.querySelector('#settings').classList.contains('gone')]")
        check(r == [False, True], f'closing it resumes the match ({r})')
        await page.evaluate("() => { const G = window.__spearpoint; G.squads.forEach(s => s.sel = false); G.selB = G.buildings.find(b => b.team === 0 && b.type === 'barracks'); }")
        await page.wait_for_function("() => document.querySelector('#card .info') && document.querySelector('#card .info').dataset.codex === 'bld-barracks'", timeout=3000)
        await page.dispatch_event('#card .info', 'pointerdown')
        await page.wait_for_timeout(200)
        r = await current()
        check(r[:2] == ['structures', 'bld-barracks'], f'a selected structure\'s "?" opens its entry ({r[:2]})')
        await page.keyboard.press('Escape')
        await page.wait_for_timeout(250)

        # from the pause panel: Esc goes back to it, still paused
        await page.keyboard.press('KeyP')
        await page.wait_for_function("() => !document.querySelector('#settings').classList.contains('gone')")
        await page.click('#setCodex')
        await page.keyboard.press('Escape')
        await page.wait_for_timeout(250)
        r = await page.evaluate("() => [window.__spearpoint.paused, document.querySelector('#settings').classList.contains('gone'), document.querySelector('#codex').classList.contains('gone')]")
        check(r == [True, False, True], f'from the pause panel, Esc returns to it, still paused ({r})')
        check(not errors, f'no page errors ({errors[:3]})')
        await browser.close()

        # phone
        browser, page, errors = await open_game(p, '', w=900, h=420, touch=True)
        await page.click('#openCodex')
        r = await page.evaluate("() => { const c = document.querySelector('#codex'), d = document.querySelector('#codex .card'); return [c.scrollWidth <= c.clientWidth + 1, Math.round(d.getBoundingClientRect().width), document.querySelectorAll('#codex .cxnav button').length]; }")
        check(r[0] and r[1] <= 880 and r[2] == 8, f'on a 900×420 phone it fits the width, entries in a wrapped row ({r})')
        check(not errors, f'no page errors on the phone ({errors[:3]})')
        await browser.close()

    print(f'\n{"FAILED" if failures else "CODEX PASSED"}: {len(failures)} failure(s)')
    sys.exit(1 if failures else 0)


asyncio.run(main())
