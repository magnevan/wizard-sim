"""Checks for range pieces in compile.py: a malformed range (the file's or the placement's) is a problem, never a crash,
and the placement stands its file as it is.

  python tools/kit/test_range.py      (or python -m pytest tools/kit/test_range.py)

The game's test (game/packages/client/test/building-in-game.test.ts) holds rangeProblem to the same
cases (range-cases.json).
"""
import copy, json, os, sys, time, unittest

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import compile as C  # noqa: E402

DOC = json.load(open(os.path.join(HERE, 'buildings', 'range-academy.building.json'), encoding='utf-8'))
CASES = json.load(open(os.path.join(HERE, 'range-cases.json'), encoding='utf-8'))['cases']


def with_file(change):
    doc = copy.deepcopy(DOC)
    if 'file' in change:
        if change['file'] is None: doc.pop('range')
        else: doc['range'].update(change['file'])
    return doc


class RangeProblems(unittest.TestCase):
    def test_cases(self):
        for c in CASES:
            doc = with_file(c)
            self.assertEqual(C.range_problem(doc, c['opts']), c['problem'], c)
            if c['problem']: self.assertIs(C.range_of(doc, c['opts']), doc)   # stands as it is, no crash

    def test_scene_places_it_as_it_is(self):
        sc = json.load(open(os.path.join(HERE, 'scenes', 'buildings.scene.json'), encoding='utf-8'))
        for o in sc['objects']:
            if o['id'] == 'r2': o['range'] = {'length': 1e5}
        t = time.time(); r = C.compile_scene(sc)
        self.assertLess(time.time() - t, 60)
        self.assertEqual([f['code'] for f in r['findings'] if f['severity'] == 'error'], ['building-range'])
        self.assertEqual([b['building'] for b in r['buildings']], ['stone-demo', 'range-academy', 'range-academy', 'range-academy', 'gate-main', 'gate-standard', 'gate-postern', 'gate-standard-side', 'gate-main-side'])

    def test_footings_under_a_stretched_end(self):
        # the yard's east edge lowered 0.6 m: the long range's east pavilion, put there by its stretch, gets a footing
        sc = json.load(open(os.path.join(HERE, 'scenes', 'buildings.scene.json'), encoding='utf-8'))
        sc['terraces'].append(dict(id='t-low', glyph='Q', name='a lower strip', h=-0.6, mat='plaza', edge='parapet'))
        sc['corners'] = [r[:38] + 'QQQQQ' + r[43:] if 26 <= i <= 39 else r for i, r in enumerate(sc['corners'])]
        r = C.compile_scene(sc)
        self.assertEqual([f['code'] for f in r['findings'] if f['code'].startswith('building')], [])
        r2 = next(i for i in r['instances'] if i.get('src') == 'r2')
        self.assertEqual(r2['range'], {'length': 22, 'storeys': 3})
        self.assertAlmostEqual(r2['footings']['e2'], 0.6)
        self.assertNotIn('e1', r2['footings'])


if __name__ == '__main__':
    unittest.main()
