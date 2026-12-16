"""Where laid paving meets lawn, and which of those edges fray (tess_layout.py lays and wears the stones; no Pillow here,
so the checks can import it in CI).

Plain paving (FRAYING: the court's rose cobble) frays only where it meets lawn with nothing between: its lawn edge
less every stretch where an edge piece (a kerb, parapet or steps) stands along it. why: code/2026-12-16-fraying-cobble
Nor where a solid piece stands at the edge (a newel, pier, urn, planter: anything of class joint, dress or setpiece
but a plant growing in the ground), and not in a stub shorter than MIN_RUN, so a parapet's end or a pier's foot
never has a ragged little patch beside it.
"""
import json, os

from shapely.geometry import LineString, Point, Polygon
from shapely.ops import linemerge, unary_union

KIT = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'kit.json')

LAWNS = ('lawn', 'meadow')   # the floors weathered paving frays into (the meadow: the infirmary's, 2026-11-27)
NEAR_LAWN = 0.35   # u: an edge of the paving within this of a lawn floor (at about its height) is where it meets the lawn
ON = 0.4           # m: a lawn (or an edge piece) at about the paving's height: within this
FRAYING = ('cobble',)            # plain pavings that fray at a bare lawn edge (tess_layout.WEAR has their wear)
EDGED = ('edge.', 'sweep.')      # pieces standing along a floor's edge (kerbs, parapets, steps): the edge isn't bare there
EDGE_NEAR = 0.45                 # u: an edge piece's line within this of the paving's edge covers it
SOLID = ('joint', 'dress', 'setpiece')   # classes of pieces that stand solid at an edge (unless a plant without a box)
SOLID_NEAR = 0.6                 # u: past a solid piece's half-size, the edge stays clean this far
MIN_RUN = 2.0                    # u: a bare stretch shorter than this stays clean


def lawn_edge(scene_data, h, poly, lawns=LAWNS):
    """Where a piece of paving meets lawn at about its height: its outline's stretches beside a lawn floor (or None)."""
    lawn = [Polygon(p[0], p[1:]).buffer(0) for f in scene_data['floors'] if f['mat'] in lawns and abs(f['h'] - h) <= ON for p in f['polys']]
    if not lawn: return None
    e = poly.boundary.intersection(unary_union(lawn).buffer(NEAR_LAWN))
    return None if e.is_empty else e


def bare_edge(scene_data, h, edge, name=None):
    """A plain paving's lawn edge (lawn_edge) less where an edge piece stands on it: where it meets the lawn with
    nothing between, and so frays (see the module's note). None when nothing is left."""
    if edge is None: return None
    segs = [LineString([(i['x'], i['y']), (i['x2'], i['y2'])]) for i in scene_data.get('instances', [])
            if str(i.get('p', '')).startswith(EDGED) and 'x2' in i and min(abs(i.get('h', 99) - h), abs(i.get('low', 99) - h)) <= ON]
    if segs: edge = edge.difference(unary_union([g.buffer(EDGE_NEAR) for g in segs]))
    solid = [Point(i['x'], i['y']).buffer(r + SOLID_NEAR) for i in scene_data.get('instances', [])
             if 'x2' not in i and abs(i.get('h', 99) - h) <= ON and (r := solid_r(i)) > 0]
    if solid: edge = edge.difference(unary_union(solid))
    if edge.is_empty: return None
    if edge.geom_type in ('MultiLineString', 'GeometryCollection'):
        lines = [g for g in getattr(edge, 'geoms', []) if g.geom_type == 'LineString']
        edge = linemerge(lines) if len(lines) > 1 else (lines[0] if lines else edge)
    runs = [g for g in getattr(edge, 'geoms', [edge]) if g.geom_type == 'LineString' and g.length >= MIN_RUN]
    if not runs: return None
    return runs[0] if len(runs) == 1 else unary_union(runs)


_PIECES = None


def solid_r(it):
    """The half-size of a solid piece standing on the ground (SOLID), from its footprint; 0 for anything else."""
    global _PIECES
    if _PIECES is None: _PIECES = json.load(open(KIT, encoding='utf-8'))['pieces']
    k = _PIECES.get(str(it.get('p')))
    if not k or k.get('class') not in SOLID: return 0.0
    g = k.get('grow')
    if g and not g.get('box'): return 0.0   # a plant in the ground: the lawn's own
    fp = k.get('footprint') or [0.7, 0.7]
    return max(fp) / 2 * it.get('scale', 1)
