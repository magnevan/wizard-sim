"""The moves of the oath's king and of Yrsa, the captain who keeps him in: one finished .glb each.

  python3 tools/sprites-3d/oath_moves.py <folder> <out folder> [king|yrsa] [--only=idle,chop]

<folder> has king-rig/ and yrsa-rig/ (Meshy's rigged files) and props/ (oath_props.py's). Then
node tools/sprites-3d/export-made.mjs <out folder> oath-king oath-yrsa writes the game's copies.

Every move is made here, as keys for oath_rig.py's Doll, but for the legs of the walks and runs, which are Meshy's. The blows
land when the fight has them land: export-made.mjs has the seconds, from the fight's own (game/packages/sim/src/oath-sword.ts).
"""
import sys

import numpy as np
from scipy import ndimage

from carry_moves import unit
from oath_rig import FPS, Body, Cloth, Doll, frame, smooth


def hue(a):
    hi, lo = a.max(-1), a.min(-1); d = np.maximum(hi - lo, 1e-6); r, g, b = a[..., 0], a[..., 1], a[..., 2]
    return np.where(hi == r, ((g - b) / d) % 6, np.where(hi == g, (b - r) / d + 2, (r - g) / d + 4)) * 60, d / np.maximum(hi, 1e-6), hi


# ---- the king ----
def king_paint(a, at, spread):
    h, s, v = hue(a); x, y = at[..., 0], at[..., 1]
    # between the picture of his front and that of his back, red cloth runs out into bare metal on his left shoulder: one or the other
    red = spread(lambda c: (c[:, 0] > 1.55 * c[:, 1]).astype(float), 8) > 0.42; lum = a @ [0.3, 0.55, 0.15]; k = a[..., 0] / np.maximum(a[..., 1], 1e-3)
    here = (x > 0.1) & (y > 1.0) & (y < 1.36) & (h < 46); lost = here & (red & (k < 1.9) | ~red & (k > 1.5) & (h < 15)); lost &= ~((h > 26) & (s > 0.55) & (v > 0.45))
    lost = ndimage.gaussian_filter(lost.astype(float), 1.2)[..., None]
    a = a * (1 - lost) + np.where(red[..., None], np.minimum(lum * 1.15, 0.36)[..., None] * [1.95, 0.42, 0.46], lum[..., None] * [1.12, 0.98, 0.82]) * lost
    gold = smooth(24, 30, h) * smooth(56, 48, h) * smooth(0.5, 0.62, s) * smooth(0.45, 0.6, v)
    return a * (1 - 0.16 * gold[..., None] * np.array([0.8, 1, 1.2]))     # the game's low sun makes his gold glow: a little darker


def king_cloth(rgb, at):
    h, s, v = hue(rgb); return ((h > 340) | (h < 12)) & (s > 0.55) & (rgb[:, 0] > 1.75 * rgb[:, 1]) & (at[:, 1] < 1.32)


KING = dict(hips=(0, -0.03, 0), hturn=(-10, 0, 0), back=(-10, 5, 0), head=(0, -4, 0), lf=(0.05, 0, 0.12, 10, 0), rf=(-0.06, 0, -0.12, -28, 0), knees=(0.05, 0.05),
            r=(-0.54, 0.74, 0.2), rp=(-1, -0.3, -0.7), blade=(-14, -24), cut=(-14, -114), l=(0.53, 0.69, 0.12), lp=(1, -0.3, -0.7), lhand=(-8, -66), lthumb=(-8, 24), horn=0, grab=0, flung=0,
            slab=(0, 0.86, 0.5), sturn=(0, 0, 0), swide=0.5, slow=0, both=0)
# the horn: hung from his belt at the left hip, its bell behind; and at his teeth, its bell ahead of him and up
BELT = (np.array([0.31, 0.86, 0.23]), frame((0.15, 0.93, -0.33), (-0.98, 0.15, 0)))
MOUTH = (np.array([0.0, 1.262, 0.19]), frame((0, 0.97, -0.2), (1, 0, 0)))
HORN = ('horn carrier', BELT, MOUTH, np.array([0, -0.115, 0.17]), np.array([0, 0.25, -1]))
KNELT = dict(lf=(0.02, 0, -0.40, 6, 66), rf=(-0.02, 0, -0.44, -8, 66), knees=(0.15, 0.15))


def stands(t):
    """He is dead and doesn't breathe: he shifts his weight from foot to foot, and his head follows whoever is out there."""
    a = 2 * np.pi * t / 5; s, c = np.sin(a), np.cos(a)
    return {**KING, 'hips': (0.022 * s, -0.035 - 0.008 * c, 0), 'hturn': (-10 + 2 * s, 0, 1.5 * s), 'back': (-10 - 3 * s, 6 + 1.5 * np.sin(2 * a), -2 * s), 'head': (16 * np.sin(a - 0.6) ** 3, -4, 3 * s),
            'r': (-0.54 + 0.012 * s, 0.735 + 0.012 * np.sin(2 * a), 0.2), 'blade': (-14 + 4 * np.sin(a + 0.5), -24 + 3 * np.sin(2 * a + 0.4)), 'cut': (-14 + 4 * np.sin(a + 0.5), -114 + 3 * np.sin(2 * a + 0.4)), 'l': (0.53 + 0.012 * s, 0.69 + 0.01 * np.sin(2 * a), 0.12)}


OVER = [(0, {}), (0.3, dict(r=(-0.44, 1.32, 0.12), blade=(-4, 78), cut=(0, -12), back=(-14, -2, 0), hips=(0, -0.05, -0.05), l=(0.55, 0.95, 0.3), lhand=(0, 0), lthumb=(-20, 80), head=(0, 4, 0))),
        (0.6, dict(r=(-0.24, 1.6, -0.1), rp=(-1, -0.1, 0.2), blade=(0, 146), cut=(0, 56), back=(-18, -14, 0), hips=(0, -0.02, -0.09), lf=(0.05, 0.07, 0.14, 10, -14), l=(0.5, 1.2, 0.42), lhand=(5, 15), lthumb=(-20, 90))),
        (0.76, dict(r=(-0.24, 1.61, -0.13), blade=(0, 158), cut=(0, 68), back=(-19, -17, 0), lf=(0.05, 0.09, 0.18, 10, -14))),
        (0.95, dict(r=(-0.08, 1.02, 0.6), rp=(-1, -0.3, -0.3), blade=(0, -4), cut=(0, -94), back=(12, 27, 0), hips=(0, -0.11, 0.13), lf=(0.05, 0, 0.27, 10, 0), rf=(-0.06, 0, -0.12, -28, 16), l=(0.62, 0.92, -0.1), lhand=(60, -40), lthumb=(-20, 40), head=(0, 8, 0))),
        (1.03, dict(r=(-0.07, 0.94, 0.6), blade=(0, -17), cut=(0, -107), back=(13, 31, 0), hips=(0, -0.125, 0.14))), (1.18, dict(blade=(0, -14), cut=(0, -104)))]
ROUND = [(0, {}), (0.28, dict(r=(-0.6, 1.0, 0.0), blade=(-100, 12), cut=(-10, 0), back=(-42, 6, 0), hturn=(-24, 0, 0), hips=(-0.02, -0.07, -0.02), rf=(-0.06, 0, -0.12, -48, 0), l=(0.3, 1.0, 0.5), lhand=(-20, 0), lthumb=(-20, 90), head=(-6, 5, 0))),
         (0.52, dict(r=(-0.54, 1.03, -0.27), rp=(-1, 0, -0.2), blade=(-168, 6), cut=(-78, 0), back=(-64, 8, 0), hturn=(-34, 0, 0), hips=(-0.03, -0.1, -0.03), l=(0.05, 1.02, 0.58), lhand=(-50, 0), lthumb=(-50, 90), head=(-14, 6, 0))),
         (0.66, dict(blade=(-176, 5), cut=(-86, 0), back=(-68, 9, 0))),
         (0.85, dict(r=(-0.04, 0.95, 0.6), rp=(-1, -0.4, -0.2), blade=(4, -5), cut=(94, 0), back=(14, 16, 0), hturn=(4, 0, 0), hips=(0.01, -0.12, 0.05), rf=(-0.06, 0, -0.1, -20, 20), l=(0.62, 1.0, 0.1), lhand=(60, -10), lthumb=(-30, 60), head=(4, 8, 0))),
         (0.99, dict(r=(0.42, 0.97, 0.4), rp=(-0.6, -0.5, 0.6), blade=(128, -2), cut=(218, 0), back=(58, 10, 0), hturn=(28, 0, 0), hips=(0.03, -0.1, 0.03), rf=(-0.02, 0, -0.04, 8, 34), l=(0.62, 1.0, -0.25), lhand=(120, -10), lthumb=(30, 60), head=(20, 6, 0))),
         (1.1, dict(r=(0.42, 0.99, 0.36), blade=(150, 4), cut=(240, 0), back=(63, 9, 0)))]
CUT = [(0, {}), (0.36, dict(r=(-0.52, 1.42, -0.02), rp=(-1, 0, -0.2), blade=(-140, 48), cut=(-30, 40), back=(-42, -4, 0), hturn=(-20, 0, 0), hips=(-0.01, -0.03, -0.06), lf=(0.05, 0.05, 0.12, 10, -10), l=(0.35, 1.05, 0.5), lhand=(-10, 0), lthumb=(-20, 85), head=(0, 4, 0))),
       (0.44, dict(blade=(-148, 46), back=(-45, -5, 0))),
       (0.6, dict(r=(-0.08, 1.02, 0.6), rp=(-1, -0.4, -0.2), blade=(2, 0), cut=(80, -45), back=(14, 18, 0), hturn=(4, 0, 0), hips=(0.01, -0.09, 0.1), lf=(0.05, 0, 0.26, 10, 0), rf=(-0.06, 0, -0.12, -28, 16), l=(0.62, 0.95, 0.0), lhand=(60, -20), lthumb=(-20, 60))),
       (0.71, dict(r=(0.34, 0.86, 0.42), rp=(-0.7, -0.5, 0.4), blade=(98, -26), cut=(180, -30), back=(46, 18, 0), hturn=(16, 0, 0), l=(0.62, 0.95, -0.2), lhand=(110, -20), lthumb=(20, 60))), (0.85, dict(r=(0.34, 0.88, 0.4), blade=(108, -22), cut=(190, -28), back=(48, 16, 0)))]
STRUCK = {k: v for _, new in CUT for k, v in new.items()}
# (with the sword's other edge: his wrist needn't roll over)
BACK = [(0, STRUCK), (0.24, dict(r=(0.2, 1.02, 0.34), rp=(-0.6, -0.6, 0.5), blade=(140, 4), cut=(230, -10), back=(58, 10, 0), hturn=(20, 0, 0), hips=(0.02, -0.1, 0.04), head=(14, 6, 0))),
        (0.34, dict(blade=(148, 6), cut=(238, -10), back=(60, 9, 0))),
        (0.5, dict(r=(-0.3, 1.06, 0.58), rp=(-1, -0.4, 0), blade=(-4, 4), cut=(86, -20), back=(-6, 14, 0), hturn=(-4, 0, 0), hips=(0, -0.09, 0.09), l=(0.5, 1.0, 0.35), lhand=(20, 0), lthumb=(-30, 80), head=(0, 6, 0))),
        (0.6, dict(r=(-0.68, 1.16, 0.18), rp=(-1, -0.4, -0.6), blade=(-104, 22), cut=(-14, -20), back=(-44, 6, 0), hturn=(-20, 0, 0), l=(0.35, 1.0, 0.48), lhand=(0, 0))), (0.8, dict(r=(-0.66, 1.12, 0.16), blade=(-112, 24), cut=(-22, -20), back=(-44, 5, 0)))]
CLEAVE = [(0, {}), (0.3, dict(r=(-0.44, 1.32, 0.1), blade=(-4, 80), cut=(0, -10), back=(-20, -4, 0), hips=(0, -0.06, -0.08), l=(0.5, 1.0, 0.42), lhand=(0, 0), lthumb=(-20, 80), rf=(-0.06, 0, -0.16, -28, 0))),
          (0.52, dict(r=(-0.24, 1.6, -0.12), rp=(-1, -0.1, 0.2), blade=(0, 150), cut=(0, 60), back=(-22, -18, 0), hips=(0, -0.02, -0.13), lf=(0.05, 0.12, 0.14, 10, -20), l=(0.45, 1.25, 0.42), lhand=(5, 20), lthumb=(-20, 90))),
          (0.66, dict(blade=(0, 164), cut=(0, 74), back=(-23, -21, 0), lf=(0.05, 0.15, 0.22, 10, -22))),
          (0.85, dict(r=(-0.06, 0.66, 0.66), rp=(-1, -0.2, -0.2), blade=(0, -30), cut=(0, -120), back=(14, 48, 0), hips=(0, -0.26, 0.2), hturn=(0, 14, 0), lf=(0.05, 0, 0.42, 10, 0), rf=(-0.06, 0, -0.16, -28, 34), l=(0.64, 0.82, -0.08), lhand=(70, -30), lthumb=(-20, 40), head=(0, 14, 0))),
          (0.95, dict(r=(-0.06, 0.62, 0.65), blade=(0, -33), cut=(0, -123), back=(14, 52, 0), hips=(0, -0.28, 0.2))), (1.2, dict(back=(14, 50, 0)))]
RECOILS = [(0, {}), (0.14, dict(r=(-0.7, 1.12, 0.12), rp=(-1, -0.6, -0.4), blade=(-60, 42), cut=(-60, -48), back=(12, -20, 6), hips=(0.02, -0.02, -0.14), hturn=(0, -8, 0), head=(12, -24, 8), l=(0.72, 1.08, 0.12), lhand=(60, 10), lthumb=(-20, 70), rf=(-0.09, 0.09, -0.28, -28, 14))),
           (0.32, dict(r=(-0.72, 1.24, -0.02), blade=(-88, 58), cut=(-88, -32), back=(16, -27, 9), hips=(0.02, -0.06, -0.24), head=(16, -30, 10), l=(0.72, 1.2, 0.0), rf=(-0.12, 0, -0.46, -34, 0), lf=(0.05, 0, 0.12, 10, -10))),
           (0.62, dict(r=(-0.6, 0.86, 0.22), blade=(-30, -30), cut=(-30, -120), back=(-6, 24, -8), hips=(-0.03, -0.14, -0.16), hturn=(-10, 6, 0), head=(-8, 34, -6), l=(0.5, 0.62, 0.3), lhand=(-10, -50), lthumb=(-10, 40), lf=(0.05, 0, 0.12, 10, 0))),
           (0.9, dict(back=(-10, 27, 4), hips=(0.02, -0.12, -0.12), head=(6, 28, 6), blade=(-24, -28), cut=(-24, -118), rf=(-0.09, 0.06, -0.28, -30, 10)))]
FALLS = [(0, {}), (0.16, dict(r=(-0.7, 1.08, 0.1), rp=(-1, -0.6, -0.4), blade=(-60, 36), cut=(-60, -54), back=(10, -20, 5), hips=(0.02, -0.02, -0.12), hturn=(0, -6, 0), head=(12, -26, 8), l=(0.72, 1.04, 0.14), lhand=(60, 0), lthumb=(-20, 70))),
         (0.42, dict(r=(-0.68, 0.92, 0.14), blade=(-50, 4), cut=(-50, -86), back=(4, -8, 2), hips=(0.01, -0.12, -0.12), head=(6, -8, 4), l=(0.66, 0.86, 0.14), lhand=(30, -30), lf=(0.03, 0.04, -0.12, 8, 30), rf=(-0.04, 0.02, -0.26, -18, 40), knees=(0.1, 0.1))),
         (0.72, dict(r=(-0.56, 0.42, 0.24), blade=(-36, -10), cut=(-36, -100), back=(0, 18, 0), hips=(0, -0.4, -0.1), hturn=(0, 4, 0), head=(0, 34, 0), l=(0.5, 0.4, 0.2), lhand=(-10, -70), lthumb=(-10, 20), **KNELT)),
         (0.84, dict(r=(-0.56, 0.36, 0.26), blade=(-36, -12), cut=(-36, -102), back=(0, 26, 0), hips=(0, -0.42, -0.1), head=(0, 42, 0), l=(0.5, 0.34, 0.2))),
         (1.25, dict(back=(-4, 6, 6), head=(-8, 8, 8), hips=(0, -0.41, -0.12), r=(-0.55, 0.38, 0.2))),
         (1.75, dict(r=(-0.52, 0.14, 0.72), rp=(-1, 0.5, 0), blade=(-34, -2), cut=(-124, 0), back=(4, 88, 0), hips=(0, -0.63, 0.14), hturn=(0, 82, 0), head=(26, 74, 0), l=(0.5, 0.12, 0.6), lp=(1, 0.5, 0), lhand=(20, -5), lthumb=(-70, 0), lf=(0.05, -0.02, -0.76, 14, 98), rf=(-0.05, -0.02, -0.76, -14, 98))),
         (1.86, dict(back=(4, 84, 0), hips=(0, -0.615, 0.15), r=(-0.52, 0.17, 0.72))), (2.0, dict(back=(4, 89, 0), hips=(0, -0.635, 0.15), r=(-0.52, 0.12, 0.72), blade=(-34, -1), head=(32, 76, 0))), (2.5, {})]


def horn(grabs, up, out, down, ends, big):
    lift = dict(horn=1, lhand=(-68, 26), lthumb=(170, 10), lp=(1, -0.6, 0.1))
    wide = dict(r=(-0.7, 1.16, 0.08), rp=(-1, -0.4, -0.4), blade=(-72, 34), cut=(-72, -56)) if big else dict(r=(-0.6, 0.84, 0.12), blade=(-34, -8), cut=(-34, -98))
    blown = dict(back=(-2, -17, 0), head=(0, -24, 0), hips=(0, -0.01, -0.06)) if big else dict(back=(-4, -8, 0), head=(0, -12, 0), hips=(0, -0.02, -0.02))
    keys = [(0, {}), (grabs, dict(grab=1, lhand=(-30, -60), lthumb=(-5, 20), lp=(1, 0, -0.8), back=(4, 9, 3), head=(4, 10, 0))), (up, dict(**lift, **wide, **{**blown, 'back': (-6, -4, 0)}))]
    if big: keys += [(up + 0.35, blown)] + [(up + 0.35 + k * 0.3, dict(hips=(0, -0.01 - 0.012 * (k % 2), -0.06))) for k in range(1, int((out - up - 0.6) / 0.3) + 1)]
    keys += [(out, {**blown, 'back': (-2, -10 if big else -5, 0)}), (down, dict(horn=0, lhand=(-30, -60), lthumb=(-5, 20), lp=(1, 0, -0.8), back=(-2, 8, 3), head=(0, 8, 0), **{k: KING[k] for k in ('r', 'rp', 'blade', 'cut')}, hips=KING['hips'])),
             (down + 0.05, {}), (ends, dict(KING))]
    return keys


# ---- what he does without his sword: a gravestone over his head, and the stone door of his barrow, 0.98 m wide, 1.18 high and 0.13 thick ----
BARE = dict(both=1, rp=(-1, -0.35, -0.35), lp=(1, -0.35, -0.35), hturn=(0, 0, 0))
DOORED = {**KING, **BARE, 'slab': (0, 0.84, 0.47), 'sturn': (0, -3, 0), 'hips': (0, -0.09, -0.04), 'back': (0, 8, 0), 'head': (0, 0, 0), 'lf': (0.07, 0, 0.14, 14, 0), 'rf': (-0.09, 0, -0.12, -24, 0), 'knees': (0.1, 0.1)}


def braced(t):
    a = 2 * np.pi * t / 3; s, c = np.sin(a), np.cos(a)
    return {**DOORED, 'hips': (0.015 * s, -0.09 - 0.008 * c, -0.04), 'back': (1.5 * s, 8 + 1.5 * c, -1.5 * s), 'slab': (0.012 * s, 0.84 + 0.012 * c, 0.47), 'sturn': (2 * s, -3 + c, 1.5 * s), 'head': (8 * np.sin(a - 0.6) ** 3, -2, 0)}


def charges(t):
    a = 2 * np.pi * t; s = np.sin(a)
    return {**DOORED, 'hips': (0, -0.13, 0.06), 'back': (0, 26, 0), 'head': (0, 2, 0), 'slab': (0, 0.83 + 0.012 * s, 0.62), 'sturn': (0, 8, 1.5 * s)}


HEAVES = [(0, {**KING, 'hturn': (0, 0, 0), 'back': (0, 5, 0), 'swide': 0.26, 'slab': (0, 0.22, 0.44), 'rp': (-1, 0, -0.4), 'lp': (1, 0, -0.4), 'lhand': (0, -60), 'lthumb': (-60, 20)}),
          (0.3, dict(both=1, back=(0, 60, 0), hips=(0, -0.3, -0.12), head=(0, 22, 0), knees=(0.35, 0.35), lf=(0.1, 0, 0.1, 18, 0), rf=(-0.1, 0, -0.08, -22, 0), slab=(0, 0.3, 0.46), sturn=(0, 6, 0))),
          (0.42, dict(slab=(0, 0.33, 0.45), hips=(0, -0.31, -0.13))),
          (0.62, dict(back=(0, 14, 0), hips=(0, -0.1, -0.06), head=(0, 0, 0), slab=(0, 1.08, 0.4), sturn=(0, -30, 0), knees=(0.15, 0.15))),
          (0.76, dict(back=(0, -14, 0), hips=(0, -0.02, -0.08), head=(0, -2, 0), slab=(0, 1.62, -0.02), sturn=(0, -82, 0), rp=(-1, 0.1, 0.3), lp=(1, 0.1, 0.3), lf=(0.08, 0.05, 0.16, 12, -10))),
          (0.9, dict(back=(0, 20, 0), hips=(0, -0.08, 0.09), head=(0, 6, 0), slab=(0, 1.42, 0.52), sturn=(0, 5, 0), lf=(0.08, 0, 0.26, 12, 0), rf=(-0.09, 0, -0.12, -24, 22))),
          (1.06, dict(both=0, back=(0, 38, 0), hips=(0, -0.13, 0.12), r=(-0.26, 0.78, 0.56), l=(0.26, 0.78, 0.56), blade=(0, 20), cut=(0, -70), lhand=(0, -40), lthumb=(0, 50), head=(0, 12, 0))), (1.25, dict(back=(0, 34, 0)))]
HAMMERS = [(0, DOORED), (0.3, dict(slab=(0, 0.9, 0.42), sturn=(0, -10, 0), back=(0, 2, 0), hips=(0, -0.12, -0.08))),
           (0.62, dict(slab=(0, 1.47, 0.14), sturn=(0, -52, 0), back=(0, -18, 0), hips=(0, -0.02, -0.1), head=(0, -2, 0), rp=(-1, -0.2, 0.2), lp=(1, -0.2, 0.2), lf=(0.07, 0.07, 0.14, 12, -14))),
           (0.77, dict(slab=(0, 1.52, 0.06), sturn=(0, -60, 0), back=(0, -22, 0), lf=(0.07, 0.1, 0.2, 12, -16))),
           (0.95, dict(slab=(0, 0.74, 0.8), sturn=(0, 30, 0), back=(0, 30, 0), hips=(0, -0.17, 0.14), head=(0, 10, 0), rp=(-1, -0.3, -0.2), lp=(1, -0.3, -0.2), lf=(0.08, 0, 0.32, 12, 0), rf=(-0.09, 0, -0.12, -24, 24))),
           (1.02, dict(slab=(0, 0.7, 0.79), sturn=(0, 34, 0), hips=(0, -0.185, 0.145), back=(0, 33, 0))), (1.14, dict(slab=(0, 0.72, 0.77), sturn=(0, 31, 0))), (1.3, dict(back=(0, 30, 0)))]
SWINGS = [(0, DOORED), (0.35, dict(slab=(-0.4, 0.9, 0.22), sturn=(-58, -4, 8), back=(-48, 4, 0), hturn=(-24, 0, 0), hips=(-0.03, -0.12, -0.03), head=(-10, 0, 0), rf=(-0.1, 0, -0.14, -44, 0))),
          (0.62, dict(slab=(-0.52, 0.94, 0.02), sturn=(-84, -6, 12), back=(-68, 4, 0), hturn=(-36, 0, 0), hips=(-0.05, -0.15, -0.03), head=(-16, 2, 0))), (0.68, dict(sturn=(-87, -6, 12))),
          (0.8, dict(slab=(0.05, 0.86, 0.66), sturn=(6, 4, -10), back=(8, 14, 0), hturn=(6, 0, 0), hips=(0, -0.14, 0.08), head=(4, 4, 0), rf=(-0.1, 0, -0.12, -20, 22), lf=(0.09, 0, 0.2, 20, 0))),
          (0.92, dict(slab=(0.56, 0.88, 0.2), sturn=(74, 2, -12), back=(58, 10, 0), hturn=(30, 0, 0), hips=(0.04, -0.13, 0.05), head=(24, 4, 0), rf=(-0.06, 0, -0.06, 8, 34))),
          (1.02, dict(slab=(0.58, 0.9, 0.08), sturn=(84, 0, -12), back=(66, 8, 0)))]
# (the game turns him round to the barrow from 1.45 s to 1.95, and back with the door from 3.3 to 3.9: view3d/oath-people.ts TEARS)
LEANS = dict(slab=(0, 0.6, 0.6), sturn=(0, 9, 0))
TEARS = [(0, {**KING, **LEANS, 'hturn': (0, 0, 0), 'rp': (-1, 0, -0.5)}), (0.35, dict(grab=1, lhand=(-30, -60), lthumb=(-5, 20), lp=(1, 0, -0.8), back=(4, 9, 3), head=(4, 14, 0))),
         (0.6, dict(grab=0, flung=1, l=(0.52, 0.95, 0.3), lhand=(20, -20), lthumb=(-20, 70), back=(6, 2, 0), head=(20, 14, 0))),
         (0.95, dict(l=(0.5, 1.5, -0.14), lp=(1, 0.1, -0.4), lhand=(20, 60), lthumb=(-160, 30), back=(34, -14, 0), hturn=(14, 0, 0), hips=(0.02, -0.03, -0.08), head=(0, -4, 0), rf=(-0.08, 0, 0.12, -16, 0), lf=(0.07, 0, -0.16, 22, 0))),
         (1.12, dict(l=(0.24, 1.4, 0.58), lp=(1, -0.2, 0), lhand=(0, 30), lthumb=(-60, 60), back=(-16, 14, 0), hturn=(-8, 0, 0), hips=(0, -0.06, 0.08), head=(0, 0, 0))),
         (1.3, dict(l=(-0.02, 0.92, 0.52), lhand=(-20, -40), back=(-30, 24, 0), head=(0, 4, 0))),
         (1.6, dict(flung=0, l=(0.42, 0.9, 0.3), lhand=(0, -20), lthumb=(-30, 60), r=(-0.42, 0.9, 0.3), back=(0, 8, 0), hturn=(0, 0, 0), hips=(0, -0.08, 0), lf=(0.05, 0.05, 0.1, 10, 0), rf=(-0.06, 0, -0.06, -16, 0))),
         (1.8, dict(lf=(0.05, 0, 0.12, 10, 0), rf=(-0.06, 0.05, -0.1, -16, 0))),
         (2.15, dict(both=1, hips=(0, -0.2, 0.0), back=(0, 24, 0), head=(0, 18, 0), knees=(0.25, 0.25), lf=(0.1, 0, 0.22, 16, 0), rf=(-0.1, 0, -0.06, -20, 0))),
         (2.5, dict(hips=(0, -0.24, -0.08), back=(5, 16, 5), head=(6, 4, 8))), (2.75, dict(hips=(0, -0.23, -0.1), back=(-5, 14, -5), head=(-6, 2, -8))), (2.98, dict(hips=(0, -0.25, -0.13), back=(0, 10, 0), head=(0, -4, 0))),
         (3.16, dict(slab=(0, 0.92, 0.5), sturn=(0, -16, 0), hips=(0, -0.08, -0.16), back=(0, -12, 0), head=(0, -10, 0), rf=(-0.1, 0, -0.26, -26, 0))),
         (3.45, dict(slab=(0, 1.02, 0.46), sturn=(0, -14, 5), hips=(0, -0.1, -0.08), lf=(0.08, 0.05, 0.08, 14, 0))), (3.7, dict(lf=(0.08, 0, 0.12, 14, 0), rf=(-0.09, 0.05, -0.14, -24, 0), sturn=(0, -14, -4))),
         (3.95, dict(slab=(0, 1.16, 0.42), sturn=(0, -14, 0), rf=(-0.09, 0, -0.12, -24, 0), hips=(0, -0.03, -0.05), back=(0, -10, 0))),
         (4.14, dict(slab=(0, 0.6, 0.52), sturn=(0, 2, 0), hips=(0, -0.2, 0.0), back=(0, 22, 0), head=(0, 6, 0), knees=(0.2, 0.2))),
         (4.4, dict(hips=(0, -0.18, 0.0), back=(0, 14, 0), head=(0, -20, 0))), (4.8, dict(head=(0, -22, 0), back=(0, 12, 0))), (5.2, DOORED)]
LEAPS = [(0, {}), (0.16, dict(hips=(0, -0.24, -0.02), back=(-6, 26, 0), head=(0, 4, 0), knees=(0.12, 0.12), r=(-0.56, 0.86, -0.04), blade=(-30, 20), cut=(-30, -70), l=(0.5, 0.7, -0.1))),
         (0.34, dict(hips=(0, 0.0, 0), back=(-10, 0, 0), r=(-0.4, 1.42, 0.05), rp=(-1, 0, 0), blade=(-4, 100), cut=(0, 10), l=(0.56, 1.1, 0.24), lhand=(10, 10), lthumb=(-20, 80), lf=(0.06, 0.2, 0.2, 10, 20), rf=(-0.06, 0.06, -0.24, -16, 50))),
         (0.62, dict(back=(-14, -14, 0), r=(-0.24, 1.6, -0.1), blade=(0, 144), cut=(0, 54), lf=(0.08, 0.24, 0.26, 10, 6), rf=(-0.08, 0.16, -0.14, -20, 34), head=(0, 10, 0))),
         (0.74, dict(blade=(0, 148), cut=(0, 58))), (0.82, dict(r=(-0.2, 1.42, 0.2), blade=(0, 84), cut=(0, -6), back=(-4, 8, 0), lf=(0.08, 0.1, 0.24, 10, -6), rf=(-0.08, 0.07, -0.14, -24, 14))),
         (0.95, dict(r=(-0.06, 0.66, 0.66), rp=(-1, -0.2, -0.2), blade=(0, -30), cut=(0, -120), back=(10, 46, 0), hips=(0, -0.28, 0.12), lf=(0.08, 0, 0.34, 12, 0), rf=(-0.09, 0, -0.14, -26, 28), l=(0.6, 0.8, -0.1), lhand=(70, -30), lthumb=(-20, 40), head=(0, 10, 0), knees=(0.15, 0.1))),
         (1.05, dict(back=(10, 50, 0), hips=(0, -0.31, 0.12), r=(-0.06, 0.62, 0.64), blade=(0, -33), cut=(0, -123))), (1.15, dict(head=(0, 2, 0)))]
PUSHES = [(0, {}), (0.3, dict(l=(0.36, 0.96, 0.02), lp=(1, -0.2, -0.7), lhand=(-6, 40), lthumb=(-60, 40), back=(30, -2, 0), hturn=(12, 0, 0), hips=(0, -0.08, -0.14), r=(-0.62, 0.86, 0.1), blade=(-50, 0), cut=(-50, -90), lf=(0.05, 0.05, 0.1, 10, -10))),
          # (his open hand on the back of somebody not half as tall, the arm straight and his weight behind it, and a little way with them)
          (0.5, dict(l=(0.16, 0.64, 1.02), lp=(1, -0.3, -0.2), lhand=(0, 62), lthumb=(-80, 10), back=(-34, 34, 0), hturn=(-16, 4, 0), hips=(0, -0.17, 0.18), lf=(0.05, 0, 0.38, 10, 0), rf=(-0.06, 0, -0.14, -28, 34), r=(-0.62, 0.9, -0.2), blade=(-90, 4), cut=(-90, -86), head=(0, 14, 0))),
          (0.64, dict(l=(0.16, 0.62, 1.14), back=(-40, 39, 0), hips=(0, -0.19, 0.23))), (0.78, dict(l=(0.17, 0.66, 1.08), back=(-36, 35, 0)))]

def gait(d, name, own):
    """Meshy's legs under a body of ours: `own(swing)` is the rest of the pose, swing 1 with the left foot foremost and -1 with the right."""
    rig = d.rig; tracks = rig.meshy[name]; long = max(t[-1, 0] for t, _ in tracks.values()); n = round(long * FPS); legs = [rig.pose_at(tracks, long * k / n) for k in range(n)]; legs.append(legs[0])
    ahead = np.array([rig.world(p, 'LeftFoot')[0][2] - rig.world(p, 'RightFoot')[0][2] for p in legs]); ahead /= np.abs(ahead).max(); at = [rig.world(p, 'Hips')[0] - rig.bind['Hips'][0] for p in legs]; out = []
    for p, s, moved in zip(legs, ahead, at):
        k = own(s); k = {**k, 'r': np.array(k['r']) + moved * [1, 1, 0.5], 'l': np.array(k['l']) + moved * [1, 1, 0.5]}; out.append(d.pose(k, p))
    return out


def king(d):
    back = lambda keys, ends, first=KING: d.move([*keys, (ends, KING)], base=first)
    strides = lambda s: {**KING, 'back': (-4 - 9 * s, 9, 4 * s), 'head': (0, -2, 1.5 * s), 'r': (-0.55, 0.76 - 0.015 * s, 0.17 - 0.07 * s), 'blade': (-20 + 3 * s, -20 + 4 * s), 'cut': (-20 + 3 * s, -110 + 4 * s), 'l': (0.53, 0.72, 0.1 - 0.2 * s), 'lhand': (-8, -62 - 20 * s), 'lthumb': (-8, 28 - 20 * s)}
    comes = lambda s: {**strides(s), 'back': (-10 - 9 * s, 22, 4 * s), 'head': (0, 10, 0), 'r': (-0.6, 0.92, 0.02 - 0.06 * s), 'rp': (-1, 0, -0.8), 'blade': (-62 + 4 * s, 8 + 4 * s), 'cut': (-62 + 4 * s, -82 + 4 * s), 'l': (0.5, 0.86, 0.22 - 0.26 * s), 'lhand': (-14, -25 - 25 * s), 'lthumb': (-14, 65 - 25 * s)}
    return {'idle': (d.move(stands, 5), 1), 'walk': (gait(d, 'walk', strides), 2), 'run': (gait(d, 'run', comes), 2),
            'chop': (back(OVER, 1.55), 0), 'sweep': (back(ROUND, 1.55), 0), 'cut': (d.move(CUT, base=KING), 0), 'back': (d.move(BACK, base=KING), 0), 'cleave': (back(CLEAVE, 1.65), 0),
            'horn': (d.move(horn(0.17, 0.38, 0.82, 1.08, 1.25, False), base=KING), 0), 'horncall': (d.move(horn(0.3, 0.62, 2.3, 2.75, 3.0, True), base=KING), 0),
            'stagger': (back(RECOILS, 1.4), 0), 'fall': (d.move(FALLS, base=KING), 0),
            'leap': (back(LEAPS, 1.5), 0), 'push': (back(PUSHES, 1.1), 0), 'hurl': (back(HEAVES, 1.7, KING), 0), 'tears': (d.move(TEARS, base=KING), 0),
            'doorstand': (d.move(braced, 3), 1), 'doorrush': (d.move(charges, 1), 1), 'hammer': (d.move([*HAMMERS, (1.7, DOORED)], base=DOORED), 0), 'doorswing': (d.move([*SWINGS, (1.4, DOORED)], base=DOORED), 0)}


def yrsa_paint(a, at, spread):
    h, s, v = hue(a); dark = (at[..., 1] > 1.43) & (v < 0.55) & (s < 0.6)
    if dark.any():      # (a black hole in the picture, on her plume)
        dark = ndimage.binary_dilation(dark, iterations=5) & ((at[..., 1] > 1.43) | np.isnan(at[..., 0]))
        near = ndimage.distance_transform_edt(ndimage.binary_dilation(dark, iterations=7) | np.isnan(at[..., 0]), return_distances=False, return_indices=True); a = np.where(dark[..., None], a[near[0], near[1]], a)
    return a


def yrsa_cloth(rgb, at):
    h, s, v = hue(rgb); return (h > 195) & (h < 235) & (s > 0.28) & (at[:, 1] < 1.1)


YRSA = dict(hips=(0, -0.02, 0), hturn=(-14, 0, 0), back=(-18, 4, 0), head=(0, -3, 0), lf=(0.03, 0, 0.1, 8, 0), rf=(-0.05, 0, -0.1, -30, 0), knees=(0.05, 0.05),
            r=(-0.47, 0.62, 0.13), rp=(-1, -0.3, -0.8), blade=(-12, 12), cut=(-12, -78), l=(0.2, 0.76, 0.4), lp=(1, -0.8, -0.2), face=(14, 4), top=(194, 86))
BRACED = dict(hips=(0, -0.1, 0.05), hturn=(-18, 6, 0), back=(-26, 22, 0), head=(0, 2, 0), lf=(0.03, 0, 0.22, 6, 0), rf=(-0.07, 0, -0.26, -34, 24), knees=(0.05, 0.1), r=(-0.5, 0.6, -0.08), blade=(-34, 16), cut=(-34, -74), l=(0.1, 0.68, 0.42), face=(2, 12), top=(182, 78))
ON_KNEE = dict(hips=(0, -0.265, 0.02), hturn=(-6, 2, 0), back=(-4, 20, 0), head=(0, 30, 0), lf=(0.03, 0, 0.2, 8, 0), rf=(-0.03, 0.01, -0.39, -8, 60), knees=(0.1, 0.05),
               r=(-0.24, 0.63, 0.3), rp=(-1, 0.1, -0.3), blade=(0, -88), cut=(180, -2), l=(0.4, 0.45, 0.24), lp=(1, -0.2, -0.8), face=(24, 8), top=(204, 82))


def guards(t):
    a = 2 * np.pi * t / 4; s = np.sin(a)
    return {**YRSA, 'hips': (0.012 * s, -0.022 - 0.006 * np.cos(2 * a), 0), 'hturn': (-14 + 1.5 * s, 0, s), 'back': (-18 - 2 * s, 4 + 1.2 * np.sin(2 * a), -s), 'head': (14 * np.sin(a - 0.5) ** 3, -3, 0), 'r': (-0.47, 0.62 + 0.008 * np.sin(2 * a), 0.13), 'blade': (-12 + 4 * s, 12 + 3 * np.sin(2 * a + 0.5)), 'cut': (-12 + 4 * s, -78 + 3 * np.sin(2 * a + 0.5)), 'l': (0.2 + 0.006 * s, 0.76 + 0.008 * np.sin(2 * a), 0.4)}


def strains(t):
    a = 2 * np.pi * t / 2; s = np.sin(a); z = 0.008 * np.sin(5 * a)
    return {**YRSA, **BRACED, 'hips': (0, -0.1 - 0.006 * s, 0.05 + z), 'back': (-26, 22 + 1.5 * s, 0), 'l': (0.1, 0.68 + 0.004 * s, 0.42 + z), 'head': (0, 2 + 3 * s, 0)}


def rests(t):
    s = np.sin(2 * np.pi * t / 4); return {**YRSA, **ON_KNEE, 'back': (-4, 20 + 1.5 * s, 0), 'head': (0, 30 + 2 * s, 0)}


SHOVES = [(0, BRACED), (0.2, dict(l=(0.16, 0.74, 0.26), back=(-34, 6, 0), hips=(0, -0.11, -0.06), hturn=(-22, 0, 0), head=(0, 0, 0))),
          (0.45, dict(l=(0.08, 0.8, 0.62), lp=(1, -0.6, 0), face=(0, 6), top=(180, 84), back=(14, 26, 0), hturn=(-2, 8, 0), hips=(0, -0.11, 0.2), lf=(0.03, 0, 0.36, 6, 0), rf=(-0.07, 0, -0.26, -30, 40), r=(-0.52, 0.66, -0.12), blade=(-60, 20), cut=(-60, -70))),
          (0.58, dict(l=(0.08, 0.81, 0.64), back=(16, 28, 0), hips=(0, -0.115, 0.215))), (0.75, dict(back=(14, 26, 0)))]
STRIKES = [(0, {}), (0.24, dict(r=(-0.44, 1.2, -0.08), rp=(-1, 0, -0.3), blade=(-150, 58), cut=(-20, 30), back=(-40, -5, 0), hturn=(-22, 0, 0), hips=(0, -0.02, -0.05), lf=(0.03, 0.05, 0.12, 8, -12), l=(0.24, 0.8, 0.36), face=(20, 4))),
           (0.3, dict(blade=(-156, 54), back=(-42, -6, 0))),
           (0.45, dict(r=(-0.1, 0.84, 0.48), rp=(-1, -0.4, -0.2), blade=(4, -2), cut=(86, -42), back=(10, 20, 0), hturn=(4, 0, 0), hips=(0, -0.09, 0.12), lf=(0.03, 0, 0.26, 8, 0), rf=(-0.05, 0, -0.1, -30, 24), l=(0.46, 0.76, 0.22), lp=(1, -0.6, -0.4), face=(60, 4), top=(240, 86))),
           (0.54, dict(r=(0.1, 0.7, 0.44), blade=(46, -30), cut=(134, -34), back=(26, 24, 0))), (0.66, dict(blade=(52, -28), cut=(140, -34)))]


# (his horn in her right hand, and her sword away)
KEEPS = dict(r=(-0.34, 0.72, 0.28), rp=(-1, -0.3, -0.6), blade=(-20, 30), cut=(70, 0), hturn=(-6, 0, 0), back=(-6, 6, 0))
DISMISSES = [(0, KEEPS), (0.9, dict(r=(-0.16, 0.92, 0.36), rp=(-1, -0.6, -0.2), blade=(-10, 40), cut=(80, 0), head=(-6, 32, 0), back=(-6, 10, 0), l=(0.28, 0.7, 0.36))), (1.7, dict(head=(-6, 34, 0))),
             (2.4, dict(r=(-0.06, 1.12, 0.32), blade=(0, 52), head=(0, 14, 0), back=(-4, 2, 0))), (2.95, dict(r=(-0.06, 1.13, 0.31), head=(0, 12, 0))),
             (3.7, dict(r=(-0.34, 0.74, 0.28), rp=(-1, -0.3, -0.6), blade=(-20, 30), cut=(70, 0), head=(10, -5, 0), back=(-4, 3, 0))), (4.3, dict(head=(12, -7, 0))), (4.7, dict(head=(8, 3, 0))), (5.1, dict(head=(8, -5, 0))),
             (6.0, dict(head=(0, 26, 0), back=(-4, 12, 0))), (6.5, dict(head=(0, 27, 0))), (7, {**KEEPS, 'head': YRSA['head'], 'l': YRSA['l']})]


def keeps(t):
    s = np.sin(2 * np.pi * t / 4); return {**YRSA, **KEEPS, 'hips': (0.01 * s, -0.022, 0), 'back': (-6 - 1.5 * s, 6 + s, 0), 'r': (-0.34, 0.72 + 0.006 * s, 0.28), 'head': (6 * s, -3, 0)}


def yrsa(d):
    going = lambda s: {**YRSA, 'back': (-8 - 8 * s, 7, 2 * s), 'head': (0, 0, 0), 'l': (0.3, 0.72, 0.36 - 0.03 * s), 'face': (24, 4), 'top': (204, 86), 'r': (-0.47, 0.64, 0.1 - 0.12 * s), 'blade': (-12, 6 - 12 * s), 'cut': (-12, -84 - 12 * s)}
    runs = lambda s: {**going(s), 'back': (-10 - 10 * s, 20, 2 * s), 'l': (0.22, 0.78, 0.42 - 0.03 * s), 'face': (12, 6), 'top': (192, 84), 'r': (-0.5, 0.68, -0.04 - 0.14 * s), 'blade': (-34, 14 - 10 * s), 'cut': (-34, -76 - 10 * s)}
    back = lambda keys, ends: d.move([*keys, (ends, YRSA)], base=YRSA)
    down = [(0, {}), (0.3, dict(hips=(0, -0.1, -0.02), back=(-10, 14, 0), head=(0, 12, 0), rf=(-0.04, 0.07, -0.26, -18, 40), r=(-0.36, 0.86, 0.34), rp=(-1, 0, -0.3), blade=(0, -60), cut=(180, -30), l=(0.32, 0.62, 0.34), lp=(1, -0.4, -0.6))),
            (0.68, {**ON_KNEE, 'back': (-4, 25, 0), 'head': (0, 36, 0)}), (1, ON_KNEE)]
    rise = [(0, ON_KNEE), (0.3, dict(back=(-4, 32, 0), head=(0, 22, 0), hips=(0, -0.24, 0.07))), (0.75, dict(hips=(0, -0.09, 0.05), back=(-8, 20, 0), head=(0, 8, 0), rf=(-0.04, 0.06, -0.24, -18, 34), r=(-0.3, 0.72, 0.34), blade=(0, -76), cut=(180, -14), l=(0.32, 0.62, 0.34))), (0.95, dict(rf=YRSA['rf']))]
    bows = [(0, {}), (0.45, dict(hips=(0, -0.015, 0), hturn=(-4, 0, 0), back=(-4, 20, 0), head=(0, 40, 0), r=(-0.45, 0.6, 0.12), blade=(-20, -34), cut=(-20, -124), l=(0.36, 0.62, 0.3), face=(24, 4), top=(204, 86))), (0.6, dict(head=(0, 43, 0), back=(-4, 22, 0))), (1.15, dict(head=(0, 41, 0)))]
    return {'idle': (d.move(guards, 4), 1), 'walk': (gait(d, 'walk', going), 2), 'run': (gait(d, 'run', runs), 2),
            'brace': (d.move([(0, {}), (0.4, dict(l=(0.16, 0.78, 0.36), hips=(0, -0.05, -0.02), lf=(0.03, 0.05, 0.16, 6, -8))), (0.75, {**BRACED, 'hips': (0, -0.115, 0.06)}), (1, BRACED)], base=YRSA), 0), 'bracehold': (d.move(strains, 2), 1),
            'shove': (d.move([*SHOVES, (1.2, YRSA)], base=YRSA), 0), 'strike': (back(STRIKES, 1.0), 0),
            'kneeldown': (d.move(down, base=YRSA), 0), 'kneel': (d.move(rests, 4), 1), 'kneelup': (d.move([*rise, (1.3, YRSA)], base=YRSA), 0), 'bow': (back(bows, 1.7), 0),
            'dismiss': (d.move(DISMISSES, base=YRSA), 0), 'keeps': (d.move(keeps, 4), 1)}


WHO = {'king': dict(cloth=king_cloth, hang=(0.93, 0.25, 0.14), paint=king_paint, moves=king, lifts=HORN, grips={'Right': ((-0.418, 0.605, 0.155), (0, 0.45, 0.89), (0, -0.89, 0.45)), 'Left': ((0.418, 0.605, 0.155), (0, 0.45, 0.89), (0, -0.89, 0.45))}),
       'yrsa': dict(cloth=yrsa_cloth, hang=(0.8, 0.2, 0.15), paint=yrsa_paint, moves=yrsa, grips={'Right': ((-0.463, 0.499, 0.035), (0, 0.1, 1), (0, -1, 0.1)), 'Left': ((0.463, 0.499, 0.035), (0, 0.1, 1), (0, -1, 0.1))})}


# moves that end flat on his face: s from which and by which the cloak lies clear of his calves, and m further off them than it hangs
LIES = {'fall': (1.3, 1.75, 0.085)}


def make(folder, out, who, only=None):
    w = WHO[who]; rig = Body(f'{folder}/{who}-rig', w['cloth'], w['hang'], w['paint'])
    if who == 'king': rig.carry('slab', 'Spine')
    d = Doll(rig, w['grips'], w.get('lifts'))
    at, thumb, knuckles = w['grips']['Right']; rig.hold(f'{who}-sword', 'RightHand', f'{folder}/props/{who}-sword.glb', at, frame(thumb, knuckles))
    if who == 'king': rig.hold('horn', 'Hips', f'{folder}/props/horn.glb', *BELT)
    else:
        at, thumb, knuckles = (np.array(v, float) for v in w['grips']['Left']); rig.hold('shield', 'LeftHand', f'{folder}/props/shield.glb', at + 0.12 * unit(knuckles), frame(thumb, np.cross(thumb, knuckles)))
    cloth = Cloth(rig)
    for name, (keys, kind) in w['moves'](d).items():      # kind: 0 once, 1 a loop on the spot, 2 a walk
        if only and name not in only: continue
        d.twist = {}; poses = keys if kind == 2 else [d.pose(k) for k in keys]
        rig.add(name, cloth.run(poses, kind > 0, wind={'walk': 0.9, 'run': 2.6}.get(name, 0), lies=LIES.get(name)))
    rig.save(f'{out}/oath-{who}.glb'); return rig


if __name__ == '__main__':
    args = [a for a in sys.argv[1:] if not a.startswith('--')]
    only = next((a[7:].split(',') for a in sys.argv if a.startswith('--only=')), None)
    for who in args[2:] or WHO: make(args[0], args[1], who, only)
