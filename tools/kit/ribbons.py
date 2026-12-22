"""Ribbons: a walk drawn in a paved floor by two inlaid bands, a row of lapis between two thin rows of gilt stone, with
the floor's own paving between them. It says "this way" from a place's middle to its way out.

A scene places one with `{"kind": "ribbon", "id", "pts": [[x, y], ...] corners, "w"?: u between the bands, "r"?: u, the
radius its corners are turned with}`; compile.py checks it and tess_layout.py cuts its bands out of the paving and lays
stones() in them, as it does a roundel's circle. They are paving stones of a roundel's kinds (roundels.py KINDS), so the
renderer needs nothing of its own. A ribbon stops at any roundel's ring: run its line into the circle.
Free of Pillow and scipy, so the compiler and CI can read it.
"""
import math

from shapely.geometry import LineString, Point, Polygon
from shapely.ops import unary_union

from roundels import JOINT, KINDS, MAXV, ROUND, _polys

W, R = 4.6, 12.0                      # u between the bands, and the radius of a turn, when a scene doesn't say
ROWS = ((0.15, 'gold', 1.5), (0.5, 'lapis', 0.75), (0.15, 'gold', 1.5))   # a band's rows from its outside in: width u, stone, stones' length u
BAND = sum(w for w, _, _ in ROWS)


def line(r):
    """The walk's middle line, its corners rounded to radius r (less where a leg is too short for it)."""
    P = [tuple(p) for p in r['pts']]; rad = r.get('r', R); out = [P[0]]
    for a, b, c in zip(P, P[1:], P[2:]):
        ua, uc = [((q[0] - b[0]) / math.dist(q, b), (q[1] - b[1]) / math.dist(q, b)) for q in (a, c)]
        half = math.acos(max(-1.0, min(1.0, ua[0] * uc[0] + ua[1] * uc[1]))) / 2
        if half > math.pi / 2 - 0.02 or half < 0.05: out.append(b); continue
        cut = min(rad / math.tan(half), math.dist(a, b) * 0.499 if a != P[0] else math.dist(a, b), math.dist(b, c) * 0.499 if c != P[-1] else math.dist(b, c))
        q = cut * math.tan(half); mid = ((ua[0] + uc[0]), (ua[1] + uc[1])); k = math.hypot(*mid); d = q / math.sin(half)
        o = (b[0] + mid[0] / k * d, b[1] + mid[1] / k * d)
        p0, p1 = (b[0] + ua[0] * cut, b[1] + ua[1] * cut), (b[0] + uc[0] * cut, b[1] + uc[1] * cut)
        a0 = math.atan2(p0[1] - o[1], p0[0] - o[0]); da = (math.atan2(p1[1] - o[1], p1[0] - o[0]) - a0 + math.pi) % (2 * math.pi) - math.pi
        n = max(2, math.ceil(abs(da) * q / 0.5))
        out += [(o[0] + q * math.cos(a0 + da * i / n), o[1] + q * math.sin(a0 + da * i / n)) for i in range(n + 1)]
    return LineString(out + [P[-1]])


def _strip(ln, at, w):
    """The strip w wide whose middle runs `at` u left of ln (right when negative)."""
    return ln.offset_curve(at).buffer(w / 2 + JOINT / 2, cap_style=2, join_style=2)


def bands(r):
    """The ground its two bands take."""
    ln, at = line(r), (r.get('w', W) + BAND) / 2
    return unary_union([_strip(ln, s * at, BAND) for s in (-1, 1)])


def _rows(r):
    """(the line a row's stones run along, its width, stone, stones' length), for each row of both bands."""
    ln = line(r)
    for s in (-1, 1):
        at = r.get('w', W) / 2 + BAND
        for rw, kind, long in ROWS:
            yield ln.offset_curve(s * (at - rw / 2)), rw, kind, long
            at -= rw


def too_tight(r):
    """Does it turn so tightly, for its width, that a row on the inside folds up or breaks?"""
    return any(q.geom_type != 'LineString' or q.length < 0.1 for q, _, _, _ in _rows(r))


def stones(m, h, r, keep_off=None):
    """The laid stones of ribbon r ({pts, w, r}, u) in a floor of material m at h, none over `keep_off` (the roundels)."""
    out = []
    for row, rw, kind, long in _rows(r):
        n = max(1, round(row.length / long)); step = row.length / n
        for i in range(n):
            # cut across the walk at both ends, following the bend between
            ts = [step * (i + k / 3) for k in range(4)]; side = [[], []]
            for t in ts:
                p, a, b = row.interpolate(t), row.interpolate(max(0, t - 0.05)), row.interpolate(min(row.length, t + 0.05))
                dx, dy = b.x - a.x, b.y - a.y; k = math.hypot(dx, dy); nx, ny = -dy / k * rw / 2, dx / k * rw / 2
                side[0].append((p.x + nx, p.y + ny)); side[1].append((p.x - nx, p.y - ny))
            g = Polygon(side[0] + side[1][::-1])
            if keep_off is not None: g = g.difference(keep_off)
            for part in _polys(g):
                for core in _polys(part.buffer(-(JOINT / 2 + ROUND), join_style=2)):
                    q = next((c for t in (0.002, 0.01, 0.03) if len(c := list(core.simplify(t).exterior.coords)[:-1]) <= MAXV), [])
                    if len(q) < 3 or core.area < 0.01: continue
                    a, b = row.interpolate(ts[0]), row.interpolate(ts[-1]); c = part.centroid
                    out.append(dict(m=m, h=h, q=[[round(x, 3), round(y, 3)] for x, y in q], r=ROUND, c=[round(c.x, 3), round(c.y, 3)],
                                    t=round(math.atan2(b.y - a.y, b.x - a.x), 3), a=round(step / 2, 3), b=round(rw / 2, 3), w=0.0, k=KINDS[kind]))
    return out
