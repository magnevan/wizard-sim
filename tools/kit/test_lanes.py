"""Worn lanes by rule (compile.py dress rule `lanes`): one ground.wear from each marker with the tag to the nearest
higher ground (a battery's treeline gaps to its wall)."""
import math, os, sys, unittest

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import compile as kc  # noqa: E402


def scene(markers, ys=None, **dress):
    rows = ['M' * 20] * 10 + ['H' * 20] * 4      # a meadow over a wall 3 m up along its south side (y = 9 cells)
    terr = [dict(id='t-m', glyph='M', name='field', h=0, mat='meadow', edge='open'),
            dict(id='t-h', glyph='H', name='wall', h=3, mat='setts', edge='retain')]
    objs = [dict(kind='dress', id='d', name='lanes', style='killing-ground', seed=1, **dress)]
    objs += [dict(kind='marker', id=f'g{n}', tag='gap', at=[x, (ys or {}).get(n, 1)]) for n, x in enumerate(markers)]
    return dict(schema=1, name='t', G=2, terraces=terr, corners=rows, objects=objs)


def lanes(sc):
    return [i for i in kc.compile_scene(sc)['instances'] if i['p'] == 'ground.wear' and i['src'] == 'd']


class Lanes(unittest.TestCase):
    def test_one_lane_per_gap_from_the_gap_to_the_wall(self):
        ls = lanes(scene([4, 15]))
        self.assertEqual(len(ls), 2)
        for l, x in zip(ls, (4, 15)):
            self.assertLess(math.hypot(l['pts'][0][0] - x * 2, l['pts'][0][1] - 2), 1e-6)
            self.assertAlmostEqual(l['pts'][-1][1], 19 - 1.2, delta=0.3)   # fades out short of the wall's foot (y 19 u)
            self.assertEqual(l['apron'], [True, False])                    # no square end at the wall
            self.assertTrue(all(0.39 <= w <= 2.8 for w in l['ws']), l['ws'])
            self.assertLess(l['ws'][-1], min(l['ws'][: len(l['ws']) // 2]))  # thinning out to its end
            xs = [p[0] for p in l['pts']]
            self.assertGreater(max(xs) - min(xs), 0.8)                     # wanders: not ruler-straight

    def test_only_the_dress_objects_area(self):
        ls = lanes(scene([4, 15], area=[0, 0, 9, 13]))
        self.assertEqual([round(l['pts'][0][0]) for l in ls], [8])

    def test_a_marker_on_the_higher_ground_lays_nothing(self):
        for y in (9.5, 12):     # on the wall's edge; up on the wall (nothing higher)
            self.assertEqual(lanes(scene([4], ys={0: y})), [])

    def test_lanes_bend_round_a_line_of_stakes(self):
        sc = scene([10])
        sc['objects'] += [dict(kind='marker', id=f's{k}', tag='stakes', at=[8.5 + 0.875 * k, 5]) for k in range(5)]
        (l,) = lanes(sc)
        half = 1.9 / 2 / 2   # the barricade drawn at each stake (cells)
        for (x, y), w in zip(l['pts'], l['ws']):
            for k in range(5):
                self.assertGreater(math.dist((x / 2, y / 2), (8.5 + 0.875 * k, 5)) - w / 4, half)

    def test_no_gaps_no_lanes(self):
        self.assertEqual(lanes(scene([])), [])


if __name__ == '__main__':
    unittest.main()
