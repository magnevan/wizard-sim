"""Run with python3 before export.sh dead-knight. Coordinates in source metres, +Z forward."""

import os

import numpy as np

from carry_moves import (
    FPS,
    HERE,
    Rig,
    about_x,
    about_y,
    arc,
    ease,
    inverse,
    read,
    slerp,
    times,
    turned,
)

folder = os.path.join(HERE, 'output', 'dead-knight')
r = Rig(*read(os.path.join(folder, 'clips.glb')))
walk = r.pose_at(r.tracks('walk'), 0)
legs = ('UpLeg', 'Leg', 'Foot')
# props.in_hand: 13% of the length behind the palm. Allow 7 mm for the chipped edge.
grip = np.array([-0.139, 1.8 * (2.9 / 3.6) * 0.87 + 0.00725, 0.432])


def delta(p, b):
    return times(r.world(p, b)[1], inverse(r.bind[b][1]))


def pose(t, settle=0):
    def ramp(a, b):
        return ease(np.clip((t - a) / (b - a), 0, 1))

    # The helmet overshoots and catches before the pelvis begins to rise.
    lift = ramp(0.42, 1.49)
    shove = ramp(0.28, 0.75) - ramp(0.75, 1.46)
    wake = ramp(0.04, 0.26) * 1.13 - 0.13 * ramp(0.26, 0.39)
    p = {i: list(v) for i, v in r.rest.items()}
    hips = r.at['Hips']
    p[hips][0] = (1 - lift) * np.array([0, 0.426, -0.135]) + lift * walk[hips][0] + np.array([0.06, 0, 0.065]) * shove
    p[hips][1] = slerp(p[hips][1], walk[hips][1], lift)
    for b, angle in [
        ('Spine02', 0.09),
        ('Spine01', 0.25),
        ('Spine', 0.37),
        ('neck', 0.46 - 0.59 * wake),
        ('Head', 0.81 - 1.04 * wake),
    ]:
        r.lean(p, b, slerp(about_x(angle + settle + 0.27 * shove), delta(walk, b), lift))
    for side, sign in [('Right', -1), ('Left', 1)]:
        right = sign < 0
        # Keep both ankles fixed until the load has transferred to the front boot.
        step = ramp(0.65, 1.31) if right else ramp(1.16, 1.6)
        foot = side + 'Foot'
        start = [-0.245, 0.132, -0.225] if right else [0.26, 0.176, 0.11]
        goal = (1 - step) * np.array(start) + step * r.world(walk, foot)[0]
        goal[1] += (0.18 if right else 0.055) * np.sin(np.pi * step)
        r.reach(p, side, goal, np.array([sign * 0.26, 0, 1]), legs)
        r.lean(p, foot, slerp(about_x(2.18 if right else 0), delta(walk, foot), step))
        toe = side + 'ToeBase'
        r.lean(p, toe, slerp(about_x(0.55 if right else 0), delta(walk, toe), step))
        shoulder = side + 'Shoulder'
        p[r.at[shoulder]][1] = slerp(p[r.at[shoulder]][1], walk[r.at[shoulder]][1], lift)
        hand = side + 'Hand'
        release = ramp(0.79, 1.565) if right else ramp(0.61, 1.42)
        # Cancel the bind tilt and pitch to -Y. Yaw now only rolls the sword in place.
        q = times(about_y(-2.82), about_x(np.pi / 2 + 0.3)) if right else arc(r.palm(side), [-0.8, 0.2, 0.6])
        target = grip + ([0, 0, 0] if right else [0.081, -0.061, 0]) - turned(q, r.palm(side))
        goal = target * (1 - release) + release * r.world(walk, hand)[0]
        goal += np.sin(release * np.pi) * np.array([sign * 0.13, 0.161, 0.135])
        r.reach(p, side, goal, np.array([sign, -1.35, -0.22]))
        # Ease the arm twist into walk before the last foot rolls forward.
        for part in ("Arm", "ForeArm"):
            i = r.at[side + part]
            p[i][1] = slerp(p[i][1], walk[i][1], ramp(1.03, 1.55))
        end = delta(walk, hand)
        if right:
            # Lead the blade forward around the raised knee as the wrist unwinds.
            blade = np.array([0, np.sin(0.3), np.cos(0.3)])
            swing = arc([0, -1, 0], turned(end, blade))
            roll = times(inverse(swing), end)
            orientation = times(slerp(about_x(0), swing, release), slerp(q, roll, release))
        else:
            orientation = slerp(q, end, release)
        r.lean(p, hand, orientation)
    for i in r.j['skins'][0]['joints']:
        p[i][1] = slerp(p[i][1], walk[i][1], ramp(1.29, 1.566))
    return p


def make():
    j = r.j
    binds = [r.numbers(s['inverseBindMatrices']) for s in j['skins']]
    for k in ('meshes', 'materials', 'textures', 'images', 'samplers'):
        j.pop(k, None)
    for n in j['nodes']:
        n.pop('mesh', None)
        n.pop('skin', None)
    j['accessors'], j['bufferViews'], j['animations'] = [], [], []
    r.blob = bytearray()
    for s, m in zip(j['skins'], binds):
        s['inverseBindMatrices'] = r.store(m, 'MAT4')
    for name, frames in [('kneel', 120), ('kneelup', 48)]:
        ts = np.arange(frames + 1) / FPS
        poses = [pose(0, 0.009 * (1 - np.cos(t * np.pi / 2))) if name == 'kneel' else pose(t) for t in ts]
        j['animations'].append({'name': name})
        r.replace(name, ts, poses)
    r.write(os.path.join(folder, 'more-kneel.glb'))


if __name__ == '__main__':
    make()
