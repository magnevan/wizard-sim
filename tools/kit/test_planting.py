"""Checks for the opening's planting by recipe (tools/opening-paper-map/planting.py), on the compiled opening as the game
draws it: all a plant draws clear of the paving, on one level and off the built places' own ground; every tree's crown
clear of every wall, solid set piece and railed edge, and of every other tree's trunk; nothing in a keep circle; every
cluster at least two plants.

  python tools/kit/test_planting.py      (or python -m pytest tools/kit/test_planting.py)
"""
import json, math, os, re, sys, unittest

from shapely.geometry import LineString, Point, Polygon, box
from shapely.ops import unary_union

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, '..', 'opening-paper-map'))
sys.path.insert(0, HERE)
import planting  # noqa: E402
import stone_styles  # noqa: E402

KIT = json.load(open(os.path.join(HERE, '..', '..', 'game', 'packages', 'client', 'src', 'lab', 'kit-opening.json'), encoding='utf-8'))
DISTRICT = json.load(open(os.path.join(HERE, 'scenes', 'district.scene.json'), encoding='utf-8'))
PIECES = json.load(open(os.path.join(HERE, 'kit.json'), encoding='utf-8'))['pieces']
# paved ground a plant keeps planting.CLEAR u from: tess_layout.LAID (not imported: it needs Pillow, CI doesn't) and the plain pavings
HARD = {'road', 'cobble', 'weathered', *stone_styles.STYLES, 'plaza', 'paving', 'basin'}
BUILT = [s for s in planting.STRETCHES if s['built']]
# a place's objects come into the opening as '<place>.<id>'
IDS = re.compile(r'^(?:[a-z]+\.)?(%s)-\d+$' % '|'.join(re.escape(s['id']) for s in BUILT))
SCENES = [DISTRICT] + [json.load(open(os.path.join(HERE, 'scenes', f'{n}.scene.json'), encoding='utf-8')) for n in
                       sorted({s['sheet'] for s in BUILT if s.get('sheet', 'district') != 'district'})]
PLANTS = [i for i in KIT['instances'] if IDS.match(str(i.get('src', '')))]
TREES = [i for i in PLANTS if planting.crown(i['p']) > planting.ROOM[i['p']]]
LOW = [i for i in PLANTS if i not in TREES]
OX, OY = -310, -300   # the district sheet's corner (greybox.py): world = kit u + (OX, OY)


def floors(keep):
    return unary_union([Polygon(p[0], p[1:]).buffer(0) for f in KIT['floors'] if keep(f) for p in f['polys']])


def at(i):
    return Point(i['x'], i['y'])


class Planting(unittest.TestCase):
    def test_laid(self):
        self.assertGreater(len(PLANTS), 10, 'the built stretches lay their plants into the opening')
        self.assertGreaterEqual(len(TREES), 6, 'the stretches keep their groves')

    def test_compiled_cleanly(self):
        ids = {i['src'] for i in PLANTS}
        bad = [f['msg'] for f in KIT['findings'] if ids & set(f.get('refs', [])) or any(s in f['msg'] for s in ('setpiece.tree', 'setpiece.bush', 'setpiece.lavender', 'setpiece.meadow'))]
        self.assertEqual(bad, [])

    def test_clear_of_paving(self):
        hard = floors(lambda f: f['mat'] in HARD)
        # a piece in its own planter (the garth's topiary and troughs) stands on paving by design; the rest keep off it.
        # Tolerance: a scene stores `at` in corners to 2 decimals, so a plant moves up to 0.005 * G * sqrt(2) = 0.0141 u
        for i in LOW:   # at the size it draws: a drift's flowers spill well past its footprint
            if i['p'] in planting.CONTAINED: continue
            d = at(i).distance(hard)
            self.assertGreaterEqual(d, planting.reach(i['p']) + planting.CLEAR - 0.015, (i['src'], i['p'], round(d, 3)))
        for i in TREES:
            d = at(i).distance(hard)
            self.assertGreaterEqual(d, planting.ROOM[i['p']] + planting.CLEAR - 1e-3, (i['src'], i['p'], round(d, 3)))

    def test_white_bushes_one_in_four(self):
        by = {}
        for i in PLANTS:
            if i['p'].startswith('setpiece.bush-'): by.setdefault(IDS.match(i['src']).group(1), []).append(i['p'] == planting.WHITE)
        for st, ws in by.items():
            self.assertLessEqual(sum(ws), max(1, round(planting.WHITE_SHARE * len(ws))), (st, sum(ws), len(ws)))

    def test_on_one_level(self):
        # nothing a low plant draws hangs over a cliff top or a terrace's edge
        polys = [(f['h'], Polygon(p[0], p[1:]).buffer(0)) for f in KIT['floors'] for p in f['polys']]
        for i in LOW:
            disc = at(i).buffer(planting.reach(i['p']) - 1e-3)
            hs = {h for h, g in polys if g.intersects(disc)}
            self.assertEqual(len(hs), 1, (i['src'], i['p'], sorted(hs)))

    def test_out_of_the_places(self):
        # a place's own terraces come in as '<place>.<id>'; the district's keep their plain ids
        own = floors(lambda f: '.' in f['id'])
        for i in PLANTS:
            if '.' in i['src']: continue   # a place's own planting, on its own ground
            d = at(i).distance(own)
            self.assertGreaterEqual(d, planting.ROOM[i['p']], (i['src'], i['p'], round(d, 3)))

    def test_keep_circles(self):
        for st in BUILT:
            for i in PLANTS:
                if IDS.match(i['src']).group(1) != st['id']: continue
                for (kx, ky), r in st['keep']:
                    d = math.hypot(i['x'] + OX - kx, i['y'] + OY - ky)
                    self.assertGreater(d, r, (i['src'], (kx, ky), round(d, 3)))
                for x0, y0, x1, y1 in st.get('lanes', ()):   # a lane: nothing a plant draws reaches into it
                    d = box(x0, y0, x1, y1).distance(Point(i['x'] + OX, i['y'] + OY))
                    f = planting.ROOM[i['p']] if planting.crown(i['p']) > planting.ROOM[i['p']] else planting.reach(i['p'])
                    self.assertGreaterEqual(d, f - 0.015, (i['src'], (x0, y0), round(d, 3)))

    def test_gateways_found_and_kept_clear(self):
        # compile's gateways (two piers along a lawn's paved edge): the court's road edges have them, and nothing a plant
        # draws reaches into one (a planter in its own box may flank one: its middle stays out)
        gates = [Polygon(g) for g in KIT.get('gateways', [])]
        from shapely.affinity import translate
        court = translate(planting.standing([], OX, OY, 2)[0]['court'], -OX, -OY)   # in kit u
        self.assertGreaterEqual(sum(1 for g in gates if court.contains(g.centroid)), 3)
        for i in PLANTS:
            for g in gates:
                if i['p'] in planting.CONTAINED: self.assertFalse(g.contains(at(i)), i['src'])
                else:
                    f = planting.ROOM[i['p']] if planting.crown(i['p']) > planting.ROOM[i['p']] else planting.reach(i['p'])
                    self.assertGreaterEqual(g.distance(at(i)), f - 0.015, (i['src'], i['p']))

    def test_crowns_clear_of_walls(self):
        walls = unary_union([Polygon(v['poly']) for b in KIT['buildings'] for v in b['volumes'] if v['role'] != 'landing'])
        for i in TREES:
            d = at(i).distance(walls)
            self.assertGreaterEqual(d, planting.crown(i['p']) + planting.WALL_GAP - 1e-3, (i['src'], i['p'], round(d, 3)))

    def solid_set_pieces(self, placed_only=False):
        """Every solid set piece or vignette (a tower, a bench) that isn't a plant: its kit footprint's half-diagonal.
        `placed_only`: only those a scene places itself, not those its `dress` styles lay at compile (a road's lamps,
        which come after the planting and may stand among a drift's flowers)."""
        dressed = {o['id'] for sc in SCENES for o in sc['objects'] if o['kind'] == 'dress'}
        solid = []
        for i in KIT['instances']:
            if placed_only and str(i.get('src', '')).split('.')[-1] in dressed: continue
            pc = PIECES.get(i['p'], {})
            if not re.match(r'^(setpiece|dress)\.', i['p']) or i['p'] in planting.ROOM or (pc.get('grow') or {}).get('kind') or 'footprint' not in pc: continue
            fw, fd = pc['footprint']
            solid.append(at(i).buffer(max(fw, fd) / 2 if pc.get('shape') == 'round' else min(fw, fd) / 2))
        return unary_union(solid)

    def test_crowns_clear_of_set_pieces(self):
        solid = self.solid_set_pieces()
        for i in TREES:
            d = at(i).distance(solid)
            self.assertGreaterEqual(d, planting.crown(i['p']) + planting.WALL_GAP - 1e-3, (i['src'], i['p'], round(d, 3)))

    def test_low_plants_clear_of_set_pieces(self):
        # a shrub or a drift never stands in a tower or a pier: nothing it draws reaches a solid set piece
        solid = self.solid_set_pieces(placed_only=True)
        for i in LOW:
            d = at(i).distance(solid)
            self.assertGreaterEqual(d, planting.reach(i['p']) - 0.015, (i['src'], i['p'], round(d, 3)))

    def test_crowns_clear_of_rails(self):
        # a balustrade or a wall run along an edge (compile.py's edge instances)
        rails = unary_union([LineString([(i['x'], i['y']), (i['x2'], i['y2'])]) for i in KIT['instances']
                             if re.match(r'^edge\.(parapet|wall)', i['p']) and 'x2' in i])
        for i in TREES:
            d = at(i).distance(rails)
            self.assertGreaterEqual(d, planting.crown(i['p']) - 0.5, (i['src'], i['p'], round(d, 3)))

    def test_crowns_touch_but_never_fuse(self):
        for n, a in enumerate(TREES):
            for b in TREES[n + 1:]:
                d = at(a).distance(at(b))
                self.assertGreaterEqual(d, planting.TRUNKS * (planting.crown(a['p']) + planting.crown(b['p'])) - 1e-3, (a['src'], b['src'], round(d, 3)))

    def test_clusters_have_two_or_more(self):
        # cliff-top and lawn clusters (rims, clumps): no plant stands alone, a neighbour within the cluster's spread
        laid = 0
        for sc in SCENES:
            pts = [(o['id'], o['at'][0] * 2, o['at'][1] * 2) for o in sc['objects'] if o['kind'] == 'setpiece' and
                   re.search(r': (flowers on |shrubs along the rim)', o.get('name', ''))]
            for pid, x, y in pts:
                self.assertTrue(any(q != pid and math.hypot(x - qx, y - qy) <= 6.5 for q, qx, qy in pts), (sc['name'], pid))
            laid += len(pts)
        self.assertGreater(laid, 4)   # the rules laid clusters at all (an empty match would pass the loop)

    def test_places_laid(self):
        # the places' own planting is what planting.py lays now (it writes into their scenes, after greybox.py)
        self.assertEqual(planting.place_scenes(write=False), [])


if __name__ == '__main__':
    unittest.main(argv=sys.argv[:1])
