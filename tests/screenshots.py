"""Regenerates the screenshots in docs/img/.

Run:  python3 tests/screenshots.py            (all images, about 3-5 minutes)
      python3 tests/screenshots.py staged     (only the staged scenes, about 2 minutes; also lineups, fight, cover, touch, live)

Two kinds of image:
- Staged scenes: a fresh match is frozen, units are placed by hand through window.__spearpointDebug,
  and the world is advanced in fixed frames with step(), so the same shot comes out every run:
  hero, soldiers, vehicles, firefight, third-person, first-person, tank, cover and gameplay.gif.
- Live match: an AI-vs-AI match at 16x speed for the command-view shots: base, map, build.
Plus touch-command and touch-field on a phone-sized 900x420 touch screen.
G.frozen stops the world without showing the pause label; G.photo places a free camera.
"""
import asyncio
import os
import shutil
import subprocess
import sys
import tempfile

from playwright.async_api import async_playwright

from harness import ROOT, open_game

OUT = os.path.join(ROOT, 'docs', 'img')
G = 'window.__spearpoint'
JS = 'const G = window.__spearpoint, D = window.__spearpointDebug;'
NO_HUD = '.hud,#ov{display:none!important}'
HUD_ONLY = '#lockhint{display:none!important}'

# place a unit by hand, standing still, facing heading h
PUT = JS + """ window.put = (u, x, z, h) => { u.p.x = x; u.p.z = z; u.p.y = D.groundY(x, z); u.h = u.th = h; u.spd = u.vel = 0; u.aimPitch = 0; u.seen = true; };
window.markers = on => D.POINTS.forEach(q => { q.label.visible = q.pole.visible = q.flag.visible = q.ring.visible = q.disc.visible = on; });
window.hideRest = keep => { for (const u of G.units) if (!keep.includes(u)) { u.p.x = 900; u.p.z = 900; u.m.g.visible = false; } };"""


async def shot(page, name, hud=True):
    await page.evaluate('() => { window.__spearpoint.hurt = 0 }')   # no damage vignette in docs images
    tag = await page.add_style_tag(content=HUD_ONLY if hud else NO_HUD)
    await page.wait_for_timeout(700)
    await page.screenshot(path=os.path.join(OUT, name + '.jpg'), type='jpeg', quality=86)
    await tag.evaluate('t => t.remove()')
    print('wrote', name)


async def step(page, n, dt=1 / 30):
    await page.evaluate(f'() => window.__spearpointDebug.step({dt}, {n})')


async def fresh(p, w=1280, h=720):
    browser, page, errors = await open_game(p, '?ground=1', w, h)
    await page.click('#deploy')
    await page.evaluate('() => window.__spearpointDebug.artReady')   # the detailed models, not the built ones
    await page.evaluate(f'() => {{ {JS} G.frozen = true; document.querySelectorAll("#toasts > *").forEach(t => t.remove()) }}')
    await page.evaluate(f'() => {{ {PUT} }}')
    return browser, page, errors


async def lineups(p):
    """soldiers.jpg: the four infantry roles of each team; vehicles.jpg: harvester, scout car and tank."""
    browser, page, errors = await fresh(p)
    await page.evaluate(f"""() => {{ {JS}
      const roles = ['rifle', 'gunner', 'marksman', 'rocket'], x0 = -60, z0 = 90, cd = [-0.65, 0.76], ra = [cd[1], -cd[0]], dist = 11.5;
      const sq = [D.spawnSquad(0, 'rifle', x0, z0, 0), D.spawnSquad(0, 'at', x0, z0, 0), D.spawnSquad(1, 'rifle', x0, z0, 0), D.spawnSquad(1, 'at', x0, z0, 0)];
      const pick = (team, r) => sq.filter(s => s.team === team).flatMap(s => s.units).find(u => u.type === r && !u.used);
      const row = [];
      roles.forEach(r => {{ const u = pick(0, r); u.used = 1; row.push(u); }});
      roles.slice().reverse().forEach(r => {{ const u = pick(1, r); u.used = 1; row.push(u); }});
      hideRest(row);
      const cx = x0 + cd[0] * dist, cz = z0 + cd[1] * dist;
      row.forEach((u, i) => {{ const o = (i - 3.5) * 1.55 + (i > 3 ? 0.35 : -0.35), x = x0 + ra[0] * o, z = z0 + ra[1] * o;
        put(u, x, z, Math.atan2(cx - x, cz - z) + (i < 4 ? 0.9 : -0.9)); u.flash = 0; D.syncUnit(u, 1); u.m.g.visible = true; }});
      markers(false);
      G.photo = {{ pos: [cx, D.groundY(cx, cz) + 1.1, cz], look: [x0, D.groundY(x0, z0) + 1.0, z0], fov: 38, shadow: 30 }};
    }}""")
    await shot(page, 'soldiers', hud=False)
    await page.evaluate(f"""() => {{ {JS}
      const x0 = -60, z0 = 90, cd = [-0.62, 0.78], ra = [cd[1], -cd[0]], dist = 27;
      const vs = [D.spawnVehicle(0, 'harvester', x0, z0, 0), D.spawnVehicle(0, 'scout', x0, z0, 0), D.spawnVehicle(0, 'tank', x0, z0, 0), D.spawnVehicle(1, 'tank', x0, z0, 0)].map(s => s.units[0]);
      hideRest(vs);
      const cx = x0 + cd[0] * dist, cz = z0 + cd[1] * dist, off = [-12, -4.6, 2.6, 11];
      vs.forEach((u, i) => {{ const x = x0 + ra[0] * off[i], z = z0 + ra[1] * off[i], toCam = Math.atan2(cx - x, cz - z);
        put(u, x, z, toCam + (i < 3 ? 0.75 : -0.9)); u.th = u.h + (i === 2 ? 0.35 : i === 3 ? -0.3 : 0); u.pitch = 0.04; D.syncUnit(u, 0.016); u.m.g.visible = true; }});
      G.photo = {{ pos: [cx, D.groundY(cx, cz) + 3.2, cz], look: [x0, D.groundY(x0, z0) + 1.2, z0], fov: 42, shadow: 50 }};
    }}""")
    await shot(page, 'vehicles', hud=False)
    await browser.close()
    return errors


FIGHT = PUT + """
  // blue advances on the red base: a rifle squad, an AT team and a tank against two rifle squads and a gun tower
  const bR = D.spawnSquad(0, 'rifle', -4, 92, 0), bA = D.spawnSquad(0, 'at', -16, 86, 0.1), bT = D.spawnVehicle(0, 'tank', 10, 88, -0.05);
  const rR = D.spawnSquad(1, 'rifle', 2, 128, Math.PI), rA = D.spawnSquad(1, 'rifle', -16, 134, Math.PI);
  D.placeBuilding(1, 'gtower', 18, 136, true);
  bR.leader.maxhp = bR.leader.hp = 1e6;   // the soldier the camera follows must survive the shoot
  bT.units[0].maxhp = bT.units[0].hp = 1e6;
  for (const s of [bR, bA, bT, rR, rA]) { s.follow = true; for (const u of s.units) { u.p.y = D.groundY(u.p.x, u.p.z); u.seen = true; } }
  for (const s of [rR, rA]) s.hold = { x: s.leader.p.x, z: s.leader.p.z };
  for (const s of [bR, bA]) s.order = { type: 'amove', x: 0, z: 140 };
  window.fight = { bR, bA, bT, rR, rA };
"""
AIM = """(target) => { """ + JS + """ const P = G.P, t = target === 'tower' ? G.buildings.find(b => b.alive && b.team === 1 && b.type === 'gtower') : fight.rR.units.find(u => u.alive) || fight.rA.units.find(u => u.alive);
  if (!P || !t) return; const tp = t.isBuilding ? { x: t.x, y: t.y + 3, z: t.z } : { x: t.p.x, y: t.p.y + 1.3, z: t.p.z };
  const dx = tp.x - P.p.x, dz = tp.z - P.p.z; G.yaw = Math.atan2(dx, dz); G.pitch = Math.atan2(tp.y - (P.p.y + 1.7), Math.hypot(dx, dz)) + 0.01; }"""


async def firefight(p):
    """hero.jpg, firefight.jpg, third-person.jpg, first-person.jpg, tank.jpg and gameplay.gif from one staged fight."""
    browser, page, errors = await fresh(p)
    await page.evaluate(f'() => {{ {FIGHT} }}')
    await step(page, 50)   # both sides spot each other and open fire
    await page.evaluate(f"""() => {{ {JS} markers(false);
      const T = fight.bT.units[0].p, R = fight.rR.units.find(u => u.alive)?.p || {{ x: 0, z: 130 }}, gy = D.groundY;
      const cx = T.x - 7, cz = T.z - 9;   // low, behind and left of the tank (its sunlit side), looking past it at the red line and base
      G.photo = {{ pos: [cx, gy(cx, cz) + 1.7, cz], look: [R.x + 2, gy(R.x, R.z) + 3, R.z + 8], fov: 54, shadow: 60 }} }}""")
    await shot(page, 'hero', hud=False)
    await page.evaluate(f"""() => {{ {JS} const L = fight.bR.leader.p, R = fight.rR.units.find(u => u.alive)?.p || {{ x: 0, z: 130 }}, gy = D.groundY;
      const mx = (L.x + R.x) / 2, mz = (L.z + R.z) / 2, cx = mx + 26, cz = mz - 9;   // from the east, the fight across the frame
      G.photo = {{ pos: [cx, gy(cx, cz) + 6.5, cz], look: [mx - 2, gy(mx, mz) + 1, mz - 5], fov: 50, shadow: 70 }} }}""")
    await shot(page, 'firefight', hud=False)
    # third person: take control of the rifle squad's leader and fire at the nearest red soldier
    await page.evaluate(f"() => {{ {JS} G.photo = null; markers(true); G.lastDirect = 'tp'; D.possess(fight.bR.leader, true); G.trans = 1 }}")
    await page.evaluate(f'({AIM})', 'inf')
    await page.evaluate(f'() => {{ {JS} G.firing = true }}')
    await step(page, 12)
    await page.evaluate(f'({AIM})', 'inf')
    await step(page, 3)
    await shot(page, 'third-person')
    # gameplay.gif: three seconds of the same fight in third person, at 15 frames a second
    frames = tempfile.mkdtemp()
    tag = await page.add_style_tag(content=HUD_ONLY)
    for i in range(45):
        if i % 8 == 0:
            await page.evaluate(f'({AIM})', 'inf')
        await step(page, 2)
        await page.evaluate('() => { window.__spearpoint.hurt = 0 }')
        await page.wait_for_timeout(60)
        await page.screenshot(path=os.path.join(frames, f'f{i:03d}.png'), clip={'x': 0, 'y': 0, 'width': 1280, 'height': 720})
    await tag.evaluate('t => t.remove()')
    make_gif(frames, os.path.join(OUT, 'gameplay.gif'))
    shutil.rmtree(frames)
    # first person, firing from the hip
    await page.evaluate(f"() => {{ {JS} G.mode = 'fp'; G.aiming = false; G.trans = 1 }}")
    await page.evaluate(f'({AIM})', 'inf')
    await step(page, 14)
    await page.evaluate(f'({AIM})', 'inf')
    await step(page, 2)
    await shot(page, 'first-person')
    # tank: drive the tank in third person, turret on the gun tower
    await page.evaluate(f"() => {{ {JS} G.firing = G.aiming = false; G.mode = 'tp'; G.lastDirect = 'tp'; D.possess(fight.bT.units[0], true); G.trans = 1 }}")
    await page.evaluate(f'({AIM})', 'tower')
    await page.evaluate(f'() => {{ {JS} G.pitch = -0.08; G.fireQueued = true }}')
    await step(page, 20)
    await shot(page, 'tank')
    await browser.close()
    return errors


def make_gif(frames, out):
    """Two-pass palette GIF at 720x405, about 3 MB."""
    pal = os.path.join(frames, 'pal.png')
    src = ['-framerate', '15', '-i', os.path.join(frames, 'f%03d.png')]
    scale = 'scale=720:-1:flags=lanczos'
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', *src, '-vf', scale + ',palettegen=max_colors=128:stats_mode=diff', pal], check=True)
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', *src, '-i', pal, '-lavfi', scale + ' [x]; [x][1:v] paletteuse=dither=bayer:bayer_scale=4:diff_mode=rectangle', out], check=True)
    print('wrote gameplay.gif', round(os.path.getsize(out) / 1e6, 1), 'MB')


async def cover(p):
    """cover.jpg: a blue rifle squad pinned behind the sandbags at point B by a red machine-gun position."""
    browser, page, errors = await fresh(p)
    await page.evaluate(f"""() => {{ {JS}
      const b = D.spawnSquad(0, 'rifle', 0, 3, 0), r1 = D.spawnSquad(1, 'rifle', -8, 32, Math.PI), r2 = D.spawnSquad(1, 'rifle', 9, 34, Math.PI);
      D.placeBuilding(1, 'gtower', 1, 40, true);
      for (const s of [b, r1, r2]) for (const u of s.units) {{ u.p.y = D.groundY(u.p.x, u.p.z); u.seen = true; }}
      for (const u of b.units) u.maxhp = u.hp = 1e6;   // the squad must survive the shoot
      for (const s of [r1, r2]) s.hold = {{ x: s.leader.p.x, z: s.leader.p.z }};
      G.squads.forEach(s => s.sel = s === b);
      Object.assign(G.cmd, {{ x: 0, z: -2, yaw: 0.35, dist: 40 }}); G.trans = 1; }}""")
    await step(page, 160)
    await shot(page, 'cover')
    await browser.close()
    return errors


async def live(p):
    """Command-view shots from an AI-vs-AI match at 16x speed, frozen at about 6:00."""
    browser, page, errors = await open_game(p, '?auto=1&speed=16&ground=1')
    await page.click('#deploy')
    await page.evaluate('() => window.__spearpointDebug.artReady')   # the detailed models, not the built ones
    await page.wait_for_function(f'() => {G}.time > 360', timeout=400000, polling=2000)
    await page.evaluate(f'() => {{ {G}.frozen = true; document.querySelectorAll("#toasts > *").forEach(t => t.remove()) }}')
    await page.evaluate(f"() => {{ Object.assign({G}.cmd, {{x: 0, z: -150, yaw: 0.35, dist: 110}}); {G}.squads.forEach(s => s.sel = false); const s = {G}.squads.find(s => s.team === 0 && !s.dead && s.type === 'rifle'); if (s) s.sel = true }}")
    await shot(page, 'base')
    await page.evaluate(f'() => Object.assign({G}.cmd, {{x: 0, z: -20, yaw: 0, dist: 200}})')
    await shot(page, 'map')
    await page.evaluate(f"() => {{ const f = {G}.buildings.find(b => b.alive && b.team === 0 && b.type === 'factory'); if (!f) return; {G}.squads.forEach(s => s.sel = false); {G}.selB = f; Object.assign({G}.cmd, {{x: f.x, z: f.z - 10, yaw: 0.2, dist: 70}}) }}")
    await shot(page, 'build')
    await browser.close()
    return errors


async def touch(p):
    """Phone-sized touch layout: command view with a squad selected, then the field controls."""
    browser, page, errors = await open_game(p, '?ground=1', 900, 420, touch=True)
    await page.tap('#deploy')
    await page.evaluate('() => window.__spearpointDebug.artReady')
    await page.wait_for_timeout(800)
    await page.touchscreen.tap(450, 120)
    await page.evaluate(f"""() => {{ {JS} G.frozen = true; document.querySelectorAll('#toasts > *').forEach(t => t.remove());
      const s = G.squads.find(s => s.team === 0 && s.type === 'rifle'); G.squads.forEach(q => q.sel = q === s);
      Object.assign(G.cmd, {{ x: s.leader.p.x - 6, z: s.leader.p.z - 4, yaw: 0, dist: 48 }}); G.trans = 1 }}""")
    await shot(page, 'touch-command')
    await page.evaluate(f'() => {{ {JS} G.frozen = false }}')
    await page.dispatch_event('#tControl', 'pointerdown')
    await page.wait_for_timeout(2500)
    await page.evaluate(f'() => {{ {JS} G.frozen = true; document.querySelectorAll("#toasts > *").forEach(t => t.remove()) }}')
    await shot(page, 'touch-field')
    await browser.close()
    return errors


async def main():
    os.makedirs(OUT, exist_ok=True)
    only = sys.argv[1] if len(sys.argv) > 1 else 'all'
    errors = []
    async with async_playwright() as p:
        if only in ('all', 'staged', 'lineups'):
            errors += await lineups(p)
        if only in ('all', 'staged', 'fight'):
            errors += await firefight(p)
        if only in ('all', 'staged', 'cover'):
            errors += await cover(p)
        if only in ('all', 'touch'):
            errors += await touch(p)
        if only in ('all', 'live'):
            errors += await live(p)
    if errors:
        print('console errors:', errors[:5])
        sys.exit(1)


asyncio.run(main())
