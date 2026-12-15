"""usage: python tools/opening-paper-map/walk_check.py [--json out.json] [--paths out.json [--every 22]]

Walks the paper map's seven walks (make.py WALKS) through the grey walk as built (the room
game/content/generated/rooms/district.room.json) and says, for each, whether it can be walked and how long it
really is next to the sheet's figure. Each leg between two of a walk's drawn points is the shortest path on the
room's walk grid: rock and void cells are out, and every rock wall (cliff edges included) is widened by
a wizard's radius plus the wall's half-thickness, as check.mjs does. A height change can only be crossed where a
flight was built.

What it prints, walk by walk: the sheet's length, the walked length, the seconds at walkSpeed, and every leg that
is broken (no path), or a detour (more than DETOUR times its straight line and 15 u longer), with the leg's
points so it can be found on the sheet. A drawn point that is not on walkable ground is moved to the nearest one
within SNAP u, and the move is reported.

With --paths, each walk's shortest path is written as sim-unit points about every `--every` u (default 22) along
it, start and end included: {walk: {name, length, points: [[x, y], ...]}}. game/scripts/walk-film.mjs films them.

The grid is 0.5 u; with 16 neighbours a path over open ground is at most about 3% longer than the straight line.
"""
import json, math, os, sys
import numpy as np
from scipy.sparse import csr_matrix
from scipy.sparse.csgraph import dijkstra

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import make as M   # noqa: E402  (the sheet: WALKS, SPEED, SCREEN)

ROOM = os.path.join(HERE, '..', '..', 'game', 'content', 'generated', 'rooms', 'district.room.json')
CELL = 0.5
PAD = 0.25 + 0.45              # STRUCT.wallThickness + BODY.wizardRadius (check.mjs SIM)
SHEET_TO_SIM = (-63, 67)       # a sheet point (x, y) is the sim point (x - 63, y + 67): scene (x + 310, y + 300) - toScene
SNAP = 6.0
DETOUR = 1.35


def load_grid():
    room = json.load(open(ROOM, encoding='utf-8'))['room']
    gw, gh = round(room['w'] / CELL), round(room['h'] / CELL)
    hw, hh = room['w'] / 2, room['h'] / 2
    blocked = np.array([[c == '#' for c in row] for row in room['terrain']], dtype=bool)
    assert blocked.shape == (gh, gw), blocked.shape
    xs = -hw + (np.arange(gw) + 0.5) * CELL
    ys = -hh + (np.arange(gh) + 0.5) * CELL
    for x1, y1, x2, y2 in room['rock'] + room['propRock']:
        i0 = max(0, int((min(x1, x2) - PAD + hw) / CELL) - 1); i1 = min(gw - 1, int((max(x1, x2) + PAD + hw) / CELL) + 1)
        j0 = max(0, int((min(y1, y2) - PAD + hh) / CELL) - 1); j1 = min(gh - 1, int((max(y1, y2) + PAD + hh) / CELL) + 1)
        px, py = np.meshgrid(xs[i0:i1 + 1], ys[j0:j1 + 1])
        dx, dy = x2 - x1, y2 - y1; L = dx * dx + dy * dy
        t = np.zeros_like(px) if L == 0 else np.clip(((px - x1) * dx + (py - y1) * dy) / L, 0, 1)
        d = np.hypot(px - x1 - t * dx, py - y1 - t * dy)
        blocked[j0:j1 + 1, i0:i1 + 1] |= d < PAD
    return blocked, hw, hh


def build_graph(blocked):
    gh, gw = blocked.shape
    free = ~blocked
    idx = -np.ones(blocked.shape, dtype=np.int64)
    idx[free] = np.arange(free.sum())
    rows, cols, wts = [], [], []
    steps = [(1, 0), (0, 1), (1, 1), (1, -1), (2, 1), (1, 2), (2, -1), (1, -2)]
    for dx, dy in steps:
        # every pair (a, b) with b = a + (dx, dy), both free; a knight's move also needs the two cells it passes free
        ys0, ys1 = max(0, -dy), gh - max(0, dy)
        xs0, xs1 = 0, gw - dx
        a = free[ys0:ys1, xs0:xs1]
        b = free[ys0 + dy:ys1 + dy, xs0 + dx:xs1 + dx]
        ok = a & b
        if abs(dx) + abs(dy) == 2 and dx and dy:          # a diagonal: no cutting a corner between two blocked cells
            ok &= free[ys0:ys1, xs0 + dx:xs1 + dx] | free[ys0 + dy:ys1 + dy, xs0:xs1]
        if abs(dx) + abs(dy) == 3:                          # a knight's move: the two cells its line crosses
            sh = lambda mx, my: free[ys0 + my:ys1 + my, xs0 + mx:xs1 + mx]
            if abs(dx) == 2: ok &= sh(1, 0) & sh(1, dy)
            else: ok &= sh(0, int(np.sign(dy))) & sh(dx, int(np.sign(dy)))
        ia = idx[ys0:ys1, xs0:xs1][ok]; ib = idx[ys0 + dy:ys1 + dy, xs0 + dx:xs1 + dx][ok]
        w = math.hypot(dx, dy) * CELL
        rows += [ia, ib]; cols += [ib, ia]; wts += [np.full(ia.size, w), np.full(ia.size, w)]
    n = int(free.sum())
    g = csr_matrix((np.concatenate(wts), (np.concatenate(rows), np.concatenate(cols))), shape=(n, n))
    return g, idx


def main():
    blocked, hw, hh = load_grid()
    g, idx = build_graph(blocked)
    gh, gw = blocked.shape

    def node(p):
        """A sheet point's graph node, moved to the nearest walkable cell within SNAP u; (node, moved by u)."""
        x, y = p[0] + SHEET_TO_SIM[0], p[1] + SHEET_TO_SIM[1]
        ci, cj = int((x + hw) / CELL), int((y + hh) / CELL)
        r = int(SNAP / CELL)
        best = None
        for j in range(max(0, cj - r), min(gh, cj + r + 1)):
            for i in range(max(0, ci - r), min(gw, ci + r + 1)):
                if idx[j, i] < 0: continue
                d = math.hypot(i - ci, j - cj) * CELL
                if d <= SNAP and (best is None or d < best[1]): best = (int(idx[j, i]), d)
        return best

    want_paths = '--paths' in sys.argv
    every = float(sys.argv[sys.argv.index('--every') + 1]) if '--every' in sys.argv else 22.0
    cell_of = np.argwhere(idx >= 0)            # a node's (j, i), in node order (idx counts free cells row by row)

    def node_xy(n):
        j, i = cell_of[n]
        return (-hw + (i + 0.5) * CELL, -hh + (j + 0.5) * CELL)

    def trace(na, nb):
        """The shortest path's nodes from na to nb, as sim points."""
        _, pred = dijkstra(g, indices=na, return_predecessors=True)
        out, n = [], nb
        while n >= 0 and n != na: out.append(node_xy(n)); n = pred[n]
        out.append(node_xy(na))
        return out[::-1]

    def resample(line, step):
        """Points every `step` u along a polyline, its start and end included."""
        out, done, nxt = [line[0]], 0.0, step
        for (x0, y0), (x1, y1) in zip(line, line[1:]):
            seg = math.hypot(x1 - x0, y1 - y0)
            while seg and nxt <= done + seg:
                t = (nxt - done) / seg
                out.append((x0 + (x1 - x0) * t, y0 + (y1 - y0) * t)); nxt += step
            done += seg
        if done - (nxt - step) > step * 0.3: out.append(line[-1])
        else: out[-1] = line[-1]
        return [[round(x, 2), round(y, 2)] for x, y in out]

    paths = {}
    report, total_sheet, total_walk = [], 0.0, 0.0
    for wid, name, parts, _ in M.WALKS:
        pts = []
        for p, _old in parts:
            for q in p:
                if not pts or pts[-1] != q: pts.append(q)
        sheet = sum(M.length(p) for p, _ in parts)
        walked, legs, broken = 0.0, [], False
        nodes = [node(p) for p in pts]
        line = []
        for k in range(len(pts) - 1):
            a, b, na, nb = pts[k], pts[k + 1], nodes[k], nodes[k + 1]
            leg = {'from': list(a), 'to': list(b), 'straight': round(M.dist(a, b), 1)}
            for end, nd in (('from', na), ('to', nb)):
                if nd is None: leg[end + '_off'] = f'not within {SNAP:g} u of walkable ground'
                elif nd[1] > 0.75: leg[end + '_moved'] = round(nd[1], 1)
            if na is None or nb is None:
                leg['path'] = None; broken = True
            else:
                limit = max(60.0, 4 * M.dist(a, b))
                d = dijkstra(g, indices=na[0], limit=limit)[nb[0]]
                if not np.isfinite(d):
                    d = dijkstra(g, indices=na[0])[nb[0]]     # beyond the limit: a long way round, or none
                leg['path'] = None if not np.isfinite(d) else round(float(d), 1)
                if leg['path'] is None: broken = True
                else:
                    walked += leg['path']
                    if want_paths: line += trace(na[0], nb[0])[1 if line else 0:]
            legs.append(leg)
        total_sheet += sheet; total_walk += walked
        if want_paths and not broken:
            paths[wid] = {'name': name, 'length': round(walked), 'points': resample(line, every)}
        report.append({'walk': wid, 'name': name, 'sheet': round(sheet), 'walked': None if broken else round(walked), 'legs': legs})

    print(f'{"walk":5}{"sheet":>8}{"walked":>8}{"s":>6}   ')
    for r in report:
        w = '  -' if r['walked'] is None else f"{r['walked']:>8}"
        sec = '' if r['walked'] is None else f"{r['walked'] / M.SPEED:>6.0f}"
        print(f"{r['walk']:5}{r['sheet']:>8}{w:>8}{sec}   {r['name']}{'   BROKEN' if r['walked'] is None else ''}")
        for leg in r['legs']:
            notes = []
            if leg['path'] is None: notes.append('no path')
            elif leg['path'] > DETOUR * leg['straight'] and leg['path'] - leg['straight'] > 15:
                notes.append(f"detour: {leg['path']:.0f} u for a {leg['straight']:.0f} u line")
            for end in ('from', 'to'):
                if end + '_off' in leg: notes.append(f"{end} point {leg[end + '_off']}")
                elif end + '_moved' in leg and leg[end + '_moved'] > 2: notes.append(f"{end} point moved {leg[end + '_moved']} u to walkable ground")
            if notes: print(f"       {tuple(leg['from'])} -> {tuple(leg['to'])}: {'; '.join(notes)}")
    ok = all(r['walked'] is not None for r in report)
    print(f"all {'seven' if len(report) == 7 else len(report)}: sheet {total_sheet:.0f} u, "
          + (f"walked {total_walk:.0f} u, {total_walk / M.SPEED / 60:.1f} min" if ok else 'not every walk can be walked'))
    if '--json' in sys.argv:
        out = sys.argv[sys.argv.index('--json') + 1]
        json.dump(report, open(out, 'w', encoding='utf-8'), indent=1)
    if want_paths:
        out = sys.argv[sys.argv.index('--paths') + 1]
        json.dump(paths, open(out, 'w', encoding='utf-8'), indent=1)
        counts = ', '.join(f"{k} {len(v['points'])}" for k, v in paths.items())
        print(f'paths (points per walk): {counts} -> {out}')
    return 0 if ok else 1


if __name__ == '__main__':
    sys.exit(main())
