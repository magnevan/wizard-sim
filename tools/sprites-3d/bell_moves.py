"""The moves of the supper bell's troll and of the Cook: one finished .glb each.

  python3 tools/sprites-3d/bell_moves.py <folder> <out folder> [troll|cook] [--only=idle,walk]

<folder> has troll-rig/ and cook-rig/ (Meshy's walking.glb and running.glb) and props/ladle.glb, props/lid.glb. Then
node tools/sprites-3d/export-made.mjs <out folder> bell-troll bell-cook writes the game's copies.

Keys for bell_rig.py's Mover. The legs of the Cook's walks and runs are Meshy's; the troll goes on his knuckles, by GAITS here.
The blows' seconds are also in export-made.mjs (`attacks`).
"""
import sys

import numpy as np

from bell_rig import Cook, Mover, Troll, flops, settles
from carry_moves import inverse, times, turned
from oath_moves import gait
from oath_rig import FPS, frame, smooth, way

# ---- the troll: 7 units tall, so a metre here is 4.1 units ----
STAND = dict(hips=(0, -0.05, -0.02), hturn=(0, 2, 0), back=(0, 6, 0), head=(0, -9, 0), lf=(0.02, 0, 0.06, 14, 0), rf=(-0.02, 0, -0.04, -16, 0), knees=(0.05, 0.05), r=(-0.62, 0.24, 0.2), l=(0.62, 0.24, 0.24), rp=(-1, 0.1, -0.6), lp=(1, 0.1, -0.6),
             rt=(0, 0), lt=(0, 0), rk=(-90, -62), lk=(90, -62), grab=(12, 12), jaw=0, tongue=0, lids=0)
SEAT = dict(hips=(0, -0.29, -0.12), hturn=(0, -10, 0), back=(0, -4, 0), head=(0, -8, 0), lf=(0.1, 0.2, 0.44, 20, -70), rf=(-0.1, 0.2, 0.44, -20, -70), knees=(0.2, 0.2), r=(-0.6, 0.2, 0.3), l=(0.6, 0.2, 0.3), rk=(-90, -75), lk=(90, -75), grab=(20, 20))
SEATED = {**STAND, **SEAT}
def heavy(t):
    """Breath that lifts the whole hump, his weight going from fist to fist, and a slow look to each side."""
    a = 2 * np.pi * t / 6; b = 2 * np.pi * t / 3; s, c = np.sin(a), np.sin(b)
    return {**STAND, 'hips': (0.02 * s, -0.05 + 0.006 * c, -0.02), 'hturn': (3 * s, 2, 1.5 * s), 'back': (-3 * s, 6 - 3.5 * c, -1.5 * s), 'head': (24 * np.sin(a - 0.5) * abs(np.sin(a - 0.5)), -9 + 3 * c, 5 * s), 'r': (-0.62, 0.24 + 0.012 * c, 0.2), 'l': (0.62, 0.24 + 0.012 * c, 0.24), 'jaw': 3 + 3 * max(0, c)}


def goes(u, ahead, behind, share, up):
    """Where a foot or a fist is, `u` of the way through a loop: on the ground for `share` of it, then lifted and carried ahead."""
    u = u % 1
    if u < share: return ahead - (ahead + behind) * u / share, 0
    v = (u - share) / (1 - share); w = v * v * (3 - 2 * v); return -behind + (ahead + behind) * w, up * np.sin(np.pi * v) ** 1.3


def lumbers(t, long=1.6):
    """On his knuckles: each fist goes down as the other side's foot does, and the hump rolls over whichever side he leans on."""
    u = t / long; out = {**STAND}; roll = np.cos(2 * np.pi * (u - 0.3)); bob = np.cos(4 * np.pi * (u - 0.06))
    for foot, fist, arm, k, s in (('lf', 'r', 'rk', 0, 1), ('rf', 'l', 'lk', 0.5, -1)):
        z, y = goes(u + k, 0.2, 0.2, 0.62, 0.09); out[foot] = (0.0 * s, y, z, 8 * s, 0 if y == 0 else 15 * np.sin(2 * np.pi * min(1, ((u + k) % 1 - 0.62) / 0.38)))
        z, y = goes(u + k + 0.06, 0.2, 0.2, 0.62, 0.13); out[fist] = (-0.6 * s, 0.18 + y, 0.38 + z); out[arm] = (-90 * s, -72)
    return {**out, 'hips': (0.045 * roll, -0.07 - 0.018 * bob, 0), 'hturn': (-9 * np.sin(2 * np.pi * (u + 0.08)), 8, -4 * roll), 'back': (9 * np.sin(2 * np.pi * (u + 0.05)), 25 + 2 * bob, 5 * roll), 'head': (3 * np.sin(2 * np.pi * u), -6 + 3 * bob, -3 * roll), 'jaw': 5, 'grab': (30, 30)}


def bounds(t, long=0.9):
    """He gallops for his supper: both fists down and past, then both feet, with his mouth open."""
    u = t / long; out = {**STAND}; a = 2 * np.pi * u
    for foot, fist, arm, k, s in (('lf', 'r', 'rk', 0.0, 1), ('rf', 'l', 'lk', 0.08, -1)):
        z, y = goes(u + 0.47 + k, 0.3, 0.2, 0.42, 0.16); out[foot] = (0.03 * s, y, z, 8 * s, 0 if y == 0 else 22 * np.sin(2 * np.pi * min(1, ((u + 0.47 + k) % 1 - 0.42) / 0.58)))
        z, y = goes(u + k, 0.42, 0.22, 0.4, 0.3); out[fist] = (-0.52 * s, 0.17 + y, 0.42 + z); out[arm] = (-90 * s, -72)
    rise = np.cos(a - 2 * np.pi * 0.42); return {**out, 'hips': (0, -0.05 + 0.05 * rise, 0.02), 'hturn': (3, 14 - 12 * np.cos(a - 0.9), 0), 'back': (4 * np.sin(a), 32 - 12 * np.cos(a - 0.5), 2 * np.sin(a)), 'head': (0, -5 - 8 * np.cos(a - 0.3), 0), 'jaw': 16 + 7 * np.sin(a), 'tongue': 0.35, 'grab': (30, 30)}


SNIFFS = [(0, {}), (0.45, dict(head=(-14, -26, -4), back=(-6, 2, 0), hips=(0, -0.02, -0.02), lids=0.5)), (0.7, dict(head=(-20, -30, -5), back=(-7, -1, 0))), (0.85, dict(head=(-20, -25, -5), back=(-7, 2, 0))), (1.0, dict(head=(-22, -31, -5), back=(-8, -2, 0))), (1.15, dict(head=(-20, -26, -4), back=(-6, 2, 0))),
          (1.7, dict(head=(26, -27, 5), back=(10, 1, 0), hturn=(5, 4, 0))), (1.9, dict(head=(30, -32, 6), back=(11, -2, 0))), (2.05, dict(head=(30, -26, 6), back=(11, 2, 0))), (2.2, dict(head=(31, -32, 6), back=(12, -2, 0))), (2.5, dict(head=(30, -22, 6), lids=0, jaw=0)), (2.75, dict(head=(24, -4, 2), back=(10, 12, 0), jaw=14, tongue=0.4)), (3.0, dict(head=(22, -2, 2), jaw=4, tongue=0))]
UP = dict(rk=(-20, 65), lk=(20, 65), rt=(70, 0), lt=(-70, 0), rp=(-1, 0, -0.2), lp=(1, 0, -0.2), grab=(62, 62))
DOWN = dict(rk=(0, -50), lk=(0, -50), rt=(90, 0), lt=(-90, 0), rp=(-1, 0.1, -0.2), lp=(1, 0.1, -0.2))
BATTERS = [(0, {}), (0.45, dict(r=(-0.66, 0.9, 0.42), l=(0.66, 0.9, 0.42), rk=(-40, -5), lk=(40, -5), rt=(40, 20), lt=(-40, 20), rp=(-1, -0.2, -0.3), lp=(1, -0.2, -0.3), grab=(62, 62), hips=(0, -0.09, -0.03), back=(0, 6, 0), head=(0, -6, 0), jaw=8)),
           (0.95, dict(r=(-0.3, 1.8, 0.02), l=(0.3, 1.8, 0.02), **UP, hips=(0, 0.0, -0.1), hturn=(0, -6, 0), back=(0, -20, 0), head=(0, -10, 0), jaw=24, lf=(0.02, 0, 0.06, 14, 0))), (1.2, dict(r=(-0.27, 1.82, -0.07), l=(0.27, 1.82, -0.07), back=(0, -25, 0), hips=(0, 0.005, -0.12), lf=(0.02, 0.07, 0.1, 14, -14), head=(0, -8, 0))),
           (1.42, dict(r=(-0.17, 0.34, 0.86), l=(0.17, 0.34, 0.86), **DOWN, hips=(0, -0.14, 0.08), hturn=(0, 14, 0), back=(0, 42, 0), head=(0, 4, 0), lf=(0.02, 0, 0.2, 14, 0), rf=(-0.02, 0, -0.04, -16, 24), jaw=12)),
           (1.5, dict(r=(-0.17, 0.29, 0.85), l=(0.17, 0.29, 0.85), hips=(0, -0.155, 0.08), back=(0, 45, 0))), (1.75, dict(back=(0, 43, 0), jaw=6)), (2.05, dict(r=(-0.5, 0.45, 0.5), l=(0.5, 0.45, 0.5), rk=(-60, -60), lk=(60, -60), rt=(40, 0), lt=(-40, 0), hips=(0, -0.09, 0.03), hturn=(0, 7, 0), back=(0, 24, 0), lf=(0.02, 0.05, 0.12, 14, 0), rf=(-0.02, 0, -0.04, -16, 4), grab=(40, 40)))]
SWATS = [(0, {}), (0.4, dict(r=(-0.92, 0.95, -0.2), rk=(-120, 5), rt=(-30, 40), rp=(-0.6, 0.2, -1), back=(-34, 6, 0), hturn=(-14, 4, 0), hips=(-0.04, -0.07, -0.02), head=(-22, 6, 0), grab=(-10, 12), jaw=8)), (0.5, dict(r=(-0.9, 0.98, -0.26), back=(-38, 5, 0))),
         (0.68, dict(r=(-0.12, 0.7, 0.92), rk=(20, -10), rt=(-60, 40), rp=(-1, 0.2, 0), back=(12, 18, 0), hturn=(8, 6, 0), hips=(0.02, -0.09, 0.03), head=(4, 6, 0), jaw=16)), (0.82, dict(r=(0.42, 0.72, 0.72), rk=(80, -10), rt=(0, 50), back=(38, 16, 0), hturn=(16, 6, 0), head=(20, 6, 0))), (1.0, dict(r=(0.42, 0.7, 0.68), back=(40, 15, 0)))]
RECOILS = [(0, {}), (0.18, dict(hips=(0.02, -0.04, -0.12), hturn=(6, -8, 0), back=(14, -16, 6), head=(18, -20, 10), r=(-0.8, 0.8, 0.3), l=(0.86, 0.75, 0.12), rk=(-90, -30), lk=(90, -30), jaw=20, lids=1, rf=(-0.05, 0.1, -0.14, -20, 0), grab=(-10, -10))),
           (0.42, dict(hips=(0.03, -0.06, -0.2), back=(16, -20, 8), r=(-0.84, 0.95, 0.2), l=(0.9, 0.85, 0.0), rf=(-0.06, 0, -0.26, -24, 0))), (0.8, dict(hips=(-0.03, -0.12, -0.14), hturn=(-6, 10, 0), back=(-10, 34, -7), head=(-12, 20, -8), r=(-0.62, 0.25, 0.4), l=(0.6, 0.27, 0.42), rk=(-90, -70), lk=(90, -70), jaw=8, grab=(25, 25))), (1.15, dict(head=(10, 24, 7), back=(4, 32, 4), hips=(0.02, -0.11, -0.1), lids=0.6)),
           (1.4, dict(rf=(-0.04, 0.07, -0.14, -20, 0), lids=0))]
SITS = [(0, {}), (0.4, dict(hips=(0, -0.14, -0.08), hturn=(0, 14, 0), back=(0, 28, 0), head=(0, 14, 0), r=(-0.66, 0.25, 0.1), l=(0.66, 0.25, 0.1), rk=(-90, -75), lk=(90, -75))), (0.85, dict(hips=(0, -0.25, -0.18), hturn=(0, 4, 0), back=(0, 16, 0), r=(-0.7, 0.22, -0.02), l=(0.7, 0.22, -0.02), lf=(0.05, 0.03, 0.14, 16, -14), rf=(-0.05, 0.03, 0.1, -16, -14))),
        (1.08, dict(hips=(0, -0.3, -0.14), hturn=(0, -12, 0), back=(0, -8, 0), head=(0, 4, 0), lf=(0.1, 0.25, 0.4, 20, -66), rf=(-0.1, 0.25, 0.38, -20, -66), knees=(0.2, 0.2))), (1.25, dict(hips=(0, -0.28, -0.12), lf=(0.1, 0.19, 0.44, 20, -72), rf=(-0.1, 0.19, 0.44, -20, -72), r=(-0.64, 0.24, 0.24), l=(0.64, 0.24, 0.24))), (1.5, SEATED)]
RISES = [(0, SEATED), (0.35, dict(back=(0, 26, 0), head=(0, 8, 0), hturn=(0, 8, 0), r=(-0.62, 0.22, 0.12), l=(0.62, 0.22, 0.12), hips=(0, -0.28, -0.08), lf=(0.08, 0.1, 0.32, 18, -40), rf=(-0.08, 0.1, 0.3, -18, -40))), (0.65, dict(hips=(0, -0.24, -0.06), hturn=(0, 22, 0), back=(0, 44, 0), head=(0, 10, 0), r=(-0.6, 0.22, 0.5), l=(0.6, 0.22, 0.5), lf=(0.03, 0, 0.12, 14, 0), rf=(-0.03, 0, 0.02, -16, 0), knees=(0.1, 0.1))),
         (1.0, dict(hips=(0, -0.1, 0), hturn=(0, 10, 0), back=(0, 28, 0), r=(-0.62, 0.23, 0.4), l=(0.62, 0.23, 0.42), knees=(0.05, 0.05)))]
HAS = dict(l=(0.4, 0.43, 0.36), lk=(-20, -45), lt=(-60, 20), lp=(1, 0, -0.2), grab=(38, 8))      # his other hand lies on his thigh


def licks(t):
    """Three slow licks up the ladle and a look at it, with his eyes shut and his feet wagging."""
    long = 4.0; u = t % 1.0; k = int(t) % 4; last = k == 3; a = 2 * np.pi * t / long; lick = 0 if last else np.sin(np.pi * u) ** 0.8; rise = smooth(0.15, 0.85, u) * (1 - smooth(0.88, 1, u)) if not last else 0; look = smooth(0, 0.35, u) * (1 - smooth(0.65, 1, u)) if last else 0; wag = np.sin(2 * a)
    return {**SEATED, **HAS, 'sip': (-0.02 - 0.05 * look, -0.09 + 0.05 * rise - 0.1 * look, 0.1 + 0.1 * look, 100, 24, 1), 'back': (-4 + 2 * np.sin(a), -10 + 1.5 * np.sin(2 * a), -4), 'head': (-4 - 4 * look, -12 - 8 * rise + 16 * look, -10 + 15 * look), 'jaw': 11 + 13 * lick, 'tongue': 0.25 + 0.75 * lick, 'lids': 1 - look,
            'lf': (0.1, 0.2, 0.44, 24 + 9 * wag, -70), 'rf': (-0.1, 0.2, 0.44, -24 + 9 * np.sin(2 * a + 0.8), -70), 'rp': (-1, -0.35, -0.1), 'grab': (42, 8)}


# (the tub, 0.36 m round, stands 0.68 m ahead of him, 2.8 units, between his feet)
ASTRIDE = dict(lf=(0.24, 0.2, 0.36, 40, -66), rf=(-0.24, 0.2, 0.36, -40, -66), knees=(0.6, 0.6))
EATS = [(0, dict(**ASTRIDE, r=(-0.14, 0.52, 0.64), rk=(20, -50), rt=(70, 10), rp=(-1, -0.2, 0), back=(4, 20, 0), hturn=(0, 0, 0), head=(4, 8, 0), l=(0.42, 0.4, 0.62), lk=(-10, -40), lt=(-80, 10), lp=(1, -0.2, 0), grab=(0, 15), jaw=6)), (0.3, dict(r=(-0.02, 0.27, 0.7), rk=(20, -75), back=(6, 36, 0), hturn=(0, 8, 0), head=(4, 12, 0), grab=(5, 15), jaw=4)),
        (0.48, dict(r=(0.05, 0.27, 0.66), rk=(70, -50), rt=(150, 30), grab=(45, 15))), (0.85, dict(r=(-0.1, 0.62, 0.62), rk=(100, 10), rt=(180, 50), back=(-2, 10, 0), hturn=(0, -4, 0), head=(-4, -6, 0), jaw=26)), (1.05, dict(r=(-0.09, 0.74, 0.5), rk=(125, 25), rt=(190, 40), head=(-4, -16, 0), back=(-2, 2, 0), jaw=28, tongue=0.4)), (1.3, dict(jaw=8, tongue=0, head=(-3, -10, 0), lids=0.8)),
        (1.55, dict(r=(-0.16, 0.6, 0.6), rk=(60, -20), rt=(120, 30), jaw=20, head=(0, -4, 3), grab=(15, 15))), (1.75, dict(jaw=4, head=(1, -2, -3))), (1.95, dict(jaw=16, head=(2, 2, 3), lids=0.2))]


def hugs(t):
    """Sitting with his back to everybody: his chin on his arms and his arms round his knees. A big sigh every five seconds."""
    a = 2 * np.pi * t / 5; sigh = smooth(0.0, 1.2, t) * (1 - smooth(1.4, 2.3, t))
    return {**SEATED, 'hips': (0, -0.3 + 0.01 * sigh, -0.1), 'hturn': (0, 2, 0), 'back': (0, 30 - 9 * sigh, 2), 'head': (-10 + 6 * np.sin(a), 26 - 12 * sigh, 10), 'lf': (-0.04, 0.0, 0.2, 6, 0), 'rf': (0.04, 0.0, 0.2, -6, 0), 'knees': (0.1, 0.1), 'r': (-0.06, 0.36, 0.56), 'l': (0.1, 0.44, 0.6), 'rk': (60, -10), 'lk': (-60, -10), 'rt': (0, 80), 'lt': (0, 80), 'rp': (-1, 0.1, 0.1), 'lp': (1, 0.1, 0.1), 'grab': (20, 20), 'lids': 0.55, 'jaw': 6 * sigh}


def dozes(t):
    a = 2 * np.pi * t / 5; s = np.sin(a); up = max(0, s)
    return {**SEATED, 'hips': (0, -0.29, -0.1), 'hturn': (0, -4, 0), 'back': (4, 22 - 6 * s, 9), 'head': (10, 36 - 5 * s, 16), 'r': (-0.56, 0.19, 0.34), 'l': (0.5, 0.2, 0.42), 'lids': 1, 'jaw': 5 + 11 * up, 'lf': (0.1, 0.18, 0.44, 32, -64), 'rf': (-0.1, 0.18, 0.44, -32, -64)}


TAKES = [(0, {}), (0.5, dict(r=(-0.2, 0.62, 0.95), rk=(0, -45), rt=(70, 0), rp=(-1, 0.2, 0), back=(8, 34, 0), hturn=(4, 8, 0), head=(0, 10, 0), hips=(0, -0.09, 0.03), grab=(-15, 12))), (0.7, dict(r=(-0.18, 0.5, 0.98), back=(9, 37, 0))), (0.85, dict(grab=(38, 12))),
         (1.3, dict(sip=(-0.03, -0.14, 0.18, 100, 24, 1), rp=(-1, -0.35, -0.1), back=(-4, 4, 0), head=(-4, 4, 0), hturn=(0, 4, 0), hips=(0, -0.05, -0.02))), (1.5, dict(head=(-4, 0, -8), jaw=10)), (1.9, dict(head=(-4, 2, 6), jaw=4))]
SITSWATS = [(0, {}), (0.32, dict(l=(0.9, 0.62, -0.1), lk=(120, 5), lt=(30, 40), lp=(0.6, 0.3, -1), back=(30, 0, -4), head=(24, 4, 0), grab=(38, -10), jaw=6, tongue=0, lids=0)), (0.4, dict(l=(0.88, 0.64, -0.16), back=(33, 0, -4))),
            (0.57, dict(l=(0.25, 0.42, 0.92), lk=(-20, -10), lt=(60, 40), lp=(1, 0.2, 0), back=(-8, 14, 2), head=(6, 6, 0), jaw=16)), (0.7, dict(l=(-0.2, 0.46, 0.8), lk=(-70, -10), lt=(0, 50), back=(-22, 12, 4), head=(-6, 6, 0))), (0.82, dict(back=(-23, 11, 4)))]


def troll(d):
    back = lambda keys, ends, first=STAND: d.move([*keys, (ends, first)], base=first); eats = [(t + 0, k) for t, k in EATS]
    first = {**SEATED, **EATS[0][1]}; holds = licks(0)
    return {'idle': (d.move(heavy, 6), 1), 'walk': (d.move(lumbers, 1.6), 1), 'hurry': (d.move(bounds, 0.9), 1), 'sniff': (back(SNIFFS, 3.4), 0), 'batter': (back(BATTERS, 2.4), 0), 'swat': (back(SWATS, 1.4), 0), 'stagger': (back(RECOILS, 1.8), 0),
            'sit': (d.move(SITS, base=STAND), 0), 'situp': (d.move([*RISES, (1.4, STAND)], base=SEATED), 0), 'eat': (back(eats, 2.2, first), 1), 'lick': (d.move(licks, 4), 1), 'sitswat': (back(SITSWATS, 1.2, holds), 0), 'sulk': (d.move(hugs, 5), 1), 'sleep': (d.move(dozes, 5), 1), 'take': (d.move([*TAKES, (2.0, {})], base={**STAND, 'sip': (0, 0, 0.1, 100, 24, 0)}), 0)}


# ---- the Cook: 3 units tall in his hat, so a metre here is 1.76 units ----
PROUD = dict(hips=(0, -0.012, 0), hturn=(6, 0, 0), back=(8, -6, 0), head=(-4, -12, 0), lf=(0.03, 0, 0.05, 14, 0), rf=(-0.02, 0, -0.04, -18, 0), knees=(0.04, 0.04), r=(-0.5, 0.52, 0.2), l=(0.4, 0.58, 0.1), rp=(-1, -0.3, -0.6), lp=(1, 0.1, -0.6), rt=(-90, 86), lt=(-60, 20), rk=(20, 0), lk=(-150, -30), grab=(42, 10), hat=(0, 0, 0))
LID = 0.43                                                # his fists from the lid's middle, on its rim


def lid(at, tilt=0, side=0, **more):
    """Both fists on the rim of a lid whose foot is at `at`, tipped forward and to the left side."""
    a = np.radians(side); c = np.array([np.cos(a), -np.sin(a), 0]); return dict(away=(*at, tilt, side), r=tuple(np.array(at) - c * LID), l=tuple(np.array(at) + c * LID), rt=(0, -tilt), lt=(0, -tilt), rk=(-90, -80), lk=(90, -80), rp=(-1, -0.2, -0.3), lp=(1, -0.2, -0.3), grab=(35, 35), **more)


def struts(t):
    """Up on his toes and down again, looking over his kitchen; his ladle stands beside him."""
    a = 2 * np.pi * t / 4; s, c = np.sin(a), np.sin(2 * a); up = max(0, np.sin(a - 0.6)) ** 2
    return {**PROUD, 'hips': (0.012 * s, -0.012 + 0.022 * up, 0), 'back': (8 + 3 * s, -6 - 3 * up, 2 * s), 'head': (-4 + 20 * np.sin(a) * abs(np.sin(a)), -12 - 5 * up, 3 * s), 'r': (-0.5 + 0.008 * s, 0.52 + 0.01 * up, 0.2), 'rt': (-90, 86 - 2 * s), 'l': (0.4, 0.58 + 0.012 * up, 0.1), 'lf': (0.03, 0, 0.05, 14, 16 * up), 'rf': (-0.02, 0, -0.04, -18, 16 * up)}


def hammers(t):
    """Both fists on the log over his head, shoving it at the link and hauling it back, his heels off the ground."""
    a = 2 * np.pi * t / 0.6; s = np.sin(a); c = np.cos(a)
    return {**PROUD, 'hips': (0.01 * c, -0.05 + 0.02 * np.cos(2 * a), 0.1 * s), 'hturn': (0, 10 * s, 0), 'back': (0, 6 + 26 * s, 3 * c), 'head': (6 * c, -16 + 6 * s, 4 * c), 'lf': (0.03, 0, 0.17, 10, 6), 'rf': (-0.03, 0, -0.15, -24, 22 + 14 * s), 'knees': (0.1, 0.1),
            'r': (-0.17, 1.24, 0.36 + 0.21 * s), 'l': (0.17, 1.24, 0.36 + 0.21 * s), 'rk': (-20, 55), 'lk': (20, 55), 'rt': (70, 0), 'lt': (-70, 0), 'rp': (-1, 0, 0), 'lp': (1, 0, 0), 'grab': (40, 40)}


TWO = dict(lp=(1, -0.3, -0.2), grab=(42, 42))
SPLASHES = [(0, {}), (0.35, dict(r=(-0.42, 0.52, -0.02), rt=(-150, 10), rk=(-90, 60), rp=(-1, 0.1, -0.8), l=(0.3, 0.8, 0.4), lk=(0, 10), lt=(-30, 80), back=(-34, 14, -6), hturn=(-16, 4, 0), hips=(-0.03, -0.07, -0.03), head=(-6, 2, 0), lf=(0.03, 0.04, 0.1, 14, -8), grab=(42, 0))), (0.5, dict(r=(-0.42, 0.5, -0.06), rt=(-158, 2), back=(-38, 16, -7), hips=(-0.03, -0.085, -0.04))),
            (0.7, dict(r=(-0.12, 0.84, 0.48), rt=(0, 34), rk=(180, 56), rp=(-1, -0.3, 0), back=(14, 4, 0), hturn=(6, 2, 0), hips=(0.01, -0.03, 0.07), head=(0, -2, 0), lf=(0.03, 0, 0.2, 14, 0), rf=(-0.02, 0, -0.04, -18, 28), l=(0.52, 0.7, 0.02), lk=(90, -20), lt=(0, 60))), (0.82, dict(r=(-0.06, 1.0, 0.44), rt=(4, 66), rk=(184, 24), back=(18, -4, 0), head=(2, -6, 0))), (1.0, dict(rt=(4, 70), rk=(184, 20)))]
SWINGS = [(0, {}), (0.3, dict(r=(-0.36, 1.12, -0.1), rt=(-160, 40), rk=(0, 50), rp=(-1, 0, -0.3), back=(-28, -8, 0), hturn=(-14, 0, 0), hips=(-0.01, -0.02, -0.06), lf=(0.03, 0.05, 0.08, 14, -10), l=(0.3, 0.8, 0.4), lk=(0, 10), lt=(-30, 80), head=(0, -2, 0), grab=(42, 0))), (0.4, dict(rt=(-164, 32), rk=(0, 58), back=(-30, -10, 0))),
          (0.55, dict(r=(-0.1, 0.74, 0.5), rt=(4, 2), rk=(4, -88), rp=(-1, -0.3, 0), back=(16, 22, 0), hturn=(6, 4, 0), hips=(0.01, -0.07, 0.09), lf=(0.03, 0, 0.22, 14, 0), rf=(-0.02, 0, -0.04, -18, 26), l=(0.52, 0.7, 0.0), lk=(90, -20), lt=(0, 60), head=(0, 6, 0))), (0.63, dict(r=(-0.08, 0.66, 0.5), rt=(4, -12), rk=(4, -102), back=(18, 26, 0))), (0.75, dict(rt=(4, -9), rk=(4, -99)))]
STARES = dict(hips=(0, -0.04, -0.02), hturn=(0, 2, 0), back=(0, 12, 0), head=(0, 8, 0), lf=(0.0, 0, 0.03, 6, 0), rf=(0.0, 0, -0.03, -8, 0), r=(-0.17, 0.72, 0.4), l=(0.17, 0.72, 0.4), rp=(-1, -0.6, 0), lp=(1, -0.6, 0), rk=(30, 20), lk=(-30, 20), rt=(-60, 20), lt=(60, 20), grab=(-25, -25))


def bares(t):
    """No lid: he looks at one empty hand, at the other, and up."""
    a = 2 * np.pi * t / 2.4; s = np.sin(a); up = smooth(1.5, 1.7, t) * (1 - smooth(2.05, 2.3, t))
    return {**PROUD, **STARES, 'head': (-16 * s * (1 - up), 9 - 24 * up, 5 * s), 'back': (-3 * s, 12 - 8 * up, 0), 'hips': (0.008 * np.sin(4 * a), -0.04, -0.02), 'r': (-0.17, 0.72 + 0.02 * np.sin(4 * a), 0.4), 'l': (0.17, 0.72 - 0.02 * np.sin(4 * a), 0.4)}


SAT = dict(hips=(0, -0.3, -0.1), hturn=(0, -8, 0), back=(0, 2, 0), head=(0, 6, 0), lf=(0.05, 0.13, 0.3, 14, -72), rf=(-0.05, 0.13, 0.28, -22, -72), knees=(0.1, 0.1), r=(-0.42, 0.2, -0.1), l=(0.42, 0.2, -0.08), rp=(-1, 0, -0.5), lp=(1, 0, -0.5), rk=(-90, -60), lk=(90, -60), rt=(0, 0), lt=(0, 0), grab=(-10, -10))


def reels(t):
    a = 2 * np.pi * t / 2; s, c = np.sin(a), np.cos(a); return {**PROUD, **SAT, 'back': (6 * c, 2 + 5 * s, 9 * c), 'head': (14 * np.sin(a + 0.9), 8 + 9 * np.cos(a + 0.9), 15 * np.cos(a + 0.4))}


FLAIL = dict(hips=(0, 0.02, 0), hturn=(0, -14, 0), back=(0, -16, 0), head=(0, -10, 0), lf=(0.06, 0.2, 0.22, 14, -30), rf=(-0.06, 0.14, 0.02, -18, 30), r=(-0.52, 1.2, 0.05), l=(0.54, 1.16, 0.1), rk=(-60, 50), lk=(60, 50), rt=(0, 30), lt=(0, 30), rp=(-1, 0, -0.4), lp=(1, 0, -0.4), grab=(-15, -15))
DROPS = [(0, FLAIL), (0.12, dict(r=(-0.6, 1.02, 0.14), l=(0.56, 1.22, -0.02), lf=(0.06, 0.12, 0.06, 14, 20), rf=(-0.06, 0.22, 0.24, -18, -30))), (0.25, dict(r=(-0.52, 1.22, -0.02), l=(0.6, 1.0, 0.14), lf=(0.06, 0.24, 0.26, 14, -40), rf=(-0.06, 0.16, 0.2, -18, -30))), (0.4, {**SAT, 'hips': (0, -0.39, -0.08), 'lf': (0.05, 0.3, 0.26, 14, -60), 'rf': (-0.05, 0.28, 0.24, -22, -60), 'back': (0, 10, 0), 'r': (-0.6, 0.6, 0.1), 'l': (0.6, 0.6, 0.1)}),
         (0.55, dict(hips=(0, -0.31, -0.1), hturn=(0, -30, 0), back=(0, -48, 0), head=(0, -30, 0), r=(-0.62, 0.5, -0.1), l=(0.62, 0.5, -0.1), lf=(0.05, 0.36, 0.3, 14, -70), rf=(-0.05, 0.33, 0.28, -22, -70))), (0.72, dict(hips=(0, -0.39, -0.06), hturn=(0, -74, 0), back=(0, -98, 0), head=(0, -86, 0), r=(-0.6, 0.14, -0.4), l=(0.6, 0.14, -0.38), rk=(-90, -10), lk=(90, -10), lf=(0.06, 0.28, 0.3, 18, -76), rf=(-0.06, 0.24, 0.28, -24, -76))),
         (0.85, dict(lf=(0.06, 0.15, 0.3, 18, -70), rf=(-0.06, 0.14, 0.28, -24, -70))), (1.15, dict(head=(6, -84, 4))), (1.65, dict(hturn=(0, -14, 0), back=(4, -8, 6), head=(10, 16, 10), hips=(0, -0.375, -0.1), r=(-0.44, 0.2, -0.16), l=(0.44, 0.2, -0.14), rk=(-90, -60), lk=(90, -60))), (2.0, reels(0))]
GETS_UP = [(0, reels(0)), (0.35, dict(back=(0, 26, 0), head=(0, 10, 0), hturn=(0, 10, 0), hips=(0, -0.33, -0.02), r=(-0.36, 0.3, 0.16), l=(0.36, 0.3, 0.16), lf=(0.03, 0.02, 0.12, 14, -10), rf=(-0.02, 0.02, -0.02, -18, 10))), (0.7, dict(hips=(0, -0.13, 0.02), back=(0, 22, 0), lf=(0.03, 0, 0.05, 14, 0), rf=(-0.02, 0, -0.04, -18, 6), r=(-0.44, 0.5, 0.2), l=(0.44, 0.5, 0.2))), (1.1, {**PROUD, 'grab': (0, 0)})]
FALLS = [(0, {}), (0.18, dict(r=(-0.56, 1.0, 0.1), l=(0.56, 1.0, 0.1), rt=(-60, 50), rk=(-60, -40), lk=(60, 20), lt=(0, 60), back=(8, -20, 4), hips=(0, -0.01, -0.09), head=(8, -22, 6), rf=(-0.03, 0.05, -0.16, -20, 0))), (0.42, dict(hips=(0.01, -0.2, -0.2), hturn=(0, -30, 0), back=(8, -46, 4), head=(8, -34, 6), rf=(-0.03, 0, -0.18, -20, 0), lf=(0.05, 0.1, 0.14, 14, -30))),
         (0.62, dict(hips=(0.01, -0.39, -0.28), hturn=(0, -70, 0), back=(4, -86, 0), head=(6, -74, 0), r=(-0.58, 0.15, -0.66), l=(0.6, 0.15, -0.5), rk=(-90, -10), lk=(90, -10), rt=(-120, 0), lt=(0, 0), lf=(0.06, 0.3, 0.08, 18, -70), rf=(-0.06, 0.22, 0.04, -24, -60), grab=(20, 0))), (0.76, dict(hips=(0.01, -0.37, -0.28))), (0.9, dict(hips=(0.01, -0.39, -0.28), lf=(0.06, 0.15, 0.1, 24, -76), rf=(-0.06, 0.14, 0.08, -30, -76), head=(16, -78, 0))), (1.6, {})]


def cook(d):
    back = lambda keys, ends, first=PROUD: d.move([*keys, (ends, first)], base=first); rig = d.rig
    going = lambda s: {**PROUD, 'back': (-6 * s, -2, 3 * s), 'head': (0, -9, -2 * s), 'r': (-0.48, 0.6 - 0.02 * s, 0.16 - 0.05 * s), 'rt': (-60, 74 + 4 * s), 'rk': (20, 6), 'l': (0.5, 0.62, 0.06 - 0.14 * s), 'lk': (90, -60), 'lt': (0, 10)}
    runs = lambda s: {**going(s), 'back': (-9 * s, 16, 3 * s), 'head': (0, -5, 0), 'r': (-0.5, 0.74, 0.08 - 0.1 * s), 'rt': (-20, 48 + 8 * s), 'rk': (-20, -42 + 8 * s), 'l': (0.44, 0.76, 0.16 - 0.24 * s), 'lk': (60, 0), 'lt': (-20, 60)}
    blind = lambda s: {**PROUD, 'back': (-5 * s, 30, 3 * s), 'head': (0, 10, 0), **lid((0.02 * s, 1.17, 0.25), 22, 4 * s), 'hat': (0, 0, 1)}
    begs = lambda s: {**PROUD, 'back': (4 * s, -10, 2 * s), 'head': (0, -14, 5 * s), 'r': (-0.3, 0.8, 0.3 + 0.03 * s), 'rt': (60, 40), 'rk': (-20, 14), 'rp': (-1, -0.4, -0.3), 'l': (0.28, 0.92 + 0.03 * s, 0.38), 'lk': (0, 70), 'lt': (-80, 10), 'lp': (1, -0.5, -0.2), 'grab': (42, -25)}
    backs = gait(d, 'walk', begs)[::-1]
    return {'idle': (d.move(struts, 4), 1, 'ladle'), 'walk': (gait(d, 'walk', going), 2, 'ladle'), 'run': (gait(d, 'run', runs), 2, 'ladle'), 'hammer': (d.move(hammers, 0.6), 1, ''), 'splash': (back(SPLASHES, 1.4), 0, 'ladle'), 'swing': (back(SWINGS, 1.1), 0, 'ladle'),
            'rush': (gait(d, 'run', blind), 2, 'lid'), 'bare': (d.move(bares, 2.4), 1, ''), 'plead': (backs, 2, 'ladle'), 'drop': (d.move(DROPS, base=PROUD), 0, ''), 'dazed': (d.move(reels, 2), 1, ''), 'getup': (d.move(GETS_UP, base=PROUD), 0, ''), 'fall': (d.move(FALLS, base=PROUD), 0, 'ladle')}


OPEN = {'troll': {'Right': ((-0.61, 0.29, -0.07), (0, 0, 1), (-0.6, -0.8, 0)), 'Left': ((0.61, 0.29, -0.07), (0, 0, 1), (0.6, -0.8, 0))}, 'cook': {'Right': ((-0.555, 0.545, 0.075), (0, 0, 1), (-0.6, -0.8, 0)), 'Left': ((0.555, 0.545, 0.075), (0, 0, 1), (0.6, -0.8, 0))}}
LADLE = {'troll': lambda thumb, knuckles: frame(thumb, np.cross(knuckles, thumb)), 'cook': lambda thumb, knuckles: frame(thumb, np.cross(thumb, knuckles))}


def make(folder, who, only=None):
    """The body with its moves: (the rig, {move: poses})."""
    rig = (Troll if who == 'troll' else Cook)(f'{folder}/{who}-rig'); rig.fingers = True; rig.held = ['ladle', 'lid'] if who == 'cook' else ['ladle']; d = Mover(rig, OPEN[who])
    at, thumb, knuckles = (np.array(v, float) for v in OPEN[who]['Right']); rig.hold('ladle', 'RightHand', f'{folder}/props/ladle.glb', at, LADLE[who](thumb, knuckles)); size = 1.7 / (7 if who == 'troll' else 3)
    if who == 'cook': rig.hold('lid', 'Hips', f'{folder}/props/lid.glb', (0, 1.2, 0), (0, 0, 0, 1))
    rig.gear = [(n, P * size + (0, 0.12 if who == 'troll' else 0, 0), *rest) for n, P, *rest in rig.gear]      # (he has it by the very end: it is a spoon to him)
    done = {}
    for name, (keys, kind, *shown) in (troll if who == 'troll' else cook)(d).items():      # kind: 0 once, 1 a loop on the spot, 2 a walk on Meshy's legs
        if only and name not in only: continue
        d.twist = {}; d.shown = shown if shown else ['ladle'] if name in ('lick', 'sitswat', 'take') else []; poses = keys if kind == 2 else [d.pose(k) for k in keys]
        if kind == 2:
            for p in poses:
                for n in rig.held: i = rig.at[f'{n} carrier']; p[i] = [p[i][0], p[i][1], np.full(3, 1. if n in d.shown else 1e-3)]
        if name == 'take':      # (it is in his fist from the moment that he closes it)
            for p in poses[:25]: i = rig.at['ladle carrier']; p[i] = [p[i][0], p[i][1], np.full(3, 1e-3)]
        if kind < 2: settles(rig, poses)
        if who == 'cook': flops(poses, rig, kind > 0)
        rig.add(name, poses); done[name] = poses
    return rig, done


if __name__ == '__main__':
    args = [a for a in sys.argv[1:] if not a.startswith('--')]; only = next((a[7:].split(',') for a in sys.argv if a.startswith('--only=')), None)
    for who in args[2:] or ('troll', 'cook'): make(args[0], who, only)[0].save(f'{args[1]}/{who}.glb')
