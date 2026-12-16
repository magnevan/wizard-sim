"""Where laid paving meets lawn, and which of those edges fray (tess_layout.py lays and wears the stones; no Pillow here,
so the checks can import it in CI).

Plain paving (FRAYING: the court's rose cobble) frays only where it meets lawn with nothing between: its lawn edge
less every stretch where an edge piece (a kerb, parapet or steps) stands along it. why: code/2026-12-16-fraying-cobble
Nor where a solid piece stands at the edge (a newel, pier, urn, planter: anything of class joint, dress or setpiece
but a plant growing in the ground), and not in a stub shorter than MIN_RUN, so a parapet's end or a pier's foot
never has a ragged little patch beside it.
"""
import json, math, os

from shapely.geometry import LineString, Polygon
from shapely.ops import linemerge, unary_union

KIT = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'kit.json')

LAWNS = ('lawn', 'meadow')   # the floors weathered paving frays into (the meadow: the infirmary's, 2026-11-27)
NEAR_LAWN = 0.35   # u: an edge of the paving within this of a lawn floor (at about its height) is where it meets the lawn
ON = 0.4           # m: a lawn (or an edge piece) at about the paving's height: within this
FRAYING = ('cobble',)            # plain pavings that fray at a bare lawn edge (tess_layout.WEAR has their wear)
EDGED = ('edge.', 'sweep.')      # pieces standing along a floor's edge (kerbs, parapets, steps): the edge isn't bare there
EDGE_NEAR = 0.45                 # u: an edge piece's line within this of the paving's edge covers it
SOLID = ('joint', 'dress', 'setpiece')   # classes of pieces that stand solid at an edge (unless a plant without a box)
SOLID_NEAR = 0.6                 # u: past a solid piece's footprint, the edge stays clean this far
MIN_RUN = 2.0                    # u: a bare stretch shorter than this stays clean


def lawn_edge(scene_data, h, poly, lawns=LAWNS):
    """Where a piece of paving meets lawn at about its height: its outline's stretches beside a lawn floor (or None)."""
    lawn = [Polygon(p[0], p[1:]).buffer(0) for f in scene_data['floors'] if f['mat'] in lawns and abs(f['h'] - h) <= ON for p in f['polys']]
    if not lawn: return None
    e = poly.boundary.intersection(unary_union(lawn).buffer(NEAR_LAWN))
    return None if e.is_empty else e


def bare_edge(scene_data, h, edge):
    """A plain paving's lawn edge (lawn_edge) less where an edge piece stands on it: where it meets the lawn with
    nothing between, and so frays (see the module's note). None when nothing is left."""
    if edge is None: return None
    k = kept(scene_data, h)
    if k is not None: edge = edge.difference(k)
    if edge.is_empty: return None
    if edge.geom_type in ('MultiLineString', 'GeometryCollection'):
        lines = [g for g in getattr(edge, 'geoms', []) if g.geom_type == 'LineString']
        edge = linemerge(lines) if len(lines) > 1 else (lines[0] if lines else edge)
    runs = [g for g in getattr(edge, 'geoms', [edge]) if g.geom_type == 'LineString' and g.length >= MIN_RUN]
    if not runs: return None
    return runs[0] if len(runs) == 1 else unary_union(runs)


def kept(scene_data, h):
    """Where a plain paving's edge at height h stays clean, as one shape (or None): every edge piece's line (a kerb,
    parapet or steps: its top or low side at about h) buffered by EDGE_NEAR, and every solid piece's footprint there
    buffered by SOLID_NEAR. tess_layout.py also fades the wear out toward it, so a bare run's stones don't wear up to
    a parapet's end."""
    segs = [LineString([(i['x'], i['y']), (i['x2'], i['y2'])]).buffer(EDGE_NEAR) for i in scene_data.get('instances', [])
            if str(i.get('p', '')).startswith(EDGED) and 'x2' in i and min(abs(i.get('h', 99) - h), abs(i.get('low', 99) - h)) <= ON]
    solid = [g.buffer(SOLID_NEAR, join_style=2) for i in scene_data.get('instances', [])
             if 'x2' not in i and abs(i.get('h', 99) - h) <= ON and (g := solid_box(i)) is not None]
    return unary_union(segs + solid) if segs or solid else None


_PIECES = None


def solid_box(it):
    """A solid piece standing on the ground (SOLID): its footprint's box on the map, turned as kit-render.ts places it
    (model_base.placed: its front, +z, faces (cos rot, sin rot)); None for anything else."""
    global _PIECES
    if _PIECES is None: _PIECES = json.load(open(KIT, encoding='utf-8'))['pieces']
    k = _PIECES.get(str(it.get('p')))
    if not k or k.get('class') not in SOLID: return None
    g = k.get('grow')
    if g and not g.get('box'): return None   # a plant in the ground: the lawn's own
    fw, fd = k.get('footprint') or [0.7, 0.7]
    c, s, sc = math.cos(it.get('rot', 0)), math.sin(it.get('rot', 0)), it.get('scale', 1) or 1
    return Polygon([(it['x'] + sc * (x * s + z * c), it['y'] + sc * (-x * c + z * s))
                    for x, z in ((-fw / 2, -fd / 2), (fw / 2, -fd / 2), (fw / 2, fd / 2), (-fw / 2, fd / 2))])
