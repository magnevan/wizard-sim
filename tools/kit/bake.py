"""Bake a compiled kit scene's static ground data into it, so the game doesn't compute it at every load.

  python tools/kit/bake.py court          # bakes game/packages/client/src/world/kit-court.json in place
  python tools/kit/bake.py court --check  # fails unless the committed bake is what a fresh bake gives

compile.py bakes every scene it writes (main()); this re-bakes a compiled file without compiling it again. The map
editor's live compiles carry no bake, and the client then computes the same things itself.

Adds `bake` to the compiled scene:
  heights: the floors' height grid (KitScene.heightAt, view3d/kit-scene.ts): every 1/4 u over the scene's rectangle,
    (size[0] * 4 + 1) x (size[1] * 4 + 1) points, row-major by y; each the highest floor there (a point on a floor's
    outline is on it). `hs` the floors' heights (m), `runs` run-length pairs [index into hs + 1 (0: no floor), count].
    The walkable pieces (flights, steps, the plaza's disc) are raycast live: their shapes live in the models.
  shore: each body of water's shore field (shoreField in world/kit-water.ts, the same rules ported here), keyed
    '<floor index>:<poly index>': {W, H, r, g}, its two channels as run-length pairs [value, count].
The client checks W and H against its own and computes the field itself when they differ;
game/packages/client/test/kit-bake.test.ts checks the bake against the TypeScript.
why: code/2026-12-05-baked-ground
"""
import json, math, os, sys
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
WORLD = os.path.join(HERE, '..', '..', 'game', 'packages', 'client', 'src', 'world')
STEP = 0.25            # u between height samples (KitScene.heightAt's cache key)
CELL, MAX_D = 0.5, 4   # the shore field's cell (u) and its range (u): kit-water.ts's waterMesh and MAX_D
EPS = 1e-6


def runs(vals):
    """Run-length pairs [v, n, v, n, ...] of a flat integer array."""
    v = np.asarray(vals).ravel()
    if not len(v): return []
    cut = np.flatnonzero(np.diff(v)) + 1
    starts = np.concatenate(([0], cut)); ends = np.concatenate((cut, [len(v)]))
    out = np.empty(len(starts) * 2, dtype=np.int64)
    out[0::2] = v[starts]; out[1::2] = ends - starts
    return out.tolist()


def js_round(x):
    """Math.round: halves up."""
    return np.floor(x + 0.5)


# ---- heights ----
def _ring_inside(ring, X, y):
    """Crossing-number test (kit-water.ts's rule) of points (X, y) against a ring, and whether each lies on its outline."""
    a = np.asarray(ring, dtype=np.float64); b = np.roll(a, -1, axis=0)
    ax, ay, bx, by = a[:, 0], a[:, 1], b[:, 0], b[:, 1]
    cross = (ay > y) != (by > y)
    xi = np.sort((bx[cross] - ax[cross]) * (y - ay[cross]) / (by[cross] - ay[cross]) + ax[cross])
    inside = ((len(xi) - np.searchsorted(xi, X, side='right')) & 1).astype(bool)   # how many crossings lie right of x
    on = np.zeros(len(X), dtype=bool)
    flat = (np.abs(ay - y) < EPS) & (np.abs(by - y) < EPS)
    for x0, x1 in zip(np.minimum(ax[flat], bx[flat]), np.maximum(ax[flat], bx[flat])): on |= (X >= x0 - EPS) & (X <= x1 + EPS)
    touch = ~flat & (np.minimum(ay, by) <= y + EPS) & (np.maximum(ay, by) >= y - EPS)
    for x0, y0, x1, y1 in zip(ax[touch], ay[touch], bx[touch], by[touch]):
        xs = x0 + (x1 - x0) * (y - y0) / (y1 - y0)
        on |= np.abs(X - xs) < EPS
    return inside, on


def bake_heights(r):
    sx, sy = r['size']
    nx, ny = int(round(sx / STEP)) + 1, int(round(sy / STEP)) + 1
    X = np.arange(nx) * STEP
    hs = sorted({f['h'] for f in r['floors']})
    best = np.zeros((ny, nx), dtype=np.int64)   # index into hs + 1, 0 none
    top = np.full((ny, nx), -np.inf)
    for f in r['floors']:
        k = hs.index(f['h']) + 1
        for outer, *holes in f['polys']:
            ys = [p[1] for p in outer]
            j0, j1 = max(0, math.floor(min(ys) / STEP)), min(ny - 1, math.ceil(max(ys) / STEP))
            for j in range(j0, j1 + 1):
                y = j * STEP
                ins, on = _ring_inside(outer, X, y)
                m = ins | on
                for h in holes:
                    hi, ho = _ring_inside(h, X, y)
                    m &= ~hi | ho   # a hole's outline is still floor
                up = m & (f['h'] > top[j])
                best[j][up] = k; top[j][up] = f['h']
    return dict(step=STEP, nx=nx, ny=ny, hs=hs, runs=runs(best))


# ---- the water's shore field (kit-water.ts shoreField, kit-render.ts buildKit's arch faces and fall lips) ----
def on_segs(lst, ax, ay, bx, by):
    for s in lst:
        px, py, qx, qy = s[:4]
        L = math.hypot(qx - px, qy - py); ux, uy = (qx - px) / L, (qy - py) / L
        off = lambda x, y: abs((x - px) * uy - (y - py) * ux)
        at = lambda x, y: (x - px) * ux + (y - py) * uy
        if off(ax, ay) < 0.06 and off(bx, by) < 0.06 and min(at(ax, ay), at(bx, by)) > -0.06 and max(at(ax, ay), at(bx, by)) < L + 0.06: return True
    return False


def _dist(PX, PY, lst):
    d = np.full(PX.shape, float(MAX_D)); X, Y = PX[0], PY[:, 0]
    for ax, ay, bx, by in lst:
        # (only the cells near enough to count: over a whole river, all of them for every bit of shore took minutes)
        i0, i1 = np.searchsorted(X, (min(ax, bx) - MAX_D - CELL, max(ax, bx) + MAX_D + CELL)); j0, j1 = np.searchsorted(Y, (min(ay, by) - MAX_D - CELL, max(ay, by) + MAX_D + CELL))
        near = np.s_[j0:j1, i0:i1]; qx, qy = PX[near], PY[near]
        dx, dy = bx - ax, by - ay; L = dx * dx + dy * dy
        t = np.clip(((qx - ax) * dx + (qy - ay) * dy) / L, 0, 1) if L else np.zeros(qx.shape)
        d[near] = np.minimum(d[near], np.hypot(qx - ax - t * dx, qy - ay - t * dy))
    return d


def shore_field(rings, size, opens_at, lips_at):
    xs = [p[0] for r in rings for p in r]; ys = [p[1] for r in rings for p in r]
    x0, y0, x1, y1 = min(xs) - 0.5, min(ys) - 0.5, max(xs) + 0.5, max(ys) + 0.5
    W, H = max(2, math.ceil((x1 - x0) / CELL) + 1), max(2, math.ceil((y1 - y0) / CELL) + 1)
    on = lambda v, lim: abs(v - lim) < 1e-3
    segs, alls, opens, lips = [], [], [], []
    for r in rings:
        for i in range(len(r)):
            (ax, ay), (bx, by) = r[i][:2], r[(i + 1) % len(r)][:2]
            alls.append((ax, ay, bx, by))
            border = (on(ax, 0) and on(bx, 0)) or (on(ax, size[0]) and on(bx, size[0])) or (on(ay, 0) and on(by, 0)) or (on(ay, size[1]) and on(by, size[1]))
            if on_segs(lips_at, ax, ay, bx, by): lips.append((ax, ay, bx, by)); continue
            if on_segs(opens_at, ax, ay, bx, by): opens.append((ax, ay, bx, by))
            elif not border: segs.append((ax, ay, bx, by))
    PX, PY = np.meshgrid(x0 + np.arange(W) * CELL, y0 + np.arange(H) * CELL)
    inside = np.zeros(PX.shape, dtype=bool)
    for ax, ay, bx, by in alls:
        rows = np.flatnonzero((ay > PY[:, 0]) != (by > PY[:, 0]))
        if len(rows): inside[rows] ^= PX[rows] < (bx - ax) * (PY[rows] - ay) / (by - ay) + ax
    d = _dist(PX, PY, segs)
    cut = np.zeros(PX.shape)
    if lips:
        dl = _dist(PX, PY, lips)
        past = ~inside & (dl < d)
        cut = np.where(inside, 0.5 - 0.5 * np.minimum(1, dl), np.where(past, 0.5 + 0.5 * np.minimum(1, dl), 0))
        inside = inside | past
    if opens:
        inside = inside | (_dist(PX, PY, opens) < d)   # just past an open edge it is still water
    sd = np.where(inside, d, -np.minimum(d, MAX_D))
    R = js_round((0.5 + 0.5 * np.clip(sd / MAX_D, -1, 1)) * 255).astype(np.int64)
    G = js_round(cut * 255).astype(np.int64)
    return dict(W=W, H=H, r=runs(R), g=runs(G))


def bake_shore(r):
    arch_faces, fall_lips = [], []
    for it in r['instances']:
        if it['p'].startswith('arch.'):
            ex, ey = (it.get('nx') or 0) * (it.get('depth') or 0), (it.get('ny') or 0) * (it.get('depth') or 0)
            arch_faces += [[it['x'], it['y'], it['x2'], it['y2']], [it['x'] + ex, it['y'] + ey, it['x2'] + ex, it['y2'] + ey]]
        if it['p'].startswith('fall.') and it.get('pts'):
            for a, b in zip(it['pts'], it['pts'][1:]): fall_lips.append([*a[:2], *b[:2], it['h']])
    out = {}
    for fi, f in enumerate(r['floors']):
        if f['mat'] != 'water': continue
        lips = [l for l in fall_lips if l[4] == f['h']]
        for pi, rings in enumerate(f['polys']):
            out[f'{fi}:{pi}'] = shore_field(rings, r['size'], arch_faces, lips)
    return out


def bake(r):
    """The scene's bake (see the module's docstring), from its compiled dict."""
    return dict(heights=bake_heights(r), shore=bake_shore(r))


def path_of(name):
    return os.path.join(WORLD, f'kit-{name}.json')


def main():
    check = '--check' in sys.argv
    names = [a for a in sys.argv[1:] if not a.startswith('--')]
    bad = 0
    for name in names:
        p = path_of(name)
        r = json.load(open(p, encoding='utf-8'))
        b = bake(r)
        if check:
            if r.get('bake') != b: print(f'{name}: the bake is stale (python tools/kit/bake.py {name})'); bad += 1
            else: print(f'{name}: bake ok')
            continue
        r['bake'] = b
        json.dump(r, open(p, 'w', encoding='utf-8'), separators=(',', ':'))
        print(f'{name}: baked -> {os.path.relpath(p)}')
    sys.exit(1 if bad else 0)


if __name__ == '__main__':
    main()
