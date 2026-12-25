"""Turn a raw image-to-3D model (TRELLIS.2 GLB, ~60,000 triangles, 4096 texture) into a small game model.

    pip install bpy trimesh pillow scipy
    python3 tools/models/shrink.py tools/models/tank.json raw/tank.glb assets/models/tank.glb

It places the model in game space, splits it into the parts the game moves (hull, turret, barrel), closes the holes
the split leaves, reduces each part to its triangle budget, unwraps all parts into one atlas, bakes the raw model's
paint and soft contact shading onto it, and writes a compact GLB that src/art.js reads: one mesh per part, named like the
geometry it replaces. Paint in saturated blue is the team colour; the game recolours it per team.
"""
import io, json, struct, sys

import bpy, bmesh
import numpy as np
import trimesh
from PIL import Image
from scipy import ndimage

cfg = json.load(open(sys.argv[1])); SRC, OUT = sys.argv[2], sys.argv[3]
SIZE = cfg.get('texture', 1024)
bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene
sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.view_settings.view_transform = 'Standard'; sc.world = bpy.data.worlds.new('w')

raw = trimesh.load(SRC).to_geometry()
UV = np.asarray(raw.visual.uv); tex = raw.visual.material.baseColorTexture.convert('RGB')
V, inv = np.unique(np.round(np.asarray(raw.vertices), 6), axis=0, return_inverse=True); inv = inv.ravel()
F = np.asarray(raw.faces); FV = inv[F]
ok = (FV[:, 0] != FV[:, 1]) & (FV[:, 1] != FV[:, 2]) & (FV[:, 0] != FV[:, 2]); F, FV = F[ok], FV[ok]
C = V[FV].mean(1)

# a texel of plain team paint, for the faces that close the holes
T = np.asarray(tex).astype(float); th, tw = T.shape[:2]
cu = UV[F].mean(1); px = T[np.clip(((1 - cu[:, 1]) * th).astype(int), 0, th - 1), np.clip((cu[:, 0] * tw).astype(int), 0, tw - 1)]
blue = px[:, 2] - px[:, :2].max(1); NATURAL = cfg.get('natural', False)   # scenery: no team paint, so colours stay as they are
strong = np.arange(len(blue)) if NATURAL else np.flatnonzero(blue > 0.6 * blue.max()); fill_uv = cu[strong[np.argsort(blue[strong])[len(strong) // 2]]]

# extra team paint: upward faces inside these boxes (a parapet's top, so the owner shows from the command view)
UVF = UV[F].copy(); fnn = np.cross(V[FV[:, 1]] - V[FV[:, 0]], V[FV[:, 2]] - V[FV[:, 0]]); fnn /= np.linalg.norm(fnn, axis=1, keepdims=True) + 1e-12
for d in cfg.get('paint', []):
    b = np.array(d, float); UVF[((C >= b[0]) & (C <= b[1])).all(1) & (fnn[:, 1] > 0.6)] = fill_uv

for d in cfg.get('band', []):   # and whole bands the raw model left unpainted, whichever way they face
    b = np.array(d, float); UVF[((C >= b[0]) & (C <= b[1])).all(1)] = fill_uv

# which part each face belongs to: the first rule whose box and surface line it passes
part_of = np.full(len(F), -1); names = [p['name'] for p in cfg['parts']]
def sky(o, dist, samples=48):   # how much open sky each corner sees, 0 to 1
    bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o; me = o.data
    sc.world.light_settings.distance = dist; sc.cycles.samples = samples
    me.color_attributes.new('sky', 'FLOAT_COLOR', 'POINT'); me.attributes.active_color_name = 'sky'; bpy.ops.object.bake(type='AO', target='VERTEX_COLORS')
    a = np.empty(len(me.vertices) * 4, np.float32); me.color_attributes['sky'].data.foreach_get('color', a); me.color_attributes.remove(me.color_attributes['sky']); return a.reshape(-1, 4)[:, 0]

# Buildings come out as hollow shells full of inner walls and gaps, with railings and ladders thinner than a pixel. With
# "solid", the game shape is built fresh instead of cut down: fill the model in with small cells, shave off whatever is
# thinner than `solid`, wrap a clean skin round it and pull that onto the raw surface. The raw model only lends its paint
def solid_skin(faces, thin, cell=0.004):
    from skimage.measure import marching_cubes
    from mathutils.bvhtree import BVHTree
    pad = 8; used = V[np.unique(faces)]; org = used.min(0) - pad * cell; dims = np.ceil((used.max(0) - used.min(0)) / cell).astype(int) + 2 * pad
    pts, _ = trimesh.sample.sample_surface(trimesh.Trimesh(V, faces, process=False), 5_000_000, seed=1)
    shell = np.zeros(dims, bool); shell[tuple(((np.vstack([pts, used]) - org) / cell).astype(int).T)] = True
    # inside: something above, and something on all four sides (a gap in a wall only fools a few cells, which the blur mends)
    seen = lambda ax, flip: np.flip(np.logical_or.accumulate(np.flip(shell, ax), ax), ax) if flip else np.logical_or.accumulate(shell, ax)
    inside = seen(1, True) & seen(0, False) & seen(0, True) & seen(2, False) & seen(2, True)
    full = shell | (ndimage.uniform_filter(inside.astype(np.float32), 7) > 0.5) if cfg.get('fill', True) else shell; full |= ndimage.binary_fill_holes(full)
    full = ndimage.binary_closing(full, iterations=cfg.get('close', 2))   # more for foliage: every tunnel left between needles holds triangles hostage
    r = thin / 2 / cell; core = ndimage.distance_transform_edt(full) > r; kept = ndimage.distance_transform_edt(~core) <= r + 0.5
    lab, n = ndimage.label(kept); size = np.bincount(lab.ravel()); size[0] = 0; kept = size[lab] > size.max() * (0.5 if NATURAL else 0.01)
    if NATURAL: kept = ndimage.binary_fill_holes(kept)
    v, f, _, _ = marching_cubes(ndimage.gaussian_filter(kept.astype(np.float32), 0.9), 0.5); v = (v + 0.5) * cell + org
    if trimesh.Trimesh(v, f, process=False).volume < 0: f = f[:, ::-1]
    tree = BVHTree.FromPolygons(V.tolist(), faces.tolist()); nv = trimesh.Trimesh(v, f, process=False).vertex_normals
    for k in range(len(v) if cfg.get('snap', True) else 0):   # not for foliage: pulled onto every needle, the skin folds over itself
        q, nq, _, d = tree.find_nearest(v[k].tolist(), cell * 2.5)
        if q is not None and nq.dot(nv[k].tolist()) > 0.5: v[k] = q
    print('solid', dims, round(kept.mean(), 2), len(f), 'faces', 'tunnels', 1 - trimesh.Trimesh(v, f, process=False).euler_number // 2); return v, f
# [x from the middle out, y, z, radius]: everything inside a wheel, on both sides of the vehicle
def in_wheel(w, side=None):
    (x0, x1), y, z, r = w; x = np.abs(C[:, 0]) if side is None else C[:, 0] * side
    return (x >= x0) & (x <= x1) & (np.hypot(C[:, 1] - y, C[:, 2] - z) <= r)
for i, p in enumerate(cfg['parts']):
    if 'wheel' in p: part_of[(part_of == -1) & in_wheel(p['wheel'], 1)] = i
for d in cfg.get('drop', []):
    b = np.array(d); part_of[(part_of == -1) & ((C >= b[0]) & (C <= b[1])).all(1)] = -2
for w in cfg.get('wheels', []): part_of[(part_of == -1) & in_wheel(w)] = -2
for i, p in enumerate(cfg['parts']):
    m = part_of == -1
    if 'wheel' in p: continue
    if 'box' in p: b = np.array(p['box'], float); m &= ((C >= b[0]) & (C <= b[1])).all(1)
    if 'above' in p: zs, ys = zip(*p['above']); m &= C[:, 1] > np.interp(C[:, 2], zs, ys)
    part_of[m] = i

# cutting wheels out leaves scraps: drop small pieces that no longer touch the rest of their part
for i, p in enumerate(cfg['parts']):
    f = np.flatnonzero(part_of == i); cc = trimesh.graph.connected_components(trimesh.Trimesh(V, FV[f], process=False).face_adjacency, nodes=np.arange(len(f)))
    if cfg.get('wheels') and 'wheel' not in p:
        for c in cc:
            if len(c) < len(f) * 0.015: part_of[f[c]] = -2

# the cut between two parts follows triangle edges, so it's jagged: slide its corners onto the surface line
for i, p in enumerate(cfg['parts']):
    if 'above' in p:
        a = np.unique(FV[part_of == i]); b = np.unique(FV[part_of > i]); cut = np.intersect1d(a, b); zs, ys = zip(*p['above'])
        y = np.interp(V[cut, 2], zs, ys); near = np.abs(V[cut, 1] - y) < 0.02; V[cut[near], 1] = y[near]

def to_game(v, p):
    if cfg.get('turn'): a = np.radians(cfg['turn']); v = v @ np.array([[np.cos(a), 0, -np.sin(a)], [0, 1, 0], [np.sin(a), 0, np.cos(a)]])
    x = v[:, 0]
    v = v * cfg['scale'] + cfg['offset'] - np.array(p.get('pivot', [0, 0, 0]))
    if 'mapX' in cfg: a, b = zip(*cfg['mapX']); v[:, 0] = np.sign(x) * np.interp(np.abs(x), a, b)   # widen an opening without fattening the posts beside it
    if 'stretchZ' in p: lo, hi = p['stretchZ']; z = v[:, 2]; v = v.copy(); v[:, 2] = np.where(z > lo, lo + (z - lo) * (hi - lo) / (z.max() - lo), z)
    return v

img = bpy.data.images.new('src', tw, th); img.pixels.foreach_set((np.dstack([T[::-1] / 255, np.ones((th, tw))])).astype(np.float32).ravel()); img.pack()
def mat(name, image, emit):
    m = bpy.data.materials.new(name); m.use_nodes = True; nt = m.node_tree; nt.nodes.clear()
    t = nt.nodes.new('ShaderNodeTexImage'); t.image = image
    o = nt.nodes.new('ShaderNodeOutputMaterial')
    s = nt.nodes.new('ShaderNodeEmission' if emit else 'ShaderNodeBsdfDiffuse'); nt.links.new(s.outputs[0], o.inputs[0])
    if emit: nt.links.new(t.outputs[0], s.inputs[0])
    nt.nodes.active = t; return m
MSRC = mat('src', img, True)

# image-to-3D models are full of inner walls: drop every face the sky can't reach, and the underside that sits on the ground
def hide(o, p):
    me = o.data; a = sky(o, max(o.dimensions))
    n0 = len(me.polygons); bm = bmesh.new(); bm.from_mesh(me); bm.verts.ensure_lookup_table(); low = min(v.co.y for v in bm.verts)
    dead = [f for f in bm.faces if max(a[v.index] for v in f.verts) < 0.02 or (f.normal.y < -0.8 and not p.get('pivot') and max(v.co.y for v in f.verts) < low + cfg.get('under', 0.15))]
    bmesh.ops.delete(bm, geom=dead, context='FACES'); bm.to_mesh(me); bm.free()
    print(p['name'], 'hidden faces dropped:', n0 - len(me.polygons), 'of', n0)

highs, lows = [], []
for i, p in enumerate(cfg['parts']):
    f = np.where(part_of == (names.index(p['same']) if 'same' in p else i))[0]   # 'same': a lighter copy of another part, for far away
    used, idx = np.unique(FV[f], return_inverse=True); idx = idx.reshape(-1, 3)
    me = bpy.data.meshes.new(p['name']); me.from_pydata(to_game(V[used], p).tolist(), [], idx.tolist())
    # from_pydata keeps face and corner order, so UVs line up
    lay = me.uv_layers.new(name='uv'); lay.data.foreach_set('uv', UVF[f].reshape(-1).astype(np.float32)); me.materials.append(MSRC)
    bm = bmesh.new(); bm.from_mesh(me); ul = bm.loops.layers.uv.active
    edges = [e for e in bm.edges if e.is_boundary]
    new = bmesh.ops.holes_fill(bm, edges=edges, sides=0)['faces']
    new = bmesh.ops.triangulate(bm, faces=new)['faces'] if new else []
    for q in new:
        for l in q.loops: l[ul].uv = fill_uv
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(me); bm.free()
    hi = bpy.data.objects.new(p['name'] + '_high', me); sc.collection.objects.link(hi); highs.append(hi)
    if 'disc' in p or p.get('bare'): lm = bpy.data.meshes.new(p['name'] + '_plain'); lm.uv_layers.new(name='x')   # built from 'disc' or 'rods' alone
    elif cfg.get('solid'):
        g = f
        if 'skin' in p: b = np.array(p['skin'], float); g = f[((C[f] >= b[0]) & (C[f] <= b[1])).all(1)]   # leave out thin barrels: 'rods' stand in for them
        sv, sf = solid_skin(FV[g], p.get('solid', cfg['solid']), cfg.get('cell', 0.004)); lm = bpy.data.meshes.new(p['name'] + '_solid'); lm.from_pydata(to_game(sv, p).tolist(), [], sf.tolist()); lm.uv_layers.new(name='x')
    else: hide(hi, p); lm = me.copy()
    lo = bpy.data.objects.new(p['name'], lm); sc.collection.objects.link(lo); lows.append(lo)
    # running gear: wheels are too fiddly for a few hundred triangles, so a plain track shape takes their place and the
    # bake paints the raw model's wheels onto its sides
    tr = p.get('tracks'); solid = []
    if tr:
        k = np.array(cfg['scale']); o = np.array(cfg['offset']) - np.array(p.get('pivot', [0, 0, 0])); xi, xo = tr['x']
        bm = bmesh.new(); bm.from_mesh(lo.data); y0 = tr['below'] * k[1] + o[1]
        bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.calc_center_median().y < y0 and abs(f.calc_center_median().x) > xi * 0.93 * k[0]], context='FACES')
        bm.to_mesh(lo.data); bm.free()
        for side in (-1, 1):
            ring = lambda x: [(side * x * k[0] + o[0], y * k[1] + o[1], z * k[2] + o[2]) for z, y in tr['profile']]
            solid.append((ring(xi), ring(xo)))
    n = max(1, len(lo.data.polygons)); d = lo.modifiers.new('d', 'DECIMATE'); d.ratio = min(1, p.get('faces', 0) / n); d.use_collapse_triangulate = True
    bpy.context.view_layer.objects.active = lo; bpy.ops.object.select_all(action='DESELECT'); lo.select_set(True)
    lo.data.uv_layers.remove(lo.data.uv_layers[0])   # geometry only: the raw model's thousands of UV islands would block it
    bpy.ops.object.modifier_apply(modifier='d')
    if not cfg.get('snap', True):   # foliage: only the corners that are left go back out to the raw surface, so tiers keep a ragged edge
        from mathutils.bvhtree import BVHTree
        near = BVHTree.FromPolygons(to_game(V, p).tolist(), FV[f].tolist()); lim = 0.045 * max(cfg['scale'])
        for v in lo.data.vertices:
            q = near.find_nearest(v.co, lim)[0]
            if q is not None: v.co = q
    if 'disc' in p:   # a wheel: a drum with a bevelled tread, outer side towards +x
        r, w = p['disc']; k = p.get('sides', 14); bm = bmesh.new(); a = [i * 2 * np.pi / k for i in range(k)]
        rings = [[bm.verts.new((x, np.cos(q) * q_r, np.sin(q) * q_r)) for q in a] for x, q_r in ((-w / 2, r * 0.86), (-w * 0.32, r), (w * 0.32, r), (w / 2, r * 0.86))]
        made = [bm.faces.new([u[i], u[(i + 1) % k], v[(i + 1) % k], v[i]]) for u, v in zip(rings, rings[1:]) for i in range(k)] + [bm.faces.new(rings[0]), bm.faces.new(rings[-1])]
        bmesh.ops.recalc_face_normals(bm, faces=made); bmesh.ops.triangulate(bm, faces=made); bm.to_mesh(lo.data); bm.free()
    for x, y, z0, z1, rad in p.get('rods', []):   # a clean gun barrel, in the part's own space
        bm = bmesh.new(); bm.from_mesh(lo.data); a = [i * np.pi / 4 for i in range(8)]
        r0, r1 = ([bm.verts.new((x + np.cos(q) * rad, y + np.sin(q) * rad, z)) for q in a] for z in (z0, z1))
        made = [bm.faces.new([r0[i], r0[(i + 1) % 8], r1[(i + 1) % 8], r1[i]]) for i in range(8)] + [bm.faces.new(r1)] + ([bm.faces.new(r0[::-1])] if p.get('bare') else [])
        bmesh.ops.triangulate(bm, faces=made); bm.to_mesh(lo.data); bm.free()
    if solid:
        bm = bmesh.new(); bm.from_mesh(lo.data); made = []
        for inner, outer in solid:
            a = [bm.verts.new(v) for v in inner]; b = [bm.verts.new(v) for v in outer]; m = len(a)
            made += [bm.faces.new([a[q], a[(q + 1) % m], b[(q + 1) % m], b[q]]) for q in range(m)] + [bm.faces.new(b), bm.faces.new(a)]
        bmesh.ops.recalc_face_normals(bm, faces=made); bmesh.ops.triangulate(bm, faces=made); bm.to_mesh(lo.data); bm.free()
    if cfg.get('solid') and not p.get('pivot') and not cfg.get('wheels'):   # the underside sits on the ground
        bm = bmesh.new(); bm.from_mesh(lo.data); low = min(v.co.y for v in bm.verts); bmesh.ops.delete(bm, geom=[q for q in bm.faces if q.normal.y < -0.8 and max(v.co.y for v in q.verts) < low + 0.15], context='FACES'); bm.to_mesh(lo.data); bm.free()
    print(p['name'], n, '->', len(lo.data.polygons), 'closed', len(new))

# one atlas for all parts
dst = bpy.data.images.new('dst', SIZE, SIZE, alpha=True); MDST = mat('dst', dst, False)
bpy.ops.object.select_all(action='DESELECT')
for lo in lows: lo.data.materials.clear(); lo.data.materials.append(MDST); lo.data.uv_layers.new(name='uv'); lo.select_set(True)
bpy.context.view_layer.objects.active = lows[0]
bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
bpy.ops.uv.smart_project(angle_limit=np.radians(55), island_margin=0.003, scale_to_bounds=False)
bpy.ops.object.mode_set(mode='OBJECT')
for lo, p in zip(lows, cfg['parts']):   # a far copy needs few pixels
    if 'same' in p: a = np.empty(len(lo.data.loops) * 2, np.float32); lo.data.uv_layers[0].data.foreach_get('uv', a); lo.data.uv_layers[0].data.foreach_set('uv', a * p.get('texels', 0.35))
bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
bpy.ops.uv.select_all(action='SELECT'); bpy.ops.uv.pack_islands(margin=0.004, rotate=True)
bpy.ops.object.mode_set(mode='OBJECT')

size = max(max(o.dimensions) for o in highs)
def bake(kind, samples, **kw):
    sc.cycles.samples = samples; sc.render.bake.normal_space = 'OBJECT'; out = np.zeros((SIZE, SIZE, 4), np.float32)
    for hi, lo in zip(highs, lows):
        dst.pixels.foreach_set(np.zeros(SIZE * SIZE * 4, np.float32))
        for o in highs + lows: o.hide_render = o is not lo and not (o is hi and kw.get('hi', True))
        bpy.ops.object.select_all(action='DESELECT'); hi.select_set(kw.get('hi', True)); lo.select_set(True); bpy.context.view_layer.objects.active = lo
        bpy.ops.object.bake(type=kind, margin=0, use_clear=False, use_selected_to_active=kw.get('hi', True), cage_extrusion=size * 0.012, max_ray_distance=size * 0.06)
        a = np.empty(SIZE * SIZE * 4, np.float32); dst.pixels.foreach_get(a); a = a.reshape(SIZE, SIZE, 4); m = a[..., 3] > 0.5; out[m] = a[m]
    return out
col = bake('EMIT', 1); sc.world.light_settings.distance = size * 0.12; ao = bake('AO', 32); nrm = bake('NORMAL', 1)   # contact shading and relief from the raw model, so painted-on detail reads
def spread(a):   # carry colours past the island edges so mipmaps don't pick up black
    m = a[..., 3] > 0.5; i = ndimage.distance_transform_edt(~m, return_distances=False, return_indices=True); return a[i[0], i[1]][..., :3]
rgb = spread(col); shade = ndimage.gaussian_filter(spread(ao)[..., 0], 1.2)
rgb = np.clip(rgb * (1 - cfg.get('ao', 0.45) * (1 - np.clip(shade, 0, 1)))[..., None], 0, 1)
# Team paint is told apart before any shading: bright, saturated blue. Everything else loses its blue cast (dark metal comes
# out navy), so the game's shader can't mistake it. teamPaint: how bright the plain paint is, which that shader needs
to_lin = lambda c: np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)
base = to_lin(spread(col)); lin = to_lin(rgb) * cfg.get('brighten', 1); step = lambda x, lo, hi: np.clip((x - lo) / (hi - lo), 0, 1)
level = 1 if NATURAL else np.percentile(base[..., 2][(base[..., 2] - base[..., 0]) / np.maximum(base.max(-1), 1e-3) > 0.8], 90)
team = step((base[..., 2] - base[..., 0]) / np.maximum(base.max(-1), 1e-3), 0.45, 0.75) * step(base[..., 2] / level, 0.12, 0.25)
if NATURAL: team = np.zeros_like(team)
if 'tint' in cfg: lin = lin * (1 + (np.array(cfg['tint']) - 1) * step((base[..., 0] - base[..., 2]) / np.maximum(base.max(-1), 1e-3), 0.6, 0.85)[..., None])   # shifts strong warm colours only: ore, not the rock under it
b2 = lin[..., 2:3]; metal = lin.copy(); g = cfg.get('grey', 0); metal = metal * (1 - g) + (metal @ np.array([0.3, 0.6, 0.1]))[..., None] * np.array([1.06, 1.0, 0.9]) * g   # `grey` pulls stray tints back to concrete
if not NATURAL: metal[..., 2] = np.minimum(metal[..., 2], metal[..., :2].max(-1) * 1.08); metal[..., 0] = np.maximum(metal[..., 0], metal[..., 1] * 0.9)
lin = metal * (1 - team[..., None]) + b2 * np.array([0.05, 0.3, 1]) * team[..., None]
seen = col[..., 3] > 0.5; paint = 1.0 if NATURAL else float(np.percentile(lin[..., 2][seen & (team > 0.9)], cfg.get('paintLevel', 65))); print('team paint', round(paint, 3), 'share', round((seen & (team > 0.5)).sum() / seen.sum(), 2))
# relief on the running gear: its shape is a flat side, so light the raw wheels from above and in front in the paint itself
tr = next((p['tracks'] for p in cfg['parts'] if 'tracks' in p), None)
if tr:
    n = spread(nrm) * 2 - 1; dark = 1 - team; relief = 0.55 + 1.1 * np.clip(n[..., 1] * 0.55 + n[..., 2] * 0.25 + 0.35, 0, 1.2)
    lin *= (1 + (relief - 1) * tr.get('relief', 1) * dark)[..., None]
lin = np.clip(lin, 0, 1); rgb = np.where(lin <= 0.0031308, lin * 12.92, 1.055 * lin ** (1 / 2.4) - 0.055)
im = Image.fromarray((rgb[::-1] * 255 + 0.5).astype(np.uint8));
if 'finish' in cfg: im = im.resize((cfg['finish'],) * 2, Image.LANCZOS)   # bake large, then shrink: fine weave turns to an even tone instead of noise
b = io.BytesIO(); im.save(b, 'WEBP', quality=cfg.get('quality', 86), method=6); webp = b.getvalue()

# write the GLB: float positions, byte normals, 16-bit UVs, 16-bit indices
blob = b''; views = []; acc = []; meshes = []; nodes = []
def put(a, target=None):
    global blob
    blob += b'\0' * (-len(blob) % 4); v = {'buffer': 0, 'byteOffset': len(blob), 'byteLength': a.nbytes if hasattr(a, 'nbytes') else len(a)}
    if target: v['target'] = target
    views.append(v); blob += a.tobytes() if hasattr(a, 'tobytes') else a; return len(views) - 1
total = 0
for lo, p in zip(lows, cfg['parts']):
    me = lo.data; n = len(me.polygons); me.calc_loop_triangles()
    vi = np.empty(n * 3, int); me.loops.foreach_get('vertex_index', vi); co = np.empty(len(me.vertices) * 3); me.vertices.foreach_get('co', co); co = co.reshape(-1, 3)
    uv = np.empty(n * 6); me.uv_layers[0].data.foreach_get('uv', uv); uv = uv.reshape(-1, 2)
    P3 = co[vi].reshape(-1, 3, 3); fn = np.cross(P3[:, 1] - P3[:, 0], P3[:, 2] - P3[:, 0]); area = np.linalg.norm(fn, axis=1, keepdims=True); fu = fn / np.maximum(area, 1e-12)
    # corner normals: average neighbouring faces within the crease angle, so flats stay flat and edges stay crisp
    cos = np.cos(np.radians(cfg.get('crease', 38))); at = [[] for _ in co]
    for k, vv in enumerate(vi): at[vv].append(k // 3)
    nn = np.empty((n * 3, 3))
    for k, vv in enumerate(vi):
        fs = np.array(at[vv]); keep = fu[fs] @ fu[k // 3] > cos; s = fn[fs[keep]].sum(0) if keep.any() else fu[k // 3]; nn[k] = s / max(np.linalg.norm(s), 1e-12)
    n8 = np.round(nn * 127).astype(np.int8); u16 = np.round(np.clip(np.c_[uv[:, 0], 1 - uv[:, 1]], 0, 1) * 65535).astype(np.uint16)
    key = np.c_[vi, n8.astype(int), u16.astype(int)]; _, first, index = np.unique(key, axis=0, return_index=True, return_inverse=True); index = index.ravel()
    pos = co[vi][first].astype(np.float32); at_ = len(acc); m = len(first); total += n
    acc += [{'bufferView': put(pos, 34962), 'componentType': 5126, 'count': m, 'type': 'VEC3', 'min': pos.min(0).tolist(), 'max': pos.max(0).tolist()},
            {'bufferView': put(np.c_[n8[first], np.zeros(m, np.int8)].astype(np.int8), 34962), 'componentType': 5120, 'normalized': True, 'count': m, 'type': 'VEC3'},
            {'bufferView': put(u16[first], 34962), 'componentType': 5123, 'normalized': True, 'count': m, 'type': 'VEC2'},
            {'bufferView': put(index.astype(np.uint16), 34963), 'componentType': 5123, 'count': n * 3, 'type': 'SCALAR'}]
    views[-3]['byteStride'] = 4
    meshes.append({'name': p['name'], 'primitives': [{'attributes': {'POSITION': at_, 'NORMAL': at_ + 1, 'TEXCOORD_0': at_ + 2}, 'indices': at_ + 3, 'material': 0}]})
    nodes.append({'name': p['name'], 'mesh': len(meshes) - 1, 'translation': p.get('pivot', [0, 0, 0])})
    print(p['name'], n, 'triangles', m, 'vertices', 'bounds', pos.min(0).round(2), pos.max(0).round(2))
iv = put(webp); blob += b'\0' * (-len(blob) % 4)
j = {'asset': {'version': '2.0', 'generator': 'spearpoint tools/models/shrink.py'}, 'extensionsUsed': ['EXT_texture_webp', 'KHR_mesh_quantization'], 'extensionsRequired': ['EXT_texture_webp', 'KHR_mesh_quantization'],
     'scene': 0, 'scenes': [{'nodes': list(range(len(nodes)))}], 'nodes': nodes, 'meshes': meshes, 'accessors': acc, 'bufferViews': views, 'buffers': [{'byteLength': len(blob)}],
     'images': [{'bufferView': iv, 'mimeType': 'image/webp'}], 'textures': [{'extensions': {'EXT_texture_webp': {'source': 0}}}],
     'materials': [{'pbrMetallicRoughness': {'baseColorTexture': {'index': 0}, 'metallicFactor': 0, 'roughnessFactor': 0.85}, 'extras': {'teamPaint': round(paint, 4)}}]}
js = json.dumps(j, separators=(',', ':')).encode(); js += b' ' * (-len(js) % 4)
open(OUT, 'wb').write(struct.pack('<III', 0x46546C67, 2, 28 + len(js) + len(blob)) + struct.pack('<II', len(js), 0x4E4F534A) + js + struct.pack('<II', len(blob), 0x004E4942) + blob)
if len(sys.argv) > 4: im.save(sys.argv[4])
print('wrote', OUT, total, 'triangles', round((28 + len(js) + len(blob)) / 1024), 'KB, texture', round(len(webp) / 1024), 'KB')
