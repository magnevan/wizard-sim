"""Roundels: the library of round glyphs set in a road's paving (#254), each a mosaic of cut stones laid among the road's own.

A scene places one with `{"kind": "roundel", "id", "design": "compass", "at": [x, y], "size"?: u across, "turn"?: degrees
clockwise}`; compile.py checks it and tess_layout.py cuts its circle out of the paving and lays stones() in it, so the
road's stones stop at its ring. The renderer needs nothing of its own: these are paving stones, each with a colour of
stone by its kind `k` (KINDS; kit-stones.ts INLAY_COLORS). Free of Pillow and scipy, so the compiler and CI can read it.

A design is a function that returns its shapes, the topmost first, in a circle of radius FIELD round (0, 0) with y down
(south) as in a scene: `(polygon, kind)`. A shape hides what's under it. Shapes are cut into stones of at most MAXV
corners by themselves; what's left of the circle is laid as the design's `field`, and the ring goes round it. A cell of
0.5 u can hold 8 stones at most (kit-stones.ts CANDS), so keep points from meeting at the middle: put a boss there.

  python tools/kit/roundels.py out.png    # a sheet of every design, flat (needs Pillow)
"""
import math

from shapely.affinity import rotate, scale, translate
from shapely.geometry import MultiPolygon, Point, Polygon, box
from shapely.ops import unary_union

MAXV = 12            # the most corners a stone may have (kit-stones.ts MAXV)
JOINT, ROUND = 0.022, 0.012   # u: the joint between its stones, and how far their corners are rounded (cut finer than a road's)
CANDS = 8            # the most stones a half-unit cell of the renderer's grid holds (kit-stones.ts CANDS)
RING = 0.14          # the ring's width, as a share of the radius
FIELD = 1 - RING     # the design's circle inside the ring
SIZE = 5.6           # u across, when a scene doesn't say
# the stones by name -> their kind k (1 and 2 are the bands' and medallions': tess_layout.py inlays())
KINDS = {'cream': 3, 'honey': 4, 'teal': 5, 'slate': 6, 'clay': 7, 'lapis': 8, 'gold': 9, 'pale': 10}


def _at(r, deg):
    """The point r out from the middle, deg clockwise from north."""
    a = math.radians(deg); return (r * math.sin(a), -r * math.cos(a))


def _disc(r, n=32, c=(0, 0)): return Point(c).buffer(r, n // 4)


def _boss(r, c=(0, 0)):
    """A round stone laid whole: a disc of as many corners as one stone may have."""
    return Polygon([(c[0] + x, c[1] + y) for x, y in (_at(r, 360 * (i + 0.5) / MAXV) for i in range(MAXV))])


def _annulus(r0, r1): return _disc(r1, 48).difference(_disc(r0, 48))


def _sector(r, a0, a1):
    n = max(2, int(abs(a1 - a0) / 10))
    return Polygon([(0, 0)] + [_at(r, a0 + (a1 - a0) * i / n) for i in range(n + 1)])


def _point(deg, tip, waist, half):
    """A star's point toward deg: its two facets (the lit west half, the shaded one), waist out at its shoulders."""
    t, l, r = _at(tip, deg), _at(waist, deg - half), _at(waist, deg + half)
    return Polygon([(0, 0), l, t]), Polygon([(0, 0), t, r])


def _star(n, tip, waist, light, shade, turn=0.0):
    out = []
    for i in range(n):
        d = turn + 360 * i / n; a, b = _point(d, tip, waist, 180 / n)
        out += [(a, light), (b, shade)]
    return out


def _leaf(length, width, light, shade, base, deg):
    """A leaf from base toward deg, its two halves either side of the midrib."""
    n = 6; side = [(width * math.sin(math.pi * (i / n) ** 0.8), -length * i / n) for i in range(n + 1)]
    out = []
    for s, k in ((-1, light), (1, shade)):
        out.append((translate(rotate(Polygon([(s * x, y) for x, y in side]), deg, origin=(0, 0)), *base), k))
    return out


def compass():
    """The way-finder: an eight-point rose, its cardinal points long, on teal so it shows on a sandy road in golden light.
    For crossroads and forks."""
    return ([(_boss(0.15), 'honey')] + _star(4, 0.84, 0.23, 'cream', 'honey')
            + [(unary_union(_point(d, 0.56, 0.22, 45)), 'honey') for d in (45, 135, 225, 315)])


def sun():
    """Eight rays round a disc: the start court, a hall's door, any place of welcome."""
    rays = [(Polygon([_at(0.42, d - 13), _at(0.8, d), _at(0.42, d + 13)]), 'cream') for d in range(0, 360, 45)]
    return [(_boss(0.24), 'cream'), (_disc(0.38), 'honey')] + rays


def moon():
    """A crescent holding a star, on slate: the library, the observatory, a night garden."""
    crescent = _disc(0.62, 64).difference(_disc(0.5, 64, (0.2, -0.06)))
    at = (0.24, -0.06)
    star = [(translate(unary_union(_point(d, 0.38, 0.14, 45)), *at), k) for d, k in ((0, 'cream'), (90, 'honey'), (180, 'cream'), (270, 'honey'))]
    return star + [(crescent, 'cream')]


def star():
    """The academy's eight-point star (two squares crossed), as on its pipes and banners. Anywhere in the academy."""
    s = 0.56; a = box(-s, -s, s, s); b = rotate(a, 45, origin=(0, 0)); inner = a.intersection(b)
    return ([(_boss(0.2), 'honey')] + _star(4, 0.52, 0.24, 'cream', 'honey') + [(inner, 'teal'), (unary_union([a, b]), 'cream')])


def leaf():
    """A sprig of three leaves in a teal ground: Life's, for the infirmary and its gardens."""
    stem = Polygon([(-0.04, 0.72), (0.04, 0.72), (0.035, 0.42), (-0.035, 0.42)])
    side = [(unary_union([p for p, _ in _leaf(0.62, 0.17, 'cream', 'cream', (0.03 * s, 0.44), 62 * s)]).buffer(0), 'cream') for s in (-1, 1)]
    return (_leaf(0.95, 0.21, 'cream', 'honey', (0, 0.24), 0) + side + [(stem, 'honey')])


def flame():
    """A flame in three tongues on slate: Fire's, for the battery and the forges."""
    outer = Polygon([(0, 0.68), (-0.3, 0.6), (-0.5, 0.32), (-0.46, 0.0), (-0.3, -0.2), (-0.24, 0.02), (-0.1, -0.3), (0.06, -0.76),
                     (0.16, -0.4), (0.3, -0.16), (0.38, -0.34), (0.52, 0.06), (0.48, 0.36), (0.3, 0.6)])
    mid = Polygon([(0, 0.6), (-0.24, 0.48), (-0.3, 0.24), (-0.14, 0.04), (0.02, -0.3), (0.12, 0.0), (0.28, 0.14), (0.28, 0.42), (0.2, 0.54)])
    core = Polygon([(0, 0.54), (-0.13, 0.4), (-0.1, 0.24), (0.02, 0.04), (0.13, 0.26), (0.13, 0.42)])
    return [(core, 'cream'), (mid, 'honey'), (outer, 'clay')]


def blades():
    """Two crossed swords: the drill yard, the armoury, a training ground."""
    out = []
    for s in (-1, 1):
        blade = [(Polygon([(-0.085, 0.24), (-0.085, -0.6), (0, -0.78), (0.085, -0.6), (0.085, 0.24)]), 'cream')]
        hilt = [(box(-0.22, 0.24, 0.22, 0.33), 'honey'), (box(-0.055, 0.33, 0.055, 0.56), 'clay'), (_boss(0.1, (0, 0.62)), 'honey')]
        out += [(rotate(p, 45 * s, origin=(0, 0)), k) for p, k in blade + hilt]
    return out


def _wreath(r0, r1, n, kind):
    """A band round the middle from r0 to r1, in n stones."""
    a = _annulus(r0, r1); return [(a.intersection(_sector(2, 360 * (i - 0.5) / n, 360 * (i + 0.5) / n)), kind) for i in range(n)]   # (a stone, not a joint, at each quarter)


def _diamond(r, h, w, deg):
    """A lozenge standing at r toward deg, h long outward and w wide."""
    return rotate(Polygon([(0, -r - h / 2), (w / 2, -r), (0, -r + h / 2), (-w / 2, -r)]), deg, origin=(0, 0))


def honours():
    """The graduates' star: eight long points of pale stone and lapis on a pale floor, in a lapis band with a lozenge at
    each quarter. Big (12 u or more across): the middle of a court where people gather round it. One in the academy."""
    out = [(_boss(0.1), 'gold')]
    for d in range(0, 360, 90):
        out += [(_diamond(0.845, 0.08, 0.07, d), 'lapis'), (_diamond(0.845, 0.19, 0.17, d), 'cream')]
    for d in range(45, 360, 90): out += [(_diamond(0.835, 0.13, 0.10, d), 'gold')]
    for d in range(0, 360, 45):   # a pair of leaves of pale stone each side of every lozenge
        for s in (-1, 1):
            c = d + s * (15.5 if d % 90 == 0 else 13)
            out.append((Polygon([_at(0.765, c - s * 6), _at(0.83, c - s * 1.5), _at(0.905, c + s * 6), _at(0.80, c + s * 4.5)]), 'cream'))
    out += _star(4, 0.665, 0.215, 'cream', 'lapis') + _star(4, 0.57, 0.28, 'cream', 'lapis', 45)
    return out + _wreath(0.70, 0.735, 24, 'gold') + _wreath(0.735, 1, 32, 'lapis')


# every design (what each is for: its function above): its shapes, the stone of its ground and of its ring, how many sectors the ground is cut in
# (from north, or half a sector before it with phase 0.5, the default) and how much of its middle isn't; `ring_w` its ring's own width (a share of
# the radius), `rows` the radii its ground is cut at as well, `segs` the ring's stones, `size` its own size when a scene doesn't say
DESIGNS = {
    'compass': dict(draw=compass, field='teal', ring='cream', cuts=8, middle=0, phase=0),
    'sun': dict(draw=sun, field='clay', ring='honey', cuts=8, middle=0, phase=0),
    'moon': dict(draw=moon, field='slate', ring='honey', cuts=4, middle=0),
    'star': dict(draw=star, field='slate', ring='honey', cuts=8, middle=0),
    'leaf': dict(draw=leaf, field='teal', ring='honey', cuts=4, middle=0),
    'flame': dict(draw=flame, field='slate', ring='clay', cuts=8, middle=0),
    'honours': dict(draw=honours, field='pale', ring='gold', cuts=24, middle=0, ring_w=0.045, rows=(0.45,), segs=32, size=12.8),
    'blades': dict(draw=blades, field='slate', ring='honey', cuts=8, middle=0.6),
}


def size_of(design): return DESIGNS[design].get('size', SIZE)


def _polys(g): return [p for p in getattr(g, 'geoms', [g]) if p.geom_type == 'Polygon' and not p.is_empty]


def _cut(g, depth=0, tol=0.006):
    """g as whole stones: no holes, at most MAXV corners, halved across its longer side until so."""
    out = []
    for p in _polys(g):
        s = p.simplify(tol)
        if s.geom_type == 'Polygon' and not s.interiors and len(s.exterior.coords) - 1 <= MAXV: out.append(s); continue
        if depth > 6: continue
        x0, y0, x1, y1 = p.bounds; mx, my = (x0 + x1) / 2, (y0 + y1) / 2
        for half in ((box(x0, y0, mx, y1), box(mx, y0, x1, y1)) if x1 - x0 > y1 - y0 else (box(x0, y0, x1, my), box(x0, my, x1, y1))):
            out += _cut(p.intersection(half), depth + 1, tol)
    return out


def mosaic(design):
    """The design's stones in its unit circle: [(polygon, kind name)], none over another."""
    D = DESIGNS[design]; tol = 0.006 * SIZE / size_of(design); out = []; over = Polygon(); inner = 1 - D.get('ring_w', RING); field = _disc(inner, 48)
    for g, k in D['draw']():
        g = g.buffer(0).intersection(field); seen = g.difference(over); over = over.union(g)
        out += [(p, k) for p in _cut(seen, tol=tol) if p.area > 4e-4]
    # the ground: sectors round a middle (`middle`, its radius) left in a few big stones, so no fan of slivers meets there
    n = D['cuts']; ground = field.difference(over); mid = _disc(D['middle'], 48)
    parts = [ground.intersection(mid)] + [ground.difference(mid).intersection(_sector(2, 360 * (i - D.get('phase', 0.5)) / n, 360 * (i + 1 - D.get('phase', 0.5)) / n)) for i in range(n)]
    if D.get('rows'):
        rows = (0, *D['rows'], 1); parts = [q.intersection(_annulus(a, b) if a else _disc(b, 48)) for q in parts for a, b in zip(rows, rows[1:])]
    for part in parts: out += [(p, D['field']) for p in _cut(part, tol=tol) if p.area > 1e-3]
    ring = _annulus(inner, 1); m = D.get('segs', 16)
    for i in range(m): out += [(p, D['ring']) for p in _cut(ring.intersection(_sector(2, 360 * i / m, 360 * (i + 1) / m)), tol=tol)]
    return out


def circle(r):
    """The ground a roundel takes (cut out of the paving), a joint wider than its ring."""
    return _disc(r.get('size', SIZE) / 2 + JOINT, 48, (r['x'], r['y']))


def stones(m, h, r):
    """The laid stones of roundel r ({design, x, y, size, turn}, u) in a floor of material m at h, as tess_layout.py writes them."""
    R = r.get('size', SIZE) / 2; out = []
    for p, kind in mosaic(r['design']):
        g = translate(rotate(scale(p, R, R, origin=(0, 0)), r.get('turn', 0), origin=(0, 0)), r['x'], r['y'])
        for core in _polys(g.buffer(-(JOINT / 2 + ROUND), join_style=2)):
            q = next((c for t in (0.004, 0.012, 0.03) if len(c := list(core.simplify(t).exterior.coords)[:-1]) <= MAXV), [])
            if not 3 <= len(q) <= MAXV or core.area < 0.002: continue
            # its grain runs along its longer side
            b = list(g.minimum_rotated_rectangle.exterior.coords)
            e = sorted(((b[i + 1][0] - b[i][0], b[i + 1][1] - b[i][1]) for i in range(2)), key=lambda v: -math.hypot(*v))
            c = Polygon(b).centroid   # (the grain is laid from here to the stone's half-sizes: off its middle it smears)
            out.append(dict(m=m, h=h, q=[[round(x, 3), round(y, 3)] for x, y in q], r=ROUND, c=[round(c.x, 3), round(c.y, 3)],
                            t=round(math.atan2(e[0][1], e[0][0]), 3), a=round(math.hypot(*e[0]) / 2, 3), b=round(max(0.05, math.hypot(*e[1]) / 2), 3), w=0.0, k=KINDS[kind]))
    return out


def crowded(st, cell=0.5):
    """The most stones any half-unit cell must list, at the worst place the grid can fall. kit-stones.ts lists a roundel's
    stone only in the cells its outline comes near (cellNear), and drops those over CANDS."""
    worst = 0; P = [Polygon(s['q']) for s in st]; sub = cell / 3; reach = sub * math.sqrt(0.5) + ROUND + 0.06
    for ox in (0, 0.125, 0.25, 0.375):
        for oy in (0, 0.125, 0.25, 0.375):
            n = {}
            for p in P:
                x0, y0, x1, y1 = p.bounds
                for y in range(math.floor((y0 - oy - 0.1) / cell), math.floor((y1 - oy + 0.1) / cell) + 1):
                    for x in range(math.floor((x0 - ox - 0.1) / cell), math.floor((x1 - ox + 0.1) / cell) + 1):
                        if any(p.distance(Point(x * cell + ox + (i + 0.5) * sub, y * cell + oy + (j + 0.5) * sub)) <= reach for i in range(3) for j in range(3)): n[x, y] = n.get((x, y), 0) + 1
            worst = max(worst, max(n.values()))
    return worst


if __name__ == '__main__':
    import sys
    from PIL import Image, ImageDraw
    COL = {'lapis': (46, 55, 98), 'gold': (206, 156, 70), 'pale': (180, 160, 128), 'cream': (226, 212, 184), 'honey': (172, 130, 84), 'teal': (92, 120, 108), 'slate': (96, 93, 102), 'clay': (154, 96, 76)}
    W = 420; im = Image.new('RGB', (W * len(DESIGNS), W), (150, 136, 120)); d = ImageDraw.Draw(im); back = {v: k for k, v in KINDS.items()}
    for i, name in enumerate(DESIGNS):
        z = size_of(name); st = stones('x', 0, dict(design=name, x=0, y=0, size=z))
        s = W * 0.46 / (z / 2)
        for t in st: d.polygon([(W * (i + 0.5) + x * s, W / 2 + y * s) for x, y in t['q']], fill=COL[back[t['k']]])
        zs = (4, 5, 6) if z == SIZE else (z - 2, z, z + 2)
        print(name, len(st), 'stones, at most', [crowded(stones('x', 0, dict(design=name, x=0, y=0, size=q))) for q in zs], 'in a cell at', *zs, 'u')
    im.save(sys.argv[1])
