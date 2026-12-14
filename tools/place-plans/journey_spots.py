"""The journey's passes as camera spots: for game/scripts/route-shots.mjs (npm run shot:route), the 3D game's route shots.

  python tools/place-plans/journey_spots.py court-d --room court [--every 14] [--inset 5] > spots.json
  python tools/place-plans/journey_spots.py court-d --room court --sense > sense.json   (doors and gates, flight ends, the shore)

Runs a plan spec without drawing it, samples each journey pass every `--every` units, and writes JSON:
[{"pass": 1, "label": "...", "spots": [[x, y], ...]}, ...].
With --room <scene> the spots are in that 3D room's sim units (centred on the room, y down), the plan traced into the
scene tools/kit/scenes/<scene>.scene.json (its notes give the plan point of corner 0, (U0, V0)) and the room built from
it (game/content/generated/rooms/<scene>.room.json, its toScene): x = U - U0 - toScene[0], y = V - V0 - toScene[1].
Without it, in the plan's LDtk level units (0..w, 0..h), the mapping of to_ldtk.py: x = (U + V)/sqrt2 - x0,
y = (V - U)/sqrt2 - y0 (the pixel game's levels; no 3D room uses them).
"""
import json, math, os, re, runpy, sys
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import plan as planmod
from plan import MAT

def load(name):
    render, frames, argv = planmod.Plan.render, planmod.Plan.frames, sys.argv
    planmod.Plan.render = lambda self: None; planmod.Plan.frames = lambda self, *a, **k: None
    sys.argv = [name + '.py']
    try:
        g = runpy.run_path(os.path.join(HERE, 'plans', name + '.py'))
    finally:
        planmod.Plan.render, planmod.Plan.frames, sys.argv = render, frames, argv
    return next(v for v in g.values() if isinstance(v, planmod.Plan))

def trim(pts, d):
    """The path with d units cut off each end, so no spot stands inside a gate's reach (the game would leave the room)."""
    def cut(ps):
        left = d; out = list(ps)
        while len(out) > 1:
            L = math.dist(out[0], out[1])
            if L > left:
                t = left / L; out[0] = (out[0][0] + (out[1][0] - out[0][0]) * t, out[0][1] + (out[1][1] - out[0][1]) * t); return out
            left -= L; out.pop(0)
        return out
    return cut(cut(pts)[::-1])[::-1]

def sample(pts, every):
    out, carry = [], 0.0
    for (u0, v0), (u1, v1) in zip(pts, pts[1:]):
        L = math.hypot(u1 - u0, v1 - v0); t = carry
        while t <= L and L > 0:
            out.append((u0 + (u1 - u0) * t / L, v0 + (v1 - v0) * t / L)); t += every
        carry = t - L
    out.append(pts[-1])
    return out

def sense_spots(P, shore_every=25.0):
    """Close-up spots for the sense critic, from the plan itself: every door and gate, the top and foot of every flight
    (stair cells in connected groups), and points along the shore (water next to walkable ground)."""
    import numpy as np
    from scipy import ndimage
    R2 = math.sqrt(0.5)
    spot = lambda u, v: [round((u + v) * R2 - P.x0, 2), round((v - u) * R2 - P.y0, 2)]
    cell = lambda i, j: [j + 0.5, i + 0.5]
    inward = lambda g: (g[0] - 5 * g[0] / (math.hypot(*g) or 1), g[1] - 5 * g[1] / (math.hypot(*g) or 1))   # out of the gate's reach
    out = [{'pass': 1, 'label': 'doors and gates', 'spots': [spot(*d) for d, _ in P.doors] + [spot(*inward(g)) for g, _ in P.gates]}]
    lab, n = ndimage.label(P.m == 'stairs')
    ends = []
    for k in range(1, n + 1):
        ii, jj = np.nonzero(lab == k)
        if len(ii) < 12: continue
        h = P.h[ii, jj]
        for sel in (h >= h.max() - 0.01, h <= h.min() + 0.01):
            ends.append(cell(ii[sel].mean(), jj[sel].mean()))
    out.append({'pass': 2, 'label': 'tops and feet of flights', 'spots': [[round(a, 2), round(b, 2)] for a, b in ends]})
    walk = np.isin(P.m, [m for m, v in MAT.items() if v[2]]) & ~P.bld
    water = np.isin(P.m, ['water', 'deep'])
    shore = water & ndimage.binary_dilation(walk)
    pts, taken = [], []
    for i, j in zip(*np.nonzero(shore)):
        if all(math.hypot(i - a, j - b) >= shore_every for a, b in taken):
            taken.append((i, j)); pts.append(cell(i, j))
    out.append({'pass': 3, 'label': 'the shore', 'spots': pts})
    return out

def to_room(P, scene):
    """A function from level units (as spot() writes them) to the 3D room's sim units, for a plan traced into `scene`."""
    root = os.path.join(HERE, '..', '..')
    notes = json.load(open(os.path.join(root, 'tools', 'kit', 'scenes', scene + '.scene.json')))['notes']
    m = re.search(r'\(U, V\) = \((-?[\d.]+) \+ 2x, (-?[\d.]+) \+ 2y\)', notes)
    if not m: sys.exit(f'{scene}.scene.json: its notes don\'t say which plan point corner 0 is (a scene traced by trace_plan.py does)')
    U0, V0 = float(m[1]), float(m[2])
    tx, ty = json.load(open(os.path.join(root, 'game', 'content', 'generated', 'rooms', scene + '.room.json')))['toScene']
    R2 = math.sqrt(0.5)
    def f(xy):
        X, Y = xy[0] + P.x0, xy[1] + P.y0   # back to the plan's (U, V), turned 45 degrees
        return [round((X - Y) * R2 - U0 - tx, 2), round((X + Y) * R2 - V0 - ty, 2)]
    return f

if __name__ == '__main__':
    name = sys.argv[1]
    room = sys.argv[sys.argv.index('--room') + 1] if '--room' in sys.argv else None
    every = float(sys.argv[sys.argv.index('--every') + 1]) if '--every' in sys.argv else 14.0
    inset = float(sys.argv[sys.argv.index('--inset') + 1]) if '--inset' in sys.argv else 5.0
    P = load(name); R2 = math.sqrt(0.5)
    if '--sense' in sys.argv:
        out = sense_spots(P)
    else:
        spot = lambda u, v: [round((u + v) * R2 - P.x0, 2), round((v - u) * R2 - P.y0, 2)]
        out = [{'pass': n + 1, 'label': label, 'spots': [spot(u, v) for u, v in sample(trim(pts, inset), every)]}
               for n, (pts, label, _) in enumerate(P.passes)]
    if room:
        f = to_room(P, room)
        for p in out: p['spots'] = [f(xy) for xy in p['spots']]
    print(json.dumps(out))
