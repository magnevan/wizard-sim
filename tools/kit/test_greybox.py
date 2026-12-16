"""Greybox stand-ins by rule (compile.py, kit.json 'made'): a greybox vignette with a made piece ships as that piece, in
every room; one without is a compile warning (`greybox`), so no box-drawn stand-in reaches a shipped room unseen."""
import os, sys, unittest

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import compile as kc  # noqa: E402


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

    def test_every_made_piece_exists(self):
        for name, pc in kc.KIT['pieces'].items():
            if pc.get('made'):
                self.assertIn(pc['made']['piece'], kc.KIT['pieces'], name)


if __name__ == '__main__':
    unittest.main()
