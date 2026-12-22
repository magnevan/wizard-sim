"""Portals (compile.py wall_portals, #256): one lands on the tall wall nearest it, and the compiler refuses one it can't stand.

  python tools/kit/test_portals.py
"""
import os, re, unittest

import compile as kc

HERE = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.join(HERE, '..', '..', 'game', 'packages', 'client', 'src', 'world', 'building', 'portal.ts')


def scene(*objs, h=6, low='road'):
    """An upper lawn (rows 0 to 4) over a lower floor, a wall between them along y = 4.5."""
    terr = [dict(id='t-u', glyph='U', name='upper', h=h, mat='meadow', edge='parapet'), dict(id='t-l', glyph='L', name='lower', h=0, mat=low, edge='open', walk=low != 'water')]
    return dict(schema=1, name='t', G=2, terraces=terr, corners=['U' * 20] * 5 + ['L' * 20] * 5, objects=[dict(kind='portal', id=f'p{i}', **o) for i, o in enumerate(objs)])


def codes(r): return [f['code'] for f in r['findings'] if f['code'].startswith('portal')]


class Portals(unittest.TestCase):
    def test_lands_on_the_wall(self):
        r = kc.compile_scene(scene(dict(design='sun', at=[9.4, 5])))
        self.assertEqual(codes(r), [])
        p, = r['portals']
        self.assertEqual((p['src'], p['design'], p['y']), ('p0', 'sun', 9.0))
        self.assertLessEqual(abs(p['x'] - 18.8), 1.0)

    def test_refuses_what_cannot_stand(self):
        self.assertEqual(codes(kc.compile_scene(scene(dict(design='nope', at=[9, 4.5])))), ['portal-design'])
        self.assertEqual(codes(kc.compile_scene(scene(dict(design='sun', at=[9, 8])))), ['portal-wall'])
        self.assertEqual(codes(kc.compile_scene(scene(dict(design='sun', at=[9, 4.5]), h=2))), ['portal-wall'])
        self.assertEqual(codes(kc.compile_scene(scene(dict(design='sun', at=[9, 4.5]), low='water'))), ['portal-foot'])
        self.assertEqual(codes(kc.compile_scene(scene(dict(design='sun', at=[9, 4.5]), dict(design='sun', at=[16, 4.5])))), ['portal-overlap'])

    def test_no_vine_over_it(self):
        dress = dict(kind='dress', id='d', name='vines', style='wall-foot', seed=1)
        def vines(*objs):
            sc = scene(*objs); hung = 0
            for seed in range(12):
                sc['objects'] = [o for o in sc['objects'] if o['kind'] != 'dress'] + [dict(dress, seed=seed)]
                hung += sum(1 for i in kc.compile_scene(sc)['instances'] if i['p'].startswith('vine.') and abs((i['x'] + i['x2']) / 2 - 19) * 0.6 < kc.PORTAL_CLEAR)
            return hung
        self.assertGreater(vines(), 0)
        self.assertEqual(vines(dict(design='sun', at=[9.5, 4.5])), 0)

    def test_designs_match_the_renderer(self):
        with open(SRC, encoding='utf-8') as f: body = re.search(r'export const PORTALS[^=]*= \{\n(.*?)\n\};', f.read(), re.S).group(1)
        self.assertEqual(sorted(re.findall(r'^  (\w+):', body, re.M)), sorted(kc.PORTALS))


if __name__ == '__main__': unittest.main()
