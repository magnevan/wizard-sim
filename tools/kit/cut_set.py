"""Cuts a fitted whole building into kit pieces, all in one GLB so they share its texture.

  blender --background --python tools/kit/cut_set.py -- <fitted.glb> <out-set.glb> [sheet prefix]

The pieces are listed in wk_pieces.py. A panel comes out with its lower left corner at the origin, its length along x,
the wall's plane at depth 0 and its front toward glTF +z; its own width and height (u) ride along as extras w and h, so
the renderer can stretch it to a bay. A part comes out with its base centre at the origin. The renderer loads a file
named *-set.glb as its named pieces (loadKitArt). With a sheet prefix, also renders each piece alone to
<prefix>-<name>.png, for set_sheet.py to lay out as the kit's sheet.
"""
import math, os, sys
import bpy, bmesh
from mathutils import Matrix, Vector
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from wk_pieces import NO_SLATES, PANELS, PARTS, PX

argv = sys.argv[sys.argv.index('--') + 1:]
src, dst = argv[0], argv[1]; sheet = argv[2] if len(argv) > 2 else None
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=src)
ob = next(o for o in bpy.context.scene.objects if o.type == 'MESH')
bpy.context.view_layer.objects.active = ob; ob.select_set(True)
bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)

# each side as a turn about z that brings its outward normal to -y and its picture's left-to-right to +x,
# and how a picture's px reads as the turned x
SIDES = {'front': (0, lambda p: p / PX - 28), 'back': (math.pi, lambda p: p / PX - 28),
         'left': (math.pi / 2, lambda p: p / PX - 14), 'right': (-math.pi / 2, lambda p: p / PX - 14)}


def clip(bm, co, no):
    bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=co, plane_no=no, clear_outer=True)


def copy(name, mat):
    o = ob.copy(); o.data = ob.data.copy(); o.name = o.data.name = name; bpy.context.scene.collection.objects.link(o)
    o.data.transform(mat); o.data.update()
    return o


made = []
for name, side, p0, p1, top, bot, proud, deep in PANELS:
    turn, ax = SIDES[side]
    x0, x1, z0, z1 = ax(p0), ax(p1), (1000 - bot) / PX - 1, (1000 - top) / PX - 1
    o = copy(name, Matrix.Rotation(turn, 4, 'Z'))
    bm = bmesh.new(); bm.from_mesh(o.data)
    clip(bm, (x0, 0, 0), (-1, 0, 0)); clip(bm, (x1, 0, 0), (1, 0, 0)); clip(bm, (0, 0, z0), (0, 0, -1)); clip(bm, (0, 0, z1), (0, 0, 1))
    # the wall's plane: where most of the area that faces out lies, among what faces out in the nearer half
    hist = {}
    for f in bm.faces:
        if f.normal.y < -0.85:
            k = round(f.calc_center_median().y / 0.05); hist[k] = hist.get(k, 0) + f.calc_area()
    near = min(hist); cand = {k: a for k, a in hist.items() if k < near + 80}      # within 4 u of the nearest: this wall, not the far one
    face = max(cand, key=cand.get) * 0.05
    clip(bm, (0, face - proud, 0), (0, -1, 0)); clip(bm, (0, face + deep, 0), (0, 1, 0))
    if name in NO_SLATES:                                  # the roof over a gable end goes: the building's own roof covers it, and two would fight
        cx, hw = (x0 + x1) / 2, (x1 - x0) / 2
        zap = max(v.co.z for v in bm.verts if abs(v.co.x - cx) > 0.7)       # the slates' top, beside the finial
        def slate(f):                                      # faces up or down, away from the middle, near or over the line from the eaves to the apex
            c = f.calc_center_median(); a = abs(c.x - cx)
            return a > 0.7 and abs(f.normal.z) > 0.2 and c.z > z0 + (zap - z0) * (1 - a / hw) - 0.9
        bmesh.ops.delete(bm, geom=[f for f in bm.faces if slate(f)], context='FACES')
    bm.to_mesh(o.data); bm.free()
    o.data.transform(Matrix.Translation(Vector((-x0, -face, -z0)))); o.data.update()
    o['w'] = round(x1 - x0, 3); o['h'] = round(z1 - z0, 3)
    made.append((o, x1 - x0))
    print(f'panel {name}: {o["w"]} x {o["h"]} u, wall at {face:.2f}, {sum(len(p.vertices) - 2 for p in o.data.polygons)} tris')
for name, x0, x1, y0, y1, z0, z1 in PARTS:
    o = copy(name, Matrix.Identity(4))
    bm = bmesh.new(); bm.from_mesh(o.data)
    for v, co, no in ((x0, 0, -1), (x1, 0, 1), (y0, 1, -1), (y1, 1, 1), (z0, 2, -1), (z1, 2, 1)):
        if v is None: continue
        c = [0, 0, 0]; c[co] = v; n = [0, 0, 0]; n[co] = no; clip(bm, c, n)
    bm.to_mesh(o.data); bm.free()
    vs = [v.co for v in o.data.vertices]
    lo = Vector((min(v.x for v in vs), min(v.y for v in vs), min(v.z for v in vs))); hi = Vector((max(v.x for v in vs), max(v.y for v in vs), max(v.z for v in vs)))
    o.data.transform(Matrix.Translation(Vector((-(lo.x + hi.x) / 2, -(lo.y + hi.y) / 2, -lo.z)))); o.data.update()
    o['w'] = round(hi.x - lo.x, 3); o['d'] = round(hi.y - lo.y, 3); o['h'] = round(hi.z - lo.z, 3)
    made.append((o, hi.x - lo.x))
    print(f'part {name}: {o["w"]} x {o["d"]} x {o["h"]} u, {sum(len(p.vertices) - 2 for p in o.data.polygons)} tris')
bpy.data.objects.remove(ob)
bpy.ops.export_scene.gltf(filepath=dst, export_format='GLB', use_selection=False, export_extras=True)

if sheet:                                                  # each piece alone, from the front and a little above and aside, 48 px a u: <sheet>-<name>.png (sheet.py lays them out)
    sc = bpy.context.scene
    sc.render.engine = 'BLENDER_WORKBENCH'; sc.display.shading.light = 'STUDIO'; sc.display.shading.color_type = 'TEXTURE'
    sc.display.shading.show_cavity = True; sc.display.shading.show_shadows = True
    sc.view_settings.view_transform = 'Standard'; sc.render.film_transparent = True
    cd = bpy.data.cameras.new('cam'); cd.type = 'ORTHO'; cd.ortho_scale = 14
    cam = bpy.data.objects.new('cam', cd); sc.collection.objects.link(cam); sc.camera = cam
    sc.render.resolution_x = sc.render.resolution_y = 672
    for o, w in made:
        for p, _ in made: p.hide_render = p is not o
        part = o.get('d') is not None
        c = Vector((0 if part else w / 2, 0, o['h'] / 2)); d = Vector((0.4, -1, 0.3)).normalized()
        cam.location = c + d * 60; cam.rotation_euler = (c - cam.location).to_track_quat('-Z', 'Y').to_euler()
        sc.render.filepath = f'{sheet}-{o.name}.png'; bpy.ops.render.render(write_still=True)
