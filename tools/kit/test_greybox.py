"""Greybox stand-ins by rule (compile.py, kit.json 'made'): a greybox vignette with a made piece ships as that piece, in
every room; one without is a compile warning (`greybox`), so no box-drawn stand-in reaches a shipped room unseen."""
import os, sys, unittest

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import compile as kc  # noqa: E402
import stone_styles  # noqa: E402


def compiled(piece):
    rows = ['P' * 9] * 6
    sc = dict(schema=1, name='t', G=2, terraces=[dict(id='t-p', glyph='P', name='paving', h=0, mat='paving', edge='open')],
              corners=rows, objects=[dict(kind='vignette', id='v1', piece=piece, at=[4, 2.5], front='S')])
    return kc.compile_scene(sc)


class Greybox(unittest.TestCase):
    def test_the_greybox_lamp_ships_as_the_made_lamp(self):
        r = compiled('vignette.lamp')
        [lamp] = [i for i in r['instances'] if i.get('src') == 'v1']
        self.assertEqual(lamp['p'], 'dress.lamp')
        self.assertEqual(lamp['parts'], {'post': 'lamp-post-iron', 'lantern': 'lantern-gold'})
        self.assertNotIn('greybox', [f['code'] for f in r['findings']])

    def test_a_greybox_piece_without_a_made_one_warns(self):
        r = compiled('vignette.bench-planter')
        self.assertIn('greybox', [f['code'] for f in r['findings'] if f['severity'] == 'warning'])

    def test_a_roof_block_nobody_walks_on_warns_as_a_stand_in(self):
        # two separate blocks of one stand-in terrace on paving: two warnings; a walked roof terrace (a deck) none
        rows = ['PPPPPPPPP', 'PBBPPPBBP', 'PBBPPPBBP', 'PPPPDDPPP', 'PPPPDDPPP', 'PPPPPPPPP']
        ts = [dict(id='t-p', glyph='P', name='paving', h=0, mat='flags', edge='open'),
              dict(id='t-b', glyph='B', name='the halls (placeholders)', h=8, mat='roof', edge='wall', walk=False),
              dict(id='t-d', glyph='D', name='a roof deck', h=0, mat='roof', edge='open')]
        r = kc.compile_scene(dict(schema=1, name='t', G=2, terraces=ts, corners=rows, objects=[]))
        found = [f for f in r['findings'] if f['code'] == 'stand-in']
        self.assertEqual(len(found), 2)
        self.assertTrue(all(f['severity'] == 'warning' and f['refs'] == ['t-b'] for f in found))

    def test_flat_coloured_stone_ground_warns_and_laid_stone_does_not(self):
        rows = ['PPPPPPPPP', 'PPPPPPPPP', 'FFFFFFFFF', 'FFFFFFFFF']
        ts = [dict(id='t-p', glyph='P', name='the flags', h=0, mat='flags', edge='open'),
              dict(id='t-f', glyph='F', name='the plain paving', h=0, mat='paving', edge='open')]
        r = kc.compile_scene(dict(schema=1, name='t', G=2, terraces=ts, corners=rows, objects=[]))
        self.assertEqual([f['refs'] for f in r['findings'] if f['code'] == 'stand-in'], [['t-f']])

    def test_a_range_asked_shorter_than_it_can_stand_warns(self):
        rows = ['P' * 15] * 10
        ts = [dict(id='t-p', glyph='P', name='flags', h=0, mat='flags', edge='open')]
        def found(length):
            o = dict(kind='building', id='b', building='range-academy', at=[7, 5], front='S', range=dict(length=length, storeys=2))
            r = kc.compile_scene(dict(schema=1, name='t', G=2, terraces=ts, corners=rows, objects=[o]))
            return [f['severity'] for f in r['findings'] if f['code'] == 'building-range']
        self.assertEqual(found(6), ['warning'])
        self.assertEqual(found(14.4), [])

    def test_the_laid_stones_are_tess_layouts(self):
        # tess_layout takes its LAID from stone_styles (no Pillow there, so this runs in CI); check it does, by source
        src = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'tess_layout.py'), encoding='utf-8').read()
        self.assertIn('LAID = stone_styles.LAID', src)
        self.assertEqual(set(kc.LAID_STONE), set(stone_styles.LAID))

    def test_every_made_piece_exists(self):
        for name, pc in kc.KIT['pieces'].items():
            if pc.get('made'):
                self.assertIn(pc['made']['piece'], kc.KIT['pieces'], name)


if __name__ == '__main__':
    unittest.main()
