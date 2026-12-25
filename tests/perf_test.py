"""Rendering cost test (v0.6, ADR 0034): instanced units.

Run:  python3 tests/perf_test.py
"""
import asyncio
import sys

from playwright.async_api import async_playwright

from harness import open_game

JS = 'const G = window.__spearpoint, D = window.__spearpointDebug;'


async def main():
    failures = []

    def check(cond, msg):
        print(('  ok   ' if cond else '  FAIL ') + msg)
        if not cond:
            failures.append(msg)

    async with async_playwright() as p:
        browser, page, errors = await open_game(p, '')
        await page.click('#deploy')
        await page.wait_for_timeout(1000)
        frame = "() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))"
        # both armies at the population cap, in view
        r = await page.evaluate(f"""async () => {{ {JS} const e = await import('./src/engine.js'); G.auto = true;
          for (let i = 0; i < 14; i++) {{ D.spawnSquad(0, 'rifle', -60 + (i % 7) * 18, -40 + Math.floor(i / 7) * 18, 0); D.spawnSquad(1, 'rifle', -60 + (i % 7) * 18, 10 + Math.floor(i / 7) * 18, 3.14); }}
          for (let i = 0; i < 4; i++) {{ D.spawnVehicle(0, 'tank', -50 + i * 20, -70, 0); D.spawnVehicle(1, 'apc', -50 + i * 20, 45, 3.14); }}
          Object.assign(G.cmd, {{ x: 0, z: -10, yaw: 0, dist: 140 }}); G.frozen = true;
          await ({frame})(); return [e.renderer.info.render.calls, G.units.filter(u => u.alive).length]; }}""")
        check(r[0] < 400, f'{r[1]} units on the field draw in {r[0]} draw calls (target: under 400)')
        # exactly the visible soldiers are drawn: one body instance each
        r = await page.evaluate(f"""async () => {{ {JS} const m = await import('./src/models.js'), I = await import('./src/instancing.js');
          await ({frame})(); const vis = t => G.units.filter(u => u.alive && u.kind === 'inf' && u.team === t && u.m.g.visible).length;
          const drawn = t => ['rifle', 'marksman', 'engineer'].reduce((n, r) => n + I.drawnOf(m.bodyGeo(t, r)), 0);
          return [drawn(0), vis(0), drawn(1), vis(1)]; }}""")
        check(r[0] == r[1] and r[2] == r[3], f'one body is drawn per visible soldier (blue {r[0]} of {r[1]}, red {r[2]} of {r[3]})')
        # hidden units aren't drawn: enemy soldiers out of sight, and passengers in an APC
        r = await page.evaluate(f"""async () => {{ {JS} const m = await import('./src/models.js'), I = await import('./src/instancing.js'), ent = await import('./src/entities.js');
          G.auto = false; D.step(0.05, 8); await ({frame})(); const drawn = t => ['rifle', 'marksman', 'engineer'].reduce((n, r) => n + I.drawnOf(m.bodyGeo(t, r)), 0), red = drawn(1), seenRed = G.units.filter(u => u.kind === 'inf' && u.team === 1 && (u.alive ? u.seen : u.m.g.visible)).length;   // the fallen stay where they fell, drawn if they were seen
          const before = drawn(0); const a = D.spawnVehicle(0, 'apc', 0, -100, 0).units[0]; const s = G.squads.find(q => q.team === 0 && q.type === 'rifle' && !q.inApc);
          ent.board(s, a); await ({frame})(); return [red, seenRed, before - drawn(0)]; }}""")
        check(r[0] == r[1], f"enemy soldiers out of sight aren't drawn ({r[0]} drawn, {r[1]} seen)")
        check(r[2] == 6, f'a squad that boards an APC stops being drawn ({r[2]} fewer)')
        # a destroyed vehicle becomes a darkened wreck outside the pools
        r = await page.evaluate(f"""async () => {{ {JS} const ent = await import('./src/entities.js'); const t = G.units.find(u => u.alive && u.type === 'tank'); window.T = t;
          ent.kill(t); G.frozen = false; await new Promise(r => setTimeout(r, 600)); G.frozen = true;
          let meshes = 0, dark = 0; t.m.g.traverse(o => {{ if (o.isMesh && o.visible) {{ meshes++; if (o.material.color && o.material.color.r < 0.5) dark++; }} }});
          return [meshes, dark, t.m.g.userData.parts.length]; }}""")
        check(r[0] > 0 and r[1] == r[0] and r[2] == 0, f'a destroyed tank leaves the instance pools as a darkened wreck (meshes, dark, still pooled: {r})')

        # structures share pools too (ADR 0056): two full bases with walls, shadow passes included
        r = await page.evaluate(f"""async () => {{ {JS} const R = (await import('./src/engine.js')).renderer; R.info.autoReset = false; G.auto = true; G.frozen = true;
          const T = ['power', 'power', 'refinery', 'barracks', 'factory', 'armory', 'gtower', 'gtower', 'ctower', 'gate'];
          for (const t of [0, 1]) {{ T.forEach((ty, i) => D.placeBuilding(t, ty, (i % 5) * 22 - 44, (t ? 40 : -60) + Math.floor(i / 5) * 20, true)); for (let i = 0; i < 40; i++) D.placeBuilding(t, 'wall', i * 2 - 40, t ? 85 : -85, true); }}
          Object.assign(G.cmd, {{ x: 0, z: 0, yaw: 0, dist: 140 }}); await ({frame})(); const a = R.info.render.calls; await new Promise(r => requestAnimationFrame(r)); return [R.info.render.calls - a, G.buildings.length]; }}""")
        check(r[0] < 200, f'{r[1]} structures and both armies draw in {r[0]} draw calls, shadows included (target: under 200)')
        # detailed models (ADR 0057) replace the built ones in the same pools
        r = await page.evaluate(f"""async () => {{ {JS} const res = await D.artReady; const I = await import('./src/instancing.js'); return [res.filter(x => x.status === 'fulfilled').length, res.length, ['tankhull_0', 'tankturret_0', 'tankgun_0', ...['hq', 'power', 'refinery', 'barracks', 'factory', 'armory', 'gtower', 'gtowerhead', 'ctower', 'ctowerhead', 'wall', 'gate', 'gatedoor'].flatMap(n => [n + '_0', n + '_1'])].filter(n => !I.skinned(n))]; }}""")
        check(r[0] == r[1] and not r[2], f'all {r[1]} detailed models load and replace their parts, both teams (loaded {r[0]}, parts still built: {r[2]})')

        # soldiers far from the camera are drawn with a lighter copy (ADR 0058): same army, close and far
        r = await page.evaluate(f"""async () => {{ {JS} const R = (await import('./src/engine.js')).renderer, tris = async dist => {{ G.cmd.dist = dist; await ({frame})(); await ({frame})(); const a = R.info.render.triangles; await new Promise(r => requestAnimationFrame(r)); return R.info.render.triangles - a; }};
          Object.assign(G.cmd, {{ x: 0, z: 0 }}); G.camSnap = true; const far = await tris(150), I = await import('./src/instancing.js'); return [far, I.stats().drawn]; }}""")
        check(r[0] < 420000, f'the whole scene from the command view: {r[0]:,} triangles, shadows included (target: under 420,000)')

        # scenery (ADR 0060): detailed, lighter far away, and left out when the camera looks elsewhere
        r = await page.evaluate(f"""async () => {{ {JS} const w = await import('./src/world.js'), sum = () => {{ const s = D.sceneryStats(); return Object.fromEntries(Object.entries(s).map(([k, v]) => [k, [v.near, v.far, v.items, v.art]])); }};
          const t = w.trees.reduce((a, b) => Math.hypot(b.x, b.z) < Math.hypot(a.x, a.z) ? b : a), y = D.groundY(t.x, t.z), look = async (pos, at) => {{ G.photo = {{ pos, look: at, fov: 55, shadow: 60 }}; await ({frame})(); return sum(); }};
          const close = await look([t.x + 12, y + 4, t.z], [t.x, y + 3, t.z]), up = await look([t.x + 12, y + 40, t.z], [t.x + 12.1, y + 400, t.z]);
          const f = w.ORE[0], full = f.amt; f.amt = 0; w.updateOre(f); const mined = await look([f.x, w.groundY(f.x, f.z) + 30, f.z - 1], [f.x, w.groundY(f.x, f.z), f.z]); f.amt = full; w.updateOre(f); const grown = await look([f.x, w.groundY(f.x, f.z) + 30, f.z - 1], [f.x, w.groundY(f.x, f.z), f.z]);
          G.photo = null; return {{ close, up, mined: mined.ore, grown: grown.ore }}; }}""")
        check(all(v[3] for v in r['close'].values()) and r['close']['tree'][0] >= 1 and r['close']['tree'][0] + r['close']['tree'][1] <= r['close']['tree'][2], f"detailed scenery near the camera ({r['close']['tree'][0]} trees close, {r['close']['tree'][1]} far, of {r['close']['tree'][2]})")
        check(sum(v[0] + v[1] for v in r['up'].values()) == 0, f"nothing is drawn when the camera looks at the sky ({r['up']})")
        check(sum(r['mined'][:2]) < sum(r['grown'][:2]), f"ore disappears as it's mined and comes back ({sum(r['mined'][:2])} crystals against {sum(r['grown'][:2])})")

        # the ground (ADR 0061): its textures are in, they average out so the map's colours stay true, and the land beyond starts on the map's own edge
        r = await page.evaluate(f"""async () => {{ {JS} const g = await import('./src/ground.js'), before = await g.groundReady, on = await g.setGround(true);
          const img = await createImageBitmap(await (await fetch('assets/ground.webp')).blob()), c = document.createElement('canvas'); c.width = 512; c.height = 3072; const x = c.getContext('2d'); x.drawImage(img, 0, 0);
          const mean = [0, 1, 2, 3, 4, 5].map(k => {{ const d = x.getImageData(0, k * 512, 512, 512).data; let s = 0; for (let i = 0; i < d.length; i += 4) s += ((d[i + 1] / 255 + 0.055) / 1.055) ** 2.4; return +(s / (d.length / 4)).toFixed(3); }});
          const tr = await import('./src/terrain.js'), T2 = tr.makeTerrain((await import('./src/config.js')).MAP), p = tr.outerMesh(T2).geometry.attributes.position; let gap = 0; for (let i = 0; i < T2.SEG * 4; i++) gap = Math.max(gap, Math.abs(p.getY(i) - T2.hgt(p.getX(i), p.getZ(i)))); return [on, mean, gap]; }}""")
        check(r[0] and all(abs(m - 0.22) < 0.012 for m in r[1]), f'the ground is textured, and each texture averages the grey the shader expects ({r[1]}, target 0.22)')
        check(r[2] < 0.01, f'the land beyond the map meets its edge (largest gap {r[2]:.4f} m)')

        # bridges (ADR 0063): what's drawn under your feet is where the deck is, and nothing on it stands in the way
        r = await page.evaluate("""async () => { const { THREE } = await import('./src/engine.js'), tr = await import('./src/terrain.js'), br = await import('./src/bridges.js'), T = tr.makeTerrain((await import('./src/maps/river.js')).default), m = br.bridgesMesh(T), b = T.BRIDGES[0], ray = new THREE.Raycaster();
          m.updateMatrixWorld(); let low = 9, high = -9, gaps = 0, n = 0; for (let t = 1; t < b.L - 1; t += 0.37) for (let d = -b.w + 0.4; d <= b.w - 0.4; d += 0.6) { const x = b.x0 + d * b.uz + t * b.ux, z = b.z0 - d * b.ux + t * b.uz, y = T.deckY(b, x, z); ray.set(new THREE.Vector3(x, y + 5, z), new THREE.Vector3(0, -1, 0)); const h = ray.intersectObject(m)[0]; n++; if (!h || h.point.y < y - 0.04) { gaps++; continue; } low = Math.min(low, h.point.y - y); high = Math.max(high, h.point.y - y); }
          return [low, high, gaps / n, m.geometry.attributes.position.count / 3]; }""")
        check(r[0] > -0.05 and r[1] < 0.05 and r[2] < 0.2, f'a bridge is drawn where units walk, with nothing standing in the way (boards {r[0] * 100:.1f} to {r[1] * 100:.1f} cm off the deck, {r[2]:.0%} of it gaps, {r[3]:.0f} triangles for two bridges)')

        # smoke, fire and dust (ADR 0059): any amount is one draw call, and there's a limit to how many are kept
        r = await page.evaluate(f"""async () => {{ {JS} const e = await import('./src/engine.js'), fx = await import('./src/fx.js'), P = await import('./src/puffs.js'), R = e.renderer; const loaded = await P.sheetReady;
          const calls = async () => {{ await ({frame})(); const a = R.info.render.calls; await new Promise(r => requestAnimationFrame(r)); return R.info.render.calls - a; }};
          fx.updateFx(400); fx.updateFx(0); const calm = await calls(); for (let i = 0; i < 60; i++) fx.explosion(e.V(i * 2 - 60, D.groundY(i * 2 - 60, 0) + 0.3, (i % 5) * 6), 1.4, ['', 'fuel', 'bld'][i % 3]);
          fx.updateFx(0.05); const n = D.fxStats().puffs, busy = await calls(); let t = performance.now(); for (let i = 0; i < 60; i++) fx.updateFx(0.0005); t = (performance.now() - t) / 60;
          fx.updateFx(30); return [loaded, calm, busy, n, P.PMAX, D.fxStats().puffs, +t.toFixed(2)]; }}""")
        check(r[0] and r[3] <= r[4] and r[5] == 0 and r[2] - r[1] <= 5, f'60 explosions at once: {r[3]} puffs (limit {r[4]}), {r[2] - r[1]} more draw calls, {r[6]} ms a frame to move and sort; all gone afterwards')

        check(not errors, 'no console errors' + (f': {errors[:3]}' if errors else ''))
        await browser.close()
    print('\nPERF ' + ('PASSED' if not failures else f'FAILED ({len(failures)})'))
    sys.exit(1 if failures else 0)


asyncio.run(main())
