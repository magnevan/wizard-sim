"""Library blows and a throw put right: each is written beside its body's clips as output/<folder>/attack-made.glb (the throw: more-throw.glb), a skeleton with
one clip, which export.sh adds to the others.

  python3 tools/sprites-3d/swing_moves.py [slug ...]      then export.sh <slug> (chieftain-throw: export.sh chieftain)

`slash_home`: Right Hand Sword Slash as it is up to and past its hit, but the arm comes home low before the chest. The library's
own way back wipes the hand over the face, and what it holds goes through the head.

`hammer_down`: Heavy Hammer Swing for the big goblin. He heaves the hammer up and holds it there as his warning, then it comes down in a
fifth of a second and stops on the ground, with him bent over it, before he stands up again. The library's sinks into the ground.

`overarm`: the library's Crouch Pick Throw Forward, mirrored, for the big goblin: his left hand takes a small goblin by the scruff, draws it
back over his shoulder and throws it, and the hammer stays low in his right. Its times are sim hurl.ts's.

why: code/2026-12-26-library-blows-put-right
Plain Python with numpy, on carry_moves.py's Rig (metres, y up, z ahead, his left at +x); reads only what is in the repo.
"""
import os, sys
import numpy as np
from carry_moves import FPS, HERE, Rig, about_y, ease, inverse, read, slerp, times, turned, unit

# slug: (its folder in output/, the file and the clip in it, the clip made)
MADE = {
    'cultist': ('cultist', 'clips.glb', 'attack', 'slash_home'),
    'raider-hooded': ('meshy-rig', 'clips.glb', 'Right_Hand_Sword_Slash', 'slash_home'),
    'old-soldier': ('old-soldier', 'clips.glb', 'strike', 'slash_home'),
    'chieftain': ('chieftain', 'clips.glb', 'Heavy_Hammer_Swing', 'hammer_down'),
    'chieftain-throw': ('chieftain', 'throw-library.glb', 'Female_Crouch_Pick_Throw_Forward', 'overarm'),
}

# slash_home: the second the arm leaves the library's clip, the one it is back in it, and the one whose pose it comes home by: the cut
# itself, straight ahead of him; how long the swing carries on by itself (s); how much further out before the chest it goes (arm lengths)
LEAVES, HOME, BY, CARRIES, OUT = 0.6, 1.3, 0.575, 0.07, 0.25
# the wrist's tilt through the cut (radians, and the seconds it comes on and goes off by): the library's hand holds a blade straight up,
# which looks like waving on a sickle, whose blade has to reach ahead of the fist
TILT = {'cultist': 1.0}; TILTS = (0.3, 0.46, 0.66, 0.95)

# hammer_down: (new second, the clip's second), then how long he takes back to his first pose. It lands at 1.17 s: the game's wind-up is
# 1.1 s, and all of it shows. FREE: how high his other wrist stays (m), which the clip puts through the ground
HAMMER, RISES, FREE = ((0, 0.62), (0.5, 1.1), (0.95, 1.3), (1.0667, 1.44), (1.1667, 1.598), (1.4, 1.606)), 0.75, 0.36

# overarm: (new second, the clip's second) for the picking up, then for the throw, which takes over between MEETS; then he goes back to
# standing between STANDS. SCRUFF: how low his hand goes (m): a small goblin's neck. LOW: his hammer hand from his hips, across, up and
# ahead (m), by the second
PICKS, THROWS = ((0, 0.3), (0.36, 0.76), (0.6, 0.8)), ((0, 1.3), (0.36, 1.4), (0.6, 1.85), (0.78, 2.13), (0.89, 2.25), (0.96, 2.31), (1.03, 2.36), (1.1, 2.44), (1.2, 2.55), (1.4, 2.74), (2, 2.82))
MEETS, STANDS, SCRUFF = (0.28, 0.62), (1.24, 1.9), 0.42
LOW = ((0, -0.4, -0.18, 0.02), (0.36, -0.42, -0.14, -0.1), (0.9, -0.42, -0.12, 0.12), (1.2, -0.44, -0.1, -0.16), (1.5, -0.44, -0.12, -0.14), (1.9, -0.4, -0.18, 0.02))
# how much nearer his shoulder the hand is while he draws back, the elbow bent, and the seconds that comes on and goes off by
BENDS, BENT = 0.34, (0.5, 0.74, 0.86, 1.1)


def tracks_of(rig, name):
    """Without scale tracks, which Rig.pose_at would take for places."""
    clip = rig.clip(name); clip['channels'] = [c for c in clip['channels'] if c['target']['path'] != 'scale']
    return rig.tracks(name)


def spin_of(q, v):
    return times(times(q, np.append(v, 0)), inverse(q))[:3]


def slash_home(rig, clip, slug):
    tracks = tracks_of(rig, clip); end = max(ts[-1, 0] for ts, _ in tracks.values()); ts = np.append(np.arange(0, end - 1e-3, 1 / FPS), end)
    hand = lambda t: rig.world(rig.pose_at(tracks, t), 'RightHand')
    def bend(t):
        """Which way the elbow points from the line between shoulder and hand."""
        a, e, h = (rig.world(rig.pose_at(tracks, t), 'Right' + b)[0] for b in ('Arm', 'ForeArm', 'Hand')); way = unit(h - a)
        return unit((e - a) - way * (way @ (e - a)))
    (p0, q0, _), (pb, qb, _), (p1, q1, _) = hand(LEAVES), hand(LEAVES - 1 / FPS), hand(HOME)
    speed, spin = (p0 - pb) * FPS, times(q0, inverse(qb)); spin = spin if spin[3] >= 0 else -spin
    angle = 2 * np.arccos(np.clip(spin[3], -1, 1)); axis = unit(spin[:3]) if angle > 1e-4 else np.array([0, 1, 0]); bend0, bend1 = bend(LEAVES), bend(HOME)
    arm = np.linalg.norm(rig.bind['RightHand'][0] - rig.bind['RightArm'][0]); pv, qv, _ = hand(BY); poses, two = [], lambda mix, a, v, b, u: mix(mix(a, v, u), mix(v, b, u), u)    # a curve from a to b, drawn toward v
    thumb = spin_of(inverse(qv), np.array([0, 1, 0]))    # what the hand holds stands straight up at the cut
    for t in ts:
        pose = rig.pose_at(tracks, t)
        if LEAVES < t < HOME:
            s, u = t - LEAVES, ease((t - LEAVES) / (HOME - LEAVES)); drift = CARRIES * (1 - np.exp(-s / CARRIES))
            goal = two(lambda a, b, u: a + (b - a) * u, p0 + speed * drift, pv, p1, u)
            a = angle * FPS * drift / 2
            goal = goal + np.array([0, 0, OUT * arm * np.sin(np.pi * u)])
            rig.reach(pose, 'Right', goal, bend0 * (1 - u) + bend1 * u)
            rig.turn(pose, 'RightHand', two(slerp, times(np.append(axis * np.sin(a), np.cos(a)), q0), qv, q1, u))
        if slug in TILT and TILTS[0] < t < TILTS[3]:
            fist, (elbow, _, _) = rig.world(pose, 'RightHand'), rig.world(pose, 'RightForeArm'); ahead = unit(fist[0] - elbow)
            held = spin_of(fist[1], thumb); axis = unit(np.cross(held, ahead)); w = np.interp(t, TILTS, (0, 1, 1, 0)); a = TILT[slug] * w * w * (3 - 2 * w) / 2
            rig.turn(pose, 'RightHand', times(np.append(axis * np.sin(a), np.cos(a)), fist[1]))
        poses.append(pose)
    return ts, poses


def hammer_down(rig, clip, slug):
    tracks = tracks_of(rig, clip); new, old = zip(*HAMMER); ts = np.arange(0, new[-1] + RISES + 1e-6, 1 / FPS); first, poses = rig.pose_at(tracks, old[0]), []
    for t in ts:
        pose = rig.pose_at(tracks, np.interp(t, new, old))
        if t > new[-1]:
            u = ease((t - new[-1]) / RISES)
            pose = {i: [p + (first[i][0] - p) * u, slerp(q, first[i][1], u), s] for i, (p, q, s) in pose.items()}
        at = rig.world(pose, 'LeftHand')[0]
        if at[1] < FREE:
            elbow = rig.world(pose, 'LeftForeArm')[0]; mid = (rig.world(pose, 'LeftArm')[0] + at) / 2
            rig.reach(pose, 'Left', np.array([at[0], FREE, at[2]]), elbow - mid)
        poses.append(pose)
    return ts, poses


def mirrored(rig, pose):
    """The pose with left and right changed over."""
    flip, out = np.array([1, -1, -1, 1]), {i: list(p) for i, p in rig.rest.items()}
    hips = rig.at['Hips']; out[hips][0] = pose[hips][0] * np.array([-1, 1, 1])
    def down(i):
        name = rig.j['nodes'][i].get('name')
        if i in rig.j['skins'][0]['joints']:
            other = name.replace('Left', 'Right') if 'Left' in name else name.replace('Right', 'Left')
            rig.turn(out, name, times(times(rig.world(pose, other)[1], inverse(rig.bind[other][1])) * flip, rig.bind[name][1]))
        for c in rig.j['nodes'][i].get('children', []): down(c)
    down(hips)
    return out


def overarm(rig, clip, slug):
    tracks = tracks_of(rig, clip); ts = np.arange(0, STANDS[1] + 1e-6, 1 / FPS)
    fine = np.arange(-0.2, STANDS[1] + 0.2, 0.005); soft = np.hanning(25); soft /= soft.sum()    # (no corners in the pace)
    paces = [np.convolve(np.interp(fine, *zip(*keys)), soft, 'same') for keys in (PICKS, THROWS)]
    at = lambda k, t: mirrored(rig, rig.pose_at(tracks, np.interp(t, fine, paces[k])))
    mix = lambda a, b, u: {i: [a[i][0] + (b[i][0] - a[i][0]) * u, slerp(a[i][1], b[i][1], u), a[i][2]] for i in a}
    share = lambda t, span: ease(np.clip((t - span[0]) / (span[1] - span[0]), 0, 1)); stands, poses = mirrored(rig, rig.pose_at(tracks, 0)), []
    walk = Rig(*read(os.path.join(HERE, 'output', 'chieftain', 'walking.glb'))); wt = tracks_of(walk, walk.j['animations'][0]['name'])
    held = times(walk.world(walk.pose_at(wt, 0.5), 'RightHand')[1], inverse(walk.bind['RightHand'][1]))    # as the hammer hangs when he walks
    for t in ts:
        pose = mix(at(0, t), at(1, t), share(t, MEETS)) if t < MEETS[1] else at(1, t)
        back = share(t, STANDS); feet = {side: rig.world(pose, side + 'Foot')[0] for side in ('Left', 'Right')}; pose = mix(pose, stands, back)
        for side, foot in feet.items():    # a foot that has gone ahead is lifted home
            home = rig.world(stands, side + 'Foot')[0]; goal = foot + (home - foot) * back + np.array([0, 0.5 * np.linalg.norm(home - foot) * back * (1 - back), 0])
            if back: rig.reach(pose, side, goal, np.array([0.15 if side == 'Left' else -0.15, 0, 1]), ('UpLeg', 'Leg', 'Foot'))
        hand = rig.world(pose, 'LeftHand')[0]
        if hand[1] < SCRUFF and t < MEETS[1]: rig.reach(pose, 'Left', np.array([hand[0], SCRUFF, hand[2]]), np.array([1, 0.3, -0.5]))
        bent = np.interp(t, BENT, (0, 1, 1, 0)); bent = BENDS * ease(bent)
        if bent:
            (a, _, _), (e, _, _), (h, _, _) = (rig.world(pose, 'Left' + b) for b in ('Arm', 'ForeArm', 'Hand'))
            rig.reach(pose, 'Left', a + (h - a) * (1 - bent), unit(e - (a + h) / 2 + np.array([0.02, -0.12, 0])))
        hips, q, _ = rig.world(pose, 'Hips'); ahead = turned(times(q, inverse(rig.bind['Hips'][1])), np.array([0, 0, 1])); yaw = about_y(np.arctan2(ahead[0], ahead[2]))
        low = np.array([np.interp(t, [k[0] for k in LOW], [k[n] for k in LOW]) for n in (1, 2, 3)])
        rig.reach(pose, 'Right', hips + turned(yaw, low), turned(yaw, np.array([-0.6, 0.2, -1])))
        rig.turn(pose, 'RightHand', times(times(yaw, held), rig.bind['RightHand'][1]))
        poses.append(pose)
    return ts, poses


def make(slug):
    folder, file, clip, made = MADE[slug]; folder = os.path.join(HERE, 'output', folder)
    rig = Rig(*(lambda j, blob: (j, bytearray(blob)))(*read(os.path.join(folder, file)))); ts, poses = globals()[made](rig, clip, slug)
    # the skeleton and this clip alone, in a file of their own
    j = rig.j
    binds = [rig.numbers(s['inverseBindMatrices']) for s in j['skins']]
    j['animations'] = [{'name': clip, 'samplers': [], 'channels': []}]
    for k in ('meshes', 'materials', 'textures', 'images', 'samplers'): j.pop(k, None)
    for n in j['nodes']: n.pop('mesh', None); n.pop('skin', None)
    j['accessors'], j['bufferViews'] = [], []; rig.blob = bytearray()
    for s, m in zip(j['skins'], binds): s['inverseBindMatrices'] = rig.store(m, 'MAT4')
    rig.replace(clip, ts, poses); j['animations'][0]['name'] = made
    out = os.path.join(folder, 'more-throw.glb' if made == 'overarm' else 'attack-made.glb'); rig.write(out); print(slug, made, f'{ts[-1]:.2f} s', os.path.getsize(out) // 1024, 'KB')


if __name__ == '__main__':
    for slug in sys.argv[1:] or MADE: make(slug)
