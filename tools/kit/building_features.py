"""The parts of a building's silhouette features that stand on the ground, for compile.py: an entrance porch (its
landing and its colonnade), a tower from the ground up and a cross gable's pavilion. game/packages/client/src/world/
building/features.ts grows every feature into volumes; this is the same layout, line for line, for only those that touch
the ground, since only they block or are walked on (building-features.test.ts holds the two to the same answer).
Turrets, chimneys, gables on the wall top and a raised ridge stand above the ground and are left out here. A volume
whose outline bends inward is drawn as wings there; here its outline blocks as it is."""
import math


def r4(x):
    return math.floor(x * 1e4 + 0.5) / 1e4


def jsround(x):
    """JavaScript's Math.round (halves up), not Python's round (halves to even), so counts match features.ts."""
    return math.floor(x + 0.5)


# the numbers each kind needs, as features.ts NEEDS: a feature missing one, or holding something else there, is skipped
NEEDS = dict(tower=('width', 'out', 'from', 'rise', 'spire'), chimneys=('count', 'width', 'depth', 'rise'), crossGable=('count', 'width', 'out'),
             raise_=('at', 'width', 'by'), porch=('wall', 'at', 'width', 'depth', 'height', 'landing', 'pitch'))
# a tower starting lower than this stands on the ground (features.ts GROUND_TOWER)
GROUND_TOWER = 2.4


def _num(x):
    return isinstance(x, (int, float)) and not isinstance(x, bool) and math.isfinite(x)


def valid(f):
    """Whether a feature has an id, every number its kind needs, numbers in the optional ones it has and lists of numbers for
    its walls and corners (features.ts valid)."""
    if not isinstance(f, dict) or not isinstance(f.get('id'), str): return False
    if any(f.get(k) is not None and not _num(f[k]) for k in ('along', 'stage', 'back', 'pitch')): return False
    need = NEEDS.get('raise_' if f.get('kind') == 'raise' else f.get('kind'))
    if need is None or not all(_num(f.get(k)) for k in need): return False
    return all(f.get(k) is None or (isinstance(f[k], list) and all(_num(x) for x in f[k])) for k in ('walls', 'corners'))


def cross_count(count, length):
    """How many cross gables fit on a wall: `count`, fewer where each would come out narrower than 0.8 m (0: none fit)."""
    return max(0, min(max(1, jsround(count)), math.floor((length - 0.3) / 1.1 + 1e-9)))


def _area(p):
    return sum(p[i][0] * p[(i + 1) % len(p)][1] - p[(i + 1) % len(p)][0] * p[i][1] for i in range(len(p))) / 2


def _ccw(p):
    return list(reversed(p)) if _area(p) < 0 else p


def _convex(poly):
    p = [list(q) for q in poly]
    if _area(p) < 0: p = p[::-1]
    n = len(p)
    return all((p[(i + 1) % n][0] - p[i][0]) * (p[(i + 2) % n][1] - p[(i + 1) % n][1]) - (p[(i + 1) % n][1] - p[i][1]) * (p[(i + 2) % n][0] - p[(i + 1) % n][0]) >= -1e-7 for i in range(n))


def _wings(poly):
    """Whether wings.ts draws this outline as wings: bent inward, every wall square to its longest one (wingRects)."""
    p = [list(q) for q in poly]
    if len(p) < 4: return False
    if _area(p) < 0: p = p[::-1]
    if abs(_area(p)) >= 1e-7 and _convex(p): return False
    best, u = 0, (1, 0)
    for i, a in enumerate(p):
        b = p[(i + 1) % len(p)]
        L = math.hypot(b[0] - a[0], b[1] - a[1])
        if L > best: best, u = L, ((b[0] - a[0]) / L, (b[1] - a[1]) / L)
    loc = [(q[0] * u[0] + q[1] * u[1], -q[0] * u[1] + q[1] * u[0]) for q in p]
    return all(abs(loc[i][0] - loc[(i + 1) % len(loc)][0]) <= 1e-6 or abs(loc[i][1] - loc[(i + 1) % len(loc)][1]) <= 1e-6 for i in range(len(loc)))


def _walls(v, cell):
    p = [[q[0] * cell, q[1] * cell] for q in v['poly']]
    if _area(p) < 0: p = p[::-1]
    out = []
    for i, a in enumerate(p):
        b = p[(i + 1) % len(p)]
        L = math.hypot(b[0] - a[0], b[1] - a[1]) or 1
        d = ((b[0] - a[0]) / L, (b[1] - a[1]) / L)
        out.append(dict(a=a, b=b, d=d, n=(d[1], -d[0]), len=L))
    return out


def _rect(c, d, along, across):
    n = (d[1], -d[0])
    k = lambda sa, sn: [c[0] + d[0] * along * sa + n[0] * across * sn, c[1] + d[1] * along * sa + n[1] * across * sn]
    return _ccw([k(-1, -1), k(1, -1), k(1, 1), k(-1, 1)])


def _ngon(c, n, sides, w):
    r = w / 2 / math.cos(math.pi / sides)
    t0 = math.atan2(n[1], n[0]) + math.pi / sides
    return _ccw([[c[0] + r * math.cos(t0 + 2 * math.pi * k / sides), c[1] + r * math.sin(t0 + 2 * math.pi * k / sides)] for k in range(sides)])


def _front(poly, n):
    for j, p in enumerate(poly):
        q = poly[(j + 1) % len(poly)]
        L = math.hypot(q[0] - p[0], q[1] - p[1]) or 1
        if ((q[1] - p[1]) / L) * n[0] - ((q[0] - p[0]) / L) * n[1] > 0.9: return j
    return -1


def _edge_kinds(v):
    """model.ts edgeKinds without leaning on neighbours: which walls a roof slopes up from."""
    p = [list(q) for q in v['poly']]
    if _area(p) < 0: p = p[::-1]
    r = v.get('roof', {})
    outs = []
    for i, a in enumerate(p):
        b = p[(i + 1) % len(p)]
        L = math.hypot(b[0] - a[0], b[1] - a[1]) or 1
        outs.append(((b[1] - a[1]) / L, -(b[0] - a[0]) / L))
    if r.get('kind') == 'hip': return ['eave'] * len(p)
    if r.get('kind') == 'shed':
        k = (r.get('edge') or 0) % len(p)
        return ['eave' if i == k else 'gable' for i in range(len(p))]
    if r.get('kind') == 'gable':
        ax = 1 if r.get('axis') == 'y' else 0
        kinds = ['gable' if abs(o[ax]) > 0.72 else 'eave' for o in outs]
        return kinds if 'eave' in kinds else ['gable'] * len(p)
    return ['gable'] * len(p)


def ground_parts(v, f, cell):
    """The ground volumes one feature grows into ({id, poly (cells), base, top, ...}), as features.ts grow builds them."""
    ws, out = _walls(v, cell), []
    base0 = v.get('base', 0)

    def add(poly, base, top, **more):
        out.append(dict(id=f"{v['id']}~{f['id']}~{add.k}", name=f"{v.get('name', v['id'])}: {f.get('name', '')}", of=v['id'],
                        poly=[[r4(p[0] / cell), r4(p[1] / cell)] for p in poly], base=r4(base), top=r4(top), **more))

    # the volumes' numbering counts every part features.ts makes, above ground or not, so the ids match
    add.k = 0
    kind = f.get('kind')
    if kind == 'tower':
        sides = {'square': 4, 'octagon': 8}.get(f.get('shape'), 12)
        w = max(0.6, f['width'])
        if f['from'] >= GROUND_TOWER: return []
        spots = []
        for i, e in enumerate(ws):
            if f.get('at') == 'corner':
                if f.get('corners') is not None and i not in f['corners']: continue
                p = ws[(i - 1) % len(ws)]
                bx, by = p['n'][0] + e['n'][0], p['n'][1] + e['n'][1]
                bl = math.hypot(bx, by) or 1
                spots.append(([e['a'][0] + bx / bl * f['out'], e['a'][1] + by / bl * f['out']], e['n']))
            else:
                if f.get('walls') is not None and i not in f['walls']: continue
                t = e['len'] * min(1, max(0, 0.5 if f.get('along') is None else f['along']))
                off = f['out'] - w / 2
                spots.append(([e['a'][0] + e['d'][0] * t + e['n'][0] * off, e['a'][1] + e['d'][1] * t + e['n'][1] * off], e['n']))
        top = max(base0 + 1, v['top'] + f['rise'])
        stage = (f.get('stage') or 0) > 0 and sides == 4
        for c, n in spots:
            poly = _rect(c, (-n[1], n[0]), w / 2, w / 2) if sides == 4 else _ngon(c, n, sides, w)
            add(poly, base0, top, roof=dict(kind='flat' if stage or f.get('spire', 0) <= 1 else 'hip'))
            add.k += 1 + (1 if stage else 0)
    elif kind == 'crossGable':
        # a volume drawn as wings (wings.ts) has no cross gables
        if v.get('roof', {}).get('kind') == 'flat' or f.get('out', 0) <= 0.05 or _wings(v['poly']): return []
        kinds = _edge_kinds(v)
        par = [e['a'] for e in ws]
        cx, cy = sum(p[0] for p in par) / len(par), sum(p[1] for p in par) / len(par)
        for i, e in enumerate(ws):
            if kinds[i] != 'eave' or (f.get('walls') is not None and i not in f['walls']): continue
            reach = max(0.5, (cx - e['a'][0]) * -e['n'][0] + (cy - e['a'][1]) * -e['n'][1])
            n = cross_count(f['count'], e['len'])
            if n < 1: continue
            w = min(max(0.8, f['width']), e['len'] / n - 0.3)
            for k in range(n):
                t = e['len'] * (k + 0.5) / n
                o = f['out']
                mid = [e['a'][0] + e['d'][0] * t + e['n'][0] * (o - reach) / 2, e['a'][1] + e['d'][1] * t + e['n'][1] * (o - reach) / 2]
                add(_rect(mid, e['d'], w / 2, (o + reach) / 2), base0, v['top'], roof=dict(kind='gable'))
                add.k += 1
    elif kind == 'porch':
        e = ws[jsround(f['wall']) % len(ws)]
        t = e['len'] * min(1, max(0, f['at']))
        w, dp, land = max(1.2, f['width']), max(0.8, f['depth']), max(0.15, min(0.75, f['landing']))
        P = lambda s, o: [e['a'][0] + e['d'][0] * s + e['n'][0] * o, e['a'][1] + e['d'][1] * s + e['n'][1] * o]
        lp = _rect(P(t, (dp + 0.5) / 2 - 0.05), e['d'], w / 2 + 0.35, (dp + 0.5) / 2 + 0.05)
        add(lp, base0, base0 + land, roof=dict(kind='flat'), steps=dict(walls=[_front(lp, e['n'])], tread=0.34, rise=0.15))
        add.k += 1
        pp = _rect(P(t, dp / 2 + 0.02), e['d'], w / 2, dp / 2)
        pf = _front(pp, e['n'])
        add(pp, base0 + land, base0 + land + max(2, f['height']), roof=dict(kind='gable'),
            colonnade=dict(walls=[k for k in range(4) if k != (pf + 2) % 4], spacing=w if w < 4.6 else w / 3, width=0.38, round=True, beam=0.55, pedestal=0.35, capitals=True))
    return out


def ground_volumes(doc):
    """The building's volumes with the ground parts of every volume's features after it."""
    cell = doc.get('cell', 1.0)
    out = []
    for v in doc.get('volumes', []):
        out.append(v)
        if len(v.get('poly') or []) < 3: continue
        for f in v.get('features') or []:
            if not f.get('hidden') and valid(f): out.extend(ground_parts(v, f, cell))
    return out
