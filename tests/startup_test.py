"""Startup test: a page that can't start says why, and an embedded game stays quiet.

Run:  python3 tests/startup_test.py

Checks:
  - opened straight from a folder (file://), the game and the map editor say how to run them, at once
  - when the scripts can't be fetched, the message says to check the connection
  - in a frame that doesn't allow pointer lock, clicking in the field asks for it once, not on every click
"""
import asyncio
import os
import sys

from playwright.async_api import async_playwright

from harness import BASE, CHROME, ROOT, THREE

ARGS = ['--use-gl=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist']
SHOWN = "() => getComputedStyle(document.getElementById('err')).display !== 'none'"


async def main():
    failures = []

    def check(cond, msg):
        print(('  ok   ' if cond else '  FAIL ') + msg)
        if not cond:
            failures.append(msg)

    async with async_playwright() as p:
        browser = await (p.chromium.launch(executable_path=CHROME, args=ARGS) if CHROME else p.chromium.launch(args=ARGS))

        async def new_page(block=None):
            context = await browser.new_context(viewport={'width': 1280, 'height': 720})

            async def route(r):
                url = r.request.url
                if block and block in url:
                    return await r.abort()
                if url == BASE + 'frame':
                    return await r.fulfill(content_type='text/html', body='<body style="margin:0"><iframe sandbox="allow-scripts allow-same-origin" src="/index.html" width="1280" height="720" style="border:0"></iframe>')
                if 'three@0.160.0' in url and THREE:
                    return await r.fulfill(path=THREE, content_type='application/javascript')
                if url.startswith(BASE):
                    path = os.path.join(ROOT, url[len(BASE):].split('?')[0])
                    if os.path.isfile(path):
                        return await (r.fulfill(path=path, content_type='application/javascript') if path.endswith('.js') else r.fulfill(path=path))
                    return await r.fulfill(status=404, body='')
                if url.startswith('file:') or 'three@0.160.0' in url:
                    return await r.continue_()
                await r.abort()
            await context.route('**/*', route)
            return await context.new_page()

        for page_file in ('index.html', 'editor.html'):
            page = await new_page()
            await page.goto('file://' + os.path.join(ROOT, page_file))
            await page.wait_for_timeout(1500)
            text = await page.inner_text('#err') if await page.evaluate(SHOWN) else ''
            check('npx serve' in text, f'{page_file} opened from a folder says how to run it')
            await page.context.close()

        page = await new_page(block='src/sim.js')
        await page.goto(BASE + 'index.html')
        await page.wait_for_timeout(1500)
        text = await page.inner_text('#err') if await page.evaluate(SHOWN) else ''
        check('Check your connection' in text, 'a script that cannot be fetched is reported straight away')
        await page.context.close()

        page = await new_page()
        refused = []
        page.on('console', lambda m: refused.append(m.text) if 'pointer lock' in m.text.lower() else None)
        await page.goto(BASE + 'frame')
        frame = page.frames[1]
        await frame.wait_for_function('() => !!window.__spearpoint', timeout=30000)
        check(not await frame.evaluate(SHOWN), 'a page that starts normally shows no message')
        await frame.click('#deploy')
        await frame.evaluate("() => { const G = window.__spearpoint; window.__spearpointDebug.possess(G.units.find(u => u.alive && u.team === 0 && u.type === 'rifle')); }")
        await page.wait_for_timeout(1500)
        for _ in range(4):
            await page.mouse.click(640, 250)
            await page.wait_for_timeout(400)
        check(len(refused) == 1, f'a frame without pointer lock logs one refusal, not one per click (got {len(refused)})')
        check(await frame.evaluate("() => window.__spearpoint.mode !== 'cmd'"), 'and the game plays on')
        await browser.close()

    print(f'\nSTARTUP {"PASSED" if not failures else "FAILED"}: {len(failures)} failure(s)')
    sys.exit(1 if failures else 0)


asyncio.run(main())
