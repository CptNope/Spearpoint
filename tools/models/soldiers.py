"""Build the soldiers (ADR 0058) from free CC0 models by Quaternius: tools/models/raw, sources in assets/models/CREDITS.md.

    pip install bpy numpy
    python3 tools/models/soldiers.py assets/models/soldiers.glb [preview.png]

For each weapon it poses the figure's arms on the grips, then cuts everything into the rigid parts the game animates
(body, thighs, shins, and arms with weapon), each at two levels of detail. Colours are per corner; the alpha channel says
which colours are the team's: 0 its main colour, 1/3 its dark one, 1 none.
"""
import json, os, struct, sys

import bpy, bmesh
import numpy as np
from mathutils import Matrix, Quaternion, Vector

HERE = os.path.dirname(os.path.abspath(__file__)); RAW = os.path.join(HERE, 'raw')
HIP, SHOULDER, KNEE, FWD = 0.95, 1.49, 0.50, 0.045      # the game's joints (models.js), and how far the figure stands back
G2B = lambda x, y, z: Vector((x, -(z - FWD), y))         # game space (y up, faces +z) to the figure's (z up, faces -y)
hexc = lambda h: tuple((c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4) for c in ((h >> 16 & 255) / 255, (h >> 8 & 255) / 255, (h & 255) / 255))
BODY, DARK, PLAIN = 0.0, 1 / 3, 1.0
C = lambda h: (*hexc(h), PLAIN)
METAL, POLY, WOOD, SCOPE, TUBE, SKIN, GLOVE, BOOT, STRAP, VISOR = C(0x2e3236), C(0x3a3632), C(0x6b4a2c), C(0x14171a), C(0x4a5a3a), C(0xd6a57a), C(0x2b2b2b), C(0x2a2420), C(0x33312c), C(0x141a22)
YELLOW, HAIR, OLIVE = C(0xe0a526), C(0x3a281c), C(0x55593a)
TB, TD = (1, 1, 1, BODY), (1, 1, 1, DARK)

def fresh(): bpy.ops.wm.read_factory_settings(use_empty=True)
class Mesh:   # triangles with a colour each
    def __init__(s, t=None, c=None): s.t = np.zeros((0, 3, 3)) if t is None else np.asarray(t, float); s.c = np.zeros((0, 4)) if c is None else np.asarray(c, float)
    def __add__(s, o): return Mesh(np.concatenate([s.t, o.t]), np.concatenate([s.c, o.c]))
    def moved(s, f): return Mesh(f(s.t.reshape(-1, 3)).reshape(-1, 3, 3), s.c)
def bm_mesh(bm, col): bmesh.ops.triangulate(bm, faces=bm.faces); r = Mesh([[v.co[:] for v in f.verts] for f in bm.faces], [col] * len(bm.faces)); bm.free(); return r
def box(w, h, d, col, x, y, z, rx=0):
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1, matrix=Matrix.Translation((x, y, z)) @ Matrix.Rotation(rx, 4, 'X') @ Matrix.Diagonal((w, h, d, 1))); return bm_mesh(bm, col)
def rod(r, a, b, col, n=8, r2=None):
    a, b = Vector(a), Vector(b); bm = bmesh.new(); q = Vector((0, 0, 1)).rotation_difference(b - a).to_matrix().to_4x4()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=n, radius1=r, radius2=r if r2 is None else r2, depth=(b - a).length, matrix=Matrix.Translation((a + b) / 2) @ q); return bm_mesh(bm, col)
def dome(r, col, x, y, z):
    bm = bmesh.new(); bmesh.ops.create_uvsphere(bm, u_segments=10, v_segments=6, radius=r, matrix=Matrix.Translation((x, y, z)) @ Matrix.Rotation(-np.pi / 2, 4, 'X'))
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if v.co.y < y - 0.01], context='VERTS'); return bm_mesh(bm, col)

def grab(paint):   # every mesh in the open scene, as triangles in world space; paint(object, material name) -> colour
    dg = bpy.context.evaluated_depsgraph_get(); out = Mesh()
    for o in bpy.context.scene.objects:
        if o.type != 'MESH' or o.name.startswith('Icosphere'): continue
        e = o.evaluated_get(dg); me = e.to_mesh(); me.calc_loop_triangles(); w = np.array(o.matrix_world); v = np.array([x.co[:] for x in me.vertices]) @ w[:3, :3].T + w[:3, 3]
        t = []; c = []
        for q in me.loop_triangles:
            mt = o.material_slots[q.material_index].material if o.material_slots else None; k = paint(o.name, mt.name if mt else '')
            if k is not None: t.append(v[list(q.vertices)]); c.append(k)
        if t: out = out + Mesh(t, c)
    return out

# ---------- weapons, in the aiming rig's space: origin between the shoulders, +z forward, -x the soldier's right ----------
def fit(m, fwd, up, muzzle, length):   # turn a raw gun so `fwd` points along +z, scale it to `length` and put its muzzle there
    f = np.array(fwd, float); u = np.array(up, float); r = np.cross(u, f); R = np.stack([r, u, f]); m = m.moved(lambda v: v @ R.T)
    v = m.t.reshape(-1, 3); s = length / np.ptp(v[:, 2]); tip = v[v[:, 2] > v[:, 2].max() - np.ptp(v[:, 2]) * 0.03].mean(0); tip[2] = v[:, 2].max()
    return m.moved(lambda q: (q - tip) * s + np.array(muzzle))
POST = lambda z, top: box(0.006, 0.07, 0.008, METAL, -0.14, top - 0.035, z)   # a front sight that stands clear of the gun, so aiming has a point to use
def weapon(role):
    fresh(); raw = lambda n: os.path.join(RAW, n)
    if role in ('rifle', 'gunner'):
        bpy.ops.wm.open_mainfile(filepath=raw('ak47.blend'), use_scripts=False); m = grab(lambda o, k: {'Material.001': POLY, 'Material.002': METAL, 'Material.003': METAL}.get(k, METAL))
        if role == 'rifle':
            m = fit(m, (-1, 0, 0), (0, 0, 1), (-0.14, -0.02, 0.9), 0.62)
            return m + box(0.032, 0.05, 0.2, POLY, -0.14, -0.045, 0.19, 0.12) + box(0.036, 0.11, 0.05, POLY, -0.14, -0.065, 0.085, 0.12) + POST(0.7, 0.052)
        m = fit(m, (-1, 0, 0), (0, 0, 1), (-0.14, -0.02, 0.84), 0.62)
        m = m + rod(0.014, (-0.14, -0.02, 0.8), (-0.14, -0.02, 1.03), METAL) + rod(0.02, (-0.14, -0.02, 0.98), (-0.14, -0.02, 1.03), METAL)
        m = m + rod(0.085, (-0.18, -0.16, 0.5), (-0.1, -0.16, 0.5), METAL, 12) + box(0.034, 0.06, 0.22, POLY, -0.14, -0.045, 0.13, 0.12) + box(0.04, 0.13, 0.05, POLY, -0.14, -0.07, 0.03, 0.12)
        m = m + POST(0.68, 0.052)
        return m + rod(0.008, (-0.14, -0.03, 0.86), (-0.2, -0.24, 0.92), METAL, 5) + rod(0.008, (-0.14, -0.03, 0.86), (-0.08, -0.24, 0.92), METAL, 5)
    if role == 'marksman':
        bpy.ops.import_scene.fbx(filepath=raw('SniperRifle.fbx')); m = grab(lambda o, k: None if 'Bullet' in k else {'Green': OLIVE, 'LightWood': OLIVE, 'DarkWood': OLIVE, 'Black': SCOPE}.get(k, METAL))
        return fit(m, (0, 1, 0), (0, 0, 1), (-0.14, -0.02, 1.13), 1.17)
    if role == 'rocket':
        bpy.ops.wm.open_mainfile(filepath=raw('RocketLauncher.blend'), use_scripts=False); m = grab(lambda o, k: {'Material.001': TUBE, 'Material.002': WOOD}.get(k, TUBE))
        m = fit(m, (-1, 0, 0), (0, 0, 1), (-0.16, 0.09, 0.95), 1.45); z = m.t.mean(1)[:, 2]; m.c[z > 0.6] = METAL; return m
    bpy.ops.import_scene.fbx(filepath=raw('P90.fbx')); m = grab(lambda o, k: None if 'Bullet' in k else SCOPE if 'Black' in k or 'Glass' in k else POLY)
    return fit(m, (0, 1, 0), (0, 0, 1), (-0.14, -0.02, 0.67), 0.52) + POST(0.56, 0.088)
CURL = float(os.environ.get('CURL', 55))
# where the hands go: wrist (rig space), and which way the elbow points
HANDS = {
    'rifle': (((-0.155, -0.165, 0.28), (-0.42, -0.42, 0.0)), ((-0.075, -0.1, 0.5), (0.2, -0.6, 0.25))),
    'gunner': (((-0.155, -0.165, 0.22), (-0.42, -0.42, 0.0)), ((-0.07, -0.11, 0.44), (0.2, -0.6, 0.25))),
    'marksman': (((-0.155, -0.15, 0.2), (-0.42, -0.42, 0.0)), ((-0.075, -0.1, 0.46), (0.2, -0.6, 0.25))),
    'rocket': (((-0.165, -0.07, 0.26), (-0.42, -0.4, 0.0)), ((-0.1, -0.04, 0.44), (0.2, -0.6, 0.25))),
    'engineer': (((-0.155, -0.14, 0.24), (-0.42, -0.42, 0.0)), ((-0.08, -0.12, 0.42), (0.2, -0.6, 0.25))),
}

# ---------- figures ----------
ARM = ('UpperArm', 'LowerArm', 'Hand', 'Index', 'Middle', 'Ring', 'Pinky', 'Thumb')
def part_of_bone(b):
    s = b[-1] if b[-2:] in ('.L', '.R') else ''
    if b.startswith(ARM): return 'arms'
    if b.startswith('UpperLeg'): return 'thigh' + s
    if b.startswith(('LowerLeg', 'Foot')): return 'shin' + s
    return 'body'
def figure(file, paint, role=None):
    fresh(); bpy.ops.import_scene.gltf(filepath=os.path.join(RAW, file)); sc = bpy.context.scene
    arm = next(o for o in sc.objects if o.type == 'ARMATURE'); arm.animation_data_clear()
    if role:
        inv = arm.matrix_world.inverted()
        def aim(name, head, along, across=None):   # put a bone's root at `head`, pointing `along`
            pb = arm.pose.bones[name]; rest = pb.bone.matrix_local.to_3x3(); y = (inv.to_3x3() @ along).normalized()
            if across is None: m = rest.col[1].rotation_difference(y).to_matrix() @ rest
            else: z = (inv.to_3x3() @ across); x = y.cross(z).normalized(); m = Matrix((x, y, x.cross(y))).transposed()
            m = m.to_4x4(); m.translation = inv @ head; pb.matrix = m; bpy.context.view_layer.update()
        for side, (wrist, elbow) in zip('RL', HANDS[role]):
            joint = lambda n: arm.matrix_world @ arm.pose.bones[n + side].head
            sh, el, wr = joint('UpperArm.'), joint('LowerArm.'), joint('Hand.'); l1, l2 = (el - sh).length, (wr - el).length
            to = G2B(wrist[0], wrist[1] + SHOULDER, wrist[2]); d = to - sh; far = d.length; d.normalize(); reach = min(far, (l1 + l2) * 0.985)
            k = (l1 * l1 - l2 * l2 + reach * reach) / (2 * reach); bend = G2B(elbow[0], elbow[1] + SHOULDER, elbow[2]) - sh; bend = (bend - d * bend.dot(d)).normalized()
            e = sh + d * k + bend * max(0, l1 * l1 - k * k) ** 0.5; w = sh + d * reach
            aim('UpperArm.' + side, sh, e - sh); aim('LowerArm.' + side, e, w - e)
            # the hand reaches forward along the gun with the palm against it, and the fingers curl round
            aim('Hand.' + side, w, G2B(0.03, -0.02, FWD + 0.1) if side == 'R' else G2B(-0.05, 0.03, FWD + 0.08), Vector((-1, 0, 0)) if side == 'R' else Vector((0.5, 0, -1)))
            for pb in arm.pose.bones:
                if pb.name.endswith('.' + side) and pb.name.startswith(('Index', 'Middle', 'Ring', 'Pinky')): pb.rotation_mode = 'XYZ'; pb.rotation_euler = (np.radians(CURL), 0, 0)
            print(role, side, 'arm reaches', round(reach / (l1 + l2), 2), 'short by', round(far - reach, 3))
    bpy.context.view_layer.update(); dg = bpy.context.evaluated_depsgraph_get(); out = {}
    for o in sc.objects:
        if o.type != 'MESH' or o.name.startswith('Icosphere'): continue
        names = {g.index: g.name for g in o.vertex_groups}; own = [part_of_bone(names[max(v.groups, key=lambda g: g.weight).group]) if v.groups else 'body' for v in o.data.vertices]
        e = o.evaluated_get(dg); me = e.to_mesh(); me.calc_loop_triangles(); w = np.array(o.matrix_world); co = np.array([x.co[:] for x in me.vertices]) @ w[:3, :3].T + w[:3, 3]
        gv = np.stack([co[:, 0], co[:, 2], -co[:, 1] + 0 * co[:, 1] - FWD], 1)
        for q in me.loop_triangles:
            ks = [own[i] for i in q.vertices]; k = max(set(ks), key=ks.count); c = paint(o.name, o.material_slots[q.material_index].material.name, gv[list(q.vertices)].mean(0))
            if c is not None: out.setdefault(k, ([], []))[0].append(gv[list(q.vertices)]); out[k][1].append(c)
    return {k: Mesh(*v) for k, v in out.items()}

def trooper(o, m, at):
    if 'Head' in o: return VISOR if m == 'Visor' else TB if m == 'Swat_Black' and at[1] > 1.62 else STRAP if m == 'Swat_Black' else TD
    if 'Feet' in o: return BOOT
    if m == 'Skin': return SKIN
    if 'Legs' in o: return STRAP if m == 'Swat_Black' else TD
    if m == 'Swat_Black': return GLOVE if abs(at[0]) > 0.5 else TD
    return TB
def woman(o, m, at):
    if 'Head' in o: return SKIN if m == 'Skin' else HAIR
    if 'Feet' in o: return BOOT
    if m == 'Skin': return TB if abs(at[0]) < 0.5 and at[1] < 1.5 else SKIN    # long sleeves, like the rest of the army
    if 'Legs' in o: return STRAP if m in ('Black', 'Grey') else TD
    return TD if m == 'Black' else TB
def arms_paint(o, m, at): return None if 'Body' not in o else SKIN if m == 'Skin' else GLOVE if m == 'Swat_Black' else TB

def reduce(m, n):   # fewer triangles, keeping each colour's outline: weld, then collapse
    if len(m.t) <= n: return m
    fresh(); cols, ci = np.unique(np.round(m.c, 5), axis=0, return_inverse=True); v, vi = np.unique(np.round(m.t.reshape(-1, 3), 5), axis=0, return_inverse=True); f = vi.reshape(-1, 3)
    ok = (f[:, 0] != f[:, 1]) & (f[:, 1] != f[:, 2]) & (f[:, 0] != f[:, 2]); f = f[ok]; ci = ci.ravel()[ok]
    me = bpy.data.meshes.new('m'); me.from_pydata(v.tolist(), [], f.tolist())
    for _ in cols: me.materials.append(bpy.data.materials.new('c'))
    me.polygons.foreach_set('material_index', ci[:len(me.polygons)]); o = bpy.data.objects.new('m', me); bpy.context.scene.collection.objects.link(o)
    d = o.modifiers.new('d', 'DECIMATE'); d.ratio = n / len(me.polygons); d.use_collapse_triangulate = True
    e = o.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh(); e.calc_loop_triangles(); co = np.array([x.co[:] for x in e.vertices])
    return Mesh([co[list(q.vertices)] for q in e.loop_triangles], [cols[q.material_index] for q in e.loop_triangles])

shift = lambda m, x, y, z: m.moved(lambda v: v - np.array([x, y, z]))
parts = {}
man = figure('Swat.glb', trooper); her = figure('Soldier.glb', woman)
pack = box(0.3, 0.36, 0.13, TD, 0, 0.34, -0.2) + box(0.26, 0.1, 0.04, STRAP, 0, 0.42, -0.28) + rod(0.055, (-0.17, 0.56, -0.19), (0.17, 0.56, -0.19), STRAP) + box(0.1, 0.12, 0.05, STRAP, -0.09, 0.24, -0.28) + box(0.1, 0.12, 0.05, STRAP, 0.09, 0.24, -0.28)
front = sum((box(0.075, 0.1, 0.045, STRAP, x, 0.24, 0.125) for x in (-0.09, 0, 0.09)), Mesh())
b = shift(man['body'], 0, HIP, 0); parts['body_trooper'] = (b + pack + front, 1300, 240)
hat = b + pack + front; hat = Mesh(hat.t, hat.c.copy()); hi = (hat.t.mean(1)[:, 1] > 0.67) & (hat.c[:, 3] == BODY); hat.c[hi] = YELLOW; parts['body_engineer'] = (hat, 1300, 240)
keep = lambda m, ok: Mesh(m.t[ok(m.t.mean(1)[:, 1])], m.c[ok(m.t.mean(1)[:, 1])])   # her upper body on the shared hips, so the legs fit
w = keep(shift(her['body'], 0, HIP, 0), lambda y: y > 0.09) + keep(b, lambda y: y <= 0.13); cap = dome(0.125, TB, 0, 0.795, -0.01) + box(0.17, 0.016, 0.1, TB, 0, 0.8, 0.135, 0.12); parts['body_marksman'] = (w + cap + pack + front, 1300, 240)
for s, x in (('L', 0.121), ('R', -0.121)):
    parts['thigh' + s] = (shift(man['thigh' + s], x, HIP, 0), 170, 34); parts['shin' + s] = (shift(man['shin' + s], x, KNEE, 0), 220, 40)
sights = {}
for role in HANDS:
    a = shift(figure('Swat.glb', arms_paint, role)['arms'], 0, SHOULDER, 0); g = weapon(role); v = g.t.reshape(-1, 3); fr = v[(v[:, 2] > 0.3) & (abs(v[:, 0] + 0.14) < 0.03)]
    sights[role] = round(float(fr[:, 1].max()), 4); print(role, 'gun', len(g.t), 'arms', len(a.t), 'top of sights', sights[role], 'z', v[:, 2].min().round(2), v[:, 2].max().round(2))
    parts['rig_' + role] = (reduce(a, 520) + reduce(g, 640), 1200, 0, reduce(a, 80) + reduce(g, 70))

blob = b''; views = []; acc = []; meshes = []; nodes = []; final = {}
def put(a, target):
    global blob
    blob += b'\0' * (-len(blob) % 4); views.append({'buffer': 0, 'byteOffset': len(blob), 'byteLength': a.nbytes, 'target': target}); blob += a.tobytes(); return len(views) - 1
for name, spec in parts.items():
    for lod, m in (('', reduce(spec[0], spec[1])), ('_far', spec[3] if len(spec) > 3 else reduce(spec[0], spec[2]))):
        final[name + lod] = m; key = np.c_[np.round(m.t.reshape(-1, 3), 4), np.round(np.repeat(m.c, 3, 0), 4)]; u, ix = np.unique(key, axis=0, return_inverse=True); at = len(acc)
        pos = u[:, :3].astype(np.float32); col = np.round(np.clip(u[:, 3:], 0, 1) * 65535).astype(np.uint16)
        acc += [{'bufferView': put(pos, 34962), 'componentType': 5126, 'count': len(u), 'type': 'VEC3', 'min': pos.min(0).tolist(), 'max': pos.max(0).tolist()},
                {'bufferView': put(col, 34962), 'componentType': 5123, 'normalized': True, 'count': len(u), 'type': 'VEC4'}, {'bufferView': put(ix.ravel().astype(np.uint16), 34963), 'componentType': 5123, 'count': len(m.t) * 3, 'type': 'SCALAR'}]
        meshes.append({'name': name + lod, 'primitives': [{'attributes': {'POSITION': at, 'COLOR_0': at + 1}, 'indices': at + 2}]}); nodes.append({'name': name + lod, 'mesh': len(meshes) - 1})
        print(f'{name + lod:22} {len(m.t):5} triangles')
blob += b'\0' * (-len(blob) % 4)
js = json.dumps({'asset': {'version': '2.0', 'generator': 'spearpoint tools/models/soldiers.py', 'copyright': 'CC0: soldiers and weapons by Quaternius'}, 'scene': 0, 'scenes': [{'nodes': list(range(len(nodes)))}], 'nodes': nodes, 'meshes': meshes, 'accessors': acc, 'bufferViews': views, 'buffers': [{'byteLength': len(blob)}], 'extras': {'sights': sights}}, separators=(',', ':')).encode(); js += b' ' * (-len(js) % 4)
open(sys.argv[1], 'wb').write(struct.pack('<III', 0x46546C67, 2, 28 + len(js) + len(blob)) + struct.pack('<II', len(js), 0x4E4F534A) + js + struct.pack('<II', len(blob), 0x004E4942) + blob); print('wrote', round((28 + len(js) + len(blob)) / 1024), 'KB')

if len(sys.argv) > 2:   # a picture of every role, near and far, put together the way the game does
    fresh(); sc = bpy.context.scene; mats = {}
    def show(m, off, team=(0x3f73d9, 0x223452)):
        me = bpy.data.meshes.new('p'); t = m.t + np.array(off); t = np.stack([t[..., 0], -t[..., 2], t[..., 1]], -1); me.from_pydata(t.reshape(-1, 3).tolist(), [], np.arange(len(t) * 3).reshape(-1, 3).tolist()); ix = []
        for c in m.c:
            k = hexc(team[0]) if c[3] == 0 else hexc(team[1]) if c[3] < 0.5 else tuple(c[:3]); k = tuple(np.round(k, 4))
            if k not in mats: mt = mats[k] = bpy.data.materials.new('c'); mt.use_nodes = True; mt.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (*k, 1); mt.node_tree.nodes['Principled BSDF'].inputs['Roughness'].default_value = 0.9
            if mats[k].name not in [x.name for x in me.materials]: me.materials.append(mats[k])
            ix.append([x.name for x in me.materials].index(mats[k].name))
        me.polygons.foreach_set('material_index', ix); sc.collection.objects.link(bpy.data.objects.new('p', me))
    for i, role in enumerate(HANDS):
        for far, x in (('', (i - 2) * 1.15), ('_far', (i - 2) * 1.15)):
            z = 0 if not far else -2.2; kind = role if role in ('engineer', 'marksman') else 'trooper'
            show(final['body_' + kind + far], (x, HIP, z)); show(final['rig_' + role + far], (x, SHOULDER, z))
            for s, k in (('L', 0.11), ('R', -0.11)): show(final['thigh' + s + far], (x + k, HIP, z)); show(final['shin' + s + far], (x + k, KNEE, z))
    sc.render.engine = 'CYCLES'; sc.cycles.samples = 16; sc.cycles.use_denoising = False; sc.render.resolution_x = 1500; sc.render.resolution_y = 760; sc.view_settings.view_transform = 'Standard'
    sc.world = bpy.data.worlds.new('w'); sc.world.use_nodes = True; bg = sc.world.node_tree.nodes['Background']; bg.inputs[0].default_value = (.55, .6, .68, 1)
    l = bpy.data.objects.new('s', bpy.data.lights.new('s', 'SUN')); l.data.energy = 3; l.rotation_euler = (.9, .3, .5); sc.collection.objects.link(l)
    cam = bpy.data.objects.new('c', bpy.data.cameras.new('c')); sc.collection.objects.link(cam); sc.camera = cam; cam.data.lens = 50
    for k, (pos, look) in enumerate((((-2.6, -6.6, 2.7), (0, .35, .95)), ((2.0, 6.2, 2.2), (0, 0, 1.0)))):
        cam.location = pos; cam.rotation_euler = (Vector(look) - Vector(pos)).to_track_quat('-Z', 'Y').to_euler(); sc.render.filepath = os.path.abspath(sys.argv[2]).replace('.png', f'_{k}.png'); bpy.ops.render.render(write_still=True)
