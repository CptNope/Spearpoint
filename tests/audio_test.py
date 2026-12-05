"""Soundscape test (v0.6, ADR 0035): engines, ambience, voice lines.

Run:  python3 tests/audio_test.py
"""
import asyncio
import sys

from playwright.async_api import async_playwright

from harness import open_game

JS = 'const G = window.__spearpoint, D = window.__spearpointDebug;'
# record what would be spoken instead of speaking it
FAKE_SPEECH = """
window.__said = [];
Object.defineProperty(window, 'speechSynthesis', { value: { speaking: false, speak(u) { window.__said.push(u.text); }, cancel() {} }, configurable: true });
"""


async def main():
    failures = []

    def check(cond, msg):
        print(('  ok   ' if cond else '  FAIL ') + msg)
        if not cond:
            failures.append(msg)

    async with async_playwright() as p:
        browser, page, errors = await open_game(p, '', init_script=FAKE_SPEECH)
        await page.click('#deploy')
        await page.wait_for_timeout(1500)
        state = "async () => (await import('./src/soundscape.js')).soundState()"
        r = await page.evaluate(state)
        check(r.get('ready') is True and r['wind'] > 0, f'the soundscape starts with the game, wind blowing ({r.get("ready")}, wind {r.get("wind", 0):.3f})')

        # engines: a tank driving past the camera gets a voice, louder and higher than when idle
        await page.evaluate(f"""() => {{ {JS} const t = D.spawnVehicle(0, 'tank', G.cmd.x, G.cmd.z, 0).units[0]; window.TK = t; t.spd = 0; }}""")
        await page.wait_for_timeout(800)
        idle = await page.evaluate(state)
        await page.evaluate("() => { TK.spd = TK.V.speed; window.__spearpoint.frozen = true; }")
        await page.wait_for_timeout(800)
        moving = await page.evaluate(state)
        vi = next((v for v in idle['voices'] if v['type'] == 'tank'), None)
        vm = next((v for v in moving['voices'] if v['type'] == 'tank'), None)
        check(vi is not None and vm is not None, 'a tank near the camera gets an engine voice')
        if vi and vm:
            check(vm['hz'] > vi['hz'] * 1.5 and vm['gain'] > vi['gain'], f'its engine rises in pitch and volume when it moves ({vi["hz"]:.0f} → {vm["hz"]:.0f} Hz, gain {vi["gain"]:.3f} → {vm["gain"]:.3f})')
        # the vehicle you drive always has a voice, even far from where the command camera was
        await page.evaluate(f"() => {{ {JS} G.frozen = false; const a = D.spawnVehicle(0, 'apc', 150, 150, 0).units[0]; window.AP = a; D.possess(a); }}")
        await page.wait_for_timeout(1500)
        r = await page.evaluate(state)
        check(any(v['type'] == 'apc' and v['mine'] for v in r['voices']), 'the vehicle you drive always gets an engine voice')
        await page.keyboard.press('Tab')
        await page.wait_for_timeout(800)

        # distant battle: shooting anywhere raises the rumble, and it fades again
        await page.evaluate("() => { window.__spearpoint.frozen = true; }")   # no live fighting while we measure
        quiet = (await page.evaluate(state))['rumble']
        await page.evaluate("async () => { const fx = await import('./src/fx.js'); for (let i = 0; i < 12; i++) fx.sound(null, 'cannon'); }")
        await page.wait_for_timeout(1200)
        loud = (await page.evaluate(state))['rumble']
        check(loud > quiet + 0.1, f'shooting raises the distant-battle rumble ({quiet:.3f} → {loud:.3f})')
        await page.wait_for_timeout(9000)
        later = (await page.evaluate(state))['rumble']
        check(later < loud * 0.5, f'and it dies down when the shooting stops ({loud:.3f} → {later:.3f})')

        # voice lines: a unit ready, a structure under attack (urgent), and no repeats within the throttle
        await page.evaluate(f"""async () => {{ {JS} const ent = await import('./src/entities.js'); const br = G.buildings.find(b => b.team === 0 && b.type === 'barracks');
          ent.damage(br, 10, null); ent.damage(br, 10, null); br.warned = -99; ent.damage(br, 10, null); }}""")
        said = await page.evaluate("() => window.__said")
        check(said.count('Base under attack') == 1, f'a structure under attack says "Base under attack", once within 20 s ({said})')
        await page.evaluate(f"""async () => {{ {JS} const sim = await import('./src/sim.js'); const br = G.buildings.find(b => b.team === 0 && b.type === 'barracks');
          G.players[0].credits = 5000; G.frozen = true; sim.enqueue(br, 'squad', 'rifle'); D.step(0.05, 400); }}""")
        said = await page.evaluate("() => window.__said")
        check('Unit ready' in said, f'a finished squad says "Unit ready" ({said})')
        # muting silences the layers; the voice toggle in settings stops the lines
        await page.evaluate("() => { window.__spearpoint.muted = true; window.__spearpoint.frozen = false; }")
        await page.wait_for_timeout(1500)
        r = await page.evaluate(state)
        check(r['wind'] < 0.01 and all(v['gain'] < 0.01 for v in r['voices']), f'muting silences wind and engines (wind {r["wind"]:.4f})')
        await page.evaluate("async () => { window.__spearpoint.muted = false; const s = await import('./src/settings.js'); s.set('voice', false); s.set('ambience', 0.2); }")
        await page.wait_for_timeout(300)
        r = await page.evaluate(f"""async () => {{ {JS} const ent = await import('./src/entities.js'); const n = window.__said.length; const hq = G.buildings.find(b => b.team === 0 && b.type === 'hq'); ent.damage(hq, 5, null);
          return [window.__said.length - n, (await import('./src/soundscape.js')).soundState().amb]; }}""")
        check(r[0] == 0 and abs(r[1] - 0.2) < 0.01, f'turning voice off stops the lines, and the ambience slider sets that layer ({r})')
        await page.evaluate("async () => (await import('./src/settings.js')).reset()")

        check(not errors, 'no console errors' + (f': {errors[:3]}' if errors else ''))
        await browser.close()
    print('\nAUDIO ' + ('PASSED' if not failures else f'FAILED ({len(failures)})'))
    sys.exit(1 if failures else 0)


asyncio.run(main())
