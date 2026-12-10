"""Shared Playwright harness for Spearpoint's browser tests.

Serves the repository straight from disk through Playwright request routing
(no web server needed) under http://spearpoint.test/.

Environment variables:
  SPEARPOINT_THREE   path to a local three.module.js (0.160.0); if unset, the CDN is used
  SPEARPOINT_CHROME  path to a Chrome/Chromium binary; if unset, Playwright's bundled Chromium
"""
import mimetypes
import os

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
BASE = 'http://spearpoint.test/'
THREE = os.environ.get('SPEARPOINT_THREE')
CHROME = os.environ.get('SPEARPOINT_CHROME')
IGNORED = ('ERR_FAILED', 'ERR_NAME_NOT_RESOLVED', 'fonts.g')  # blocked web fonts are not failures


async def open_game(p, query='', w=1280, h=720, touch=False, init_script=None, page_file='index.html', ready='() => !!window.__spearpoint'):
    """Launch a browser, open index.html (or page_file) with an optional query string, return (browser, page, errors).
    touch=True gives the page a touchscreen; init_script runs before the game loads (for example a fake gamepad)."""
    args = ['--use-gl=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist']
    browser = await p.chromium.launch(executable_path=CHROME, args=args) if CHROME else await p.chromium.launch(args=args)
    context = await browser.new_context(viewport={'width': w, 'height': h}, has_touch=touch)
    if init_script:
        await context.add_init_script(init_script)
    page = await context.new_page()
    errors = []
    page.on('pageerror', lambda e: errors.append('PAGEERROR ' + str(e)))
    page.on('console', lambda m: errors.append('console: ' + m.text) if m.type == 'error' and not any(x in m.text for x in IGNORED) else None)

    async def route(r):
        url = r.request.url
        if 'three@0.160.0' in url and THREE:
            return await r.fulfill(path=THREE, content_type='application/javascript')
        if url.startswith(BASE):
            path = os.path.join(ROOT, url[len(BASE):].split('?')[0] or 'index.html')
            if os.path.isfile(path):
                ctype = 'application/javascript' if path.endswith(('.js', '.mjs')) else (mimetypes.guess_type(path)[0] or 'text/plain')
                return await r.fulfill(path=path, content_type=ctype)
            return await r.fulfill(status=404, body='not found')
        if 'cdn.jsdelivr.net' in url and not THREE:
            return await r.continue_()
        await r.abort()   # fonts and anything else external

    await context.route('**/*', route)   # every tab in the context (tests open a second editor tab)
    await page.goto(BASE + page_file + query)
    await page.wait_for_function(ready, timeout=60000)
    return browser, page, errors


STATE_JS = """() => { const G = window.__spearpoint;
  const b = t => G.buildings.filter(x => x.alive && x.team === t).map(x => x.type.slice(0, 2) + (x.lvl > 1 ? x.lvl : '') + (x.built < 1 ? '*' : '')).join(' ');
  const u = t => { const a = G.units.filter(x => x.alive && x.team === t); return `${a.filter(x => x.kind === 'inf').length}inf ${a.filter(x => x.type === 'harvester').length}harv ${a.filter(x => x.type === 'tank').length}tank ${a.filter(x => x.type === 'scout').length}scout`; };
  return { time: Math.round(G.time), credits: G.players.map(p => Math.round(p.credits)), mined: G.players.map(p => Math.round(p.mined)),
           blue: b(0), red: b(1), blueArmy: u(0), redArmy: u(1), research: G.players.map(p => Object.keys(p.research)),
           over: G.over, defeated: G.players.map(p => p.defeated) }; }"""
