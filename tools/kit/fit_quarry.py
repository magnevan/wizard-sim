"""Fits the quarry's models that fit.py's box can't: those with parts that move, and those cut or set into the floor.

  blender --background --python tools/kit/fit_quarry.py -- <kit-src/quarry folder> <out folder> [name ...]

Each piece is one file; what moves in it is a node of its own, its origin on the axle it turns about, so the game only
turns that node (glTF axes, the front at +z, u):
  quarry-hammer   `post`, `arm` (turn about z: 0 is the blow, the head flat on the slab; HAMMER.raise lifts it) and `cog`
                  (turn about z; clockwise as seen from the front pushes the arm's tail down). Its origin is the post's
                  foot; the Earth well stands HAMMER.well u to its left, the slab's middle HAMMER.slab u to its right
  earth-well      its amber joints also in an emissive picture, so that the game can brighten and dim them
  hammer-slab     its top level with the floor, all its hollows still over the floor
  quarry-wagon    `body`, `wheel-0` to `wheel-3` (turn about x) and `load`, two cut blocks in it; it is pushed toward +z
  quarry-crane    `crane` and `load`, the hanging block, its origin at the jib's end so that it can swing
  quarry-face     a run of worked rock face, both ends cut flat and faced with stone of its own
why: code/2026-12-24-quarry-models
"""
import math, os, sys
import bpy, bmesh
import numpy as np
from mathutils import Matrix, Vector

SRC, OUT, *ONLY = sys.argv[sys.argv.index('--') + 1:]
HAMMER = {'well': 5.1, 'slab': 6.4, 'pivot': 4.4, 'head': 4.0, 'raise': 40}      # u, deg; raised, a brute (3.6 u) stands clear under the head
T, S, R = Matrix.Translation, Matrix.Diagonal, Matrix.Rotation


# the greys' paint, times this: the golden hour's violet shade turns a neutral grey navy; and the pale stone's, which it bleaches
PAINT = {'hammer-head': (1.06, 1.0, 0.90), 'earth-well': (1.18, 1.0, 0.78), 'wagon': (1.16, 1.0, 0.80), 'slab': (1.05, 1.0, 0.91),
         'blocks': (1.0, 0.92, 0.78), 'crane-load': (1.0, 0.92, 0.78)}


def load(name, budget):
    """One model of kit-src/quarry, welded, its holes filled, and decimated."""
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=os.path.join(SRC, name, 'model.glb'))
    new = [o for o in bpy.data.objects if o not in before]; ob = next(o for o in new if o.type == 'MESH')
    w = ob.matrix_world.copy(); ob.parent = None; ob.matrix_world = Matrix(); ob.data.transform(w)
    for o in new:
        if o is not ob: bpy.data.objects.remove(o)
    bm = bmesh.new(); bm.from_mesh(ob.data); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-4)
    bmesh.ops.holes_fill(bm, edges=[e for e in bm.edges if e.is_boundary], sides=0)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:]); bm.to_mesh(ob.data); bm.free()
    for m in ob.data.materials: m.use_backface_culling = False; m.name = name
    thin(ob, budget); ob.name = name
    if name in PAINT: repaint(ob, lambda px: np.clip(px * PAINT[name], 0, 1))
    return ob


def picture(ob):
    for n in ob.data.materials[0].node_tree.nodes:
        if n.type == 'TEX_IMAGE' and any(l.to_socket.name == 'Base Color' for l in n.outputs['Color'].links): return n


def repaint(ob, f):
    """Changes the base colour's picture: f takes and gives its pixels' r, g, b."""
    im = picture(ob).image; px = np.empty(len(im.pixels), 'f'); im.pixels.foreach_get(px); px = px.reshape(-1, 4)
    px[:, :3] = f(px[:, :3]); im.pixels.foreach_set(px.ravel()); im.update(); im.pack()


def thin(ob, budget):
    tris = sum(len(p.vertices) - 2 for p in ob.data.polygons)
    if tris <= budget: return
    m = ob.modifiers.new('dec', 'DECIMATE'); m.ratio = budget / tris
    with bpy.context.temp_override(object=ob, active_object=ob, selected_objects=[ob]): bpy.ops.object.modifier_apply(modifier=m.name)


def verts(ob):
    a = np.empty(len(ob.data.vertices) * 3); ob.data.vertices.foreach_get('co', a); return a.reshape(-1, 3)


def box(ob):
    v = verts(ob); return v.min(0), v.max(0)


def cut(ob, co, no):
    """Drops what lies past a plane and closes the cut."""
    bm = bmesh.new(); bm.from_mesh(ob.data)
    r = bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=co, plane_no=no, clear_outer=True)
    bmesh.ops.holes_fill(bm, edges=[e for e in r['geom_cut'] if isinstance(e, bmesh.types.BMEdge) and e.is_boundary], sides=0)
    bm.to_mesh(ob.data); bm.free()


def copy(ob, name):
    c = ob.copy(); c.data = ob.data.copy(); c.name = name; bpy.context.collection.objects.link(c); return c


def join(name, *obs):
    with bpy.context.temp_override(object=obs[0], active_object=obs[0], selected_objects=list(obs), selected_editable_objects=list(obs)): bpy.ops.object.join()
    obs[0].name = obs[0].data.name = name; return obs[0]


def at(ob, x, y, z):
    """Puts a node's origin somewhere: its mesh is already drawn about that origin."""
    ob.location = (x, y, z)


def hammer():
    # the post: Meshy stood its two pillars too far apart for the beam, so each half comes in toward the other
    post = load('hammer-post', 6000); lo, hi = box(post); axle = 0.61
    s = HAMMER['pivot'] / (axle - lo[2]); near = 0.2
    halves = []
    for side in (-1, 1):
        h = copy(post, f'half{side}'); h.data.transform(T((-side * near, 0, 0))); cut(h, (0, 0, 0), (-side, 0, 0)); halves.append(h)
    bpy.data.objects.remove(post)
    post = join('post', *halves); post.data.transform(R(math.pi / 2, 4, 'Z') @ S((s, s, s, 1)) @ T((0, 0, -lo[2])))
    v = verts(post); mid = v[(abs(v[:, 2] - 2) < 0.4)]; print('  gap between the pillars', round(mid[mid[:, 1] > 0, 1].min() - mid[mid[:, 1] < 0, 1].max(), 2))
    # the arm, struck: the head stands flat on the slab, the beam slopes down to its socket
    head = load('hammer-head', 6000); lo, hi = box(head); k = HAMMER['head'] / (hi[2] - lo[2])
    head.data.transform(R(math.pi / 2, 4, 'Z').inverted() @ S((k * 1.08, k, k, 1)) @ T((0, 0, -lo[2])))       # the socket (at -y) to -x
    v = verts(head); block = v[v[:, 2] > 0.9 * HAMMER['head']]; stone = (block[:, 0].min() + block[:, 0].max()) / 2; face = v[v[:, 2] < 0.6, 0].min() - 0.12
    for p in head.data.vertices:      # its socket shorter, so that the beam reaches nearly to the stone
        if p.co.x < face: p.co.x = face + (p.co.x - face) * 0.5
    v = verts(head); mouth = v[:, 0].min()
    sock = v[v[:, 0] < mouth + 0.2]; sz = (sock[:, 2].min() + sock[:, 2].max()) / 2
    head.data.transform(T((HAMMER['slab'] - stone, 0, 0.06))); mouth += HAMMER['slab'] - stone; sz += 0.06
    beam = load('hammer-beam', 3500); lo, hi = box(beam)
    end = Vector((mouth + 0.12, 0, sz)); piv = Vector((0, 0, HAMMER['pivot'])); reach = (end - piv).length; tail = 3.6
    slope = math.atan2(piv.z - end.z, end.x)
    beam.data.transform(T(piv) @ R(slope, 4, 'Y') @ S(((reach) / hi[0], 1.26 / (hi[1] - lo[1]), 1.26 / (hi[2] - lo[2]), 1)))
    # (the strap with the axle's hole is the beam's middle, so the tail is stretched apart from the reach)
    inv = R(-slope, 4, 'Y') @ T(-piv)
    beam.data.transform(inv)
    for p in beam.data.vertices:
        if p.co.x < 0: p.co.x *= tail / reach
    beam.data.transform(inv.inverted())
    arm = join('arm', head, beam); arm.data.transform(T(-piv)); at(arm, 0, 0, HAMMER['pivot'])
    cog = load('cog', 6000); lo, hi = box(cog); c = 3.2 / (hi[2] - lo[2]); cog.data.transform(S((c, c * 0.95, c, 1)))
    cog.name = cog.data.name = 'cog'; at(cog, -HAMMER['well'], 0, 2.35)
    print(f'  beam slopes {math.degrees(slope):.1f} deg struck; socket at {sz:.2f}, head {box(arm)[0].round(2)} {box(arm)[1].round(2)} about the axle')


EMBER = (1.0, 0.55, 0.12)      # the joints' light


def well():
    ob = load('earth-well', 14000); lo, hi = box(ob); s = 5.7 / (hi[0] - lo[0])
    ob.data.transform(S((s, s, s, 1)) @ T((-(lo[0] + hi[0]) / 2, -(lo[1] + hi[1]) / 2, -lo[2])))
    im = picture(ob).image; w, h = im.size; hot = None
    def dim(px):      # the joints are dark in the paint, and bright only by their own light
        nonlocal hot
        hot = np.clip((px[:, 0] - px[:, 2] - 0.42) / 0.25, 0, 1) * np.clip((px[:, 0] - 0.6) / 0.2, 0, 1)
        return px * (1 - 0.7 * hot[:, None])
    repaint(ob, dim); lit = np.ones((w * h, 4), 'f'); lit[:, :3] = hot[:, None] * EMBER
    glow = bpy.data.images.new('earth-well-glow', w, h); glow.pixels.foreach_set(lit.ravel()); glow.scale(1024, 1024); glow.pack()
    nt = ob.data.materials[0].node_tree; t = nt.nodes.new('ShaderNodeTexImage'); t.image = glow
    bs = next(n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED'); nt.links.new(t.outputs['Color'], bs.inputs['Emission Color']); bs.inputs['Emission Strength'].default_value = 1
    print('  glowing share of the picture', round(float((hot > 0.5).mean()), 3))


SLAB = (0.03, 0.12)


def slab():
    ob = load('slab', 7000); lo, hi = box(ob); s = 5.0 / (hi[0] - lo[0])
    ob.data.transform(S((s, s, s, 1)) @ T((-(lo[0] + hi[0]) / 2, -(lo[1] + hi[1]) / 2, -hi[2])))
    # its hollow, cracks and rim pressed into the last SLAB u over the floor: what lay lower would let the floor show through
    v = verts(ob); top = ob.data.vertex_normals; up = np.array([n.vector.z for n in top]) > 0.35; low = v[up & (np.hypot(v[:, 0], v[:, 1]) < 2.4), 2].min()
    for p in ob.data.vertices:
        p.co.z = SLAB[0] + (SLAB[1] - SLAB[0]) * (p.co.z - low) / -low if p.co.z > low - 0.01 else p.co.z
    ob.name = 'hammer-slab'


def islands(ob):
    """The mesh's loose parts, as lists of vertex numbers."""
    par = list(range(len(ob.data.vertices)))
    def f(i):
        while par[i] != i: par[i] = par[par[i]]; i = par[i]
        return i
    for e in ob.data.edges:
        a, b = map(f, e.vertices)
        if a != b: par[a] = b
    out = {}
    for i in range(len(par)): out.setdefault(f(i), []).append(i)
    return sorted(out.values(), key=len, reverse=True)


def keep(ob, test):
    bm = bmesh.new(); bm.from_mesh(ob.data)
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if not test(f)], context='FACES'); bm.to_mesh(ob.data); bm.free()


def crop(name, budget, lo, hi):
    """One object of a sheet: what lies between two bounds along x."""
    ob = load(name, budget); keep(ob, lambda f: lo < f.calc_center_median().x < hi); return ob


def stood(ob, s, turn=0):
    """Scales by s, turns, and stands it on the floor about its middle."""
    ob.data.transform(R(turn, 4, 'Z') @ S((s, s, s, 1))); lo, hi = box(ob)
    ob.data.transform(T((-(lo[0] + hi[0]) / 2, -(lo[1] + hi[1]) / 2, -lo[2]))); return ob


# the sheet of cut blocks: bounds along x, the turn that squares each (deg)
BLOCKS = {'quarry-block-cube': (-1, -0.4, 24), 'quarry-block-pair': (-0.4, 0.35, 0), 'quarry-block-long': (0.35, 1, -14)}
BLOCK = 3.4


def block(name):
    a, b, turn = BLOCKS[name]; ob = stood(crop('blocks', 15000, a, b), BLOCK, math.radians(turn)); ob.name = name; thin(ob, 2600); return ob


# the wagon's wheels in Meshy's model: their middles along it, their middle's height, radius, and where they begin out from its middle line
WHEELS = dict(x=(-0.68, 0.17), z=-0.23, r=0.212, out=0.425)
WAGON = 2.5


def wagon():
    """Meshy's wagon is one skin: its wheels are cut out of it and both sides of the cuts closed. Its shafts lie toward +x there."""
    ob = load('wagon', 10 ** 9); W = WHEELS; turn = R(-math.pi / 2, 4, 'Z'); floor = box(ob)[0][2]; k = 0
    def on(f, x, y):
        c = f.calc_center_median(); return c.y * y > W['out'] and math.hypot(c.x - x, c.z - W['z']) < W['r']
    for x in W['x']:
        for y in (-1, 1):
            w = copy(ob, f'wheel-{k}'); keep(w, lambda f: on(f, x, y)); keep(ob, lambda f: not on(f, x, y))
            for o in (w, ob):
                bm = bmesh.new(); bm.from_mesh(o.data); bmesh.ops.holes_fill(bm, edges=[e for e in bm.edges if e.is_boundary], sides=0)
                bmesh.ops.triangulate(bm, faces=[f for f in bm.faces if len(f.verts) > 4]); bm.to_mesh(o.data); bm.free()
            lo, hi = box(w); c = Vector((lo + hi) / 2); print('  wheel', k, 'middle', [round(a, 3) for a in c], 'across', (hi - lo).round(3))
            w.data.transform(turn @ S((WAGON,) * 3 + (1,)) @ T(-c)); thin(w, 700); w.name = w.data.name = f'wheel-{k}'
            p = turn @ (Vector((c.x + 0.25, c.y, c.z - floor)) * WAGON); at(w, *p); k += 1
    ob.data.transform(turn @ S((WAGON,) * 3 + (1,)) @ T((0.25, 0, -floor))); thin(ob, 6000); ob.name = ob.data.name = 'body'
    long, cube = block('quarry-block-long'), block('quarry-block-cube')
    long.data.transform(T((-0.42, 0.05, 0)) @ S((0.8, 0.8, 0.95, 1))); cube.data.transform(T((0.47, 0.2, 0)) @ S((0.62, 0.95, 0.95, 1)) @ R(0.08, 4, 'Z'))
    pile = join('load', long, cube); at(pile, 0, 0.16, 1.28)


def crane():
    ob = load('crane', 9000); lo, hi = box(ob); s = 6 / (hi[2] - lo[2]); ob.data.transform(S((s, s, s, 1)) @ T((0, -(lo[1] + hi[1]) / 2, -lo[2]))); ob.name = ob.data.name = 'crane'
    v = verts(ob); tip = v[v[:, 0] < v[:, 0].min() + 0.5]; x, z = v[:, 0].min() + 0.35, tip[:, 2].min() + 0.1
    y = (tip[:, 1].min() + tip[:, 1].max()) / 2; rope = 1.5
    ld = load('crane-load', 4000); lo, hi = box(ld); k = 2.3 / (hi[2] - lo[2])
    ld.data.transform(T((0, 0, -rope)) @ S((k, k, k, 1)) @ T((-(lo[0] + hi[0]) / 2, -(lo[1] + hi[1]) / 2, -hi[2])))
    # the rope up to the jib, in the paint of the load's own rope
    top = max(ld.data.polygons, key=lambda p: p.center.z); uv = ld.data.uv_layers.active.data[top.loop_start].uv.copy()
    bm = bmesh.new(); bmesh.ops.create_cone(bm, segments=8, radius1=0.065, radius2=0.065, depth=rope + 0.35); me = bpy.data.meshes.new('rope'); bm.to_mesh(me); bm.free()
    r = bpy.data.objects.new('rope', me); bpy.context.collection.objects.link(r); me.transform(T((0, 0, -(rope - 0.05) / 2))); me.materials.append(ld.data.materials[0])
    lay = me.uv_layers.new(name=ld.data.uv_layers.active.name)
    for l in lay.data: l.uv = uv
    ld = join('load', ld, r); at(ld, x, y, z); print('  jib end', round(x, 2), round(y, 2), round(z, 2), 'the block hangs', round(z + box(ld)[0][2], 2), 'over the floor')


def ends(ob, x, across):
    """Gives a cut end stone of its own: a picture of the face's front, as seen square on, on every triangle in the plane x."""
    from mathutils.bvhtree import BVHTree
    me = ob.data; me.calc_loop_triangles(); v = verts(ob); lo, hi = v.min(0), v.max(0); tri = [t.vertices[:] for t in me.loop_triangles]
    tree = BVHTree.FromPolygons([p.co for p in me.vertices], tri); im = picture(ob).image; w, h = im.size
    px = np.empty(len(im.pixels), 'f'); im.pixels.foreach_get(px); px = px.reshape(h, w, 4); uv = me.uv_layers.active.data
    H = 512; W = round(H * (hi[1] - lo[1]) / (hi[2] - lo[2])); out = np.ones((H, W, 4), 'f'); last = np.array((0.5, 0.35, 0.2))
    for j in range(H):
        for i in range(W):
            p = Vector((across + (i + 0.5) / W * (hi[1] - lo[1]), lo[1] - 1, lo[2] + (j + 0.5) / H * (hi[2] - lo[2])))
            at, n, f, _ = tree.ray_cast(p, Vector((0, 1, 0)))
            if f is not None and n.y < -0.5:
                a, b, c = (Vector(me.vertices[k].co) for k in tri[f]); e, g, q = b - a, c - a, at - a
                d = e.dot(e) * g.dot(g) - e.dot(g) ** 2; s = (g.dot(g) * q.dot(e) - e.dot(g) * q.dot(g)) / d; t = (e.dot(e) * q.dot(g) - e.dot(g) * q.dot(e)) / d
                A, B, C = (uv[k].uv for k in me.loop_triangles[f].loops); m = A + (B - A) * s + (C - A) * t
                last = px[min(h - 1, max(0, int(m.y * h))), min(w - 1, max(0, int(m.x * w))), :3]
            out[j, i, :3] = last
    pic = bpy.data.images.new('quarry-face-end', W, H); pic.pixels.foreach_set(out.ravel()); pic.pack()
    m = bpy.data.materials.new('quarry-face-end'); m.use_nodes = True; nt = m.node_tree; bs = next(n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED')
    t = nt.nodes.new('ShaderNodeTexImage'); t.image = pic; nt.links.new(t.outputs['Color'], bs.inputs['Base Color']); bs.inputs['Roughness'].default_value = 0.8
    me.materials.append(m)
    for p in me.polygons:
        if all(abs(abs(me.vertices[k].co.x) - x) < 1e-3 for k in p.vertices):
            p.material_index = 1; p.use_smooth = False
            for l in p.loop_indices:
                c = me.vertices[me.loops[l].vertex_index].co; uv[l].uv = ((c.y - lo[1]) / (hi[1] - lo[1]), (c.z - lo[2]) / (hi[2] - lo[2]))


def face():
    ob = load('quarry-face', 26000); lo, hi = box(ob); cut(ob, (-0.8, 0, 0), (-1, 0, 0)); cut(ob, (0.8, 0, 0), (1, 0, 0)); ends(ob, 0.8, 0.08); s = 4 / 0.6 / (hi[2] - lo[2])
    ob.data.transform(S((s, s, s, 1)) @ T((0, -hi[1], -lo[2]))); ob.name = 'quarry-face'; print('  box', *[b.round(2) for b in box(ob)])


bpy.ops.wm.read_factory_settings(use_empty=True)
MAKE = {'quarry-hammer': hammer, 'earth-well': well, 'hammer-slab': slab, 'quarry-wagon': wagon, 'quarry-crane': crane, 'quarry-face': face, **{n: (lambda n=n: block(n)) for n in BLOCKS}}
for name in ONLY or MAKE:
    bpy.ops.wm.read_factory_settings(use_empty=True); print(name); MAKE[name]()
    print('  triangles', sum(len(p.vertices) - 2 for o in bpy.data.objects for p in o.data.polygons))
    bpy.ops.export_scene.gltf(filepath=os.path.join(OUT, name + '.glb'), export_format='GLB', export_image_format='JPEG', export_jpeg_quality=88, use_selection=False)
