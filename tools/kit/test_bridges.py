"""A bridge floored in grass warns (compile.py arches, grass-bridge); a paved one doesn't. why: code/2026-12-21-no-grass-bridges

  python tools/kit/test_bridges.py
"""
import os, sys, unittest

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import compile as kc  # noqa: E402


def compiled(deck, h=4):
    """Two banks at h either side of a river, joined by a bridge (glyph B) with rails."""
    rows = ['AAAVVVVAAA'] * 3 + ['BBBBBBBBBB'] * 3 + ['AAAVVVVAAA'] * 3
    ts = [dict(id='t-a', glyph='A', name='the banks', h=h, mat='meadow', edge='open'),
          dict(id='t-b', glyph='B', name='the bridge', h=h, mat=deck, edge='parapet'),
          dict(id='t-v', glyph='V', name='the river', h=-4, mat='water', edge='open', walk=False)]
    return kc.compile_scene(dict(schema=1, name='t', G=2, terraces=ts, corners=rows, objects=[]))


class Bridges(unittest.TestCase):
    def found(self, r): return [f for f in r['findings'] if f['code'] == 'grass-bridge']

    def test_a_grass_bridge_warns_once_at_its_middle(self):
        for mat in kc.LAWN_MATS:
            r = compiled(mat)
            self.assertTrue(any(i['p'] == 'arch.through' for i in r['instances']))
            [f] = self.found(r)
            self.assertEqual((f['severity'], f['refs'], f['at']), ('warning', ['t-b'], [4.5, 4.0]))

    def test_a_paved_bridge_between_grass_banks_does_not(self):
        r = compiled('weathered')
        self.assertTrue(any(i['p'] == 'arch.through' for i in r['instances']))
        self.assertEqual(self.found(r), [])

    def test_a_grass_bridge_too_low_for_an_arch_warns_too(self):
        r = compiled('meadow', h=-3.5)
        self.assertFalse(any(i['p'] == 'arch.through' for i in r['instances']))
        self.assertEqual(len(self.found(r)), 1)

    def test_a_deck_is_laid_at_its_own_angle_over_the_river(self):
        rows = ['AAAAVVAAAA'] * 10
        ts = [dict(id='t-a', glyph='A', name='the banks', h=0, mat='meadow', edge='open'), dict(id='t-b', glyph='B', name='a bridge', h=0, mat='deck', edge='open'),
              dict(id='t-v', glyph='V', name='the river', h=-1, mat='water', edge='open', walk=False)]
        r = kc.compile_scene(dict(schema=1, name='t', G=2, terraces=ts, corners=rows, objects=[dict(id='deck-0', kind='deck', terrace='t-b', at=[4.5, 4.5], way=[0.8, 0.6], half=[5, 3])]))
        self.assertEqual(r['errors'], [])
        area = lambda f: sum(abs(sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(q, q[1:]))) / 2 * (1 if k == 0 else -1) for p in f['polys'] for k, q in enumerate(p))
        by = {f['id']: area(f) for f in r['floors']}
        self.assertAlmostEqual(by['t-b'], 60, places=3)
        self.assertAlmostEqual(by['t-v'], 4 * 18, places=3)   # (the river runs on under it)
        self.assertLess(by['t-a'] + by['t-v'], 18 * 18 - 5)   # (and the banks don't)
        self.assertEqual(r['spans'], [[9, 9, 0.8, 0.6, 5, 3]])


if __name__ == '__main__':
    unittest.main()
