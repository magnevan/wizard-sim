"""Bones for a pair of long ears, which Meshy's rig hasn't: the game lets them fly as the body runs and hang when it is soaked
(game/packages/client/src/art/model-pose.ts `ears`). export_game.py calls `add` for a character whose role says `ears`.

`ears`: how far out from the head's middle an ear begins and is wholly its own bone's, as shares of the head's half width with
the ears. Each bone, LeftEar and RightEar, is a child of Head, from the ear's root out to its tip.
"""
import bpy
from mathutils import Vector


def add(meshes, arm, root, whole):
    m = meshes[0]
    to_arm = arm.matrix_world.inverted() @ m.matrix_world
    head = m.vertex_groups['Head'].index
    pts = [(v, m.matrix_world @ v.co) for v in m.data.vertices if any(g.group == head and g.weight > 0.5 for g in v.groups)]
    mid = (arm.matrix_world @ arm.data.bones['Head'].head_local).x
    half = max(abs(p.x - mid) for _, p in pts)
    bpy.context.view_layer.objects.active = arm
    ears = {}
    for name, side in (('LeftEar', 1), ('RightEar', -1)):   # (the model faces -Y: its left is +X)
        own = [(v, p, (abs(p.x - mid) / half - root) / (whole - root)) for v, p in pts if (p.x - mid) * side > root * half]
        near = [p for _, p, k in own if k < 1]
        base = sum(near, Vector()) / len(near); base.x = mid + side * root * half
        ears[name] = (own, base, max((p for _, p, _ in own), key=lambda p: abs(p.x - mid)))
    inv = arm.matrix_world.inverted()
    bpy.ops.object.mode_set(mode='EDIT')
    for name, (_, base, tip) in ears.items():
        b = arm.data.edit_bones.new(name)
        b.head, b.tail, b.parent = inv @ base, inv @ tip, arm.data.edit_bones['Head']
    bpy.ops.object.mode_set(mode='OBJECT')
    for name, (own, _, _) in ears.items():
        g = m.vertex_groups.new(name=name)
        for v, _, k in own:
            k = min(1.0, k)
            for e in v.groups:
                if e.group != g.index: e.weight *= 1 - k
            g.add([v.index], k, 'REPLACE')
    print('ears', {n: (len(o), [round(c, 2) for c in b], [round(c, 2) for c in t]) for n, (o, b, t) in ears.items()})
