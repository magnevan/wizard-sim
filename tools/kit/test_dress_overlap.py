"""Two dress objects over one wall (the opening's wall foot and a place's own style) never hang two vines on one section
(compile.py, dress drape/grow: a section another dress object vined is skipped)."""
import os, sys, unittest

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import compile as kc  # noqa: E402


def scene(n):
    rows = ['H' * 16] * 5 + ['L' * 16] * 5    # a terrace 3 m up over a lower one: one long retaining wall between them
    terr = [dict(id='t-h', glyph='H', name='up', h=3, mat='paving', edge='retain'),
            dict(id='t-l', glyph='L', name='down', h=0, mat='paving', edge='open')]
    objs = [dict(kind='dress', id=f'd{k}', name=f'dressing {k}', style='infirmary-cove', seed=k) for k in range(n)]
    return dict(schema=1, name='t', G=2, terraces=terr, corners=rows, objects=objs)


def vines(r):
    out = {}
    for i in r['instances']:
        if i['p'].startswith('vine.'): out.setdefault((i['x'], i['y'], i['x2'], i['y2']), set()).add(i['src'])
    return out


class DressOverlap(unittest.TestCase):
    def test_one_dressing_vines_the_wall(self):
        self.assertTrue(vines(kc.compile_scene(scene(1))))

    def test_a_second_dressing_never_stacks_on_a_vined_section(self):
        v = vines(kc.compile_scene(scene(3)))
        self.assertTrue(v)
        self.assertEqual([k for k, s in v.items() if len(s) > 1], [])


if __name__ == '__main__':
    unittest.main()
