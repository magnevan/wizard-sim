"""Held props for clip rigs (render.py --prop=props.py:<name>@<Bone>), drawn after tools/sprites-3d/input/roster/weapons.png.

Each prop is built in its bone's frame (render.py `frame`): origin at the bone's head (the wrist for a hand, the elbow
for a forearm), X along the limb toward the fingers, Z toward the character's forward as far as the limb allows, Y = Z x X.
Units are the render's: a goblin stands 1.98 tall (about a metre), so 0.1 is about 5 cm. Shapes are chunky on purpose:
at 32 px a knife is a few pixels.
"""
import math, os
import bpy
from mathutils import Matrix, Vector


def mat(name, rgb, emit=0.0):
    m = bpy.data.materials.get(name)
    if m: return m
    m = bpy.data.materials.new(name); m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*rgb, 1)
    b.inputs['Roughness'].default_value = 0.6
    if emit:
        b.inputs['Emission Color'].default_value = (*rgb, 1); b.inputs['Emission Strength'].default_value = emit
    return m


IRON = lambda: mat('prop iron', (0.32, 0.32, 0.34))
WOOD = lambda: mat('prop wood', (0.45, 0.24, 0.10))
LEATHER = lambda: mat('prop leather', (0.30, 0.15, 0.07))
BRASS = lambda: mat('prop brass', (0.78, 0.55, 0.15))
STONE = lambda: mat('prop stone', (0.50, 0.50, 0.50))
RUNE = lambda: mat('prop rune', (0.70, 0.30, 1.0), emit=3.0)
STRING = lambda: mat('prop string', (0.85, 0.78, 0.55))
GILT = lambda: mat('prop gilt', (0.76, 0.44, 0.08))
INK = lambda: mat('prop ink', (0.20, 0.12, 0.08))


def _obj(name, material):
    o = bpy.context.active_object; o.name = name
    o.data.materials.clear(); o.data.materials.append(material)
    return o


def rod(name, a, b, r, material, verts=8):
    """A cylinder from a to b."""
    a, b = Vector(a), Vector(b); d = b - a
    bpy.ops.mesh.primitive_cylinder_add(vertices=verts, radius=r, depth=d.length, location=(a + b) / 2)
    o = _obj(name, material); o.rotation_euler = d.to_track_quat('Z', 'Y').to_euler()
    return o


def box(name, c, size, material, toward=None):
    """A box centred at c, size (x, y, z); `toward` turns its local Z onto that direction."""
    bpy.ops.mesh.primitive_cube_add(size=1, location=c)
    o = _obj(name, material); o.scale = size
    if toward: o.rotation_euler = Vector(toward).to_track_quat('Z', 'Y').to_euler()
    return o


def ball(name, c, r, material):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=10, ring_count=6, radius=r, location=c)
    bpy.ops.object.shade_smooth()
    return _obj(name, material)


def cone(name, a, b, r, material, verts=8):
    a, b = Vector(a), Vector(b); d = b - a
    bpy.ops.mesh.primitive_cone_add(vertices=verts, radius1=r, radius2=0, depth=d.length, location=(a + b) / 2)
    o = _obj(name, material); o.rotation_euler = d.to_track_quat('Z', 'Y').to_euler()
    return o


CHIEF_FIST = 1.4   # his fist against the sergeant's (roster-opts.sh gives render.py the same)
GRIP = Vector((0.09, 0, 0))   # the palm, just past the wrist along the hand
CLOSED = Vector((0.175, 0.083, 0))   # the middle of the fist render.py --fists closes: the same for the goblins' five and the guard,
#                                      whose hands differ in size about as they do in height (the left hand's palm is at -y)
DOWNFWD = Vector((0.55, 0, 1)).normalized()   # a held blade points forward and a little past the fingers


def _meshy(name, length, at, out, side, hold, reach=None):
    """One of the weapons made in Meshy (output/weapons-r2/<name>.glb, from input/weapons-r2/), `length` long, its foot-to-top line along `out`
    and its flat face's right-hand side toward `side`; the point `hold` of the way up it sits at `at`. `reach(v, h)` may
    move a vertex first: v in the model's own metres with its foot at 0, h its height."""
    had = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=os.path.join(os.path.dirname(os.path.abspath(__file__)), 'output', 'weapons-r2', name + '.glb'))
    new = [o for o in bpy.data.objects if o not in had]
    o = next(o for o in new if o.type == 'MESH')
    o.data.transform(o.matrix_world.copy()); o.parent = None
    for x in new:
        if x is not o: bpy.data.objects.remove(x)
    o.name = o.data.materials[0].name = name
    span = lambda k: (min(v.co[k] for v in o.data.vertices), max(v.co[k] for v in o.data.vertices))
    (x0, x1), (y0, y1), (z0, z1) = span(0), span(1), span(2)
    o.data.transform(Matrix.Translation((-(x0 + x1) / 2, -(y0 + y1) / 2, -z0)))
    if reach:
        for v in o.data.vertices: v.co = reach(v.co.copy(), z1 - z0)
        z0, z1 = span(2)
        o.data.transform(Matrix.Translation((0, 0, -z0)))
    s = length / (z1 - z0)
    out = Vector(out).normalized(); side = (Vector(side) - out * out.dot(Vector(side))).normalized()
    turn = Matrix((side, out.cross(side), out)).transposed().to_4x4()    # the model: x to its right, y away from its face, z up
    o.matrix_world = Matrix.Translation(Vector(at) - out * length * hold) @ turn @ Matrix.Scale(s, 4)
    return o


def knife():
    # its edge (the notched side, the model's left) toward the fingers, so the slash leads with it
    return [_meshy('knife', 0.66, CLOSED, DOWNFWD, (-1, 0, 0), 0.13)]


def hooked_blade():
    # the hooded raider's: the hook's mouth toward the fingers, so the slash leads with it. Its handle stands left of the blade's middle.
    def reach(v, h):
        v.x += 0.2 * h
        return v
    return [_meshy('hooked-blade', 0.66, CLOSED, DOWNFWD, (1, 0, 0), 0.27, reach)]


def shortsword():
    # the academy guard's arming sword (the ally soldier, 2026-12-18): long enough to read beside a goblin's at play zoom
    return [_meshy('shortsword', 1.0, CLOSED, DOWNFWD, (-1, 0, 0), 0.18)]


def _empty(name, p):
    o = bpy.data.objects.new(name, None); bpy.context.scene.collection.objects.link(o); o.location = p
    return o


def _cli():
    import sys
    return sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []


# --release=<clip>:<frame>: the frame a bow clip lets the arrow go (the string stays on the draw hand until then)
# (given at 12 fps, scaled to the render's --fps)
_F12 = int(next((a[6:] for a in _cli() if a.startswith('--fps=')), 12)) / 12
RELEASE = {k: round(int(v) * _F12) for k, v in (a[10:].rsplit(':', 1) for a in _cli() if a.startswith('--release='))}
# Per-frame updates for props that follow more than their own bone (render.py calls each as fn(arm, frame, move)).
UPDATES = []


def _tips(o, g, up, far):
    """The middles of a bow's two ends, where its string goes: its points more than `far` from the grip `g` along `up`."""
    vs = [o.matrix_world @ v.co for v in o.data.vertices]
    ends = [[v for v in vs if s * up.dot(v - g) > far] for s in (1, -1)]
    return [sum(e, Vector()) / len(e) for e in ends]


def branch_bow():
    g = Vector((CLOSED.x, -CLOSED.y, 0))
    o = _meshy('bow', 1.2, g, (0, 0, 1), (-1, 0, 0), 0.5)    # its limbs' tips toward the archer
    return [o], g, _tips(o, g, Vector((0, 0, 1)), 0.55)


def rod_bow():
    # the wizard's ice bow (wizprops.py) bends the same string between rods, at an open palm
    g = GRIP; up = Vector((0, 0, 1)); fwd = Vector((1, 0, 0))
    parts = [rod('bow grip', g - up * 0.08, g + up * 0.08, 0.05, LEATHER())]
    for s in (1, -1):
        mid = g + up * s * 0.32 + fwd * 0.12
        tip = g + up * s * 0.56 - fwd * 0.02
        parts += [rod('bow limb a' + str(s), g + up * s * 0.07, mid, 0.05, WOOD()), rod('bow limb b' + str(s), mid, tip, 0.042, WOOD())]
    return parts, g, [g + up * s * 0.56 - fwd * 0.02 for s in (1, -1)]


def bow(body=branch_bow):
    # Held in the left fist with the limbs along the hand frame's Z: Meshy's archery clip holds the hand so that Z is
    # world-up at full draw (measured: about 0.99), and the bow belly faces +X, along the forearm toward the target.
    # The string runs tip to tip, and while the right hand is behind the grip and near the arrow line (before the
    # clip's --release frame) it bends back to that hand with an arrow nocked. Thick enough to survive at 32 px.
    parts, g, ends = body()
    tips = [_empty('bow tip' + k, e) for k, e in zip('+-', ends)]
    nock, grip = _empty('bow nock', (ends[0] + ends[1]) / 2), _empty('bow grip point', g)
    cu = bpy.data.curves.new('bow string', 'CURVE'); cu.dimensions = '3D'; cu.bevel_depth = 0.014; cu.bevel_resolution = 1
    sp = cu.splines.new('POLY'); sp.points.add(2); cu.materials.append(STRING())
    string = bpy.data.objects.new('bow string', cu); bpy.context.scene.collection.objects.link(string)
    arrow = rod('bow arrow', (0, 0, 0), (0, 0, 1), 0.02, WOOD(), verts=6)
    head = cone('bow arrowhead', (0, 0, 0.95), (0, 0, 1.12), 0.045, IRON(), verts=4); head.parent = arrow
    def update(arm, i, mv):
        bpy.context.view_layer.update()
        a, b = (t.matrix_world.translation.copy() for t in tips)
        n0, gp = nock.matrix_world.translation.copy(), grip.matrix_world.translation.copy()
        pb = arm.pose.bones['RightHand']; w0, w1 = arm.matrix_world @ pb.head, arm.matrix_world @ pb.tail
        rh = w0 + (w1 - w0).normalized() * GRIP.x * (a - b).length / 1.12   # the palm (a leaf bone's tail length is arbitrary)
        L = (a - b).length; u = (a - b).normalized(); f = (gp - n0).normalized()
        rel = rh - gp; along = rel.dot(f); vert = rel.dot(u); lat = (rel - f * along - u * vert).length
        rel_frame = next((v for k, v in RELEASE.items() if k in mv), None)

        hooked = along < -0.05 * L and lat < 0.3 * L and abs(vert) < 0.3 * L and (rel_frame is None or i <= rel_frame)
        for p, v in zip(sp.points, (a, rh if hooked else n0, b)): p.co = (*v, 1)
        arrow.hide_render = head.hide_render = not hooked
        if hooked:
            d = gp - rh
            arrow.matrix_world = Matrix.Translation(rh) @ d.to_track_quat('Z', 'Y').to_matrix().to_4x4() @ Matrix.Diagonal((1, 1, d.length + 0.3 * L / 1.12, 1))
    UPDATES.append(update)
    return parts + tips + [nock, grip]


def spear():
    # a thinner and longer shaft than Meshy's below the binding, for the goblin's fist and the reach of his push
    def reach(v, h):
        neck = 0.44 * h
        if v.z < neck: v.x *= 0.6; v.y *= 0.6; v.z = neck - (neck - v.z) * 2.6
        return v
    return [_meshy('spear', 1.6, CLOSED, (0.15, 0, 1), (0, 1, 0), 0.34, reach)]


def shield():
    # strapped along the forearm, its face outward from the back of the forearm (Y: up in the palms-down T-pose), so a
    # forearm raised across the chest holds it square to the front. (Facing the frame's Z, the T-pose's forward, it
    # stood edge-on in the push: the user, 2026-11-17.)
    n = Vector((0, 1, 0)); c = Vector((0.26, 0, 0)) + n * 0.33   # clear of his knuckles when the wrist bends
    return [_meshy('shield', 0.8, c, (1, 0, 0), (0, 0, 1), 0.5)]


def hook():
    # held by the links next to the claws, which stand out past the thumb; the rest of the chain hangs behind
    return [_meshy('hook', 0.85, CLOSED, -DOWNFWD, (0, 1, 0), 0.5)]


def maul():
    """The big goblin's hammer: a block of quarry stone strapped onto a branch (Meshy, from input/chieftain-hammer/hammer-A.jpg:
    output/chieftain/hammer.glb), through the fist that render.py --fists closes for it."""
    length, below, size = 1.36, 0.36, CHIEF_FIST   # its length, and how much of the haft is below the hand
    k = 1.98 / 1.4   # his rig's metres to a prop's units: he stands 1.4 m in the bind pose
    haft = Vector((0.35, 0, 1)).normalized()
    had = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=os.path.join(os.path.dirname(os.path.abspath(__file__)), 'output', 'chieftain', 'hammer.glb'))
    new = [o for o in bpy.data.objects if o not in had]
    o = next(o for o in new if o.type == 'MESH')
    mw = o.matrix_world.copy(); o.parent = None; o.data.transform(mw)
    for x in new:
        if x is not o: bpy.data.objects.remove(x)
    o.name = 'maul'; o.data.materials[0].name = 'maul'
    zs = [v.co.z for v in o.data.vertices]
    s = length / (max(zs) - min(zs))
    # the head a quarter bigger than Meshy made it, to read from the game's camera, as big against him as it was painted
    foot, at = min(zs) + 0.58 * (max(zs) - min(zs)), Vector((0, 0, min(zs) + 0.74 * (max(zs) - min(zs))))
    for v in o.data.vertices:
        if v.co.z > foot: v.co = at + (v.co - at) * 1.28
    # it stands up along Z, its head long in X. The clip's blow travels along the fingers, so a face of the head has to
    # lead that way (the boxes it replaces struck with their side)
    lead = Vector((haft.z, 0, -haft.x))
    turn = Matrix((lead, haft.cross(lead), haft)).transposed().to_4x4()
    o.matrix_world = Matrix.Translation(Vector((0.13, 0.062, 0)) * size * k) @ turn @ Matrix.Scale(s, 4) @ Matrix.Translation((0, 0, -(min(zs) + below / s)))
    return [o]


def sergeant_maul():
    """The yard sergeant's padded maul (Meshy: output/sergeant/maul.glb), held where her moves were made for it
    (sergeant_moves.py: its length, where the right hand holds it and how the haft runs through the fist)."""
    length, right, fist, haft = 1.15, 0.27, (0.13, 0.062), Vector((0.35, 0, 1)).normalized()   # sergeant_moves.py MAUL, FIST, HAFT
    k = 1.98 / 1.729   # its metres to a prop's units: her model stands 1.729 m in the T-pose
    had = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=os.path.join(os.path.dirname(os.path.abspath(__file__)), 'output', 'sergeant', 'maul.glb'))
    new = [o for o in bpy.data.objects if o not in had]
    o = next(o for o in new if o.type == 'MESH')
    o.parent = None
    bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    for x in new:
        if x is not o: bpy.data.objects.remove(x)
    o.name = 'sergeant maul'; o.data.materials[0].name = 'sergeant maul'
    xs = [v.co.x for v in o.data.vertices]
    s = length / (max(xs) - min(xs))
    # the head a third bigger than Meshy made it, to read from the game's camera; about its own middle, so the haft still meets it
    at = max(xs) - 0.12 / s
    for v in o.data.vertices:
        if v.co.x > at - 0.13 / s: v.co = Vector((at, 0, 0)) + (v.co - Vector((at, 0, 0))) * 1.35
    # the model lies along X with its head at +X and the head's striking faces up and down
    turn = Matrix((haft, Vector((0, -1, 0)), Vector((haft.z, 0, -haft.x)))).transposed().to_4x4()
    o.matrix_world = Matrix.Translation(Vector((fist[0], fist[1], 0)) * k) @ turn @ Matrix.Scale(s * k, 4) @ Matrix.Translation((-(min(xs) + right / s), 0, 0))
    return [o]


PURPLE = lambda: mat('prop socket', (0.16, 0.13, 0.22))
WRAP = lambda: mat('prop wrap', (0.85, 0.75, 0.62))

# The staff runs through the fist as a sword's grip does: out of the thumb side (Z, the character's forward in the
# T-pose), a little toward the fingers, like the knife. It used to run back along the forearm (-X), so the shaft lay
# against the arm and seemed to hang from the elbow (the user, 2026-11-17). A soft staff (~k) pivots on the palm.
STAFF_DIR = Vector((0.15, 0, 1)).normalized()
STAFF_OFF = Vector((0, 0, 0))


def staff():
    # The game's wizard staff (art/rigs.ts drawStaff): a wooden shaft about as tall as the hat brim, gripped a third of
    # the way up, a wrapped grip, an iron foot, and a claw at the top holding a dark socket (the game draws the orb's glow
    # there, in the colour of what is being cast). Lengths are for a 2-unit body; --height scales them.
    g = GRIP + STAFF_OFF; d = STAFF_DIR
    side = d.cross(Vector((0, 0, 1))).normalized()
    top = g + d * 1.12
    parts = [rod('staff shaft', g - d * 0.52, top, 0.035, WOOD()),
             rod('staff foot', g - d * 0.56, g - d * 0.44, 0.042, IRON()),
             rod('staff grip', g - d * 0.10, g + d * 0.14, 0.045, WRAP())]
    for k, a in enumerate((0, 2.1, 4.2)):   # three claws curling up round the socket
        out = (side * math.cos(a) + d.cross(side) * math.sin(a)).normalized()
        mid = top + out * 0.08 + d * 0.06
        parts += [rod('staff claw a' + str(k), top - d * 0.02, mid, 0.025, WOOD()),
                  cone('staff claw b' + str(k), mid, mid + d * 0.10 - out * 0.03, 0.026, WOOD(), verts=5)]
    bpy.ops.mesh.primitive_uv_sphere_add(segments=12, ring_count=8, radius=0.075, location=top + d * 0.09)
    parts.append(_obj('staff socket', PURPLE()))
    return parts


# a soft prop's main axis (render.py --prop=props.py:<name>~k@<Bone>), straightened toward upright each frame
PROP_AXIS = {'staff': tuple(STAFF_DIR)}

def practice_sword():
    # the guards' wooden drill sword (the yard's young soldier)
    return [_meshy('practice-sword', 0.92, (0.14, 0.07, 0), DOWNFWD, (-1, 0, 0), 0.2)]


def wrench():
    # the water well's keeper's: brass and heavy
    return [_meshy('wrench', 1.1, CLOSED, DOWNFWD, (0, 1, 0), 0.2)]


def one_mesh(parts, painted=None):
    """Joins a prop's parts into one mesh, their flat colours in a strip of a texture: one draw call, where every part
    left apart costs one in each pass. For props of scenery people, several of whom stand in view at once.
    `painted`, a `_meshy` model, joins them with its own texture, and the strip takes the foot of that."""
    CELL = 8   # texels to a colour
    mats = list(dict.fromkeys(p.data.materials[0] for p in parts))
    srgb = lambda c: c * 12.92 if c <= 0.0031308 else 1.055 * c ** (1 / 2.4) - 0.055
    flat = [[*map(srgb, m.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value[:3]), 1.0] for m in mats]
    foot = 0.5
    if painted:
        import numpy as np
        skin = painted.data.materials[0]
        img = next(n.image for n in skin.node_tree.nodes if n.type == 'TEX_IMAGE'); w, h = img.size
        px = np.empty(w * h * 4, np.float32); img.pixels.foreach_get(px); px = px.reshape(h, w, 4)
        px[CELL:] = px[np.linspace(0, h - 1, h - CELL).round().astype(int)]
        px[:CELL] = np.array(flat, np.float32)[np.arange(w) * len(mats) // w]
        img.pixels.foreach_set(px.ravel()); img.update(); img.pack()
        painted.data.uv_layers.active.name = 'UVMap'
        for l in painted.data.uv_layers.active.data: l.uv.y = (CELL + l.uv.y * (h - CELL)) / h
        foot = CELL / 2 / h
    else:
        img = bpy.data.images.new(parts[0].name + ' colours', CELL * len(mats), CELL)
        img.pixels[:] = [v for c in flat for v in c * CELL] * CELL; img.pack()
        skin = mat(parts[0].name + ' colours', (1, 1, 1)); nodes = skin.node_tree
        tex = nodes.nodes.new('ShaderNodeTexImage'); tex.image = img
        nodes.links.new(tex.outputs['Color'], nodes.nodes['Principled BSDF'].inputs['Base Color'])
    for p in parts:
        uv = (p.data.uv_layers.active or p.data.uv_layers.new()).data; u = (mats.index(p.data.materials[0]) + 0.5) / len(mats)
        for l in uv: l.uv = (u, foot)
        p.data.uv_layers.active.name = 'UVMap'
        p.data.materials.clear(); p.data.materials.append(skin)
    whole = [painted, *parts] if painted else parts
    bpy.ops.object.select_all(action='DESELECT')
    for p in whole: p.select_set(True)
    bpy.context.view_layer.objects.active = whole[0]; bpy.ops.object.join()
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    return [whole[0]]


def hilt(palm=1):
    # a graduate's etched hilt, with no blade on it: a stubby grip, a round pommel and a broad brass guard with upturned
    # ends, a star on its middle. Chunky, so it still shows from the game's camera
    # held in a closed fist (sergeant_moves.py FIST, close_fists); `palm` is -1 for the left hand
    g = Vector((0.13, 0.062 * palm, 0)) * 1.98 / 1.7; d = Vector((0.35, 0, 1)).normalized(); side = Vector((0, 1, 0))
    top = g + d * 0.13
    return one_mesh([rod('hilt grip', g - d * 0.13, top, 0.036, LEATHER()),
                     rod('hilt collar', g - d * 0.15, g - d * 0.12, 0.045, GILT()),
                     ball('hilt pommel', g - d * 0.18, 0.05, GILT()),
                     box('hilt guard', top + d * 0.02, (0.2, 0.07, 0.05), GILT(), toward=d),
                     cone('hilt end l', top + side * 0.09 + d * 0.01, top + side * 0.19 + d * 0.07, 0.04, GILT(), verts=6),
                     cone('hilt end r', top - side * 0.09 + d * 0.01, top - side * 0.19 + d * 0.07, 0.04, GILT(), verts=6),
                     rod('hilt mouth', top + d * 0.04, top + d * 0.08, 0.04, GILT()),
                     box('hilt star', top + d * 0.02, (0.05, 0.085, 0.03), INK(), toward=d)])


def list_board():
    # the teacher's list: a clipboard that lies along her open left hand (people_moves.py 'board')
    return [_meshy('list-board', 0.6, (0.23, -0.158, 0), (1, 0, 0), (0, 0, -1), 0.5)]   # clear of the cuff


def _plate(name, pts, y0, y1, material):
    """A flat piece from an outline of (x, z) points, between y0 and y1."""
    n = len(pts); me = bpy.data.meshes.new(name)
    vs = [(x, y, z) for y in (y0, y1) for x, z in pts]
    me.from_pydata(vs, [], [tuple(range(n)), tuple(reversed(range(n, 2 * n)))] + [(k, n + k, n + (k + 1) % n, (k + 1) % n) for k in range(n)])
    o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o)
    me.materials.append(material)
    bpy.context.view_layer.objects.active = o; bpy.ops.object.select_all(action='DESELECT'); o.select_set(True)
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.mesh.normals_make_consistent(inside=False)
    bpy.ops.object.mode_set(mode='OBJECT')
    return o


def _between(pts, z0, z1):
    """The part of a convex outline of (x, z) points with z between z0 and z1."""
    for lim, s in ((z0, 1), (z1, -1)):
        out = []
        for (ax, az), (bx, bz) in zip(pts, pts[1:] + pts[:1]):
            a, b = (az - lim) * s, (bz - lim) * s
            if a >= 0: out.append((ax, az))
            if (a > 0 > b) or (a < 0 < b): out.append((ax + (bx - ax) * a / (a - b), lim))
        pts = out
    return pts


def soldier_shield():
    # A soldier of the academy's: a heater in its navy with a brass star, strapped along the forearm as shield() is, its
    # point toward the fingers, so it hangs point down at a walker's side.
    half = [(-0.46, 0.0), (-0.44, 0.20), (-0.42, 0.36), (-0.05, 0.36), (0.18, 0.28), (0.38, 0.14), (0.52, 0.0)]
    rim = half + [(x, -z) for x, z in reversed(half[1:-1])]
    c = 0.20; at = lambda pts, k: [(c + x * k, z * k) for x, z in pts]
    # the back, which is what shows when its bearer walks ahead of you (Meshy's repeats the front): planks, and two straps the forearm goes through
    plank = lambda k, z0, z1: _plate(f'soldier shield plank{k}', _between(at(rim, 0.86), z0, z1), 0.115, 0.135, mat('prop shield wood', (0.34, 0.18, 0.08)) if k % 2 else WOOD())
    planks = [plank(k, -0.33 + k * 0.165, -0.33 + (k + 1) * 0.165) for k in range(4)]
    straps = [box(f'soldier shield strap{k}', Vector((c + x, 0.10, 0)), (0.10, 0.05, 0.44), mat('prop strap', (0.09, 0.035, 0.015))) for k, x in enumerate((-0.27, 0.06))]
    face = _meshy('soldier-shield', 0.98, (0.23, 0.222, 0), (-1, 0, 0), (0, 0, -1), 0.5)
    return one_mesh([*planks, *straps], face)


def soldier_bow():
    # A soldier's longbow, stouter than the goblins' so it reads lying on the ground: a navy grip and brass tips,
    # strung tip to tip. Slung flat across the back (on Spine02: X up the spine, Z the character's forward), its top
    # over the right shoulder, on a strap round the chest, so the hands are free and it clears the ground when they sit.
    lean = math.radians(32); up = Vector((math.cos(lean), math.sin(lean), 0)); out = Vector((-up.y, up.x, 0))
    chest = Vector((0.08, 0, -0.27)); g = chest + up * 0.16   # high enough for the left hand to swing past its foot
    def reach(v, h):
        v.x *= 0.6   # flatter than Meshy's, to lie along the back
        return v
    o = _meshy('soldier-bow', 1.4, g - out * 0.06, up, out, 0.5, reach)
    ends = _tips(o, g, up, 0.64)
    # the strap's back half runs under the bow, which bends away from its string
    loop = [chest + up * (0.36 * math.cos(a) - 0.05) - out * 0.075 * (1 - math.sin(a)) + Vector((0, 0, 0.285 + 0.285 * math.sin(a))) for a in (k * math.pi / 8 for k in range(16))]
    strap = [rod(f'soldier bow strap{k}', loop[k], loop[(k + 1) % 16], 0.026, LEATHER(), verts=6) for k in range(16)]
    return one_mesh(strap + [rod('soldier bow cord', ends[0], ends[1], 0.014, STRING(), verts=5)], o)


LANTERN = 1.75   # its length with its knob on

def lantern_at():
    # The battery tower's lantern up on a running goblin's far shoulder, leaning back (on Spine02: X up the spine, Y to its
    # right, Z its forward): the game's camera sees the whole goblin, and its load over it. Its foot's middle at the origin of the model, which is 1 tall
    up = Vector((0.8, -0.16, -0.58)).normalized(); right = Vector((0, 1, 0)); right = (right - up * right.dot(up)).normalized()
    m = Matrix((right, up.cross(right), up)).transposed().to_4x4(); m.translation = Vector((0.72, -0.52, 0.12))
    return m @ Matrix.Scale(LANTERN, 4) @ Matrix.Translation((0, 0, -0.42))


def lantern(part='lantern'):
    # one of the two meshes tools/kit/tower_lantern.py cut from the tower: the lantern, or the knob (`cap`) that falls off it
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../game/content/assets/garden/lantern.glb'))
    new = [o for o in bpy.data.objects if o not in before]
    keep = next(o for o in new if o.name.split('.')[0] == part)
    keep.parent = None
    for o in new:
        if o is not keep: bpy.data.objects.remove(o)
    keep.matrix_world = lantern_at()
    return [keep]


FRAME, BODY, PALM = Matrix(), 1.98, Vector()   # set by render.py before each prop is made


def in_hand(slug, name, length, grip, tilt, turn=0):
    """A Meshy weapon (output/<slug>/<name>.glb, standing up along Z) set in the closed fist while the arms still hang.
    `length` is the weapon's against the body's height, `grip` how far up it the palm is (0 to 1), `tilt` how far it
    leans ahead from upright and `turn` its turn about its own length (radians). The skeleton's two-handed moves were
    made for its pitchfork held exactly so (carry_moves.py)."""
    had = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=os.path.join(os.path.dirname(os.path.abspath(__file__)), 'output', slug, name + '.glb'))
    new = [o for o in bpy.data.objects if o not in had]
    o = next(o for o in new if o.type == 'MESH')
    mw = o.matrix_world.copy(); o.parent = None; o.data.transform(mw)
    for x in new:
        if x is not o: bpy.data.objects.remove(x)
    o.name = name; o.data.materials[0].name = name
    lo, hi = (Vector(f(v.co[k] for v in o.data.vertices) for k in range(3)) for f in (min, max))
    s = length * BODY / (hi.z - lo.z)
    foot = Vector(((lo.x + hi.x) / 2, (lo.y + hi.y) / 2, lo.z + grip * (hi.z - lo.z)))
    o.matrix_world = FRAME.inverted() @ Matrix.Translation(PALM) @ Matrix.Rotation(tilt, 4, 'X') @ Matrix.Rotation(turn, 4, 'Z') @ Matrix.Scale(s, 4) @ Matrix.Translation(-foot)
    return [o]


UPRIGHT = math.pi / 2
# the new enemies' weapons (2026-12-25)
ENEMY_ARMS = {
    'pitchfork': lambda: in_hand('skeleton', 'pitchfork', 2.5 / 2.2, 0.42, UPRIGHT - 0.5),
    'sickle': lambda: in_hand('cultist', 'sickle', 1.05 / 2.25, 0.14, UPRIGHT - 0.1, UPRIGHT + 0.7),
    'club': lambda: in_hand('cult-bruiser', 'club', 1.5 / 2.6, 0.16, UPRIGHT - 0.3),
    'shovel': lambda: in_hand('necromancer', 'shovel', 2.1 / 3.6, 0.5, UPRIGHT - 0.1),
    'grave-lantern': lambda: in_hand('necromancer', 'grave-lantern', 0.85 / 3.6, 0.93, 0),
    'chipped-sword': lambda: in_hand('dead-knight', 'chipped-sword', 2.9 / 3.6, 0.13, UPRIGHT - 0.3, UPRIGHT),
}


def hangs(prop, slug, name, length, grip, tilt=0, turn=0, stout=1):
    """in_hand, straight up and down in the closed fist (`tilt` pi: head down) and kept so (`~k`) however the hand turns; `stout` times as thick."""
    made = in_hand(slug, name, length, grip, tilt, turn)
    for o in made: o.data.transform(Matrix.Diagonal((stout, stout, 1, 1)))
    PROP_AXIS[prop] = tuple((FRAME.to_3x3().inverted() @ Vector((0, 0, 1))).normalized())
    return made


def warm_glass(objs):
    """The necromancer's pale green panes as lamplight: the picture's bright texels, which are only the panes, turned gold and lit from inside."""
    import numpy as np
    for o in objs:
        for n in o.data.materials[0].node_tree.nodes:
            if n.type != 'TEX_IMAGE' or n.image.colorspace_settings.name == 'Non-Color': continue
            px = np.empty(len(n.image.pixels), np.float32); n.image.pixels.foreach_get(px); px = px.reshape(-1, 4)
            lum = px[:, :3].max(1, keepdims=True); glass = np.clip((lum - 0.55) / 0.15, 0, 1)
            px[:, :3] = px[:, :3] * (1 - glass) + glass * lum ** 2 * np.array([1.05, 0.74, 0.26], np.float32)
            n.image.pixels.foreach_set(px.ravel()); n.image.update(); n.image.pack()
            glow = bpy.data.images.new(n.image.name + ' glow', *n.image.size); px[:, :3] *= glass
            glow.pixels.foreach_set(px.ravel()); glow.update(); glow.pack()
            tree = o.data.materials[0].node_tree; t = tree.nodes.new('ShaderNodeTexImage'); t.image = glow
            bsdf = next(q for q in tree.nodes if q.type == 'BSDF_PRINCIPLED')
            tree.links.new(t.outputs['Color'], bsdf.inputs['Emission Color']); bsdf.inputs['Emission Strength'].default_value = 1.0
            break
    return objs


# the shadow town's gravedigger leans on the necromancer's shovel, and its lamplighter holds up his lantern (2026-12-28)
TOWN_THINGS = {
    'spade': lambda: hangs('spade', 'necromancer', 'shovel', 0.47, 0.05, math.pi, 0.6, 1.9),
    'hand-lantern': lambda: warm_glass(hangs('hand-lantern', 'necromancer', 'grave-lantern', 0.4, 0.93)),
}
PROPS = {'lantern': lantern, 'lantern-cap': lambda: lantern('cap'), 'knife': knife, 'hooked-blade': hooked_blade, 'shortsword': shortsword, 'practice-sword': practice_sword, 'wrench': wrench, 'hilt': hilt, 'hilt-left': lambda: hilt(-1), 'list-board': list_board, 'bow': bow, 'spear': spear, 'shield': shield, 'soldier-shield': soldier_shield, 'soldier-bow': soldier_bow, 'hook': hook, 'maul': maul, 'sergeant-maul': sergeant_maul, 'staff': staff, **ENEMY_ARMS, **TOWN_THINGS}
