"""One-off: bake the three procedural maps into map data (ADR 0050).

Runs the procedural terrain code (as it was before ADR 0050) in a browser for each map and writes src/maps/<key>.js:
the vertex heights, the river's wet area, the ridge's impassable cells, the bridges, every tree and rock, and the
field sandbag arcs. After ADR 0050 these files are the maps; the procedural code is gone. Kept for the record.

Run (against a checkout from before ADR 0050):  python3 tools/bake_maps.py
"""
import asyncio
import json
import os
import sys

sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..', 'tests'))
from playwright.async_api import async_playwright   # noqa: E402

from harness import open_game   # noqa: E402

BAKE = """async () => {
  const w = await import('./src/world.js'), c = await import('./src/config.js'), md = await import('./src/mapdata.js');
  const M = c.MAP, key = c.MAP_KEY, N1 = w.N1, CELL = w.CELL, HALF = w.HALF, NN = w.NN, NC = w.NC;
  const smooth = t => t * t * (3 - 2 * t), clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const H = new Float32Array(N1 * N1);
  for (let iz = 0; iz < N1; iz++) for (let ix = 0; ix < N1; ix++) H[iz * N1 + ix] = w.hgt(ix * CELL - HALF, iz * CELL - HALF);
  let water = null;
  if (w.WATER !== null) {   // the river's channel, with the 12 m margin the old surface used
    const chanW = x => 11 + 19 * (1 - smooth(clamp((Math.abs(x) - 28) / 26, 0, 1))), wet = new Uint8Array(N1 * N1);
    for (let iz = 0; iz < N1; iz++) for (let ix = 0; ix < N1; ix++) { const x = ix * CELL - HALF, z = iz * CELL - HALF; wet[iz * N1 + ix] = Math.abs(z - w.midZ(x)) < chanW(x) + 12 ? 1 : 0; }
    water = { level: w.WATER, wet: md.packBits(wet) };
  }
  const cliff = new Uint8Array(NN * NN);
  if (M.terrain === 'pass') for (let j = 0; j < NN; j++) for (let i = 0; i < NN; i++) { const x = i * NC - HALF + NC / 2, z = j * NC - HALF + NC / 2; cliff[j * NN + i] = w.terrainBlocked(x, z) ? 1 : 0; }
  const r2 = v => Math.round(v * 100) / 100;
  const trees = w.trees.map(t => [r2(t.x), r2(t.z), r2(t.s), r2(t.r)]);
  const rocks = w.OBS.filter(o => o.kind === 'rock').map(o => [r2(o.x), r2(o.z), r2(o.r / 0.95), r2((Math.abs(o.x * 7.3 + o.z * 3.1) % 6.283))]);
  // the field sandbag arcs that were laid (each listed bag spot and its mirror, if both were clear)
  const bags = [];
  for (const [x, z] of M.bags || []) {
    const face = Math.PI, a = face - 0.64, bx = x + Math.sin(a) * 4.5 - Math.sin(face) * 4.5, bz = z + Math.cos(a) * 4.5 - Math.cos(face) * 4.5;
    if (w.OBS.some(o => o.kind === 'sandbag' && Math.hypot(o.x - bx, o.z - bz) < 0.2)) { bags.push([x, z, r2(Math.PI)], [-x, -z, 0]); }
  }
  const bridges = w.BRIDGES.map(b => ({ x0: b.x, z0: b.z0, x1: b.x, z1: b.z1, w: b.w }));
  return { format: md.MAP_FORMAT, key, name: M.name, blurb: M.blurb, size: M.size, seg: M.seg, bases: M.bases, points: M.points, ore: M.ore,
    heights: md.packHeights(H), water, cliff: md.packBits(cliff), bridges, bags, trees, rocks };
}"""


async def main():
    root = os.path.join(os.path.dirname(__file__), '..')
    os.makedirs(os.path.join(root, 'src', 'maps'), exist_ok=True)
    async with async_playwright() as p:
        for key in ('valley', 'river', 'pass'):
            browser, page, errors = await open_game(p, f'?map={key}')
            m = await page.evaluate(BAKE)
            await browser.close()
            if errors:
                print(key, 'page errors', errors[:2])
            body = json.dumps(m, separators=(',', ':'))
            with open(os.path.join(root, 'src', 'maps', f'{key}.js'), 'w') as f:
                f.write(f'// {m["name"]}: map data (ADR 0050), baked from the old procedural terrain by tools/bake_maps.py; edit it in the map editor\n')
                f.write(f'export default {body};\n')
            print(key, len(body) // 1024, 'KB', len(m['trees']), 'trees', len(m['rocks']), 'rocks', len(m['bags']), 'bag arcs', 'water' if m['water'] else '', len(m['bridges']), 'bridges')


asyncio.run(main())
