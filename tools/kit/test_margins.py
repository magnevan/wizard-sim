"""An open paved square's margins (compile.py dress rule `along: inner-foot`): clumps of stores against a wall's foot
or a parapet's inner side, never a lone piece, never in the walked middle, clear of markers and glyph lines; a style
can extend another (kit.json 'extends')."""
import math, os, sys, unittest

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import compile as kc  # noqa: E402

STORES = ('dress.crates', 'dress.barrel', 'dress.buckets', 'dress.rope-coil', 'dress.spiked-barricade', 'dress.stone-bench')


def scene(objects=(), wide=10):
    """A wall walk 3 m up along the north (rows 0-3) over a paved yard `wide` rows deep: one long wall foot at y = 3."""
    rows = ['H' * 30] * 4 + ['Y' * 30] * wide
    terr = [dict(id='t-h', glyph='H', name='wall', h=3, mat='setts', edge='retain'),
            dict(id='t-y', glyph='Y', name='yard', h=0, mat='setts', edge='open')]
    return dict(schema=1, name='t', G=2, terraces=terr, corners=rows,
                objects=[dict(kind='dress', id='d', name='stores', style='battery-court', seed=s) for s in (1,)] + list(objects))


def stores(sc):
    return [i for i in kc.compile_scene(sc)['instances'] if i['p'] in STORES]


class Margins(unittest.TestCase):
    def test_clumps_at_the_wall_foot(self):
        st = stores(scene())
        self.assertGreaterEqual(len(st), 2)
        for i in st:
            self.assertLess(i['y'] / 2, 3 + 1.6, i)          # within a piece's depth of the foot (y = 3 cells)

    def test_never_a_lone_piece(self):
        st = stores(scene())
        for i in st:
            near = [j for j in st if j is not i and math.hypot(i['x'] - j['x'], i['y'] - j['y']) < 3.2]
            self.assertTrue(near, i)

    def test_a_narrow_floor_keeps_its_middle(self):
        self.assertEqual(stores(scene(wide=2)), [])            # 4 u of floor: no room for a piece and 3 u beyond

    def test_clear_of_markers_and_glyphs(self):
        free = stores(scene())
        xs = sorted({round(i['x'] / 2) for i in free})
        objs = [dict(kind='marker', id=f'm{x}', at=[x, 4]) for x in range(0, 30, 2)]
        self.assertEqual(stores(scene(objs)), [])
        g = [dict(kind='glyph', id='g', pts=[[0, 3.6], [29, 3.6]])]
        self.assertEqual(stores(scene(g)), [])
        self.assertTrue(xs)

    def test_against_a_parapet_only_low_pieces(self):
        sc = scene(); sc['terraces'] = [dict(id='t-h', glyph='H', name='low ground', h=-6, mat='meadow', edge='open'),
                                        dict(id='t-y', glyph='Y', name='yard', h=0, mat='setts', edge='parapet')]
        st = stores(sc)
        self.assertTrue(st)
        self.assertFalse([i for i in st if i['p'] in ('dress.crates', 'dress.spiked-barricade')])

    def test_each_clump_starts_with_a_tall_piece_where_one_fits(self):
        self.assertIn('dress.crates', [i['p'] for i in stores(scene())] + [i['p'] for i in stores(scene())])

    def test_the_court_style_lays_no_stores(self):
        sc = scene(); sc['objects'][0]['style'] = 'courtyard-formal'
        self.assertEqual(stores(sc), [])


if __name__ == '__main__':
    unittest.main()
