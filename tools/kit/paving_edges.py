"""Where laid paving meets lawn, and which of those edges fray (tess_layout.py lays and wears the stones; no Pillow here,
so the checks can import it in CI).

Plain paving (FRAYING: the court's rose cobble) frays only where it meets lawn with nothing between: its lawn edge
less every stretch where an edge piece (a kerb, parapet or steps) stands along it. why: code/2026-12-16-fraying-cobble
"""
from shapely.geometry import LineString, Polygon, box
from shapely.ops import unary_union

LAWNS = ('lawn', 'meadow')   # the floors weathered paving frays into (the meadow: the infirmary's, 2026-11-27)
NEAR_LAWN = 0.35   # u: an edge of the paving within this of a lawn floor (at about its height) is where it meets the lawn
ON = 0.4           # m: a lawn (or an edge piece) at about the paving's height: within this
FRAYING = ('cobble',)            # plain pavings that fray at a bare lawn edge (tess_layout.WEAR has their wear)
EDGED = ('edge.', 'sweep.')      # pieces standing along a floor's edge (kerbs, parapets, steps): the edge isn't bare there
EDGE_NEAR = 0.45                 # u: an edge piece's line within this of the paving's edge covers it
# (trial, 2026-12-16: only the court cobble's bare edge by spot C1 frays until the map lead has seen it; a box per
# scene in its own u. Drop an entry, or the table, to fray every bare edge there.)
FRAY_TRIAL = {'court': (66, 18, 86, 38), 'opening': (282, 238, 302, 258)}


def lawn_edge(scene_data, h, poly, lawns=LAWNS):
    """Where a piece of paving meets lawn at about its height: its outline's stretches beside a lawn floor (or None)."""
    lawn = [Polygon(p[0], p[1:]).buffer(0) for f in scene_data['floors'] if f['mat'] in lawns and abs(f['h'] - h) <= ON for p in f['polys']]
    if not lawn: return None
    e = poly.boundary.intersection(unary_union(lawn).buffer(NEAR_LAWN))
    return None if e.is_empty else e


def bare_edge(scene_data, h, edge, name=None):
    """A plain paving's lawn edge (lawn_edge) less where an edge piece stands on it: where it meets the lawn with
    nothing between, and so frays. Within FRAY_TRIAL's box for the scene, if it has one. None when under 1 u."""
    if edge is None: return None
    segs = [LineString([(i['x'], i['y']), (i['x2'], i['y2'])]) for i in scene_data.get('instances', [])
            if str(i.get('p', '')).startswith(EDGED) and 'x2' in i and min(abs(i.get('h', 99) - h), abs(i.get('low', 99) - h)) <= ON]
    if segs: edge = edge.difference(unary_union([g.buffer(EDGE_NEAR) for g in segs]))
    if name in FRAY_TRIAL: edge = edge.intersection(box(*FRAY_TRIAL[name]))
    return None if edge.is_empty or edge.length < 1.0 else edge
