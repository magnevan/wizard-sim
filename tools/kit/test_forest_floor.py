"""Forest floor only under the crowns (compile.py `crown_disc`): a woods level compiles as meadow except under the trees
standing on it, so a treeless band of woods never reads as a flat strip of leaf litter."""
import os, sys, unittest
from shapely.geometry import Point, Polygon
from shapely.ops import unary_union

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import compile as kc  # noqa: E402


def floors(trees):
    sc = dict(schema=1, name='t', G=2, corners=['W' * 16] * 12, objects=[dict(kind='setpiece', id=f't{n}', piece='setpiece.tree-birch', at=at) for n, at in enumerate(trees)],
              terraces=[dict(id='t-w', glyph='W', name='woods', h=0, mat='woods', edge='open')])
    out = {}
    for f in kc.compile_scene(sc)['floors']:
        out.setdefault(f['mat'], []).extend(Polygon(o, holes) for o, *holes in f['polys'])
    return {m: unary_union(ps) for m, ps in out.items()}


class ForestFloor(unittest.TestCase):
    def test_treeless_woods_is_meadow(self):
        self.assertEqual(set(floors([])), {'meadow'})

    def test_woods_floor_under_a_crown_only(self):
        f = floors([[7.5, 5.5]])
        self.assertTrue(f['woods'].contains(Point(15, 11)))          # under the tree (u)
        self.assertTrue(f['meadow'].contains(Point(2, 2)))           # out in the open
        self.assertLess(f['woods'].area, f['meadow'].area)
        self.assertLess(f['woods'].intersection(f['meadow']).area, 1e-6)

    def test_neighbours_run_into_one_irregular_patch_with_grass_in_it(self):
        f = floors([[5.5, 5.5], [8.5, 5.5]])
        w = f['woods']
        self.assertEqual(len(getattr(w, 'geoms', [w])), 1)                       # one patch, not two circles
        self.assertTrue(any(len(g.interiors) for g in getattr(w, 'geoms', [w])))  # the grass bites in


if __name__ == '__main__':
    unittest.main()
