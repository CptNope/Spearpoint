"""Map links and map files test (ADR 0052).

A map survives the link round trip exactly, and the shipped maps' links stay under 20 KB; a damaged link is refused with
a reason. A play link opens the game on its map (the address becomes ?map=custom:<id> and a copy joins your maps, so a
reload keeps it); a bad link says why on the start screen. The editor's Share builds a play link and an editor link
(refused while the map check has errors), and the editor link opens the map in the editor. Load map file on the start
screen plays a map sent as a file.

Run:  python3 tests/links_test.py
"""
import asyncio
import json
import os
import sys
import tempfile

from playwright.async_api import async_playwright

from harness import open_game

ED = dict(page_file='editor.html', ready='() => !!(window.__editor && window.__editor.S)')


async def main():
    failures = []

    def check(cond, msg):
        print(('  ok   ' if cond else '  FAIL ') + msg)
        if not cond:
            failures.append(msg)

    async with async_playwright() as p:
        browser, page, errors = await open_game(p, '')
        r = await page.evaluate("""async () => { const c = await import('./src/config.js'), md = await import('./src/mapdata.js'), out = {};
          for (const [k, m] of Object.entries(c.BUILTIN_MAPS)) { const code = await md.encodeLink(m), back = await md.decodeLink(code);
            out[k] = { len: code.length, same: back.heights === m.heights && JSON.stringify({ ...back, heights: 0 }) === JSON.stringify({ ...m, heights: 0, key: undefined }) }; }   // a link leaves out the shipped map's key
          let bad = null; try { await md.decodeLink((await md.encodeLink(c.BUILTIN_MAPS.river)).slice(0, 3000)); } catch (e) { bad = e.message; }
          let alien = null; try { await md.decodeLink('hello'); } catch (e) { alien = e.message; }
          // a river with its own name and a raised spot, for the link below
          const H = md.unpackHeights(c.BUILTIN_MAPS.river.heights, 111 * 111); H[60 * 111 + 30] += 7;
          window.__code = await md.encodeLink({ ...c.BUILTIN_MAPS.river, name: 'Linked river', heights: md.packHeights(H) });
          return { out, bad, alien, code: window.__code }; }""")
        check(all(v['same'] for v in r['out'].values()), f'every shipped map survives the link round trip exactly ({ {k: v["same"] for k, v in r["out"].items()} })')
        check(all(v['len'] < 20000 for v in r['out'].values()), f'and its link is under 20 KB ({ {k: v["len"] for k, v in r["out"].items()} } characters)')
        check(r['bad'] and 'cut short' in r['bad'] or 'damaged' in (r['bad'] or ''), f'a link cut short is refused with a reason ({r["bad"]!r})')
        check(r['alien'] and 'isn\'t a Spearpoint map link' in r['alien'], f'something that isn\'t a map link is refused ({r["alien"]!r})')
        code = r['code']
        probe = (30 * 4 - 220, 60 * 4 - 220)

        # a play link opens the game on its map, keeps a copy, and survives a reload
        await page.goto(page.url.split('?')[0].split('#')[0] + '#map=' + code)
        await page.reload()   # only the #fragment changed, which doesn't load the page by itself
        await page.wait_for_function('() => window.__spearpoint && window.__spearpointDebug', timeout=30000)
        q = f"""async () => {{ const c = await import('./src/config.js'), w = await import('./src/world.js');
          return {{ key: c.MAP_KEY, name: c.MAP.name, h: w.hgt({probe[0]}, {probe[1]}), url: location.search + location.hash, note: document.querySelector('#linkNote').textContent,
            kept: Object.values(JSON.parse(localStorage.getItem(c.CUSTOM_MAPS_KEY) || '{{}}')).filter(m => m.name === 'Linked river').length }}; }}"""
        r = await page.evaluate(q)
        check(r['name'] == 'Linked river' and r['key'].startswith('custom:l'), f'a play link opens the game on its map ({r["name"]}, {r["key"]})')
        base = await page.evaluate(f"async () => {{ const md = await import('./src/mapdata.js'), c = await import('./src/config.js'); return md.unpackHeights(c.BUILTIN_MAPS.river.heights, 111 * 111)[60 * 111 + 30]; }}")
        check(abs(r['h'] - base - 7) < 0.01, f'with its own terrain (the raised spot is {r["h"] - base:.2f} m up)')
        check(r['url'] == f'?map={r["key"]}', f'the address becomes ?map={r["key"]}, without the long code ({r["url"]})')
        check(r['kept'] == 1 and 'from a link' in r['note'], f'a copy joins your maps, and the start screen says so ({r["note"]!r})')
        h1 = r['h']
        await page.reload()
        await page.wait_for_function('() => window.__spearpoint && window.__spearpointDebug', timeout=30000)
        r = await page.evaluate(q)
        check(r['name'] == 'Linked river' and abs(r['h'] - h1) < 1e-6 and r['kept'] == 1, f'after a reload it\'s the same map, kept once ({r["name"]})')
        await page.goto(page.url.split('?')[0] + '?again=1#map=' + code)
        await page.wait_for_function('() => window.__spearpoint && window.__spearpointDebug', timeout=30000)
        r = await page.evaluate(q)
        check(r['kept'] == 1, 'opening the same link again doesn\'t make a second copy')

        # a bad link: the start screen says why, and the game falls back to a map of its own
        await page.goto(page.url.split('?')[0] + '?bad=1#map=S1notreallyamap')
        await page.wait_for_function('() => window.__spearpoint && window.__spearpointDebug', timeout=30000)
        r = await page.evaluate("async () => [(await import('./src/config.js')).MAP.name, document.querySelector('#linkNote').textContent]")
        check('couldn\'t be opened' in r[1] and r[0] != 'Linked river', f'a damaged link: the start screen says why, and another map loads ({r})')
        check(not errors, f'links: no page errors ({errors[:3]})')

        # load map file: a map sent as a file plays from the start screen
        tmp = tempfile.mkdtemp()
        m = await page.evaluate("async () => { const c = await import('./src/config.js'); return { ...c.BUILTIN_MAPS.pass, name: 'Pass from a file' }; }")
        good, bad = os.path.join(tmp, 'pass.json'), os.path.join(tmp, 'bad.json')
        json.dump(m, open(good, 'w')); json.dump({**m, 'bases': []}, open(bad, 'w'))
        await page.set_input_files('#loadMapFile', bad)
        await page.wait_for_function("() => /can't be played/.test(document.querySelector('#linkNote').textContent)", timeout=5000)
        check(True, 'Load map file: a broken file is refused with the reason')
        async with page.expect_navigation():
            await page.set_input_files('#loadMapFile', good)
        await page.wait_for_function('() => window.__spearpoint && window.__spearpointDebug', timeout=30000)
        r = await page.evaluate("async () => [(await import('./src/config.js')).MAP.name, location.search]")
        check(r[0] == 'Pass from a file' and r[1].startswith('?map=custom:f'), f'Load map file: the game opens on the map ({r})')
        check(not errors, f'map files: no page errors ({errors[:3]})')
        await browser.close()

        # the editor: Share builds the links (not while the map check has errors); an editor link opens the map there
        browser, page, errors = await open_game(p, '?map=valley', **ED)
        await page.evaluate("() => { const { S, E } = window.__editor; E.toggleMirror(S, false); E.snapshot(S); for (let a = 0; a < 6.3; a += 0.05) E.brush(S, 'cliff', Math.cos(a) * 40, 170 + Math.sin(a) * 40, 3, 1, 0.1); }   // base 2 walled in")
        await page.click('#eShare')
        t = await page.evaluate("() => document.querySelector('#etoast').textContent")
        check('Fix the map check' in t and not await page.evaluate('() => !!window.__lastLinks'), f'Share is refused while the map check has errors ({t!r})')
        await page.evaluate("() => { const { S, E } = window.__editor; E.undo(S); document.querySelector('#eName').value = 'Shared valley'; }")
        await page.click('#eShare')
        await page.wait_for_function('() => !!window.__lastLinks')
        links = await page.evaluate('() => window.__lastLinks')
        body = await page.evaluate("() => document.querySelector('#edlgB').textContent")
        check(links['play'].split('#')[0].endswith('/index.html') and links['edit'].split('#')[0].endswith('/editor.html'), 'Share gives a play link and an editor link')
        check('Discord' in body, 'and says when a link is too long for a Discord message, pointing to the map file')
        await page.goto(links['edit'])
        await page.wait_for_function("() => window.__editor && window.__editor.S && window.__editor.S.m.name === 'Shared valley'", timeout=30000)
        r = await page.evaluate("() => { const S = window.__editor.S; return [S.dirty, S.id, location.hash, document.querySelector('#etoast').textContent]; }")
        check(r[0] and r[1] is None and r[2] == '' and 'from a link' in r[3], f'an editor link opens the map in the editor, unsaved ({r})')
        await page.goto(links['play'])
        await page.wait_for_function('() => window.__spearpoint && window.__spearpointDebug', timeout=30000)
        r = await page.evaluate("async () => (await import('./src/config.js')).MAP.name")
        check(r == 'Shared valley', f'the play link plays it ({r})')
        check(not errors, f'editor sharing: no page errors ({errors[:3]})')
        await browser.close()

    print(f'\n{"FAILED" if failures else "LINKS PASSED"}: {len(failures)} failure(s)')
    sys.exit(1 if failures else 0)


asyncio.run(main())
