"""Friezes (compile.py wall_friezes, #255): one lands on the tall wall nearest it, and the compiler refuses one it can't stand.

  python tools/kit/test_friezes.py
"""
import os, re, unittest

import compile as kc
from test_portals import scene as walls

SRC = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'game', 'packages', 'client', 'src', 'world', 'building', 'frieze.ts')


def scene(*objs, h=6):
    sc = walls(h=h)
    sc['objects'] = [dict({'kind': 'frieze', 'id': f'f{i}'}, **o) for i, o in enumerate(objs)]
    return sc


def codes(r): return [f['code'] for f in r['findings'] if f['code'].startswith('frieze')]


class Friezes(unittest.TestCase):
    def test_lands_on_the_wall(self):
        r = kc.compile_scene(scene(dict(design='spells', at=[9.4, 5])))
        self.assertEqual(codes(r), [])
        f, = r['friezes']
        self.assertEqual((f['src'], f['design'], f['y']), ('f0', 'spells', 9.0))

    def test_refuses_what_cannot_stand(self):
        one = dict(design='spells', at=[9, 4.5])
        self.assertEqual(codes(kc.compile_scene(scene(dict(one, design='nope')))), ['frieze-design'])
        self.assertEqual(codes(kc.compile_scene(scene(dict(one, at=[9, 8])))), ['frieze-wall'])
        self.assertEqual(codes(kc.compile_scene(scene(one, h=3))), ['frieze-wall'])
        self.assertEqual(codes(kc.compile_scene(scene(one, dict(one, at=[16, 4.5])))), ['frieze-overlap'])
        self.assertEqual(codes(kc.compile_scene(scene(one, dict(kind='portal', design='sun', at=[4, 4.5])))), ['frieze-overlap'])

    def test_no_vine_over_it(self):
        dress = dict(kind='dress', id='d', name='vines', style='wall-foot')
        def vines(*objs):
            hung = 0
            for seed in range(6):
                sc = scene(*objs); sc['objects'].append(dict(dress, seed=seed))
                hung += sum(1 for i in kc.compile_scene(sc)['instances'] if i['p'].startswith('vine.'))
            return hung
        self.assertGreater(vines(), 0)
        self.assertEqual(vines(dict(design='spells', at=[9.5, 4.5])), 0)

    def test_only_its_own_wall(self):
        # two walls of the same two levels, a lower strip between them: each may have its frieze, and either keeps its vines
        sc = scene(dict(design='spells', at=[9, 4.5]), dict(design='spells', at=[9, 9.5]))
        sc['corners'] = ['U' * 20] * 5 + ['L' * 20] * 5 + ['U' * 20] * 5
        self.assertEqual(codes(kc.compile_scene(sc)), [])

    def test_designs_match_the_renderer(self):
        with open(SRC, encoding='utf-8') as f: body = re.search(r'export const FRIEZES[^=]*= \{\n(.*?)\n\};', f.read(), re.S).group(1)
        self.assertEqual(sorted(re.findall(r'^  (\w+):', body, re.M)), sorted(kc.FRIEZES))


if __name__ == '__main__': unittest.main()
