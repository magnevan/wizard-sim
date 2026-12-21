"""Range pieces (world/building/range.ts, line for line): a building file stood with a placement's own length, storeys
and roof. Kept free of shapely, so the game's tests can run it (building-in-game.test.ts).
why: code/2026-12-15-building-range-pieces"""
import json, math

from building_features import GROUND_TOWER  # a tower starting this high is a turret, corbelled out


def _round(x):
    """JavaScript's Math.round (halves up)."""
    return math.floor(x + 0.5)


def _holds(pl, p):
    """Even-odd point in polygon (world/building/model.ts holds)."""
    c = False; j = len(pl) - 1
    for i in range(len(pl)):
        a, b = pl[i], pl[j]
        if (a[1] > p[1]) != (b[1] > p[1]) and p[0] < (b[0] - a[0]) * (p[1] - a[1]) / (b[1] - a[1]) + a[0]: c = not c
        j = i
    return c


def _centroid(p):
    return (sum(q[0] for q in p) / len(p), sum(q[1] for q in p) / len(p))


def _raise_tops(doc, ids, d):
    """world/building/model.ts raiseTops, line for line: the chosen volumes' tops move by d, and what stands on a moved
    top rides up whole."""
    done = []
    def lift(v, by, whole):
        if any(x is v for x in done): return
        done.append(v); old = v['top']
        if whole: v['base'] = v.get('base', 0) + by
        v['top'] = v['top'] + by if whole else max(v.get('base', 0) + 0.25, v['top'] + by)
        for o in doc['volumes']:
            if not any(x is o for x in done) and len(o.get('poly') or []) >= 3 and abs(o.get('base', 0) - old) < 0.02 and (_holds(v['poly'], _centroid(o['poly'])) or _holds(o['poly'], _centroid(v['poly']))):
                lift(o, v['top'] - old, True)
    for v in sorted([x for x in doc['volumes'] if x['id'] in ids], key=lambda x: x.get('base', 0)): lift(v, d, False)


RANGE_ROOFS = ('flat', 'hip', 'gable', 'shed')
RANGE_MAX_LENGTH, RANGE_MAX_STOREYS = 200, 12   # world/building/range.ts MAX_LENGTH, MAX_STOREYS


def _num(x):
    return isinstance(x, (int, float)) and not isinstance(x, bool) and math.isfinite(x)


def range_problem(doc, opts):
    """What is wrong with a placement's `range` ({length?, storeys?, roof?}) or its file's (`range: {stretch?, storey,
    storeys, main?, roofs?}`), or None: world/building/range.ts rangeProblem, line for line."""
    r = doc.get('range')
    if not isinstance(r, dict): return 'the building file has no range'
    if not _num(r.get('storey')) or r['storey'] <= 0: return "the file's range.storey is not a positive number"
    if not _num(r.get('storeys')) or r['storeys'] < 1: return "the file's range.storeys is not 1 or more"
    st = r.get('stretch')
    if st is not None and not (isinstance(st, list) and len(st) == 2 and all(_num(x) for x in st) and st[1] > st[0]): return "the file's range.stretch is not [from, to]"
    for k in ('main', 'roofs'):
        if r.get(k) is not None and not (isinstance(r[k], list) and all(isinstance(x, str) for x in r[k])): return f"the file's range.{k} is not a list of volume ids"
    if not isinstance(opts, dict): return 'range is not an object'
    for k, top in (('length', RANGE_MAX_LENGTH), ('storeys', RANGE_MAX_STOREYS)):
        x = opts.get(k)
        if x is not None and (not _num(x) or x <= 0): return f'range.{k} is not a positive number'
        if x is not None and x > top: return f'range.{k} is over {top}'
    if opts.get('roof') is not None and opts['roof'] not in RANGE_ROOFS: return 'range.roof is not flat, hip, gable or shed'
    return None


def range_of(doc, opts):
    """The building a placement with `range` stands: world/building/range.ts rangeOf, line for line (stretched along
    the plan's x within the file's range.stretch, raised by range.storey a storey, the main volumes' roof swapped)."""
    r = doc.get('range')
    if not r or not opts or range_problem(doc, opts): return doc
    out = json.loads(json.dumps(doc))
    vols = [v for v in out['volumes'] if len(v.get('poly') or []) >= 3]; xs = [p[0] for v in vols for p in v['poly']]
    if not xs: return out
    main = lambda v: v['id'] in r['main'] if r.get('main') is not None else v.get('base', 0) <= 0.05
    if opts.get('length') is not None:
        lo, hi = min(xs), max(xs); x0, x1 = r.get('stretch') or (lo, hi); w = x1 - x0
        if w > 1e-6:
            grow = max(-w * (1 - 0.3), opts['length'] / out['cell'] - (hi - lo)); k = (w + grow) / w
            at = lambda x: x if x <= x0 else x + grow if x >= x1 else x0 + (x - x0) * k
            for v in vols: v['poly'] = [[round(at(p[0]), 4), p[1]] for p in v['poly']]
    if opts.get('storeys') is not None:
        d = (max(1, _round(opts['storeys'])) - r['storeys']) * r['storey']
        if d:
            ids = [v['id'] for v in vols if main(v)]
            _raise_tops(out, ids, d)
            for v in vols:
                if v['id'] in ids:
                    for o in v.get('openings') or []:
                        if (o.get('rows') or 1) >= 1 and o['sill'] < r['storey']: o['rows'] = max(1, (o.get('rows') or 1) + _round(d / r['storey']))
            # a turret keeps its place under the wall top: it starts as much higher or lower as the wall moved, never so low it stands on the ground
            for v in vols:
                if v['id'] in ids:
                    for f in v.get('features') or []:
                        if f.get('kind') == 'tower' and _num(f.get('from')) and f['from'] >= GROUND_TOWER: f['from'] = round(max(GROUND_TOWER, f['from'] + d), 4)
    if opts.get('roof') in RANGE_ROOFS:
        for v in vols:
            if (v['id'] in r['roofs'] if r.get('roofs') is not None else main(v)): v['roof']['kind'] = opts['roof']
    return out
