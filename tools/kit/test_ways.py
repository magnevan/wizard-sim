"""Pieces in the way (compile.py: path mouths, `in-way`, `narrows-path`, STANDS; why: code/2026-12-17-pieces-in-the-way).
Small made-up scenes with known answers: a cobble path 2 cells wide running south into a road (a path mouth where they
meet) between two lawns; a piece dropped in the mouth warns `in-way`, one standing mid-path warns `narrows-path`, one
of a type in STANDS doesn't, and road lamps (`along: road`) keep out of the mouth but stand along a long kerb.

  python tools/kit/test_ways.py
"""
import os, sys, unittest

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import compile as kc  # noqa: E402

# corners: sunken lawn L either side of a cobble path P 4 u wide (corner columns 6-7), road R along the bottom
ROWS = ['LLLLLLPPLLLLLLL'] * 9 + ['RRRRRRRRRRRRRRR'] * 5
TERRACES = [dict(id='t-lawn', glyph='L', name='lawn', h=-1.5, mat='meadow', edge='open'),   # sunk: the path is the only way
            dict(id='t-path', glyph='P', name='path', h=0, mat='cobble', edge='open'),
            dict(id='t-road', glyph='R', name='road', h=-0.15, mat='road', edge='open')]


def findings(*objects, rows=ROWS):
    sc = dict(schema=1, name='t', G=2, terraces=TERRACES, corners=rows, objects=list(objects))
    r = kc.compile_scene(sc)
    return r, [f['code'] for f in r['findings']]


def piece(p, at, id_='s1'):
    return dict(kind='setpiece', id=id_, piece=p, at=at, front='S')


class Ways(unittest.TestCase):
    def test_a_piece_in_a_path_mouth_warns(self):
        _, codes = findings(piece('setpiece.post', [6.5, 8.6]))
        self.assertIn('in-way', codes)

    def test_a_piece_closing_a_path_warns(self):
        # mid-path, away from the mouth: a 2 u pier on a 4 u path leaves 1 u a side
        _, codes = findings(piece('setpiece.gate-pier', [6.5, 3]))
        self.assertIn('narrows-path', codes)

    def test_a_piece_leaving_room_is_fine(self):
        wide = ['LLLPPPPPPPPPLLL'] * 9 + ['RRRRRRRRRRRRRRR'] * 5   # a 8-cell plaza: room either side of a pier
        _, codes = findings(piece('setpiece.gate-pier', [7, 3]), rows=wide)
        self.assertNotIn('narrows-path', codes)
        self.assertNotIn('in-way', codes)

    def test_a_piece_that_stands_by_type_is_not_flagged(self):
        self.assertIn('setpiece.purifier-tower', kc.STANDS)
        _, codes = findings(piece('setpiece.purifier-drum', [6.5, 3]))
        self.assertNotIn('narrows-path', codes)
        self.assertNotIn('in-way', codes)

    def test_every_exemption_has_a_reason_and_a_piece(self):
        for p, why in kc.STANDS.items():
            self.assertIn(p, kc.KIT['pieces'], p)
            self.assertTrue(why.strip(), p)

    def test_road_lamps_keep_out_of_the_mouth(self):
        kc.KIT['styles']['t-lamps'] = dict(rules=[{'along': 'road', 'spacing': 1, 'inset': 0.6, 'put': ['dress.lamp']}])
        try:
            dress = dict(kind='dress', id='d1', style='t-lamps', seed=1)
            r, codes = findings(dress)   # the path's whole kerb with the road is a mouth: no lamp on it
            self.assertEqual([i for i in r['instances'] if i['p'] == 'dress.lamp'], [])
            self.assertNotIn('in-way', codes)
            wide = ['LLPPPPPPPPPPPPL'] * 9 + ['RRRRRRRRRRRRRRR'] * 5   # a plaza's long kerb is no mouth: lamps along it
            r, _ = findings(dress, rows=wide)
            self.assertTrue([i for i in r['instances'] if i['p'] == 'dress.lamp'])
        finally:
            del kc.KIT['styles']['t-lamps']

if __name__ == '__main__':
    unittest.main()
