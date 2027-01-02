"""How the wild animals move. A move is a pose for each moment: turns (degrees: pitch nose down, yaw left, roll), shifts in the drawing's
pixels and sizes of its bones. A foot is put where it stands on the ground and its leg follows.

A hopping walk is off the ground from a quarter to three quarters of its round, as the client carries it on only then (wildlife-rules.ts, hop).
"""
import numpy as np

from sculpt import turn

A = np.array
TAU = 2 * np.pi
FEET = {'HFoot.L': 'Hind.L', 'HFoot.R': 'Hind.R', 'FFoot.L': 'Fore.L', 'FFoot.R': 'Fore.R', 'Foot.L': 'Leg.L', 'Foot.R': 'Leg.R'}


def wave(u, by=1., off=0.): return by * np.sin(TAU * (u + off))
def ease(x): x = np.clip(x, 0, 1); return x * x * (3 - 2 * x)
def line(u, *keys):
    """Through (moment, value) pairs, easing at each."""
    for (a, v), (b, w) in zip(keys, keys[1:]):
        if u <= b: return v + (w - v) * ease((u - a) / (b - a))
    return keys[-1][1]
def bump(u, a, b, c, d): return line(u, (a, 0.), (b, 1.), (c, 1.), (d, 0.)) if u > a else 0.


def clip(beast, seconds, pose, loop=True, step=None, rate=24):
    """`pose(u)`: {bone: (pitch, yaw, roll) or dict(r=, t=, s=)}, and under 'feet' {foot: (sideways, up, forward, pitch)} or, held to the body, 'held'."""
    n, out = max(4, round(seconds * rate)), {'s': seconds, 'R': [], 't': [], 'z': [], 'step': step}
    names, parent, rest = beast.names, beast.parent, beast.rest
    for k in range(n + 1):
        p = pose((k % n if loop else k) / n); feet, held = p.get('feet', {}), p.get('held', {})
        R, T, Z, WR, WT = [], [], [], [], []
        for i, b in enumerate(names):
            v = p.get(b) or {}; v = v if isinstance(v, dict) else {'r': v}
            q = parent[i]; lay = rest[i] - (rest[q] if q >= 0 else 0); r = turn(*v.get('r', (0, 0, 0))); t = lay + A(v.get('t', (0, 0, 0)), float)
            PR, PT = (WR[q], WT[q]) if q >= 0 else (np.eye(3), np.zeros(3))
            foot = {l: f for f, l in FEET.items()}.get(b)
            if foot and (foot in names):
                f = names.index(foot); lie = rest[f] - rest[i]
                if foot in held: to = lie + A(held[foot][:3])
                else: to = PR.T @ (rest[f] + A(feet.get(foot, (0, 0, 0, 0))[:3], float) - PT) - t
                a, c = lie / np.linalg.norm(lie), to / np.linalg.norm(to); x = np.cross(a, c); K = A([[0, -x[2], x[1]], [x[2], 0, -x[0]], [-x[1], x[0], 0]])
                r = np.eye(3) + K + K @ K / (1 + max(a @ c, -.98)); p[foot] = {'at': r.T @ to, 's': (p.get(foot) or {}).get('s', 1)}
            if 'at' in v:
                t = v['at']; r = turn(held[b][3]) if b in held else (PR.T @ turn(feet.get(b, (0, 0, 0, 0))[3]))
            R.append(r); T.append(t); Z.append(np.ones(3) * v.get('s', 1)); WR.append(PR @ r); WT.append(PT + PR @ t)
        out['R'].append(R); out['t'].append(T); out['z'].append(Z)
    return out


def both(x): return lambda u: {k + s: v for k, v in x(u).items() for s in ('.L', '.R')}


# ---- rabbits, and the squirrel, which goes as they do ----

def hopper(b, ear=1., long=100., up=26., sit=58., paws=None, tail=None, quick=1.):
    """`long`: px one hop covers; `sit`: how far it sits up; `paws`: where the fore paws go then, held to the chest."""
    paws = paws or (6, 24, 6); tail = tail or (lambda u, lift=0.: {})
    fore = lambda f: {'FFoot.L': f((1, )[0]), 'FFoot.R': f(-1)}

    def ears(l, r=None, out=0.): r = l if r is None else r; return {'Ear.L': (l * ear, 0, out * ear), 'Ear.R': (r * ear, 0, -out * ear)}

    def stand(u):
        look = line(u, (0, 0), (.2, 0), (.27, 26), (.5, 26), (.58, -18), (.8, -18), (.9, 0), (1, 0)); breath = wave(u, 1, .1) * .5 + wave(u * 4, .5)
        return {'Body': {'s': 1 + .008 * np.sin(TAU * 4 * u)}, 'Chest': (0, look * .2, 0), 'Head': (breath - 3 * bump(u, .2, .26, .5, .58), look * .8, 0), **ears(-4 * bump(u, .2, .28, .5, .6) + 3 * wave(u, 1), -10 * bump(u, .62, .66, .7, .78) + 3 * wave(u, 1, .2)), **tail(u)}

    def nibble(u):
        chew = np.sin(TAU * 8 * u); side = wave(u, 9)
        return {'Body': {'r': (5, 0, 0), 't': (0, -2, 0)}, 'Chest': (21, side * .4, 0), 'Head': {'r': (26 + 2.2 * chew, side, 0), 't': (0, -9 + .8 * chew, 5)}, **ears(-26 + 2 * chew, -26 + 6 * bump(u, .4, .45, .5, .58), 4), **tail(u)}

    def up_(a, u=0.): return {'Body': {'r': (-sit * a, 0, 0), 't': (0, 5 * a, -16 * a)}, 'Chest': (4 * a, 0, 0), 'held': {f: (s * -paws[0] * a, paws[1] * a, paws[2] * a, 62 * a) for f, s in (('FFoot.L', 1), ('FFoot.R', -1))}}

    def alert(u):
        a = ease(u * 1.5); return {**up_(a), 'Head': {'r': (sit * .86 * a, 0, 0), 't': (0, 4 * a, 2 * a)}, **ears(15 * a + 9 * wave(u, 1) * (1 - u), None, -5 * a), **tail(u, .6 * a)}

    def wash(u):
        rub = np.sin(TAU * 6 * u); p = up_(.9); d = 3 + 3 * rub
        p['held'] = {'FFoot.L': (-paws[0] - 3, paws[1] + 20 + 7 * rub, paws[2] + 26, 20), 'FFoot.R': (paws[0] + 3, paws[1] + 20 - 7 * rub, paws[2] + 26, 20)}
        return {**p, 'Head': ((sit + 12) * .9 + d, 7 * wave(u, 1), 6 * rub), **ears(-12 + 5 * rub, -12 - 5 * rub), **tail(u, .5)}

    def eat(u):
        chew = np.sin(TAU * 9 * u); rest_ = bump(u, .62, .68, .8, .88); p = up_(.8); y = 15 * (1 - .6 * rest_)
        p['held'] = {f: (s * -(paws[0] + 4), paws[1] + y + chew * .8, paws[2] + 26, 30) for f, s in (('FFoot.L', 1), ('FFoot.R', -1))}
        return {**p, 'Head': ((sit + 9) * .85 - 9 * rest_ + 2 * chew, 20 * rest_, 0), **ears(3 * chew * .4, -14 * bump(u, .2, .23, .26, .32)), **tail(u, .5)}

    def lie(u):
        return {'Body': {'r': (-3, 0, 0), 't': (0, -20, 0), 's': 1 + .012 * np.sin(TAU * u)}, 'Chest': (6, 0, 0), 'Head': (4 + 1.5 * np.sin(TAU * u), 0, 0), **ears(-40, -40, 3), **tail(u), 'feet': {'FFoot.L': (0, 0, 14, 0), 'FFoot.R': (0, 0, 14, 0), 'HFoot.L': (4, 0, 8, 0), 'HFoot.R': (-4, 0, 8, 0)}}

    def bound(u, air0, air1, high, reach, lean):
        """One bound: both hind feet push off, the fore feet land, the hind feet come down past them."""
        a = np.clip((u - air0) / (air1 - air0), 0, 1); fly = np.sin(np.pi * a); off = air0 > 0
        hind = line(u, (0, 0), (air0, -reach * .25), (air0 + (air1 - air0) * .25, -reach), (air0 + (air1 - air0) * .55, -reach * .5), (air1, reach * .55), (1, 0)) if off else None
        pitch = line(u, (0, 0), (air0 * .6, 7), (air0 + (air1 - air0) * .2, -lean), (air0 + (air1 - air0) * .55, 2), (air1 - .02, lean * .9), (min(air1 + .12, .98), 5), (1, 0))
        front = line(u, (0, 0), (air0, 0), (air0 + (air1 - air0) * .35, reach * .5), (air1 - .05, reach * .45), (air1 + .1, 0), (1, 0))
        lift = high * fly; hl = high * .55 * fly + 10 * bump(u, air0 + .02, air0 + .15, air1 - .15, air1)
        return pitch, lift, hind, front, hl, fly

    def walk(u):
        pitch, lift, hind, front, hl, fly = bound(u, .25, .75, up, long * .3, 13); squat = -5 * bump(u, .02, .17, .2, .3) - 6 * bump(u, .7, .78, .8, .97)
        return {'Body': {'r': (pitch, 0, 0), 't': (0, lift + squat, 0)}, 'Chest': (-pitch * .3, 0, 0), 'Head': (-pitch * .7 + 2 * fly, 0, 0), **ears(-20 * fly - 5 * squat * .3), **tail(u),
                'feet': {**{f: (0, hl, hind, 32 * bump(u, .2, .33, .45, .62)) for f in ('HFoot.L', 'HFoot.R')}, 'FFoot.L': (0, lift * 1.05, front, 26 * fly), 'FFoot.R': (0, lift * 1.05, front - 4 * fly, 26 * fly)}}

    def leap(u):
        # (what it travels by: long and high, the ears lying back in the air)
        pitch, lift, hind, front, hl, fly = bound(u, .2, .8, up * 2.5, long * .62, 20); squat = -8 * bump(u, .02, .12, .15, .24) - 10 * bump(u, .76, .84, .87, .98)
        return {'Body': {'r': (pitch, 0, 0), 't': (0, lift + squat, 0)}, 'Chest': (-pitch * .35, 0, 0), 'Head': (-pitch * .65 + 3 * fly, 0, 0), **ears(-34 * fly - 1.5 * squat), **tail(u, -.9 * fly),
                'feet': {**{f: (0, hl, hind, 46 * bump(u, .16, .3, .45, .66)) for f in ('HFoot.L', 'HFoot.R')}, 'FFoot.L': (0, lift * 1.02, front, 30 * fly), 'FFoot.R': (0, lift * 1.02, front - 6 * fly, 30 * fly)}}

    def run(u):
        # (the ground goes by under it all the while: what stands on it moves back)
        s = long * 1.75; w = TAU * u; lift = up * (.62 - .5 * np.cos(2 * w)) * .8
        def paw(at, stance, ahead):
            v = (u - at) % 1
            if v < stance: return (0., ahead + s * (stance / 2 - v), 0.)
            v = (v - stance) / (1 - stance); return (np.sin(np.pi * v) * up * 1.15, ahead + s * stance * (ease(v) - .5) - np.sin(np.pi * v * 2) * 18, 46 * np.sin(np.pi * v) * (1 - v))
        pitch = 17 * np.sin(w + 2.3); f = {}
        for foot, at, ah in (('HFoot.L', .0, 10), ('HFoot.R', .04, 10), ('FFoot.L', .50, 10), ('FFoot.R', .58, 10)):
            y, z, q = paw(at, .24, ah); f[foot] = (0, y, z, q)
        return {'Body': {'r': (pitch, 0, 0), 't': (0, lift, 0)}, 'Chest': (-pitch * .9 + 4, 0, 0), 'Head': (-pitch * .25 + 6, 0, 0), **ears(-48 + 9 * np.sin(w), -48 + 9 * np.sin(w - .5), 3), **tail(u, -.9), 'feet': f}
    q = quick
    return {'bound': clip(b, .4 * q, leap, step=long * 3.2, rate=40), 'stand': clip(b, 4, stand), 'nibble': clip(b, 2, nibble), 'wash': clip(b, 2, wash), 'eat': clip(b, 3, eat), 'alert': clip(b, .45, alert, False), 'lie': clip(b, 3, lie, rate=8),
            'walk': clip(b, .56 * q, walk, step=long), 'run': clip(b, .36 * q, run, step=long * 1.75, rate=40)}


# ---- those that walk one foot after another: the fox and the hedgehog ----

def gait(u, at, stance, stride, high, ahead=0., tip=30.):
    """One foot's (up, forward, pitch): on the ground it goes back with it, then swings on."""
    v = (u - at) % 1; on = stride * stance
    if v < stance: return 0., ahead + on / 2 - stride * v, 0.
    v = (v - stance) / (1 - stance); return np.sin(np.pi * v) * high, ahead + on * (ease(v) - .5), tip * np.sin(np.pi * v) * (1 - v)


def feet4(u, order, stance, stride, high, ahead=0., tip=30.):
    out = {}
    for f, at in zip(('HFoot.L', 'FFoot.L', 'HFoot.R', 'FFoot.R'), order):
        y, z, q = gait(u, at, stance, stride, high, ahead, tip); out[f] = (0, y, z, q)
    return out


def fox(b):
    def tail(u, lift=0., sway=8., curl=0.): w = TAU * u; return {'Tail': (lift + 2 * np.cos(w), sway * np.sin(w), 0), 'Tail2': (lift * .5 + 3 * np.cos(w - .8), sway * 1.1 * np.sin(w - .9) + curl, 0)}
    def ears(l=0., r=None): r = l if r is None else r; return {'Ear.L': (l, 0, 0), 'Ear.R': (r, 0, 0)}

    def stand(u):
        look = line(u, (0, 0), (.15, 0), (.24, 32), (.48, 32), (.6, -24), (.84, -24), (.95, 0), (1, 0))
        return {'Body': {'s': 1 + .007 * np.sin(TAU * 3 * u)}, 'Chest': (0, look * .15, 0), 'Head': (-3 * bump(u, .2, .3, .45, .5), look * .85, 0), **ears(-14 * bump(u, .5, .54, .56, .62), -14 * bump(u, .1, .13, .16, .2)), **tail(u, 0, 7)}

    def sniff(u):
        side = 17 * np.sin(TAU * u); n = np.sin(TAU * 9 * u)
        return {'Body': {'r': (5, 0, 0), 't': (0, -5, 0)}, 'Chest': (20, side * .3, 0), 'Head': {'r': (23 + 1.6 * n, side, 0), 't': (0, -18 + n, 8)}, **ears(-6, -6), **tail(u, 5, 11), 'feet': {'FFoot.L': (4, 0, 7, 0), 'FFoot.R': (-4, 0, -5, 0)}}

    def sit(u):
        look = line(u, (0, -12), (.3, -12), (.4, 22), (.8, 22), (.93, -12), (1, -12))
        return {'Body': {'r': (-33, 0, 0), 't': (0, -21, 4), 's': 1 + .007 * np.sin(TAU * 2 * u)}, 'Chest': (-6, 0, 0), 'Head': (37, look, 0), 'Tail': (52, 34, 0), 'Tail2': (4, 46 + 7 * np.sin(TAU * 2 * u), 0), **ears(0, -16 * bump(u, .55, .58, .61, .66)),
                'feet': {'HFoot.L': (9, 0, 24, 0), 'HFoot.R': (-9, 0, 24, 0), 'FFoot.L': (-4, 0, -14, 0), 'FFoot.R': (4, 0, -14, 0)}}

    def walk(u):
        w = TAU * u; s = np.sin(w)
        return {'Body': {'r': (1.2 * np.sin(2 * w), 2.5 * s, 2 * s), 't': (0, -3 + 2.2 * np.cos(2 * w), 0)}, 'Chest': (0, -4 * s, 0), 'Head': (4 + 2 * np.sin(2 * w + .8), 2 * s, 0), **ears(), **tail(u, 9, 9), 'feet': feet4(u, (0, .25, .5, .75), .6, 150, 17, 0, 34)}

    def run(u):
        w = TAU * u; pitch = 12 * np.sin(w + 2.4); lift = 11 - 12 * np.cos(2 * w)
        return {'Body': {'r': (pitch, 0, 0), 't': (0, lift, 0)}, 'Chest': (-pitch * 1.1 + 3, 0, 0), 'Head': (5 - pitch * .2, 0, 0), **ears(-24, -24), 'Tail': (30 + 9 * np.sin(w + .6), 0, 0), 'Tail2': (-4 + 15 * np.sin(w - .6), 0, 0),
                'feet': {**{f: (0, *gait(u, a, .24, 330, 30, 8, 48)) for f, a in (('HFoot.L', 0), ('HFoot.R', .07), ('FFoot.L', .48), ('FFoot.R', .58))}}}
    return {'stand': clip(b, 4, stand), 'sniff': clip(b, 2.5, sniff), 'sit': clip(b, 5, sit, rate=16), 'walk': clip(b, .72, walk, step=150), 'run': clip(b, .42, run, step=330, rate=36)}


def hedgehog(b):
    small = {'Ball': {'s': .01}}   # (the ball's front is hidden till it curls)
    def stand(u):
        n = np.sin(TAU * 12 * u) * bump(u, .3, .36, .6, .68); look = line(u, (0, 0), (.12, 0), (.22, 24), (.42, 24), (.58, -24), (.8, -24), (.92, 0), (1, 0))
        return {**small, 'Body': {'s': 1 + .01 * np.sin(TAU * 3 * u)}, 'Head': (-9 * bump(u, .2, .3, .7, .85) + 2.5 * n, look, 0)}
    def walk(u):
        w = TAU * u; s = np.sin(w); return {**small, 'Body': {'r': (1.2 * np.sin(2 * w), 3 * s, 4.5 * s), 't': (0, 1.5 * np.cos(2 * w), 0)}, 'Head': (5 + 3 * np.sin(2 * w), -6 * s, 0), 'feet': feet4(u, (0, .3, .5, .8), .58, 62, 11, 0, 20)}
    def run(u):
        w = TAU * u; s = np.sin(w); return {**small, 'Body': {'r': (1.5 * np.sin(2 * w), 3 * s, 6 * s), 't': (0, 3 + 3 * np.cos(2 * w), 0)}, 'Head': (-4, -5 * s, 0), 'feet': feet4(u, (0, .5, .5, 0), .5, 100, 15, 0, 26)}
    def curl(u):
        a = ease(u * 1.15); f = lambda s, z: (-s * 18 * a, 44 * a, z * a, 0)
        return {'Body': {'r': (22 * a, 0, 0), 't': (0, -7 * a - 4 * np.sin(np.pi * a), -4 * a), 's': 1 + .07 * a}, 'Head': {'r': (78 * a, 0, 0), 't': (0, -6 * a, -52 * a), 's': 1 - .9 * a}, 'Ball': {'s': max(.01, ease(u * 2 - .5))}, 'feet': {'HFoot.L': f(1, 14), 'HFoot.R': f(-1, 14), 'FFoot.L': f(1, -24), 'FFoot.R': f(-1, -24)}}
    return {'stand': clip(b, 5, stand), 'walk': clip(b, .5, walk, step=62), 'run': clip(b, .34, run, step=100, rate=36), 'curl': clip(b, .5, curl, False)}


# ---- birds ----

AWAY = {'Fan.L': {'s': .01}, 'Fan.R': {'s': .01}, 'Worm': {'s': .01}}   # (an open wing is a leaf of its own, which hides in the shoulder)


def flaps(u, mid, by, tip=26.):
    """Both open wings at a moment of the beat; the ends trail behind."""
    a = mid + by * np.cos(TAU * u); t = tip * np.sin(TAU * u); o = {}
    for s, m in (('.L', 1), ('.R', -1)): o['Fan' + s] = {'r': (-6 * np.sin(TAU * u), 0, m * a)}; o['FanTip' + s] = (0, 0, m * t)
    return o


def bird(b, hop=70., beat=.2, big=False):
    legs = lambda y, z, q: {'Foot.L': (0, y, z, q), 'Foot.R': (0, y, z, q)}

    def stand(u):
        # (a bird's head goes in jerks)
        look = line(u, (0, 0), (.1, 0), (.125, 38), (.3, 38), (.33, 8), (.45, 8), (.48, -42), (.72, -42), (.75, -12), (.9, -12), (.93, 0), (1, 0))
        flick = bump(u, .5, .52, .53, .57) + bump(u, .6, .62, .63, .67)
        return {**AWAY, 'Body': {'r': (-2 + 2 * bump(u, .45, .5, .7, .75), 0, 0), 's': 1 + .01 * np.sin(TAU * 4 * u)}, 'Head': (-5 * bump(u, .3, .33, .45, .48), look, 12 * bump(u, .5, .53, .68, .72)), 'Tail': (-16 * flick, 0, 0)}

    def look(u):
        a = line(u, (0, 0), (.1, 0), (.24, 100), (.48, 100), (.64, -62), (.84, -62), (1, 0)); return {**AWAY, 'Body': {'s': 1 + .01 * np.sin(TAU * 2 * u)}, 'Head': {'r': (-13, a, 9 * bump(u, .3, .34, .42, .46)), 't': (0, 3 * np.sin(np.pi * abs(a) / 180), 0)}}

    def rest(u):
        nod = bump(u, .35, .5, .62, .7); return {**AWAY, 'Body': {'s': 1 + .014 * np.sin(TAU * 2 * u)}, 'Head': {'r': (-11 + 12 * nod, 12 * np.sin(TAU * u), 0), 't': (0, -3 * nod, 0)}}

    def peck(u):
        r = line(u, (0, .25), (.12, .3), (.18, 1), (.22, .74), (.27, 1), (.32, .72), (.37, 1), (.44, .3), (.62, .25), (.68, 1), (.73, .7), (.78, 1), (.86, .25), (1, .25))
        side = line(u, (0, 0), (.45, 0), (.5, 24), (.6, 24), (.66, 0), (1, 0))
        return {**AWAY, 'Body': {'r': (42 * r, 0, 0), 't': (0, -5 * r, -6 * r)}, 'Head': (12 * r, side, 0), 'Tail': (-16 * r, 0, 0)}

    def walk(u):
        a = np.clip((u - .25) / .5, 0, 1); fly = np.sin(np.pi * a); sq = bump(u, .05, .18, .2, .28) + bump(u, .7, .78, .8, .95)
        return {**AWAY, 'Body': {'r': (10 * sq - 8 * fly, 0, 0), 't': (0, 30 * fly - 9 * sq, 0)}, 'Head': (-8 * sq + 5 * fly, 0, 0), 'Tail': (-9 * fly, 0, 0), 'feet': legs(27 * fly, -10 * np.sin(TAU * a) * (0 < a < 1), 26 * fly * (1 - a))}

    def fly(u):
        y = -np.cos(TAU * u); up = 5. if big else 9.
        return {'Worm': {'s': .01}, **flaps(u, 8, 46 if big else 58), 'Wing.L': {'t': (-22, -10, -20), 's': .1}, 'Wing.R': {'t': (22, -10, -20), 's': .1}, 'Body': {'r': (22 if not big else 34, 0, 0), 't': (0, up * np.sin(TAU * u) + 24, 0)}, 'Head': (-18 if not big else -30, 0, 0), 'Tail': (-12 + 4 * y, 0, 0), 'held': {'Foot.L': (0, 12, -26, 60), 'Foot.R': (0, 12, -26, 60)}}
    def worm(u):
        # (it cocks its head and listens, stabs, leans back on its legs and tugs three times, and swallows)
        cock = bump(u, .03, .07, .2, .23); jab = ease((u - .23) / .05) * (1 - ease((u - .72) / .06)); held = bump(u, .27, .29, .8, .9); tug = sum(bump(u, a, a + .06, a + .08, a + .12) for a in (.32, .45, .58)) * .55 + bump(u, .68, .73, .75, .8) * .3
        gulp = bump(u, .8, .84, .92, .97); long = held * (.5 + 1.1 * tug * (u < .68)) * (1 - ease((u - .8) / .1))
        return {**AWAY, 'Body': {'r': (46 * jab - 34 * tug - 10 * gulp, 0, 6 * cock), 't': (0, -5 * jab + 3 * tug, -6 * jab - 13 * tug)}, 'Head': (15 * jab - 8 * tug - 26 * gulp, 16 * cock, 26 * cock), 'Tail': (-14 * jab + 24 * tug, 0, 0), 'Worm': {'r': (-(46 * jab - 34 * tug + 15 * jab - 8 * tug - 36 * gulp) - 12 * tug, 0, 0), 's': np.array([1, max(.01, long), 1]) if long > .02 else .01}}

    def sing(u):
        # (two phrases with a breath between; the throat and the tail shake with the notes)
        on = bump(u, .04, .1, .42, .48) + bump(u, .56, .62, .84, .9); trill = np.sin(TAU * 24 * u) * on; way = 14 * line(u, (0, 0), (.3, 1), (.5, 1), (.8, -1), (1, 0))
        return {**AWAY, 'Body': {'r': (-13 * on - 4, 0, 0), 't': (0, 2 * on, 0), 's': 1 + .03 * on + .012 * trill}, 'Head': {'r': (-20 * on + 3 * trill, way, 0), 't': (0, 3 * on, 0), 's': 1 + .02 * trill}, 'Bill': (26 * on + 9 * trill, 0, 0), 'Tail': (12 * on + 5 * trill, 0, 0), 'Wing.L': (0, 0, 4 * on), 'Wing.R': (0, 0, -4 * on)}
    out = {'stand': clip(b, 4 if not big else 5, rest if big else stand, rate=24 if not big else 10), 'fly': clip(b, beat, fly, rate=60 if not big else 30)}
    if big: out['look'] = clip(b, 5, look, rate=16)
    else: out.update(peck=clip(b, 3, peck), worm=clip(b, 4, worm), sing=clip(b, 3, sing, rate=48), walk=clip(b, .36, walk, step=hop, rate=36))
    return out
