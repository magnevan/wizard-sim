"""A bridge floored in grass warns (compile.py arches, grass-bridge); a paved one doesn't. why: code/2026-12-21-no-grass-bridges

  python tools/kit/test_bridges.py
"""
import os, sys, unittest

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import compile as kc  # noqa: E402


def compiled(deck, bank='meadow'):
    """Two banks 4 m up either side of a river, joined by a bridge (glyph B) with rails."""
    rows = ['AAAVVVVAAA'] * 3 + ['BBBBBBBBBB'] * 3 + ['AAAVVVVAAA'] * 3
    ts = [dict(id='t-a', glyph='A', name='the banks', h=4, mat=bank, edge='open'),
          dict(id='t-b', glyph='B', name='the bridge', h=4, mat=deck, edge='parapet'),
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


if __name__ == '__main__':
    unittest.main()
