"""Lays a compiled scene's stone floors stone by stone (the settled pattern, version E of
docs/explorations/2026-11-24-road-stones.md), for the renderer to paint live in its ground shader.

  python tools/kit/tess_layout.py [court] [--force]

compile.py runs it after every compile; it lays again only when the laid floors or the pattern's code changed.

Reads game/packages/client/src/world/kit-<scene>.json (compile.py's output) and writes
game/content/generated/layouts/<scene>-stones.json:
  {"fp": fingerprint, "v": 1, "mats": {mat: how its stones are painted (tess_proof.LAY)}, "stones": [{"m": mat, "h": metres, "q": [[x, y], ...], "r": u, "c": [x, y], "t": radians, "a": u, "b": u}]}
Each stone's outline is q drawn out by r with round corners (its cut drawn in by half a joint plus r, so the shader
gets exact rounded corners as distance to q minus r); c, t, a, b are its middle, row direction and half-sizes, for its
grain; a band or medallion stone of an inlay has its kind k (1 dressed stone, 2 a medallion's boss: inlays(), below);
a weathered stone also has its wear w, and a missing one (a hole, x: 1) has no outline (WEAR, below). Every floor of a laid material (tess_proof.LAY: road, cobble, weathered) is laid per height and per connected piece, so a
step between two terraces is an edge the rows follow, and paving beside a road stops at the kerb's back. A building
(a set piece kit.json marks "paving": "edge") is an edge too: its floor is laid up to the base of its model
(model_base.py), drawn in by INSET so the stones run a little under its walls, never under the whole building.
The pattern's code is tess_proof.py's (rows from the edges, relaxed along a direction field, borders straightened).
"""
import hashlib, json, os, sys, time
import numpy as np
import shapely
from shapely.geometry import LineString, Point, Polygon
from shapely.ops import unary_union

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
args = sys.argv[1:]
scene = args[0] if args and not args[0].startswith('--') else 'court'
sys.argv = [sys.argv[0], os.devnull]              # (tess_proof reads its options from the command line at import)
import tess_proof as T                             # noqa: E402
import model_base                                  # noqa: E402
import stone_styles                                # noqa: E402
import ribbons                                     # noqa: E402
import roundels                                    # noqa: E402
from paving_edges import FRAYING, LAWNS, bare_edge, kept, lawn_edge   # noqa: E402  (where paving meets lawn, and which edges fray)

ROOT = os.path.join(HERE, '..', '..')
OUT_DIR = os.path.join(ROOT, 'game', 'content', 'generated', 'layouts')
# the styles of old paving (stone_styles.py), laid as weathered is
for _m, _s in stone_styles.STYLES.items(): T.LAY.setdefault(_m, _s['lay'])
LAID = stone_styles.LAID
# Weathered materials (old paving going back to the garden; the shader's half is kit-stones.ts WEATHERED): each stone
# gets a wear w (0 to 1) from how near it lies to where the paving meets lawn (within `edge` u) and soft noise, and is
# left out with a chance growing with w, so the paving breaks up into the lawn; in patches of trodden earth (noise at
# `patch` u over `dirt`), and a few (`loose`) anywhere; `gone` (default 0.85) scales the chance along the lawn.
# (weathered's few holes: why: code/2026-12-16-calmer-roads)
# `dirt_in` (u): patches of trodden earth only within this of the floor's edge, fading out over DIRT_FADE further in, so
# a road's middle and a junction's centre (its most walked, best kept paving) stay whole; a path under 2 x dirt_in
# wide keeps all of its (why: code/2026-12-17-trodden-earth-at-the-margins)
DIRT_FADE = 1.0
WEAR = {'weathered': dict(edge=1.3, patch=3.5, dirt=0.81, loose=0.012, gone=0.55, dirt_in=2.5), **{m: s['wear'] for m, s in stone_styles.STYLES.items()}}
# how the shader paints each weathered material (stone_styles.py's `look`; weathered's own: little moss, light dust
# and stain, sand mortar, a little drift, turf drifts and a few weeds breaking the lawn edge; why: code/2026-12-16-calmer-roads)
LOOK = {'weathered': [0.3, 0.6, 0.5, 0.8, 1.0, 0.6, 0.5, 0.05, 0.45, 0.25, 0.25, 0.3], **{m: s['look'] for m, s in stone_styles.STYLES.items()}}
# Plain paving that frays where it meets lawn with nothing between (2026-12-16, the court's rose cobble): its stones
# keep their own colour and size, but along a bare lawn edge (no kerb, parapet or step) they wear (w) and some are
# left out as weathered's are, and the shader paints the worn ones as weathered (kit-stones.ts FRAYING), fading back
# to the plain stone as the wear goes, so the paving away from the edge is drawn as before and no seam shows.
# Wear only within `edge` (1.4 u) of a bare lawn edge (no patches of earth, no loose stones). why: code/2026-12-16-fraying-cobble
KEEP_FADE = 1.0   # u: a fraying paving's wear fades out over this toward a stretch of its edge kept clean
WEAR['cobble'] = dict(edge=1.4, patch=5.0, dirt=2.0, loose=0.0, gone=0.95, near=True)
LOOK['cobble'] = [0.12, 0.08, 0.2, 0.35, 1.6, 1.0, 0.0, 0.0, 0.8, 0.5, 0.05, 0.3]


def vnoise(x, y, scale, seed):
    """Soft value noise (0 to 1) at points x, y, varying over about `scale` u."""
    x, y = np.asarray(x, float) / scale, np.asarray(y, float) / scale
    ix, iy = np.floor(x), np.floor(y); fx, fy = x - ix, y - iy
    fx, fy = fx * fx * (3 - 2 * fx), fy * fy * (3 - 2 * fy)
    def h(i, j): return (np.sin((i * 127.1 + j * 311.7 + seed * 74.7) * 0.0174533 * 57.0) * 43758.5453) % 1.0
    a, b, c, d = h(ix, iy), h(ix + 1, iy), h(ix, iy + 1), h(ix + 1, iy + 1)
    return (a + (b - a) * fx) * (1 - fy) + (c + (d - c) * fx) * fy


# Paving a tree has grown up through (kit.json `rooted`, root-feet.json): its stones wear and sink within ROOT_WEAR u of a root, and are pushed out
# beside it with a chance that falls off over ROOT_OUT u.
ROOT_WEAR, ROOT_OUT = 1.3, 0.7


def weather(m, st, edge, seed, keep=None, poly=None, roots=None):
    """Weathered stones: each gets its wear w, and some are left out (see WEAR). keep (a fraying plain paving's, from
    paving_edges.kept): where its edge stays clean; the wear fades out over KEEP_FADE u toward it. poly: the floor laid,
    for `dirt_in`. roots: what has grown up through it (roots())."""
    W = WEAR[m]; rr = np.random.default_rng(seed + 1)
    c = np.array([s['c'] for s in st]).reshape(-1, 2)
    if not len(c): return st
    d = np.array([edge.distance(Point(x, y)) for x, y in c]) if edge is not None else np.full(len(c), 99.0)
    n1 = vnoise(c[:, 0], c[:, 1], 2.2, 1); n2 = vnoise(c[:, 0], c[:, 1], W['patch'], 2)
    e = np.clip(1 - d / W['edge'], 0, 1)
    w = np.clip(e * (0.55 + 0.7 * n1) + 0.3 * (n1 - 0.45), 0, 1)
    if W.get('near'): w = w * np.clip(e * 3, 0, 1)   # (a fraying plain paving wears only by its bare edge)
    if keep is not None: w = w * np.clip(np.array([keep.distance(Point(x, y)) for x, y in c]) / KEEP_FADE, 0, 1)
    dirt = np.clip((n2 - W['dirt']) / 0.12, 0, 1)
    if W.get('dirt_in') and poly is not None:   # trodden earth at the margins only, never mid-road
        dm = shapely.distance(poly.boundary, shapely.points(c))
        dirt = dirt * np.clip((W['dirt_in'] + DIRT_FADE - dm) / DIRT_FADE, 0, 1)
    w = np.maximum(w, dirt * 0.55)
    if W.get('grown') and edge is not None:   # grass over its edges, so far in and no further (u): never a straight line of bare earth
        g = np.clip(1.5 - (d + 1.2 * (n1 - 0.5)) / W['grown'], 0, 1); w = np.maximum(w, g)
    drop = np.maximum(w ** 2.2 * W.get('gone', 0.85) * (e > 0), dirt) + W['loose']
    if roots is not None and not roots.is_empty:
        dr = shapely.distance(roots, shapely.points(c)) + 0.5 * (n1 - 0.5)
        w = np.maximum(w, np.clip(1 - dr / ROOT_WEAR, 0, 1)); drop = np.maximum(drop, np.clip(1 - dr / ROOT_OUT, 0, 1) * 0.8)
    out = []
    for s, wi, p in zip(st, w, drop):
        if rr.uniform() < p:   # a missing stone: kept as a hole (no outline), so the shader's wear field knows the ground there
            out.append(dict(m=s['m'], h=s['h'], q=[], r=0, c=s['c'], t=s['t'], a=s['a'], b=s['b'], w=round(float(wi), 2), x=1))
        else: out.append(s | {'w': round(float(wi), 2)})
    if W.get('grown') and edge is not None:   # and grass right along them, where the outline runs between its stones: the ground there goes over to the lawn's
        for ln in getattr(edge, 'geoms', [edge]):
            for at in np.arange(0.4, ln.length, 0.8):
                q = ln.interpolate(at); x, y = q.x + rr.uniform(-0.25, 0.25), q.y + rr.uniform(-0.25, 0.25)
                out.append(dict(m=m, h=st[0]['h'], q=[], r=0, c=[round(x, 2), round(y, 2)], t=0, a=0.4, b=0.4, w=1.0, x=1))
    return out


KIT = os.path.join(HERE, 'kit.json')
ROOT_FEET = os.path.join(ROOT, 'game', 'packages', 'client', 'src', 'world', 'root-feet.json')
INSET = 0.12    # u: a building's outline drawn in by this, so the stones run on a little under its walls (no seam of tile)
ON = 0.4        # m: a building stands on the laid floors within this of its own height


def buildings(scene_data):
    """[(h, outline)]: every building the paving is laid up to, its model's base where it stands, drawn in by INSET."""
    kit = json.load(open(KIT, encoding='utf-8'))['pieces']
    out = []
    for it in scene_data.get('instances', []):
        k = kit.get(str(it.get('p')))
        if not k or k.get('paving') != 'edge': continue
        g = model_base.placed(it, k)
        if g is not None: g = g.buffer(-INSET, join_style=2)
        if g is not None and not g.is_empty: out.append((it['h'] + it.get('up', 0), g))
    return out


def roots(scene_data, h):
    """The outlines of every root in the ground at height h, on the map (u); None where nothing has grown through."""
    kit = json.load(open(KIT, encoding='utf-8'))['pieces']; feet = json.load(open(ROOT_FEET, encoding='utf-8')); out = []
    for it in scene_data.get('instances', []):
        if not kit.get(str(it.get('p')), {}).get('rooted') or abs(it['h'] - h) > 0.01: continue
        c, s, k = np.cos(it['rot']), np.sin(it['rot']), it.get('scale', 1) or 1
        out += [Polygon([(it['x'] + k * (x * s + z * c), it['y'] + k * (-x * c + z * s)) for x, z in q]).buffer(0) for q in feet.get(it['p'].split('.', 1)[1], [])]
    return unary_union(out) if out else None


def pieces(scene_data):
    """[(mat, h, polygon)]: every laid floor, per height and per connected piece, the paving beside a road less the kerb."""
    by = {}
    for f in scene_data['floors']:
        if f['mat'] in LAID:
            by.setdefault((f['mat'], f['h']), []).extend(Polygon(p[0], p[1:]).buffer(0) for p in f['polys'])
    roads = [g for (m, _), gs in by.items() if m == 'road' for g in gs]
    # (as the proof: close the compiler's slivers where a curve meets the grid, so no row follows them)
    road = unary_union(roads).buffer(0.2, join_style=2).buffer(-0.2, join_style=2) if roads else None
    standing = buildings(scene_data)
    out = []
    for (m, h), gs in sorted(by.items()):
        g = unary_union(gs)
        if m == 'road' and road is not None: g = g.buffer(0.2, join_style=2).buffer(-0.2, join_style=2)
        elif road is not None: g = g.difference(road.buffer(T.KERB_W, join_style=2))
        under = [b for bh, b in standing if abs(bh - h) <= ON]
        if under: g = g.difference(unary_union(under))
        for part in getattr(g, 'geoms', [g]):
            if part.geom_type == 'Polygon' and part.area > 1.0: out.append((m, h, part))
    return out


# A threshold course: where two laid materials meet at one height (dark setts to brown cobble at a gate), the change
# is not left as one hard straight line. Along the meeting line, the plainer side (weathered first) gives up a band
# COURSE_D u deep, laid as a single course of long dressed stones across the road, COURSE_L u long, as a mason
# sets a threshold (why: code/2026-12-17-threshold-courses)
COURSE_D, COURSE_L, COURSE_MIN = 0.9, (0.9, 1.5), 1.5   # u: the course's depth, its stones' lengths, the shortest meeting worth one


def thresholds(ps):
    """ps with a band taken out wherever two laid materials meet at one height, and the courses: [(m, h, band, line)]."""
    ps = [list(p) for p in ps]; courses = []
    rank = lambda m: (0 if m == 'weathered' else 1 if m in WEAR else 2, m)
    for i in range(len(ps)):
        for j in range(len(ps)):
            mi, hi, gi = ps[i]; mj, hj, gj = ps[j]
            if i == j or mi == mj or abs(hi - hj) > 0.01 or rank(mi) >= rank(mj): continue
            if gi.distance(gj) > T.KERB_W + 0.1: continue
            line = gi.boundary.intersection(gj.buffer(T.KERB_W + 0.15, join_style=2))
            line = shapely.line_merge(line) if line.geom_type == 'MultiLineString' else line
            segs = [g for g in getattr(line, 'geoms', [line]) if g.geom_type == 'LineString' and g.length >= COURSE_MIN]
            for ln in segs:
                band = gi.intersection(ln.buffer(COURSE_D, cap_style=2, join_style=2))
                if band.is_empty or band.area < 0.5: continue
                ps[i][2] = ps[i][2].difference(band.buffer(0.01, join_style=2))
                courses.append((mi, hi, band, ln))
    out = []
    for m, h, g in ps:
        for part in getattr(g, 'geoms', [g]):
            if part.geom_type == 'Polygon' and part.area > 1.0: out.append((m, h, part))
    return out, courses


# Inlays (#281): a big field of a style with `inlay` (stone_styles.py) is framed by a band of a lighter stone and crossed
# by one more along its short axis through its centrepiece, with a round medallion where that axis meets the frame:
# carved out of the field like a threshold course and laid as long stones (k 1) and a ring of segments round a boss (k 1
# and k 2), which the shader paints by k (kit-stones.ts).
# why: code/2026-12-18-inlay-bands
INLAY_SEGS = 10      # stones round a medallion's ring
INLAY_CLEAR = 2.5    # u: no medallion where a piece stands within this of the ring


def inlays(ps, scene_data):
    """ps with the band and medallions carved out of every big field of an inlaid style, and their stones."""
    import math
    items = [i for i in scene_data.get('instances', []) if str(i.get('p', '')).startswith(('setpiece.', 'building.', 'dress.', 'vignette.')) and 'x' in i]
    standing = [(float(i['x']), float(i['y'])) for i in items]
    out, extra = [], []
    for m, h, g in ps:
        cfg = stone_styles.STYLES.get(m, {}).get('inlay')
        if not cfg or g.area < cfg['min_area']:
            out.append((m, h, g)); continue
        w, ring = cfg['w'], cfg['ring']
        frame = g.buffer(-cfg['border'], join_style=2)
        if frame.is_empty or frame.geom_type != 'Polygon':
            out.append((m, h, g)); continue
        # the field's short axis (its rectangle's shorter side), through its centrepiece: the set piece standing nearest
        # its middle, within a quarter of its short side (the battery's well and crystal), else its middle
        rect = g.minimum_rotated_rectangle; cs = list(rect.exterior.coords)
        e0 = (cs[1][0] - cs[0][0], cs[1][1] - cs[0][1]); e1 = (cs[2][0] - cs[1][0], cs[2][1] - cs[1][1])
        if math.hypot(*e1) < math.hypot(*e0): e0 = e1
        k = math.hypot(*e0) or 1.0; vx, vy = e0[0] / k, e0[1] / k
        mid = frame.centroid
        near = [i for i in items if str(i['p']).startswith('setpiece.') and mid.distance(Point(i['x'], i['y'])) < k / 4]
        big = min(near, key=lambda i: mid.distance(Point(i['x'], i['y'])), default=None)
        c = Point(big['x'], big['y']) if big else mid
        span = math.hypot(*e1) + math.hypot(*e0)
        axis = LineString([(c.x - vx * span, c.y - vy * span), (c.x + vx * span, c.y + vy * span)]).intersection(frame)
        axes = [seg for seg in getattr(axis, 'geoms', [axis]) if seg.geom_type == 'LineString' and seg.length > 2]
        border = LineString(frame.exterior.coords)
        # medallions where the axis meets the border, unless something stands there
        meet = border.intersection(LineString([(c.x - vx * span, c.y - vy * span), (c.x + vx * span, c.y + vy * span)]))
        pts = [q for q in getattr(meet, 'geoms', [meet]) if q.geom_type == 'Point']
        r1 = ring / 2 + w
        discs = [q for q in pts if g.buffer(-r1).contains(q) and all(math.hypot(q.x - x, q.y - y) > r1 + INLAY_CLEAR for x, y in standing)]
        disc = unary_union([d.buffer(r1 + 0.03, 32) for d in discs]) if discs else Polygon()   # (the ring's own edge: no gap of ground round it)
        taken = [unary_union([disc] + [roundels.circle(r) for r in scene_data.get('roundels', []) if abs(r['h'] - h) < 0.01])]; st = []
        for ln in [border] + axes:
            for run in straight_runs(ln):
                st += _inlay_run(m, h, run, w, taken)
        for d in discs: st += _medallion(m, h, d, ring, w)
        bands = unary_union([ln.buffer(w / 2, cap_style=2, join_style=2) for ln in [border] + axes] + [disc])
        rest = g.difference(bands.buffer(0.01, join_style=2))
        for part in getattr(rest, 'geoms', [rest]):
            if part.geom_type == 'Polygon' and part.area > 1.0: out.append((m, h, part))
        extra.append((m, h, st))
    return out, extra


def set_roundels(ps, scene_data, log=print):
    """ps with every roundel's circle cut out of the paving it lies in (the scene's `roundels`, compile.py), and its
    stones. Cut first, so courses, bands and the road's own stones all stop at its ring."""
    ps, extra = list(ps), []
    for r in scene_data.get('roundels', []):
        c = roundels.circle(r)
        i = next((i for i, (m, h, g) in enumerate(ps) if abs(h - r['h']) < 0.01 and g.contains(c)), None)
        if i is None:   # (compile.py checks the floors; a building's or a kerb's own cut is only known here)
            log(f"! roundel {r['src']} is not laid: a building or a kerb takes some of its circle"); continue
        m, h, g = ps[i]; ps[i] = (m, h, g.difference(c))
        extra.append((m, h, roundels.stones(m, h, r)))
    return ps, extra


def set_ribbons(ps, scene_data, log=print):
    """ps with every ribbon's bands cut out of the paving they lie in (the scene's `ribbons`, compile.py), and their
    stones. After the roundels: a ribbon stops at a roundel's ring."""
    ps, extra = list(ps), []
    rounds = unary_union([roundels.circle(r) for r in scene_data.get('roundels', [])])
    for r in scene_data.get('ribbons', []):
        band = ribbons.bands(r).difference(rounds)
        i = next((i for i, (m, h, g) in enumerate(ps) if abs(h - r['h']) < 0.01 and g.buffer(0.02).contains(band)), None)
        if i is None:
            log(f"! ribbon {r['src']} is not laid: a building or a kerb takes some of its bands"); continue
        m, h, g = ps.pop(i)
        ps[i:i] = [(m, h, p) for p in getattr(g.difference(band), 'geoms', [g.difference(band)]) if p.geom_type == 'Polygon' and p.area > 0.05]
        extra.append((m, h, ribbons.stones(m, h, r, rounds)))
    return ps, extra


def _inlay_run(m, h, ln, w, taken):
    """One straight run of a band: long stones centred on the line, w wide, none over what's already laid."""
    import math
    L = T.LAY[m]; out = []; n = ln.length; at = 0.0
    while at < n - 0.3:
        step = min(1.6, n - at)
        if n - at - step < 0.9: step = n - at
        p0, p1 = ln.interpolate(at), ln.interpolate(at + step); at += step
        dx, dy = p1.x - p0.x, p1.y - p0.y; k = math.hypot(dx, dy) or 1.0; nx, ny = -dy / k * w / 2, dx / k * w / 2
        rect = Polygon([(p0.x + nx, p0.y + ny), (p1.x + nx, p1.y + ny), (p1.x - nx, p1.y - ny), (p0.x - nx, p0.y - ny)])
        g = rect.difference(taken[0])
        if g.is_empty or g.geom_type != 'Polygon' or g.area < 0.2: continue
        taken[0] = taken[0].union(rect)
        out += _stone(m, h, g, L, math.atan2(dy, dx), step / 2, w / 2, 1)
    return out


def _medallion(m, h, d, ring, w):
    """A round medallion: a ring of INLAY_SEGS dressed stones w wide round a boss of warmer stone, ring u across."""
    import math
    L = T.LAY[m]; out = []; r0, r1 = ring / 2, ring / 2 + w
    for i in range(INLAY_SEGS):
        a = [2 * math.pi * (i + f) / INLAY_SEGS for f in (0, 0.5, 1)]
        q = [(d.x + r1 * math.cos(t), d.y + r1 * math.sin(t)) for t in a] + [(d.x + r0 * math.cos(t), d.y + r0 * math.sin(t)) for t in reversed(a)]
        mid = a[1]
        out += _stone(m, h, Polygon(q), L, mid + math.pi / 2, math.pi * r1 / INLAY_SEGS, w / 2, 1)
    out += _stone(m, h, Polygon([(d.x + r0 * math.cos(2 * math.pi * k / 12), d.y + r0 * math.sin(2 * math.pi * k / 12)) for k in range(12)]), L, 0.0, r0, r0, 2)
    return out


def _stone(m, h, g, L, t, a, b, kind):
    """g as one written stone of kind k (its core drawn in by half a joint, corners a little rounded)."""
    r = min(0.06, min(a, b) * 0.3)
    core = g.buffer(-(L['joint'] / 2 + r), join_style=2)
    if core.is_empty or core.geom_type != 'Polygon': return []
    core = core.simplify(0.002); q = list(core.exterior.coords)[:-1]
    if len(q) > 12: core = core.simplify(0.03); q = list(core.exterior.coords)[:-1]
    if len(q) < 3 or len(q) > 12: return []
    c = g.centroid
    return [dict(m=m, h=h, q=[[round(x, 3), round(y, 3)] for x, y in q], r=round(r, 3), c=[round(c.x, 3), round(c.y, 3)],
                 t=round(t, 3), a=round(a, 3), b=round(b, 3), w=0.0, k=kind)]


def course_stones(m, h, band, ln, seed):
    """One course: long stones side by side along the meeting line, each as deep as the band."""
    rr = np.random.default_rng(seed); out = []; taken = [Polygon()]
    for run in straight_runs(ln):
        out += _course_run(m, h, band, run, rr, taken)
    return out


def straight_runs(ln, bend=15.0):
    """ln cut at every corner sharper than `bend` degrees, so each stone of a course is laid along a straight run and
    none cuts across a corner of the meeting line."""
    import math
    cs = list(ln.coords); runs, cur = [], [cs[0]]
    for k in range(1, len(cs) - 1):
        a, b, c = cs[k - 1], cs[k], cs[k + 1]
        t0, t1 = math.atan2(b[1] - a[1], b[0] - a[0]), math.atan2(c[1] - b[1], c[0] - b[0])
        d = abs((t1 - t0 + math.pi) % (2 * math.pi) - math.pi)
        cur.append(b)
        if math.degrees(d) > bend: runs.append(LineString(cur)); cur = [b]
    cur.append(cs[-1]); runs.append(LineString(cur))
    return [r for r in runs if r.length >= 0.5]


def _course_run(m, h, band, ln, rr, taken):
    """One straight run of a course. taken[0] holds the stones already laid, so two runs never overlap at a corner."""
    import math
    L = T.LAY[m]; out = []
    at, n = 0.0, ln.length
    while at < n - 0.3:
        step = min(rr.uniform(*COURSE_L), n - at)
        if n - at - step < COURSE_L[0] * 0.6: step = n - at          # (no sliver at the end)
        p0, p1 = ln.interpolate(at), ln.interpolate(at + step)
        dx, dy = p1.x - p0.x, p1.y - p0.y; k = math.hypot(dx, dy) or 1.0; nx, ny = -dy / k, dx / k
        mid = Point((p0.x + p1.x) / 2 + nx * COURSE_D / 2, (p0.y + p1.y) / 2 + ny * COURSE_D / 2)
        if not band.buffer(0.05).contains(mid): nx, ny = -nx, -ny
        rect = Polygon([(p0.x, p0.y), (p1.x, p1.y), (p1.x + nx * COURSE_D, p1.y + ny * COURSE_D), (p0.x + nx * COURSE_D, p0.y + ny * COURSE_D)])
        g = rect.intersection(band).difference(taken[0])
        at += step
        if g.is_empty or g.geom_type != 'Polygon' or g.area < 0.2: continue
        r = L.get('round', T.ROUND) * rr.uniform(0.5, 1.0) * min(step, COURSE_D) / 2
        core = g.buffer(-(L['joint'] / 2 + r), join_style=2)
        if core.is_empty or core.geom_type != 'Polygon': continue
        taken[0] = taken[0].union(g)
        core = core.simplify(0.002); c = g.centroid
        out.append(dict(m=m, h=h, q=[[round(x, 3), round(y, 3)] for x, y in list(core.exterior.coords)[:-1]], r=round(r, 3),
                        c=[round(c.x, 3), round(c.y, 3)], t=round(math.atan2(dy, dx), 3), a=round(step / 2, 3), b=round(COURSE_D / 2, 3), w=0.0))
    return out


def stones(m, h, poly, seed):
    """One piece's stones, as written out. The pattern's random numbers start from the piece's own seed, so a piece
    lays the same whatever was laid before it (the editor's worker lays many scenes in one process)."""
    T.rng = np.random.default_rng(seed)
    S = T.lay(m, poly)
    L = T.LAY[m]
    rr = np.random.default_rng(seed)
    out = []
    for i, q in enumerate(S['quads']):
        r = L.get('round', T.ROUND) * rr.uniform(0.5, 1.3) * min(S['a'][i], S['b'][i])
        g = Polygon(q).buffer(0)
        core = g.buffer(-(L['joint'] / 2 + r), join_style=2)
        if core.is_empty or core.geom_type != 'Polygon': core, r = g.buffer(-L['joint'] / 2, join_style=2), 0.0
        if core.is_empty or core.geom_type != 'Polygon': continue
        core = core.simplify(0.002)
        out.append(dict(m=m, h=h, q=[[round(x, 3), round(y, 3)] for x, y in list(core.exterior.coords)[:-1]], r=round(r, 3),
                        c=[round(float(S['sites'][i][0]), 3), round(float(S['sites'][i][1]), 3)], t=round(float(S['th'][i]), 3),
                        a=round(float(S['a'][i]), 3), b=round(float(S['b'][i]), 3)))
    return out


CODE = hashlib.md5(b''.join(open(os.path.join(HERE, f), 'rb').read().replace(b'\r\n', b'\n')   # (line endings differ between checkouts)
                            for f in ('tess_proof.py', 'tess_layout.py', 'model_base.py', 'stone_styles.py', 'paving_edges.py'))).hexdigest()


def lay_scene(name, data, force=False, log=print):
    """Lays a compiled scene's stones and writes them. Each piece (a laid floor at one height, connected) is laid
    again only when it or the pattern's code changed: its stones are kept in the file under a key made of both, so an
    edit re-lays only the pieces it touched. Returns {"path", "laid", "kept"} (path None with no laid floors)."""
    ps, rounds = set_roundels(pieces(data), data, log)
    ps, ribs = set_ribbons(ps, data, log); rounds += ribs
    ps, courses = thresholds(ps)
    ps, inlaid = inlays(ps, data); inlaid += rounds
    circles = unary_union([roundels.circle(r).buffer(0.05) for r in data.get('roundels', [])] + [ribbons.bands(r).buffer(0.05) for r in data.get('ribbons', [])])
    out = os.path.join(OUT_DIR, f'{name}-stones.json')
    if not ps:
        if os.path.exists(out): os.remove(out)
        return dict(path=None, laid=0, kept=0)
    edges = [bare_edge(data, h, lawn_edge(data, h, poly)) if m in FRAYING else
             lawn_edge(data, h, poly, stone_styles.STYLES.get(m, {}).get('fray', LAWNS)) if m in WEAR else None for m, h, poly in ps]
    grown = {h: roots(data, h) for h in {h for _, h, _ in ps}}
    through = [grown[h].intersection(poly.buffer(ROOT_WEAR)) if m in WEAR and grown[h] is not None else None for m, h, poly in ps]
    keys = [hashlib.md5(f'{CODE}|{m}|{h}|{poly.wkt}|{e.wkt if e is not None else ""}{g.wkt if g is not None and not g.is_empty else ""}'.encode()).hexdigest()[:16] for (m, h, poly), e, g in zip(ps, edges, through)]
    ikeys = [hashlib.md5(f'inlay|{m}|{h}|{json.dumps(st, sort_keys=True)}'.encode()).hexdigest()[:16] for m, h, st in inlaid]   # (by their stones: an inlay-only change lays again)
    fp = hashlib.md5(''.join(keys + ikeys).encode()).hexdigest()
    old = {}
    if not force and os.path.exists(out):
        with open(out, encoding='utf-8') as f: text = f.read()
        if f'"fp":"{fp}"' in text[:200]: return dict(path=out, laid=0, kept=len(ps))
        prev = json.loads(text); at = 0
        for k, n in prev.get('parts', []): old[k] = prev['stones'][at:at + n]; at += n
    t0, allst, parts, laid = time.time(), [], [], 0
    for key, (m, h, poly), edge, g in zip(keys, ps, edges, through):
        if key in old: st = old[key]
        else:
            seed = int(hashlib.md5(f'{m}{h}{poly.wkt[:200]}'.encode()).hexdigest()[:8], 16)   # the same piece lays the same
            try:
                st = stones(m, h, poly, seed)
                if m in WEAR and (m not in FRAYING or edge is not None): st = weather(m, st, edge, seed, kept(data, h) if m in FRAYING else None, poly.union(circles) if poly.intersects(circles) else poly, g)   # (a roundel's ring or a ribbon's band is no edge to wear from)
            except Exception as e:   # (one piece the pattern can't lay keeps its tile; the rest are laid)
                log(f'{name}: {m} at h={h} ({poly.area:.0f} u2) could not be laid: {type(e).__name__}: {e}'); st = []
            laid += 1
        allst += st; parts.append([key, len(st)])
    for m, h, band, ln in courses:   # the threshold courses (cheap: laid every time)
        st = course_stones(m, h, band, ln, int(hashlib.md5(f'{m}{h}{ln.wkt[:200]}'.encode()).hexdigest()[:8], 16))
        allst += st; parts.append([hashlib.md5(f'course|{m}|{h}|{ln.wkt}'.encode()).hexdigest()[:16], len(st)])
    for (m, h, st), ik in zip(inlaid, ikeys):   # the inlays' bands and medallions (cheap: laid every time)
        allst += st; parts.append([ik, len(st)])
    os.makedirs(OUT_DIR, exist_ok=True)
    mats = {m: {k: T.LAY[m][k] for k in ('pal', 'jointc', 'tone', 'bevel', 'joint', 'sheet')} | {'grain': T.LAY[m].get('grain', 0.7)} | ({'look': LOOK[m]} if m in LOOK else {}) for m in LAID if m in ('road', 'cobble', 'weathered') or any(pm == m for pm, _, _ in ps)}   # (a style only where it's laid)
    tmp = out + '.tmp'   # (written whole, then swapped in: the editor's server may be reading it)
    json.dump(dict(fp=fp, v=1, mats=mats, parts=parts, stones=allst), open(tmp, 'w', encoding='utf-8'), separators=(',', ':'))
    os.replace(tmp, out)
    log(f'{name}: {laid} of {len(ps)} pieces laid ({len(allst)} stones) in {time.time() - t0:.1f}s -> {os.path.relpath(out)}')
    return dict(path=out, laid=laid, kept=len(ps) - laid)


def main():
    src = os.path.join(ROOT, 'game', 'packages', 'client', 'src', 'world', f'kit-{scene}.json')
    lay_scene(scene, json.load(open(src, encoding='utf-8')), force='--force' in args)


if __name__ == '__main__':
    main()
