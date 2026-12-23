"""Takes the east lantern off the battery tower, for the goblin that makes off with it (sim garden.ts).

  <python with bpy> tools/kit/tower_lantern.py <tower with its lantern.glb> <tower out.glb> <lantern out.glb>

Run once on 2026-12-23. The tower is built in code since (world/battery-tower.ts), its hook with it; only the lantern this wrote is used. To run it again take the tower from before:
  git show 1390d54:game/content/generated/meshy/kit/battery-tower.glb > /tmp/tower.glb

The lantern and its bands are loose parts of the tower's one mesh, so it comes away whole. In its place the tower gets a bracket with a
bent hook and a torn chain, wearing a spot of the tower's own brass. The lantern is written as two meshes, `lantern` and
`cap` (the knob it loses on the way), stood on its foot, 1 u tall, with a small texture of its own baked from the tower's.
"""
import math, sys

import numpy as np
import bpy, bmesh
from mathutils import Matrix, Vector

SRC, TOWER, LANTERN = sys.argv[-3:]
BOX = ((3.7, -1.05, 2.4), (6.2, 1.05, 9.4))   # u: the lantern, in the tower's frame (x east, y north, z up)
FOOT, NECK = 4.12, 8.22   # u up: its bottom collar (the post under it is dropped), and where the knob begins
TEX = 512


def loose(bm):
    """The vertices of each loose part (parts touch where the export split a vertex, so by place, not by link)."""
    at = {}
    for v in bm.verts: at.setdefault(tuple(round(c, 4) for c in v.co), []).append(v)
    seen, parts = set(), []
    for v0 in bm.verts:
        if v0 in seen: continue
        part, todo = [], [v0]; seen.add(v0)
        while todo:
            v = todo.pop(); part.append(v)
            for o in [e.other_vert(v) for e in v.link_edges] + at[tuple(round(c, 4) for c in v.co)]:
                if o not in seen: seen.add(o); todo.append(o)
        parts.append(part)
    return parts


def tube(bm, uv, spot, pts, r, sides=8, shut=False):
    """A round bar along pts (closed on itself if `shut`), every corner at one spot of the texture."""
    rings, n = [], len(pts)
    pts = [Vector(p) for p in pts]
    for i, p in enumerate(pts):
        a, b = (pts[i - 1], pts[(i + 1) % n]) if shut else (pts[max(0, i - 1)], pts[min(n - 1, i + 1)])
        d = (b - a).normalized(); u = d.cross(Vector((0, 1, 0)) if abs(d.y) < 0.9 else Vector((1, 0, 0))).normalized(); w = d.cross(u)
        rings.append([bm.verts.new(p + (u * math.cos(t) + w * math.sin(t)) * r) for t in (k * math.tau / sides for k in range(sides))])
    faces = []
    for i in range(n if shut else n - 1):
        a, b = rings[i], rings[(i + 1) % n]
        faces += [bm.faces.new((a[k], a[(k + 1) % sides], b[(k + 1) % sides], b[k])) for k in range(sides)]
    if not shut: faces += [bm.faces.new(rings[0][::-1]), bm.faces.new(rings[-1])]
    for f in faces:
        f.smooth = True
        for l in f.loops: l[uv].uv = spot
    return faces


def bracket(bm, uv, spot):
    made = tube(bm, uv, spot, [(3.7, 0, 9.75), (4.45, 0, 9.75)], 0.34, 10)   # its rose on the wall
    made += tube(bm, uv, spot, [(4.2, 0, 9.75), (5.3, 0, 9.78), (5.75, 0, 9.66), (6.0, 0, 9.35), (5.98, 0, 9.0), (5.75, 0.05, 8.75), (5.45, 0.12, 8.78), (5.3, 0.2, 9.0)], 0.13)   # the hook, bent open
    z = 8.72
    for k in range(4):   # the chain, its last link torn open
        ring = [(math.cos(t) * 0.17, math.sin(t) * 0.29) for t in (j * math.tau / 12 for j in range(12))]
        if k == 3: ring = ring[2:11]
        flat = k % 2 == 0
        made += tube(bm, uv, spot, [(5.75 + (0 if flat else a), 0.05 + (a if flat else 0), z - 0.2 + b) for a, b in ring], 0.06, 6, k < 3)
        z -= 0.43
    bmesh.ops.recalc_face_normals(bm, faces=made)


def cut(me, z, keep_above):
    bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-4)
    r = bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=(0, 0, z), plane_no=(0, 0, 1), clear_outer=not keep_above, clear_inner=keep_above)
    edges = [e for e in r['geom_cut'] if isinstance(e, bmesh.types.BMEdge)]
    if edges: bmesh.ops.contextual_create(bm, geom=edges)
    bm.to_mesh(me); bm.free()


def bake(obs, mat):
    """The objects' colours from the tower's material into one small picture, on UVs of their own."""
    img = bpy.data.images.new('lantern', TEX, TEX); src = next(l.from_node.image for l in mat.node_tree.links if l.to_socket.name == 'Base Color')
    for o in obs:
        me = o.data; me.uv_layers[0].name = 'old'; me.uv_layers.new(name='own'); me.uv_layers.active = me.uv_layers['own']
    bpy.ops.object.select_all(action='DESELECT')
    for o in obs: o.select_set(True)
    bpy.context.view_layer.objects.active = obs[0]
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.smart_project(angle_limit=1.1, island_margin=0.012); bpy.ops.object.mode_set(mode='OBJECT')
    m = bpy.data.materials.new('bake'); m.use_nodes = True; nt = m.node_tree; nt.nodes.clear()
    uv, tex, em, out, to = (nt.nodes.new(k) for k in ('ShaderNodeUVMap', 'ShaderNodeTexImage', 'ShaderNodeEmission', 'ShaderNodeOutputMaterial', 'ShaderNodeTexImage'))
    uv.uv_map = 'old'; tex.image = src; to.image = img; nt.nodes.active = to
    nt.links.new(uv.outputs[0], tex.inputs[0]); nt.links.new(tex.outputs[0], em.inputs[0]); nt.links.new(em.outputs[0], out.inputs[0])
    for o in obs: o.data.materials.clear(); o.data.materials.append(m)
    sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.samples = 4; sc.cycles.device = 'CPU'
    bpy.ops.object.bake(type='EMIT', margin=6)
    # carried off it lies in shadow, brown on brown paving: its brass a step lighter, and its lit panes shine of themselves
    px = np.array(img.pixels[:], np.float32).reshape(-1, 4); lit = np.clip((px[:, 1:2] - 0.66) / 0.18, 0, 1) * np.clip((px[:, :1] - 0.84) / 0.08, 0, 1)
    px[:, :3] = px[:, :3] ** 0.8; img.pixels[:] = px.ravel()
    glow = bpy.data.images.new('lantern-glow', TEX, TEX); shine = px.copy(); shine[:, :3] *= lit * (1, 0.85, 0.5); glow.pixels[:] = shine.ravel()
    for i, end in ((img, '.png'), (glow, '-glow.png')): i.filepath_raw = LANTERN + end; i.file_format = 'PNG'; i.save()
    f = bpy.data.materials.new('lantern'); f.use_nodes = True; b = f.node_tree.nodes['Principled BSDF']
    t = f.node_tree.nodes.new('ShaderNodeTexImage'); t.image = img; f.node_tree.links.new(t.outputs[0], b.inputs['Base Color'])
    g = f.node_tree.nodes.new('ShaderNodeTexImage'); g.image = glow; f.node_tree.links.new(g.outputs[0], b.inputs['Emission Color']); b.inputs['Emission Strength'].default_value = 2.6
    b.inputs['Metallic'].default_value = 0.35; b.inputs['Roughness'].default_value = 0.5
    for o in obs: o.data.uv_layers.remove(o.data.uv_layers['old']); o.data.materials.clear(); o.data.materials.append(f)


def export(path, obs, quality):
    bpy.ops.object.select_all(action='DESELECT')
    for o in obs: o.select_set(True)
    bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', use_selection=True, export_yup=True, export_image_format=quality, export_animations=False)


bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=SRC)
tower = next(o for o in bpy.data.objects if o.type == 'MESH'); mat = tower.data.materials[0]
bm = bmesh.new(); bm.from_mesh(tower.data); uv = bm.loops.layers.uv.active
inside = lambda v: all(lo <= c <= hi for lo, c, hi in zip(BOX[0], v.co, BOX[1]))
parts = [p for p in loose(bm) if all(map(inside, p)) and sum(v.co.x for v in p) / len(p) > 4.4]   # its body, and the bands round it
part = [v for p in parts for v in p]; own = set(part)
collar = max((f for f in bm.faces if set(f.verts) <= own and f.calc_center_median().z < 7.72 and f.calc_center_median().z > 7.3), key=lambda f: f.calc_area())
spot = sum((l[uv].uv for l in collar.loops), Vector((0, 0))) / len(collar.loops)
print('the lantern:', len(parts), 'parts,', len(part), 'vertices; brass at', tuple(spot))
only = bm.copy(); only.verts.ensure_lookup_table(); idx = {v.index for v in part}
bmesh.ops.delete(only, geom=[v for v in only.verts if v.index not in idx], context='VERTS')
bmesh.ops.delete(bm, geom=part, context='VERTS')
bracket(bm, uv, spot); bm.to_mesh(tower.data); bm.free()
export(TOWER, [tower], 'AUTO')
obs = []
for name in ('lantern', 'cap'):
    me = bpy.data.meshes.new(name); only.to_mesh(me); me.materials.append(mat)
    if name == 'lantern': cut(me, FOOT, True); cut(me, NECK, False)
    else: cut(me, NECK, True)
    o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o); obs.append(o)
bake(obs, mat)
xs = [v.co for v in obs[0].data.vertices]; mid = [(min(c[i] for c in xs) + max(c[i] for c in xs)) / 2 for i in (0, 1)]; k = 1 / (9.29 - FOOT)
for o in obs: o.data.transform(Matrix.Scale(k, 4) @ Matrix.Translation((-mid[0], -mid[1], -FOOT)))   # (the knob stays where it sits on it)
export(LANTERN, obs, 'JPEG')
