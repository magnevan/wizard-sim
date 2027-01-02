"""The wild animals, shape by shape, over their drawings (sculpt.py). `tall`: u in the game for one pixel of the drawing."""
import numpy as np

import moves as mv
from sculpt import ATLAS, Beast, Shape, turn

E = lambda bone, at, size, pitch=0, yaw=0, roll=0, **o: Shape(bone, at, size, turn(pitch, yaw, roll), **o)
C = lambda bone, at, r, to, r1=None, **o: Shape(bone, at, r, to=to, r1=r1, **o)
mix = lambda a, b, w: a * (1 - w[:, None]) + b * w[:, None]
soft = lambda x, a, b: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
# a sheet drawn larger or smaller than the kit's light shows it
def streaks(P, by=6., way=(0, 1, 0)):
    """Brush strokes that run along `way`, -1 to 1."""
    q = P + 7 * np.sin(P[:, [1, 2, 0]] * .11); return np.sin(q @ np.array([.9, .12, .5]) * .9) * np.sin(q @ np.array([.3, .1, 1.1]) * .7 + 1) * by


def ear(fur, inner, tip=None, rim=.68, at_tip=.35):
    """Fur behind, skin in front, and a dark tip. In the shape's own frame: y along the ear, z out of its hollow."""
    def paint(b, q, n, c, P):
        col = np.tile(np.array(fur, float), (len(q), 1)) * (1 + .1 * q[:, 1:2]) + streaks(P)[:, None]
        if tip is not None: col = mix(col, np.array(tip, float) + streaks(P, 4)[:, None], soft(q[:, 1] + streaks(P, .09), at_tip, at_tip + .12))
        r = np.hypot(q[:, 0] * 1.05, (q[:, 1] + .1) * .98); w = soft(-r, -rim - .08, -rim + .03) * soft(n[:, 2], .1, .4)
        inn = np.array(inner, float) * (1 - .22 * np.clip(r, 0, 1)[:, None] * 0 - .16 * soft(-q[:, 1], .2, .9)[:, None])
        return mix(col, inn, w)
    return paint


def rabbit(sheet):
    b = Beast('rabbit', sheet, (30, 130, 300, 420), (80, 590, 250, 920), 155, 406,
              (163, 1.1, [(149, 602), (219, 688), (262, 733), (272, 752), (308, 790), (370, 850), (406, 907)]),
              [('Root', None, (155, 406)), ('Body', 'Root', (112, 352)), ('Chest', 'Body', (165, 325)), ('Head', 'Chest', (196, 292)), ('Ear.L', 'Head', (196, 234, 17)), ('Tail', 'Body', (74, 322)),
               ('Hind.L', 'Body', (112, 350, 28)), ('HFoot.L', 'Hind.L', (106, 393, 30)), ('Fore.L', 'Chest', (186, 348, 24)), ('FFoot.L', 'Fore.L', (184, 394, 24))],
              [E('Body', (118, 328), (52, 47, 54), 0, k=10), E('Body', (150, 330), (45, 44, 50), k=18), E('Chest', (192, 335), (47, 42, 46), 0, k=18), E('Head', (196, 308), (30, 28, 30), k=14),
               E('Hind.L', (116, 343, 34), (25, 36, 34), k=10, both=True), C('HFoot.L', (100, 389, 30), 15, (124, 393, 30), 12.5, k=9, both=True),
               C('Fore.L', (186, 350, 24), 20, (184, 384, 24), 15, k=12, both=True), C('FFoot.L', (180, 393, 24), 13, (196, 394, 24), 12, k=8, both=True),
               E('Tail', (66, 323), (20, 23, 25), k=5),
               E('Head', (213, 262), (50, 43, 49), 6, k=12), E('Head', (228, 278, 20), (27, 24, 30), k=14, both=True), E('Head', (250, 274), (24, 22, 24), k=14), E('Head', (268, 272), (6.5, 6.5, 8), k=4),
               C('Head', (196, 236, 14), 9, (186, 222, 18), 8, k=8, both=True), E('Ear.L', (164, 194, 29), (23, 55, 9), -36, 46, -14, k=6, both=True, paint=ear((186, 119, 50), (243, 150, 130)))],
              [{'at': (230, 260, 44), 'r': 13, 'out': 62, 'up': 6, 'flat': .45}], .0033,
              side_cut=[[(100, 130), (230, 130), (216, 222), (196, 246), (160, 246)]], side_eyes=[(232, 260, 17)], front_eyes=[(133, 734, 17), (194, 734, 17)])
    m = mv.hopper(b, long=150, up=34); m.pop('eat')
    return b, m


def hare(sheet):
    b = Beast('hare', sheet, (300, 100, 590, 420), (360, 550, 530, 920), 430, 406,
              (444, 1.1, [(113, 562), (203, 670), (242, 715), (262, 740), (281, 768), (350, 840), (406, 907)]),
              [('Root', None, (430, 406)), ('Body', 'Root', (388, 340)), ('Chest', 'Body', (448, 312)), ('Head', 'Chest', (486, 275)), ('Ear.L', 'Head', (487, 214, 17)), ('Tail', 'Body', (346, 330)),
               ('Hind.L', 'Body', (385, 345, 30)), ('HFoot.L', 'Hind.L', (372, 392, 31)), ('Fore.L', 'Chest', (466, 340, 24)), ('FFoot.L', 'Fore.L', (466, 393, 24))],
              [E('Body', (394, 316), (56, 58, 55), 0, k=10), E('Body', (430, 312), (48, 46, 50), k=18), E('Chest', (474, 318), (46, 46, 46), k=18), E('Head', (487, 288), (30, 30, 30), k=14),
               E('Hind.L', (388, 330, 36), (27, 44, 38), k=10, both=True), C('Hind.L', (374, 362, 32), 20, (368, 384, 31), 14, k=12, both=True), C('HFoot.L', (364, 391, 31), 14.5, (394, 394, 31), 12, k=9, both=True),
               C('Fore.L', (466, 344, 24), 19, (462, 380, 24), 14, k=12, both=True), C('FFoot.L', (462, 392, 24), 13, (480, 394, 24), 12, k=8, both=True),
               E('Tail', (338, 331), (18, 21, 21), k=5),
               E('Head', (511, 243), (47, 41, 46), 8, k=12), E('Head', (526, 259, 19), (26, 22, 27), k=14, both=True), E('Head', (548, 262), (23, 18, 21), k=14), E('Head', (566, 261), (6.5, 6.5, 8), k=4),
               C('Head', (487, 217, 14), 9, (479, 204, 17), 8, k=8, both=True), E('Ear.L', (459, 165, 27), (20, 60, 9), -28, 50, -12, k=6, both=True, paint=ear((238, 226, 214), (244, 190, 168), (62, 46, 42)))],
              [{'at': (529, 243, 41), 'r': 12, 'out': 62, 'up': 6, 'flat': .45}], .0034, side_cut=[[(410, 100), (530, 100), (518, 207), (490, 224), (470, 224)]], side_eyes=[(531, 243, 16)], front_eyes=[(416, 715, 16), (474, 715, 16)], tone=.97)
    m = mv.hopper(b, long=165, up=38); m.pop('eat')
    return b, m


def squirrel(sheet):
    b = Beast('squirrel', sheet, (590, 140, 890, 420), (700, 620, 850, 920), 750, 406,
              (774, 1.1, [(172, 632), (222, 692), (260, 741), (272, 762), (308, 795), (360, 850), (406, 907)]),
              [('Root', None, (750, 406)), ('Body', 'Root', (728, 358)), ('Chest', 'Body', (770, 335)), ('Head', 'Chest', (797, 296)), ('Ear.L', 'Head', (798, 234, 27)),
               ('Tail', 'Body', (704, 376)), ('Tail2', 'Tail', (680, 305)), ('Tail3', 'Tail2', (700, 205)),
               ('Hind.L', 'Body', (730, 360, 27)), ('HFoot.L', 'Hind.L', (722, 395, 28)), ('Fore.L', 'Chest', (790, 352, 22)), ('FFoot.L', 'Fore.L', (788, 394, 22))],
              [E('Body', (737, 345), (42, 43, 45), k=10), E('Body', (765, 340), (40, 40, 43), k=18), E('Chest', (795, 340), (39, 41, 40), k=18), E('Head', (800, 308), (28, 26, 28), k=14),
               E('Hind.L', (733, 360, 28), (25, 35, 31), k=8, both=True), C('HFoot.L', (720, 393, 28), 13, (742, 395, 28), 11, k=8, both=True),
               C('Fore.L', (791, 354, 22), 17, (786, 384, 22), 13, k=12, both=True), C('FFoot.L', (784, 394, 22), 12, (798, 395, 22), 11, k=8, both=True),
               C('Tail', (707, 374), 18, (678, 330), 36, k=6, thin=.72), C('Tail2', (678, 330), 36, (702, 262), 42, k=14, thin=.72), C('Tail2', (702, 262), 42, (708, 212), 50, k=14, thin=.72),
               C('Tail3', (708, 212), 50, (662, 202), 43, k=10, thin=.72), C('Tail3', (662, 202), 43, (634, 236), 32, k=8, thin=.72), C('Tail3', (634, 236), 32, (644, 262), 20, k=5, thin=.72),
               E('Head', (812, 262), (46, 42, 46), 6, k=12), E('Head', (824, 282, 20), (28, 23, 32), k=14, both=True), E('Head', (848, 276), (22, 19, 20), k=14), E('Head', (870, 273), (7, 7.5, 9), k=4),
               E('Ear.L', (789, 218, 32), (17, 28, 8), -14, 48, -14, k=7, both=True, paint=ear((196, 86, 40), (238, 150, 118), rim=.6)), C('Ear.L', (784, 203, 35), 8, (775, 174, 41), 2.5, k=8, both=True)],
              [{'at': (832, 261, 41), 'r': 11.5, 'out': 60, 'up': 6, 'flat': .45}], .0031, side_cut=[[(764, 160), (830, 160), (828, 226), (806, 250), (784, 250), (764, 240)]], side_eyes=[(836, 260, 13)], front_eyes=[(741, 742, 14), (807, 742, 14)], tone=.95)

    def tail(u, lift=0.):
        # (it streams out behind in a run, lift -0.9, and stays up against the back when the squirrel sits up)
        w = TAU * u; go = lift < 0; return {'Tail': (4 * np.sin(w) + (-48 if go else 62 * lift), 0, 0), 'Tail2': (5 * np.sin(w - .7) - 14 * go, 0, 0), 'Tail3': (7 * np.sin(w - 1.4) - 10 * go, 0, 0)}
    m = mv.hopper(b, ear=.5, long=150, up=34, sit=50, paws=(5, 20, 6), tail=tail, quick=.85); m['nibble'] = m.pop('eat'); m.pop('wash'); m.pop('lie')
    return b, m


def fox(sheet):
    dark, skin = (72, 42, 34), (232, 176, 140)
    b = Beast('fox', sheet, (895, 150, 1255, 420), (1020, 610, 1180, 920), 1095, 406,
              (1082, 1.13, [(165, 625), (205, 667), (251, 724), (267, 747), (300, 778), (340, 840), (406, 907)]),
              [('Root', None, (1095, 406)), ('Body', 'Root', (1060, 335)), ('Chest', 'Body', (1105, 318)), ('Head', 'Chest', (1138, 288)), ('Ear.L', 'Head', (1132, 222, 32)), ('Tail', 'Body', (1024, 298)), ('Tail2', 'Tail', (972, 305)),
               ('Hind.L', 'Body', (1050, 335, 24)), ('HFoot.L', 'Hind.L', (1038, 393, 26)), ('Fore.L', 'Chest', (1130, 335, 22)), ('FFoot.L', 'Fore.L', (1130, 393, 23))],
              [E('Body', (1057, 318), (38, 42, 39), k=10), E('Body', (1095, 318), (45, 37, 36), k=16), E('Chest', (1138, 322), (42, 42, 39), k=16), E('Head', (1146, 298), (30, 26, 28), k=14),
               E('Hind.L', (1050, 332, 22), (30, 38, 24), k=10, both=True), C('Hind.L', (1038, 356, 25), 17, (1036, 384, 26), 14, k=10, both=True), C('HFoot.L', (1034, 393, 26), 13, (1054, 395, 26), 11.5, k=8, both=True),
               C('Fore.L', (1131, 338, 22), 19, (1129, 384, 23), 14, k=12, both=True), C('FFoot.L', (1128, 393, 23), 13, (1149, 395, 23), 11.5, k=8, both=True),
               C('Tail', (1030, 296), 15, (985, 302), 34, k=8), C('Tail2', (985, 302), 34, (945, 334), 33, k=10), C('Tail2', (945, 334), 33, (922, 383), 5, k=6),
               E('Head', (1158, 248), (46, 44, 52), 6, k=12), E('Head', (1152, 270, 34), (40, 20, 30), 4, 12, k=12, both=True), C('Head', (1188, 268), 23, (1228, 270), 11, k=16), E('Head', (1239, 266), (7.5, 7.5, 9), k=4),
               E('Ear.L', (1121, 212, 43), (25, 42, 8), -20, 40, -22, k=7, both=True, paint=ear((214, 84, 40), skin, dark, .7, .3)), C('Ear.L', (1111, 186, 53), 9, (1103, 170, 58), 3, k=10, both=True, paint=lambda b, q, n, c, P: np.array(dark) + streaks(P, 4)[:, None])],
              [{'at': (1187, 252, 40), 'r': 12, 'out': 50, 'up': 4, 'flat': .45}], .0052, side_cut=[[(1080, 160), (1180, 160), (1190, 212), (1156, 226), (1132, 254), (1106, 250)]], side_eyes=[(1191, 251, 16)], front_eyes=[(1043, 724, 17), (1109, 724, 17)], tone=.93)
    return b, mv.fox(b)


def hedgehog(sheet):
    def spines(b, atlas):
        """Rows of thick spines over the back: each a leaf of four sides, dark at its root."""
        rnd = np.random.default_rng(4); out = []; x0, y0 = 0, ATLAS - 16
        for c in range(4):
            g = np.linspace(0, 1, 16)[:, None]; atlas[y0:, x0 + c * 6:x0 + c * 6 + 6] = (np.array([64, 38, 28]) * (1 - g) + np.array([[176, 116, 84], [160, 102, 74], [190, 132, 98], [146, 92, 66]][c]) * g)[:, None]
        mid, size = b.spot((1366, 334)), np.array([66., 62, 74]); rows = []
        for i, el in enumerate(np.radians([-12, 3, 18, 33, 48, 62, 76, 89])):
            n = max(3, round(24 * np.cos(el))); rows += [(el, 2 * np.pi * (j + .5 * (i % 2)) / n) for j in range(n)]
        # the front of the ball, which only shows when it curls: a dark core and spines all round, on a bone kept small inside the body
        az, el = np.meshgrid(np.linspace(0, 2 * np.pi, 13), np.linspace(-np.pi / 2, np.pi / 2, 7)); d = np.stack([np.cos(el) * np.sin(az), np.sin(el), np.cos(el) * np.cos(az)], -1).reshape(-1, 3)
        f = [t for i in range(6) for j in range(12) for t in ([i * 13 + j, i * 13 + j + 1, i * 13 + j + 14], [i * 13 + j, i * 13 + j + 14, i * 13 + j + 13])]
        out.append((mid + d * size * .84, d, np.tile([(x0 + 3) / ATLAS, (y0 + 2) / ATLAS], (len(d), 1)), np.array(f), 'Ball'))
        rows += [(np.radians(-32), 2 * np.pi * j / 18) for j in range(18)]
        for el, az in rows:
            d = np.array([np.cos(el) * np.sin(az), np.sin(el), np.cos(el) * np.cos(az)]); p = mid + d * size * .86
            ball = p[2] - mid[2] > 62 - .25 * (p[1] - mid[1]) - 9 or p[1] < 22   # (the face stays bare)
            if ball: p = mid + d * size * .8
            way = d / size; way /= np.linalg.norm(way); way = way * (.6 if ball else 1) + np.array([0, 1, -.3] if ball else [0, .05, -1.15]) + rnd.normal(0, .07, 3); way /= np.linalg.norm(way)
            s = np.cross(way, [0, 1, 0.3]); s /= np.linalg.norm(s); t = np.cross(s, way); L = rnd.uniform(34, 42); w = rnd.uniform(7.5, 9.5)
            v = [p, p + way * L * .5 + s * w, p + way * L * .5 + t * w * .8, p + way * L * .5 - s * w, p + way * L * .5 - t * w * .5, p + way * L]
            n = [-way * .2 + d, s + way * .3, t + way * .3, -s + way * .3, -t, way + d * .5]; n = np.array(n); n /= np.linalg.norm(n, axis=1, keepdims=True)
            c = x0 + int(rnd.integers(4)) * 6 + 3; uv = [(c, y0 + 1)] + [(c, y0 + 9)] * 4 + [(c, y0 + 15)]
            f = []
            for j in range(4): a, e = 1 + j, 1 + (j + 1) % 4; f += [[0, e, a], [5, a, e]]
            f = np.array(f); v = np.array(v)
            if np.cross(v[f[1][1]] - v[5], v[f[1][2]] - v[5]) @ (v[f[1]].mean(0) - v.mean(0)) < 0: f = f[:, ::-1]
            out.append((v, n, np.array(uv) / ATLAS, f, 'Ball' if ball else 'Body'))
        return out
    b = Beast('hedgehog', sheet, (1270, 235, 1515, 420), (1270, 700, 1490, 920), 1370, 406,
              (1380, 1.2, [(248, 713), (310, 785), (344, 830), (356, 848), (375, 877), (406, 907)]),
              [('Root', None, (1370, 406)), ('Body', 'Root', (1368, 350)), ('Head', 'Body', (1405, 348)), ('Ball', 'Body', (1366, 340)),
               ('Hind.L', 'Body', (1342, 372, 30)), ('HFoot.L', 'Hind.L', (1340, 396, 32)), ('Fore.L', 'Body', (1408, 374, 28)), ('FFoot.L', 'Fore.L', (1410, 396, 29))],
              [E('Body', (1362, 342), (64, 52, 62), k=10, paint=lambda b, q, n, c, P: mix(c, np.array([104, 66, 48]) + streaks(P)[:, None], np.maximum(soft(P[:, 1], 22, 34) * soft(-P[:, 2], -42, -30), 0))), E('Head', (1418, 342), (42, 42, 52), k=12),
               C('Head', (1440, 348), 31, (1476, 357), 13, k=12), E('Head', (1491, 356), (8.5, 8.5, 10), k=4), E('Head', (1414, 320, 41), (13, 15, 7), -8, 38, -12, k=4, both=True, paint=ear((224, 178, 138), (222, 142, 112), rim=.55)),
               C('Hind.L', (1342, 372, 30), 15, (1340, 388, 32), 12, k=8, both=True), C('HFoot.L', (1336, 396, 32), 10, (1354, 397, 32), 9, k=6, both=True),
               C('Fore.L', (1408, 374, 28), 14, (1408, 388, 29), 11, k=8, both=True), C('FFoot.L', (1406, 396, 29), 10, (1424, 397, 29), 9, k=6, both=True)],
              [{'at': (1451, 342, 30), 'r': 8.5, 'out': 50, 'up': 8, 'flat': .5}], .0032, faces=1500, more=spines, side_eyes=[(1457, 344, 11)], front_eyes=[(1356, 830, 12), (1411, 830, 12)], front_of=('Head',), side_cut=[[(1270, 235), (1448, 235), (1452, 305), (1432, 318), (1408, 352), (1400, 420), (1270, 420)]], front_cut=[[(1270, 700), (1490, 700), (1490, 800), (1432, 806), (1410, 808), (1380, 808), (1350, 808), (1328, 806), (1270, 800)], [(1270, 790), (1324, 800), (1318, 870), (1270, 870)], [(1490, 790), (1436, 800), (1444, 870), (1490, 870)]])
    return b, mv.hedgehog(b)


def fan(shoulder, tip, span, chord, lift, high=30, under=.8):
    """An open wing, a leaf bent over its length, wearing the folded wing's own painting. `span`, `chord`: px; `lift`: where it sits, from the body's middle."""
    def make(b, atlas):
        y0 = ATLAS - b.spare; w = 110; h = b.spare - 2; s, c = np.meshgrid(np.linspace(0, 1, w), np.linspace(-1, 1, h)); a, z = np.array(shoulder, float), np.array(tip, float); d = z - a; n = np.array([-d[1], d[0]]) / np.hypot(*d)
        if n[1] < 0: n = -n
        at = a + s[..., None] * d + (c * high * (1 - .45 * s))[..., None] * n; col = b.side.at(at[..., 0], at[..., 1])
        # (each long feather's edge)
        col *= (1 - .16 * (np.abs(((s * 7 + c * .9) % 1) - .5) < .1) * soft(c, -.1, .3))[..., None]; atlas[y0:y0 + h, :w] = col
        out = []
        for m in (1, -1):
            v, uv, nn, J = [], [], [], []; S, K = 8, 4; tipb = b.names.index('FanTip' + ('.L' if m > 0 else '.R')); base = b.names.index('Fan' + ('.L' if m > 0 else '.R'))
            for side in (1, -1):
                for i in range(S):
                    for k in range(K):
                        t, q = i / (S - 1), k / (K - 1); wide = chord * (np.sqrt(max(0, 1 - max(0, t - .45) ** 2 / .31)) * .92 + .08) * (.8 + .5 * min(t * 2.2, 1) * .6)
                        x = lift[0] + span * t; y = b.floor - lift[1] + 7 * np.sin(np.pi * q) - 8 * t * t + side * (2.4 * (1 - t) + .5); f = b.spot((lift[2], 0))[2] + chord * .42 - t * t * chord * .35 - q * wide
                        v.append((m * x, y, f)); uv.append(((2 + t * (w - 5)) / ATLAS, (y0 + 1.5 + q * (h - 4)) / ATLAS)); nn.append((0, side, .15)); J.append(tipb if t > .5 else base)
            fc = []
            for side in range(2):
                o = side * S * K
                for i in range(S - 1):
                    for k in range(K - 1):
                        p = o + i * K + k; q4 = [[p, p + 1, p + K + 1], [p, p + K + 1, p + K]]
                        fc += q4 if (side == 0) != (m > 0) else [t[::-1] for t in q4]
            fc = np.array(fc); v = np.array(v); nn = np.array(nn, float); nn /= np.linalg.norm(nn, axis=1, keepdims=True)
            g = np.cross(v[fc[0][1]] - v[fc[0][0]], v[fc[0][2]] - v[fc[0][0]])
            if g[1] < 0: fc = fc[:, ::-1]
            out.append((v, nn, np.array(uv), fc, np.array(J)))
        return out
    return make


def and_(*makers): return lambda b, atlas: [p for m in makers for p in m(b, atlas)]


def bill_and_worm(x0, y0, x1, y1):
    """The lower half of the bill, which opens as it sings, and a worm hanging from the tip, which shows only when it has one."""
    def make(b, atlas):
        # (two plain colours in the corner of the last rows, by the eye)
        c = ATLAS - 30; y = ATLAS - 12; atlas[y:y + 6, c:c + 6] = (70, 54, 52); atlas[y:y + 6, c + 7:c + 13] = (255, 132, 138); out = []
        for bone, a, e, r0, r1, n, at, bend in (('Bill', (x0 - 4, y0 + 1), (x1 - 4, y1 + 3), 7., 1.5, 1, c + 3, 0), ('Worm', (x1, y1), (x1, y1 + 62), 10., 8., 4, c + 10, 11)):
            p, q = b.spot(a), b.spot(e); d = (q - p) / np.linalg.norm(q - p); s = np.array([1., 0, 0]); t = np.cross(d, s); v, nn, f = [], [], []
            for i in range(n + 1):
                k = i / n; mid = p + (q - p) * k + t * bend * np.sin(k * 5)
                for j in range(5): w = 2 * np.pi * j / 5; o = s * np.cos(w) + t * np.sin(w); v.append(mid + o * (r0 + (r1 - r0) * k)); nn.append(o)
            for i in range(n):
                for j in range(5): g, h = i * 5 + j, i * 5 + (j + 1) % 5; f += [[g, h, h + 5], [g, h + 5, g + 5]]
            v, nn, f = np.array(v), np.array(nn), np.array(f)
            if np.cross(v[f[0][1]] - v[f[0][0]], v[f[0][2]] - v[f[0][0]]) @ nn[f[0][0]] < 0: f = f[:, ::-1]
            out.append((v, nn, np.tile([(at + .0) / ATLAS, (y + 3) / ATLAS], (len(v), 1)), f, bone))
        return out
    return make


def songbird(name, dx, mid, rows, eyes, top=0, tone=1., coat=None):
    """The three small ones are one body; what differs is the painting. `dx`: how far right of the robin it is drawn; `top`: how much lower its head lies."""
    X = lambda x: x + dx; coat = coat and {'paint': coat}; coat = coat or {}
    leg = lambda b, q, n, c, P: np.array([104, 74, 58.]) + streaks(P, 5)[:, None]
    bill = lambda b, q, n, c, P: np.array([82, 66, 64.]) * (1 + .18 * n[:, 1:2])
    def make(sheet):
        b = Beast(name, sheet, (X(45), 150, X(385), 462), (mid - 118, 600, mid + 118, 920), X(245), 447, (mid, 1.03, rows),
                  [('Root', None, (X(245), 447)), ('Body', 'Root', (X(240), 372)), ('Head', 'Body', (X(268), 285)), ('Bill', 'Head', (X(340), 246 + top * .7)), ('Worm', 'Head', (X(366), 244 + top * .7)), ('Tail', 'Body', (X(160), 338)), ('Wing.L', 'Body', (X(262), 300, 66)),
                   ('Fan.L', 'Body', (X(250), 285, 58)), ('FanTip.L', 'Fan.L', (X(250), 285, 118)), ('Leg.L', 'Body', (X(232), 400, 30)), ('Foot.L', 'Leg.L', (X(240), 436, 31))],
                  [E('Body', (X(262), 332), (76, 80, 79), -16, k=12, **coat), E('Body', (X(212), 322), (64, 48, 52), -32, k=26, **coat), E('Head', (X(280), 242 + top * .6), (66, 65 - top * .2, 70), k=30, **coat), E('Body', (X(300), 300), (48, 50, 58), k=20, **coat),
                   E('Wing.L', (X(206), 330, 66), (12, 33, 78), -30, 7, 0, k=5, both=True), E('Tail', (X(112), 346), (25, 8.5, 64), -19, k=10),
                   C('Head', (X(338), 241 + top * .7), 12, (X(372), 242 + top * .7), 2, k=4, paint=bill),
                   C('Leg.L', (X(230), 404, 30), 8, (X(238), 430, 31), 5.5, k=6, both=True, paint=leg), C('Foot.L', (X(222), 441, 31), 4.6, (X(272), 441, 31), 5, k=4, both=True, paint=leg), C('Foot.L', (X(240), 441, 31), 5, (X(264), 441, 44), 4.4, k=4, both=True, paint=leg), C('Foot.L', (X(240), 441, 31), 5, (X(264), 441, 18), 4.4, k=4, both=True, paint=leg)],
                  [{'at': (X(311), 236 + top * .8, 57), 'r': 13, 'out': 56, 'up': 4, 'flat': .5}], .0019, faces=1700, spare=46, more=and_(fan((X(272), 318), (X(122), 378), 178, 100, (46, 302, X(238))), bill_and_worm(X(340), 246 + top * .7, X(366), 244 + top * .7)), side_eyes=[(X(317 + (-6 if dx == 380 else 0) + (1 if dx == 752 else 0)), eyes[0], 15)], front_eyes=[(x, eyes[1], 15) for x in eyes[2]], front_of=('Head', 'Body'), tone=tone)
        return b, mv.bird(b)
    return make


# What the drawings don't show, painted on: how a bird looks from behind and from above. P: px, x aside, y up, z forward.
def breast(b, q, n, c, P):
    """The robin's back a cooler brown, and its orange up over the brow and round the sides, so that it shows from the game's height."""
    face = np.linalg.norm((P - [0, 192, 62]) / [66, 62, 52], axis=1); chest = np.linalg.norm((P - [0, 138, 78]) / [74, 58, 62], axis=1)
    back = np.array([112, 110, 112]) * (c.mean(1) / 105)[:, None]; grey = soft(c[:, 0] - c[:, 2], 15, 40) * (1 - soft(c[:, 0] - c[:, 2], 85, 120))
    return mix(mix(c, back, .6 * grey), np.array([222, 104, 34]) + streaks(P)[:, None], soft(-np.minimum(face, chest), -1.04, -.94))
def over(back, cap=None, much=1.):
    """A plain back from the neck to the tail, and a cap."""
    def paint(b, q, n, c, P):
        c = mix(c, np.array(back, float) + streaks(P)[:, None], much * soft(np.maximum(n[:, 1] * 0 - b.normal(P)[:, 2], b.normal(P)[:, 1] - .15), .2, .5) * soft(b.normal(P)[:, 1], -.35, -.05) * soft(-P[:, 1], -192, -178))
        return c if cap is None else mix(c, np.array(cap, float) + streaks(P, 4)[:, None], soft(P[:, 1] - .25 * (P[:, 2] - 35), 226, 236))
    return paint


robin = songbird('robin', 0, 228, [(175, 626), (237, 690), (243, 703), (300, 745), (350, 800), (415, 877), (447, 907)], (236, 690, (183, 270)), coat=breast)
tit = songbird('tit', 380, 596, [(171, 626), (238, 693), (248, 708), (300, 755), (350, 800), (415, 877), (447, 907)], (238, 693, (556, 634)), 2, coat=over((96, 128, 146)))
finch = songbird('finch', 752, 960, [(187, 636), (243, 695), (252, 711), (300, 755), (350, 800), (415, 880), (447, 907)], (243, 695, (914, 1003)), 11, .95, over((150, 128, 116), (104, 84, 76)))


def owl(sheet):
    def discs(b, q, n, c, P):
        d = np.linalg.norm((np.abs(P) * [1, 0, 0] + P * [0, 1, 1] - [40, 234, 96]) / [50, 54, 60], axis=1)
        return mix(c, np.array([248, 226, 190]) + streaks(P, 4)[:, None], soft(-d, -1.02, -.9))
    leg = lambda b, q, n, c, P: np.array([146, 96, 58.]) + streaks(P, 5)[:, None]
    b = Beast('owl', sheet, (1195, 105, 1490, 462), (1190, 565, 1480, 920), 1335, 447, (1334, 1., [(121, 580), (212, 676), (240, 705), (280, 748), (410, 878), (447, 907)]),
              [('Root', None, (1335, 447)), ('Body', 'Root', (1332, 380)), ('Head', 'Body', (1345, 272)), ('Tail', 'Body', (1262, 385)), ('Wing.L', 'Body', (1335, 290, 88)),
               ('Fan.L', 'Body', (1320, 290, 74)), ('FanTip.L', 'Fan.L', (1320, 290, 164)), ('Leg.L', 'Body', (1335, 405, 36)), ('Foot.L', 'Leg.L', (1342, 434, 38))],
              [E('Body', (1346, 335), (86, 86, 96), -12, k=12), E('Body', (1300, 330), (80, 66, 66), -24, k=26), E('Head', (1352, 200), (99, 78, 95), 0, k=18, paint=discs), E('Head', (1392, 218), (86, 64, 68), k=20, paint=discs),
               E('Wing.L', (1288, 335, 86), (15, 44, 86), -44, 5, 0, k=5, both=True), E('Tail', (1246, 405), (30, 10, 44), -42, k=8),
               C('Head', (1456, 228), 12, (1467, 244), 8, k=5, paint=leg), C('Head', (1467, 244), 8, (1468, 260), 2.5, k=3, paint=leg),
               C('Leg.L', (1335, 400, 36), 18, (1338, 426, 38), 10, k=8, both=True), C('Foot.L', (1326, 438, 38), 8, (1376, 439, 38), 7, k=5, both=True, paint=leg), C('Foot.L', (1342, 438, 38), 8, (1368, 439, 54), 6.5, k=5, both=True, paint=leg), C('Foot.L', (1342, 438, 38), 8, (1368, 439, 23), 6.5, k=5, both=True, paint=leg)],
              [{'at': (1443, 212, 42), 'r': 25, 'out': 27, 'up': 8, 'flat': .4, 'rim': (132, 78, 40)}], .0021, faces=2000, spare=46, more=fan((1355, 300), (1225, 395), 235, 150, (62, 306, 1306), 38), side_eyes=[(1421, 212, 27)], front_eyes=[(1291, 676, 25), (1377, 676, 25)], front_of=('Head', 'Body'))
    return b, mv.bird(b, beat=.5, big=True)


TAU = 2 * np.pi
# name: how it's made, its sheet of drawings, and how much its paint is deepened and strengthened for the game's light (and tinted)
ALL = {'rabbit': (rabbit, 'furred', (1.35, .85)), 'hare': (hare, 'furred', (1.15, 1.)), 'squirrel': (squirrel, 'furred', (1.3, .95)), 'fox': (fox, 'furred', (1.1, .8, (1., 1.1, .85))), 'hedgehog': (hedgehog, 'furred', (1.2, 1.)),
       'robin': (robin, 'feathered', (1.4, 1., (.92, 1., 1.05))), 'tit': (tit, 'feathered', (1.55, 1.15)), 'finch': (finch, 'feathered', (1.7, 1.15)), 'owl': (owl, 'feathered', (1.1, .85, (.92, 1., 1.)))}
