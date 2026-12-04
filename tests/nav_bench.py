"""Pathfinding benchmark: units cross a built-up map, and we count who arrives.

An AI-vs-AI match runs in fast mode to about 10 minutes, so both bases are built up (towers, refineries,
factories, all the clutter that traps units). Then the world is frozen, the AI is switched off, and a set of
courses is laid out with a fixed random seed: rifle squads, tanks and scout cars sent from one base, ore field or
capture point to another. They can't shoot and can't be hurt, so only navigation decides whether they get there.

Run:  python3 tests/nav_bench.py [--matches 3] [--seconds 150]
Reports per unit type: arrived, gave up, still travelling, route efficiency (straight-line distance / distance
walked), squad cohesion at the end, and the G.nav counters (path searches, failures, ms per search,
stuck repaths, give-ups, seconds spent blocked).
"""
import argparse
import asyncio
import json

from playwright.async_api import async_playwright

from harness import open_game

SETUP = """(seed) => { const G = window.__spearpoint, D = window.__spearpointDebug;
  G.frozen = true;
  let s = seed; const rnd = () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296;
  // places worth travelling between: inside each base, beside ore fields, on capture points, open ground
  const spots = [];
  for (const b of G.buildings) if (b.alive) spots.push({ x: b.x + (rnd() - 0.5) * 30, z: b.z + (rnd() - 0.5) * 30 });
  for (const p of D.POINTS) spots.push({ x: p.x, z: p.z });
  for (let k = 0; k < 40; k++) spots.push({ x: (rnd() - 0.5) * 360, z: (rnd() - 0.5) * 360 });
  const ok = spots.filter(p => D.walkable(p.x, p.z));
  const pick = () => ok[Math.floor(rnd() * ok.length)];
  const kinds = [['rifle', 14], ['tank', 8], ['scout', 6]], courses = [];
  for (const [kind, n] of kinds) for (let k = 0; k < n; k++) {
    let a, b, t = 0; do { a = pick(); b = pick(); } while (Math.hypot(a.x - b.x, a.z - b.z) < 120 && ++t < 50);
    const sq = kind === 'rifle' ? D.spawnSquad(0, 'rifle', a.x, a.z, rnd() * 6.28) : D.spawnVehicle(0, kind, a.x, a.z, rnd() * 6.28);
    for (const u of sq.units) { u.W = null; u.maxhp = u.hp = 1e9; u.p.y = D.groundY(u.p.x, u.p.z); u.walked = 0; u.lx = u.p.x; u.lz = u.p.z; }
    sq.order = { type: 'move', x: b.x, z: b.z };
    courses.push({ kind, sq, to: b, straight: Math.hypot(a.x - b.x, a.z - b.z), arrived: null });
  }
  window.__bench = courses;
  for (const k in G.nav) G.nav[k] = 0;
  return courses.length; }"""

STEP = """(t) => { const G = window.__spearpoint, D = window.__spearpointDebug;
  for (let i = 0; i < 20; i++) { D.step(0.05, 1);
    for (const c of window.__bench) { for (const u of c.sq.units) { u.walked += Math.hypot(u.p.x - u.lx, u.p.z - u.lz); u.lx = u.p.x; u.lz = u.p.z; }
      const L = c.sq.leader; if (c.arrived === null && Math.hypot(L.p.x - c.to.x, L.p.z - c.to.z) < 8) c.arrived = G.time; } }
  return G.time; }"""

REPORT = """(t0) => { const G = window.__spearpoint, out = {};
  for (const c of window.__bench) {
    const L = c.sq.leader, d = Math.hypot(L.p.x - c.to.x, L.p.z - c.to.z), r = out[c.kind] = out[c.kind] || { n: 0, arrived: 0, gaveUp: 0, travelling: 0, eff: [], secs: [], cohesion: [] };
    r.n++;
    if (c.arrived !== null) { r.arrived++; r.eff.push(c.straight / Math.max(c.straight, L.walked)); r.secs.push(c.arrived - t0); }
    else if (!c.sq.order) r.gaveUp++; else r.travelling++;
    if (c.kind === 'rifle') r.cohesion.push(c.sq.units.filter(u => Math.hypot(u.p.x - L.p.x, u.p.z - L.p.z) < 15).length / c.sq.units.length);
  }
  const avg = a => a.length ? +(a.reduce((x, y) => x + y, 0) / a.length).toFixed(2) : null;
  for (const k in out) { const r = out[k]; r.eff = avg(r.eff); r.secs = avg(r.secs); r.cohesion = avg(r.cohesion); }
  out.nav = { ...G.nav, msPerSearch: +(G.nav.ms / Math.max(1, G.nav.calls)).toFixed(3) };
  out.nav.ms = Math.round(out.nav.ms); out.nav.blocked = Math.round(out.nav.blocked);
  return out; }"""


async def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--matches', type=int, default=3)
    ap.add_argument('--seconds', type=int, default=150)
    ap.add_argument('--at', type=int, default=600, help='game time when the courses start')
    a = ap.parse_args()
    totals = {}
    async with async_playwright() as p:
        for m in range(a.matches):
            browser, page, errors = await open_game(p, '?auto=1&fast=1&speed=48')
            await page.click('#deploy')
            await page.wait_for_function(f'() => window.__spearpoint.time > {a.at} || window.__spearpoint.over', timeout=120000, polling=500)
            await page.evaluate(SETUP, 1234 + m)
            t0 = await page.evaluate('() => window.__spearpoint.time')
            t = t0
            while t - t0 < a.seconds:
                t = await page.evaluate(STEP)
            r = await page.evaluate(REPORT, t0)
            print(f'match {m + 1}:', json.dumps(r))
            for k, v in r.items():
                tot = totals.setdefault(k, {})
                for f, x in v.items():
                    if isinstance(x, (int, float)): tot.setdefault(f, []).append(x)
            if errors:
                print('errors:', errors[:3])
            await browser.close()
    print('\nmean over matches:')
    for k, v in totals.items():
        print(f'  {k:6}', ', '.join(f'{f}={sum(x) / len(x):.2f}' for f, x in v.items()))


asyncio.run(main())
