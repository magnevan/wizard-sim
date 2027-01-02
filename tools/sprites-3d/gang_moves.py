"""The moves of four of the highwaymen (sim gang.ts): the roper, the woman with the coach door, the fencer and the captain.

  python3 tools/sprites-3d/gang_moves.py <folder> <out folder> [--who=roper,fencer] [--only=idle,call]

<folder> has <name>/rig/ for each (Meshy's rigged files) and fencer-sword-s.glb; it lies outside git, in the project's shared files
under highwaymen/models/. Then node tools/sprites-3d/export-made.mjs <out folder> gang-roper ... writes the game's copies. Every
move is made here, as keys for oath_rig.py's Doll, but for the legs of the walk and the run, which are Meshy's. The fifth, the
crossbowman, has the moves of the lake's highwayman, by that one's own script on his body.

A fist's place is given from its shoulder: (out to its side, up, ahead), metres. why: code/2027-01-02-a-gang-with-one-plan
"""
import sys

import numpy as np

from oath_moves import gait
from oath_rig import Body, Doll, frame, turned
from sun_moves import sways


class Plain(Body):
    """A body with no cloak: what hangs goes with what is under it. Hat and lanterns are stiff."""

    def __init__(self, folder, stiff): self.stiff = stiff; super().__init__(folder, lambda rgb, at: np.zeros(len(at)), (), lambda a, *_: a)

    def hang(self, cloth, *_):
        self.chain, self.cloth, self.mixed = {}, cloth > 0, 0; self.W = self.W[:, :len(self.names)]; P = self.P
        hat = P[:, 1] > self.bind['Head'][0][1] + 0.16; self.W[hat] = 0; self.W[hat, self.names.index('Head')] = 1
        if self.stiff:      # (the captain's lanterns and the cape right under them go with his chest: not with his neck, nor with an arm)
            spine = self.names.index('Spine')
            for side in (-1, 1):
                off = np.hypot(P[:, 0] - side * 0.268, P[:, 2] - 0.163); k = np.where(P[:, 1] > self.stiff, (off < 0.15) * 1.0, np.clip((0.26 - off) / 0.1, 0, 1)) * (P[:, 1] < np.where(off < 0.08, 1.4, 1.312)) * (P[:, 1] > 0.85)
                self.W *= (1 - k)[:, None]; self.W[:, spine] += k


DOWN, FORE, UP = (0, -90), (0, 0), (0, 90)


class Man:
    """Poses by where the fists are from the shoulders."""

    def __init__(self, folder, stiff=None):
        rig = self.rig = Plain(folder, stiff); wrist = rig.bind['LeftHand'][0]; fist = wrist + [0.1, -0.005, 0]; flip = np.array([-1, 1, 1])
        self.d = Doll(rig, {'Right': (rig.bind['RightHand'][0] + [-0.1, -0.005, 0], np.array([0, 0, 1.]), np.array([-1., 0, 0])), 'Left': (fist, np.array([0, 0, 1.]), np.array([1., 0, 0]))})
        self.sh = (rig.bind['LeftArm'][0] - rig.bind['RightArm'][0]) / 2; self.mid = (rig.bind['LeftArm'][0] + rig.bind['RightArm'][0]) / 2; self.hips = rig.bind['Hips'][0][1]; self.names = []

    def right(self, out, up, ahead, thumb=FORE, knuckles=DOWN, elbow=(0.5, -0.6, -0.6)): return dict(r=(self.mid[0] - self.sh[0] - out, self.mid[1] + up, self.mid[2] + ahead), blade=thumb, cut=knuckles, rp=(-elbow[0], elbow[1], elbow[2]))
    def left(self, out, up, ahead, thumb=FORE, knuckles=DOWN, elbow=(0.5, -0.6, -0.6)): return dict(l=(self.mid[0] + self.sh[0] + out, self.mid[1] + up, self.mid[2] + ahead), lthumb=thumb, lhand=knuckles, lp=elbow)
    def both(self, out, up, ahead, thumb=FORE, knuckles=DOWN, elbow=(0.5, -0.6, -0.6)): return {**self.right(out, up, ahead, thumb, knuckles, elbow), **self.left(out, up, ahead, (-thumb[0], thumb[1]), (-knuckles[0], knuckles[1]), elbow)}

    def add(self, name, poses): self.d.twist = {}; self.rig.add(name, [self.d.pose(k) for k in poses] if isinstance(poses[0], dict) else poses); self.names.append(name)
    def keyed(self, name, base, keys, back=True):
        """`base`, then the keys, and back to it where the last of them says so: (second, None)."""
        self.add(name, self.d.move([(0, {})] + [(t, k if k is not None else base) for t, k in keys], base=base))
    def loop(self, name, base, long, by): self.add(name, self.d.move(sways(base, long, by), long))
    def gait(self, name, of, base, lean, swing, dip=0.0):
        """Meshy's legs, with the arms of `base` swung `swing` ahead and back."""
        def own(s): k = {**base, 'back': (base['back'][0] - 7 * s, base['back'][1] + lean, 2 * s), 'head': (0, base['head'][1], 0)}; k['r'] = np.array(base['r']) + [0, dip * abs(s), -swing * s + 0.1 * (lean > 8)]; k['l'] = np.array(base['l']) + [0, dip * abs(s), swing * s + 0.1 * (lean > 8)]; return k
        self.d.twist = {}; self.rig.add(name, gait(self.d, of, own)); self.names.append(name)

    def falls(self, base, up=0.0):
        """Off both feet and flat on the back. `up`: how much higher he lies for what he wears, m."""
        h = self.hips
        self.keyed('fall', base, [(0.14, dict(hips=(0, 0.03, -0.1), hturn=(0, -18, 0), back=(4, -26, 0), head=(0, -6, 0), **self.both(0.3, -0.05, 0.1))),
                                  (0.34, dict(hips=(0, -h * 0.45, -0.3), hturn=(0, -60, 0), back=(6, -62, 0), head=(0, -38, 0), lf=(0.03, 0.16, 0.02, 8, -50), rf=(-0.03, 0.24, 0.08, -8, -60), **self.both(0.34, 0.0, 0.05))),
                                  (0.5, dict(hips=(0, 0.17 + up - h, -0.42), hturn=(0, -86, 0), back=(6, -88, 0), head=(0, -80, 0), lf=(0.08, 0.1, 0.02, 14, -82), rf=(-0.06, 0.2, 0.04, -14, -82), r=(-0.5, 0.14, -0.85), l=(0.5, 0.14, -0.8), blade=(180, 0), cut=(-90, 0), lthumb=(180, 0), lhand=(90, 0), rp=(-1, 0.1, 0), lp=(1, 0.1, 0))),
                                  (0.62, dict(hips=(0, 0.2 + up - h, -0.44), lf=(0.08, 0.06, 0.04, 14, -84), rf=(-0.06, 0.1, 0.05, -14, -84))), (0.75, dict(hips=(0, 0.17 + up - h, -0.44), lf=(0.08, 0.05, 0.05, 14, -84), rf=(-0.06, 0.05, 0.05, -14, -84))), (1.0, {})])

    def rises(self, base, deep=0.42, up=0.0):
        """From there back onto the feet, at the times the game's get-up has (client live-pose.ts RISE): up off the back by 0.45 s, in a crouch at 0.8, standing at 1.35."""
        h = self.hips; lies = {**base, **dict(hips=(0, 0.17 + up - h, -0.44), hturn=(0, -86, 0), back=(6, -88, 0), head=(0, -80, 0), lf=(0.08, 0.02, 0.05, 14, -84), rf=(-0.06, 0.02, 0.05, -14, -84), r=(-0.5, 0.14, -0.85), l=(0.5, 0.14, -0.8), blade=(180, 0), cut=(-90, 0), lthumb=(180, 0), lhand=(90, 0), rp=(-1, 0.1, 0), lp=(1, 0.1, 0))}
        self.add('rise', self.d.move([(0, {}), (0.12, {}), (0.45, dict(hips=(0, 0.2 + up - h, -0.4), hturn=(0, -40, 0), back=(10, 6, 0), head=(0, 10, 0), lf=(0.06, 0, 0.0, 14, -10), rf=(-0.05, 0.05, -0.05, -14, -30), r=(-0.42, 0.2, -0.45), l=(0.34, 0.42, 0.1))),
                                      (0.8, dict(hips=(0, -h * deep, -0.1), hturn=(0, 10, 0), back=(8, 40, 0), head=(0, 16, 0), lf=(0.05, 0, 0.1, 10, 0), rf=(-0.05, 0.03, -0.18, -12, 32), knees=(0.1, 0.1), r=(-0.34, 0.5, 0.25), l=(0.3, 0.55, 0.28), blade=base['blade'], cut=base['cut'], lthumb=base['lthumb'], lhand=base['lhand'], rp=base['rp'], lp=base['lp'])), (1.35, base), (1.85, {})], base=lies))


STAND = dict(hips=(0, -0.02, 0), hturn=(0, 0, 0), back=(0, 3, 0), head=(0, 0, 0), lf=(0, 0, 0.04, 8, 0), rf=(0, 0, -0.04, -8, 0), knees=(0.03, 0.03))
breath = lambda man, arms=0.012: lambda s, c: {'hips': (0.01 * s, -0.006 * c, 0), 'back': (0, 1.5 * c, -1.2 * s), 'head': (5 * s, 0, 0), 'r': (0, arms * c, 0), 'l': (0, arms * c, 0)}


def points(man, base):
    """The right arm straight up, for all of them to see, then thrown down ahead: over there. The left hand beside the mouth. Held, and back."""
    mouth = man.left(0.02, 0.1, 0.27, (-60, 60), (-100, -20), (1, -0.5, 0)); up = man.right(0.2, 0.44, 0.06, (180, 10), UP, (1, 0, 0))
    man.keyed('call', base, [(0.1, dict(back=(-10, 4, 0), hips=(0, -0.07, 0), **man.right(0.24, 0.0, 0.1, (40, 60), (-40, 30)))), (0.24, dict(back=(-14, -10, 0), head=(0, -12, 0), hips=(0, 0.01, -0.03), **up, **mouth)),
                             (0.34, dict(back=(-4, -8, 0), **man.right(0.12, 0.45, 0.08, (180, 10), UP, (1, 0, 0)))), (0.44, dict(back=(-16, -10, 0), **up)),
                             (0.6, dict(back=(18, 9, 0), head=(0, -6, 0), hips=(0, -0.03, 0.06), rf=(-0.02, 0, 0.12, -6, 0), lf=(0.02, 0, -0.1, 14, 0), **man.right(0.16, 0.12, 0.62, FORE, DOWN, (0.8, -0.4, 0)))), (0.72, dict(back=(20, 11, 0))), (1.0, None)])


def roper(m):
    ready = {**STAND, 'hips': (0, -0.07, 0), 'back': (0, 12, 0), 'head': (0, 4, 0), 'lf': (0.04, 0, 0.08, 10, 0), 'rf': (-0.04, 0, -0.08, -14, 0), 'knees': (0.08, 0.08), **m.both(0.02, -0.24, 0.24, (-20, 40), (20, -30))}
    m.loop('idle', ready, 1.2, lambda s, c: {'hips': (0.02 * s, -0.012 * c, 0), 'back': (4 * s, 1.5 * c, 0), 'head': (-4 * s, 0, 0), 'r': (0, 0.014 * c, 0.01 * s), 'l': (0, 0.014 * c, -0.01 * s)})
    m.gait('walk', 'walk', ready, 3, 0.1); m.gait('run', 'run', ready, 14, 0.16)
    brace = dict(hips=(0, -0.17, -0.13), back=(0, 2, 0), head=(0, 2, 0), hturn=(0, -14, 0), lf=(0.05, 0, 0.26, 12, 0), rf=(-0.05, 0, 0.02, -24, 0), knees=(0.1, 0.1), **{**m.right(-0.14, -0.3, 0.36, UP, FORE), **m.left(-0.16, -0.3, 0.2, UP, FORE)})
    m.keyed('pull', ready, [(0.16, dict(back=(0, 26, 0), hips=(0, -0.1, 0.08), **m.both(-0.1, -0.26, 0.42, UP, FORE))), (0.4, brace)])
    m.loop('hold', {**ready, **brace}, 0.5, lambda s, c: {'hips': (0.008 * s, 0, -0.008 * c), 'back': (2 * s, 1.5 * c, 0), 'r': (0, 0.006 * s, -0.012 * c), 'l': (0, 0.006 * s, -0.012 * c)})
    # an arm swung from far back into the belly, all of him behind it
    m.keyed('attack0', ready, [(0.3, dict(hturn=(-26, 0, 0), back=(-50, 6, 0), head=(0, 4, 0), hips=(0, -0.1, -0.06), **m.right(0.24, -0.1, -0.32, (-30, 50), (-60, -30)), **m.left(-0.12, -0.2, 0.34, (20, 30), (30, -50)))), (0.445, dict(back=(-56, 6, 0))), (0.55, dict(hturn=(20, 6, 0), back=(44, 20, 0), hips=(0, -0.1, 0.14), rf=(-0.02, 0, 0.14, -6, 0), **m.right(-0.08, -0.14, 0.72, FORE, DOWN), **m.left(0.1, -0.26, 0.1, (20, 30), (30, -50)))), (0.66, dict(back=(50, 22, 0))), (1.05, None)])
    points(m, ready); m.falls(ready); m.rises(ready)


def doorwoman(m):
    # both fists before her, on the edges of a door that the game draws
    hold = {**STAND, 'hips': (0, -0.04, -0.02), 'back': (0, -3, 0), 'knees': (0.05, 0.05), **m.both(-0.02, -0.14, 0.33, UP, (20, 0), (0.9, -0.5, -0.2))}
    bare = {**STAND, 'hips': (0, -0.04, 0), 'back': (0, 8, 0), 'knees': (0.05, 0.05), **m.both(0.12, -0.3, 0.12, (-10, 10), (10, -80), (0.9, -0.2, -0.5))}
    m.loop('idle', hold, 2.4, breath(m)); m.gait('walk', 'walk', hold, 2, 0); m.gait('run', 'run', hold, 6, 0)
    m.loop('bare', bare, 2, breath(m, 0.02)); m.gait('barewalk', 'walk', bare, 4, 0.14); m.gait('barerun', 'run', bare, 14, 0.18)
    planted = dict(hips=(0, -0.14, 0.06), back=(0, 16, 0), head=(0, -8, 0), lf=(0.04, 0, 0.2, 8, 0), rf=(-0.04, 0, -0.16, -16, 0), **m.both(-0.02, -0.2, 0.36, UP, (20, 0), (0.9, -0.5, -0.2)))
    m.keyed('set', hold, [(0.2, dict(hips=(0, 0.0, -0.03), back=(0, -12, 0), **m.both(-0.02, 0.06, 0.34, UP, (20, 0), (0.9, -0.5, -0.2)))), (0.4, planted), (0.5, dict(hips=(0, -0.16, 0.06))), (0.8, planted)])
    m.keyed('lift', {**hold, **planted}, [(0.2, dict(hips=(0, -0.2, 0.04), back=(0, 22, 0))), (0.42, dict(hips=(0, 0, -0.04), back=(0, -10, 0), **m.both(-0.02, -0.02, 0.33, UP, (20, 0), (0.9, -0.5, -0.2)))), (0.55, hold)])
    # both fists together, from over her head down on whoever is there
    m.keyed('attack0', bare, [(0.3, dict(hips=(0, 0, -0.06), back=(0, -18, 0), head=(0, -8, 0), **m.both(-0.16, 0.38, 0.1, (180, 20), UP, (1, 0, 0.3)))), (0.65, dict(hips=(0, 0.02, -0.07), back=(0, -30, 0), **m.both(-0.18, 0.42, 0.0, (180, 20), UP, (1, 0, 0.3)))), (0.75, dict(hips=(0, -0.16, 0.12), back=(0, 38, 0), head=(0, 10, 0), lf=(0.04, 0, 0.26, 8, 0), rf=(-0.04, 0, -0.14, -16, 10), **m.both(-0.19, -0.3, 0.46, UP, FORE, (1, -0.2, 0)))), (0.9, dict(back=(0, 41, 0))), (1.4, None)])
    points(m, bare); m.falls(bare); m.rises(bare)


def fencer(m):
    guard = {**STAND, 'hips': (0, -0.06, 0), 'hturn': (38, 0, 0), 'back': (48, 0, 0), 'head': (8, -3, 0), 'lf': (0.02, 0, -0.16, 62, 0), 'rf': (0.02, 0, 0.16, 0, 0), 'knees': (0.05, 0.02),
             **m.right(-0.1, -0.14, 0.36, (0, 12), (-90, -20), (0.7, -0.7, -0.2)), **m.left(0.0, 0.05, -0.34, (20, 60), (160, 30), (0.3, 0.3, -1))}
    strides = {**guard, 'hturn': (0, 0, 0), 'back': (12, 2, 0), 'head': (0, -4, 0), **m.right(0.1, -0.3, 0.16, (-20, 24), (-100, -40)), **m.left(0.12, -0.34, -0.04)}
    m.loop('idle', guard, 1.6, lambda s, c: {'hips': (0, -0.012 * c, 0.02 * s), 'back': (0, 1.5 * c, 0), 'r': (0.02 * c, 0.02 * s, 0.01 * s), 'l': (0, 0.014 * c, 0), 'blade': (5 * c, 6 * s)})
    m.gait('walk', 'walk', strides, 1, 0.05); m.gait('run', 'run', strides, 11, 0.08)
    drawn = dict(hips=(0, -0.1, -0.12), back=(66, -8, 0), **m.right(0.02, -0.06, 0.1, (0, 4), (-90, -14), (0.9, -0.2, -0.5)))
    out = dict(hips=(0, -0.24, 0.2), hturn=(44, 8, 0), back=(66, 16, 0), head=(6, -2, 0), rf=(0.02, 0, 0.48, 0, 0), lf=(0.02, 0, -0.24, 66, 12), **m.right(-0.1, -0.03, 0.56, (0, 0), (-90, 0), (0.4, -0.8, 0)), **m.left(0.02, -0.16, -0.38, (40, 20), (170, -20), (0.3, 0.3, -1)))
    m.keyed('attack0', guard, [(0.22, drawn), (0.33, dict(hips=(0, -0.12, -0.17))), (0.4, {**out, 'hips': (0, -0.2, 0.2), 'rf': (0.02, 0, 0.42, 0, 0)}), (0.5, {}), (0.95, None)])
    m.keyed('lunge', guard, [(0.25, dict(drawn, hips=(0, -0.2, -0.16), lf=(0.02, 0, -0.2, 64, 0))), (0.42, dict(hips=(0, -0.22, -0.18))), (0.54, out), (0.95, dict(hips=(0, -0.25, 0.22))), (1.4, None)])
    # up on his toes and round on the spot, the sword well out of it
    m.keyed('step', guard, [(0.09, dict(hips=(0, -0.16, 0), back=(40, 8, -6))), (0.2, dict(hips=(0, 0.1, 0), hturn=(70, 0, 0), back=(96, -6, 8), head=(10, -6, 0), lf=(0, 0.1, -0.06, 70, 30), rf=(0, 0.12, 0.06, 30, 30), **m.right(0.16, 0.24, 0.1, (-30, 70), (-90, 10)), **m.left(0.2, 0.08, -0.16, (20, 60), (120, 20)))), (0.32, dict(hips=(0, -0.12, 0), lf=(0.02, 0, -0.16, 62, 0), rf=(0.02, 0, 0.16, 0, 0))), (0.55, None)])
    m.keyed('call', guard, [(0.16, dict(back=(30, -4, 0), **m.right(0.2, 0.3, 0.0, (-20, 80), (-90, 0)))), (0.32, dict(back=(64, 8, 0), hips=(0, -0.06, 0.07), **m.right(-0.06, 0.08, 0.44, (0, 8), (-90, 0)), **m.left(-0.05, 0.16, 0.12, (-70, 60), (-90, -20), (1, -0.5, 0)))), (0.74, dict(back=(62, 6, 0))), (1.0, None)])
    m.falls({**guard, 'hturn': (0, 0, 0), 'back': (0, 0, 0), 'lf': (0.03, 0, 0.0, 8, 0), 'rf': (-0.03, 0, 0, -8, 0)}); m.rises(guard)


def captain(m):
    sure = {**STAND, 'hips': (0, -0.01, 0), 'back': (0, -4, 0), 'head': (0, 2, 0), **m.both(0.1, -0.34, 0.12, (60, -10), (-20, -70), (1, -0.1, -0.3))}
    m.loop('idle', sure, 3, breath(m)); m.gait('walk', 'walk', sure, 2, 0.1); m.gait('run', 'run', sure, 10, 0.14)
    m.keyed('attack0', sure, [(0.36, dict(hturn=(-22, 0, 0), back=(-44, -6, 0), hips=(0, -0.06, -0.06), **m.right(0.18, 0.32, -0.26, (30, 60), (-150, 30), (1, 0, -0.2)))), (0.67, dict(back=(-54, -12, 0))), (0.8, dict(hturn=(16, 8, 0), back=(40, 26, 0), head=(0, 4, 0), hips=(0, -0.13, 0.13), rf=(-0.02, 0, 0.2, -6, 0), **m.right(-0.12, -0.12, 0.78, FORE, DOWN), **m.left(0.14, -0.3, 0.0))), (0.95, dict(back=(46, 29, 0))), (1.5, None)])
    # a breath, and out: chest up, one hand at the whistle, the other arm straight up for all of them to see
    at = m.left(-0.27, 0.13, 0.33, (-60, 50), (-100, -10), (1, -0.5, 0.1))
    m.keyed('whistle', sure, [(0.3, dict(back=(0, -14, 0), head=(0, -8, 0), hips=(0, 0.01, -0.03), **at, **m.right(0.22, -0.02, 0.1, (0, 60), (-90, 0)))), (0.6, dict(back=(0, -20, 0), head=(0, -14, 0))), (0.8, dict(back=(0, 7, 0), head=(0, 2, 0), hips=(0, -0.05, 0.05), **m.right(0.06, 0.42, 0.06, (180, 10), UP, (1, 0, 0)))), (1.3, dict(back=(0, 5, 0))), (1.6, None)])
    points(m, sure); m.falls(sure, 0.25); m.rises(sure, 0.16, 0.16)


WHO = {'roper': (roper, None), 'doorwoman': (doorwoman, None), 'fencer': (fencer, None), 'captain': (captain, 1.03)}

if __name__ == '__main__':
    args = [a for a in sys.argv[1:] if not a.startswith('--')]; who = next((a[6:].split(',') for a in sys.argv if a.startswith('--who=')), WHO)
    for name in who:
        make, stiff = WHO[name]; m = Man(f'{args[0]}/{name}/rig', stiff)
        if name == 'fencer': turn = frame((0, 0, 1), (0, 1, 0)); m.rig.hold('sword', 'RightHand', f'{args[0]}/fencer-sword-s.glb', m.d.grips['Right'][0] - turned(turn, np.array([0.382, -0.24, 0])), turn)  # (the middle of its grip)
        make(m); m.rig.save(f'{args[1]}/gang-{name}.glb'); print(name, ', '.join(m.names))
