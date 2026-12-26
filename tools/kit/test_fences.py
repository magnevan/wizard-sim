"""Checks for fences.py: a gate is kept or reported, never walled in silence.

  python tools/kit/test_fences.py      (or python -m pytest tools/kit/test_fences.py)

The game's test (game/packages/client/test/kit-fence.test.ts) also checks the compiled patch.
"""
import copy, json, os, sys, unittest

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import compile as C  # noqa: E402

BASE = json.load(open(os.path.join(HERE, 'scenes', 'patch-fences.scene.json'), encoding='utf-8'))


def scene(*objects):
    """Compile the patch's ground with only these objects."""
    sc = copy.deepcopy(BASE)
    sc['objects'] = [o for o in sc['objects'] if o['kind'] == 'marker'] + [dict(id=f'o{i}', **o) for i, o in enumerate(objects)]
    return C.compile_scene(sc)


def run(*fences):
    """Compile the patch's ground with only these fences: (each run's gates, the fence findings)."""
    sc = copy.deepcopy(BASE)
    sc['objects'] = [o for o in sc['objects'] if o['kind'] == 'marker'] + [dict(id=f'f{i}', kind='fence', **f) for i, f in enumerate(fences)]
    r = C.compile_scene(sc)
    return [i['gates'] for i in r['instances'] if i['p'] == 'fence.run'], [f for f in r['findings'] if f['code'].startswith('fence')]


class Gates(unittest.TestCase):
    def kept_or_reported(self, style, pts, gates):
        laid, found = run(dict(style=style, pts=pts, gates=gates))
        n = len(laid[0]) if laid else 0
        self.assertEqual(n + len([f for f in found if f['code'] == 'fence-gate']), len(gates), (style, pts, gates, laid, found))
        return laid, found

    def test_gate_near_an_end_is_kept(self):
        for style in ('field', 'garden', 'paling', 'stakes', 'rail', 'railing'):
            laid, found = self.kept_or_reported(style, [[2, 3], [6, 3]], [dict(at=[5.15, 3])])
            self.assertEqual(len(laid[0]), 1, style)

    def test_gate_near_a_corner_or_another_gate(self):
        for style in ('field', 'garden', 'paling', 'stakes', 'rail', 'railing'):
            for at in ([[4.1, 3]], [[6, 3.4]], [[3.6, 3], [5.0, 3]], [[5.8, 3]]):
                self.kept_or_reported(style, [[2, 3], [6, 3], [6, 9]], [dict(at=a) for a in at])

    def test_zero_width_gate_is_reported(self):
        laid, found = run(dict(style='garden', pts=[[2, 3], [6, 3]], gates=[dict(at=[4, 3], w=0)]))
        self.assertEqual(laid[0], [])
        self.assertEqual([f['code'] for f in found], ['fence-gate'])

    def test_gate_too_wide_for_its_stretch_is_reported(self):
        laid, found = run(dict(style='garden', pts=[[2, 3], [4, 3]], gates=[dict(at=[3, 3])]))
        self.assertEqual(laid[0], [])
        self.assertEqual([f['code'] for f in found], ['fence-gate'])


class Bent(unittest.TestCase):
    PTS = [[4, 10], [24, 10]]

    def test_the_span_nearest_each_point_is_bent(self):
        r = scene(dict(kind='fence', style='railing', pts=self.PTS, bent=[[8, 10], [8.1, 10.2], [20, 10]]))
        run = next(i for i in r['instances'] if i['p'] == 'fence.run')
        self.assertEqual(len(run['bent']), 2)   # two points on one span bend it once
        self.assertTrue(all(0 <= k < len(run['spans']) for k in run['bent']))
        self.assertFalse([f for f in r['findings'] if f['code'] == 'fence-bent'])

    def test_a_bend_with_no_railing_there_is_reported(self):
        for style, at in (('railing', [8, 14]), ('garden', [8, 10])):
            r = scene(dict(kind='fence', style=style, pts=self.PTS, bent=[at]))
            self.assertEqual(len([f for f in r['findings'] if f['code'] == 'fence-bent']), 1, (style, at))
            self.assertFalse([i for i in r['instances'] if i.get('bent')])


class Trample(unittest.TestCase):
    def test_a_trample_is_one_run_on_the_floor_and_blocks_nothing(self):
        r = scene(dict(kind='trample', pts=[[8, 10], [12, 11]], prints=3, soil=True))
        t = [i for i in r['instances'] if i['p'] == 'ground.trample']
        self.assertEqual([(len(i['pts']), i['prints'], i['soil']) for i in t], [(2, 3, True)])

    def test_one_off_every_floor_is_reported(self):
        for pts in ([[8, 10]], [[8, 10], [-40, 10]]):
            self.assertEqual(len([f for f in scene(dict(kind='trample', pts=pts))['findings'] if f['code'] == 'trample-point']), 1, pts)


if __name__ == '__main__':
    unittest.main()
