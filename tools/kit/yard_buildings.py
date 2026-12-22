"""The drill yard's buildings from the building system, in place of its white boxes (the armoury and the ranges).

  python tools/kit/yard_buildings.py          # rewrites tools/kit/scenes/yard.scene.json and battery.scene.json
  then: python tools/opening-paper-map/planting.py (it lays the yard's own planting round the buildings),
  python tools/kit/compose.py opening, python tools/kit/compile.py opening --room, and in game/: npm run content:build

The yard was traced once from tools/place-plans/plans/yard-d.py, whose 'the ranges' and 'armoury' were blocks of
roof (terraces t-ranges and t-armoury). This stands buildings there instead, round the plan's arc:
- three range pieces (range-yard, the middle one range-yard-gate with its gate on the pit's axis) along chords of the
  arc, their fronts to the pit, joined at the kinks by round towers (yard-tower), and one tower at the free east end;
- the armoury (yard-armoury) at the horseshoe's west end, its door to the rack;
- the shut gate on the lane in from the north road (road_gate.py: two low towers, iron leaves) and, from it, a low
  wall round the whole yard with walkable lawn outside (tidy());
- the ground under and just behind them a non-walk floor at the pit's height (t-ranges-foot, so the paving runs on
  under their walls), in front of them the pit's path, and behind them meadow at the rim's height (t-behind).
And in the battery, its storehouse block (t-store) becomes battery-store on the rear yard's paving.
Run it once on the traced scene; run again it finds no t-ranges or t-armoury and only re-places the objects.
why: code/2026-12-16-building-turn
"""
import json, math, os
from scene import dump   # the scenes' one layout
import road_gate
from shapely.geometry import Point, Polygon

HERE = os.path.dirname(os.path.abspath(__file__))
SCENES = os.path.join(HERE, 'scenes')
BUILDINGS = os.path.join(HERE, 'buildings')

U0, V0 = -44, -46                 # plan (U, V) of corner (0, 0); one corner is 2 plan units (= 2 u)
RJ = 30.5                         # u: the plan radius of the ranges' fronts at the kinks (their middles stand at about 28)
# degrees (plan: 90 down the screen): the arc's ends and kinks, the middle range centred on 270; the east range is
# shorter than the plan's arc (335), so its end tower stays clear of the rim's north-east tip and its flight
KINKS = [205, 248.3, 291.7, 322]
TOWER_BACK = 4.6                  # u: a kink's tower stands this far behind the kink, on its bisector
ARMOURY = (33, 192)               # the plan's armoury: its centre's radius and angle
ARMOURY_FACE = 30                 # degrees its front turns from the pit's centre toward the south, so the game camera sees its door
# corners: the lane's gate, west of the marker 'gate' [49, 32]; its paving's edges (road_gate.py). Two matching low
# towers, and no walls of its own: the yard's wall (ENCLOSURE) runs from them
LANE_GATE = dict(x=46.5, edge_n=30.5, edge_s=34.5, lodge='gate-kiosk', leaf_h=2.0, wall=0, shut=True)
# corners: the line of the low wall round the shut yard, from the gate's north tower round to its south one. The lawn
# outside it is walkable and the ground inside is not, so nothing stops a wizard but what they can see
ENCLOSURE = [(46.5, 13), (40, 6), (32, 0.5), (16, 0.5), (9, 2), (4, 8), (0.5, 12), (0.5, 32), (12, 44), (40, 44), (46.5, 37.5)]
DEPTH = 9.0                       # u: how deep the ground under a range runs behind its front (the range is 8 u deep)

corner = lambda u, v: [round((u - U0) / 2, 3), round((v - V0) / 2, 3)]
polar = lambda r, a: (r * math.cos(math.radians(a)), r * math.sin(math.radians(a)))
bearing = lambda dx, dy: round(math.degrees(math.atan2(dx, -dy)) % 360, 3)   # compile.py front_of, the other way


def extent(name):
    """A building file's plan box (m): x0, x1, y0, y1."""
    d = json.load(open(os.path.join(BUILDINGS, f'{name}.building.json'), encoding='utf-8'))
    pts = [p for v in d['volumes'] if len(v.get('poly') or []) >= 3 for p in v['poly']]
    c = d['cell']
    return min(p[0] for p in pts) * c, max(p[0] for p in pts) * c, min(p[1] for p in pts) * c, max(p[1] for p in pts) * c


def range_front(name):
    """u from a range file's footprint middle forward to its main front wall (plan y 4 cells)."""
    x0, x1, y0, y1 = extent(name)
    return (4 * 1.2 - (y0 + y1) / 2) / 0.6


def layout():
    """The buildings (scene objects) and the shapes that decide the ground: each range's chord and the armoury's box."""
    objs, chords = [], []
    kinks = KINKS
    for k in range(3):
        a, b = kinks[k], kinks[k + 1]
        pa, pb = polar(RJ, a), polar(RJ, b)
        mx, my = (pa[0] + pb[0]) / 2, (pa[1] + pb[1]) / 2
        L = math.hypot(pb[0] - pa[0], pb[1] - pa[1])
        nx, ny = -mx / math.hypot(mx, my), -my / math.hypot(mx, my)          # toward the pit
        name = 'range-yard-gate' if k == 1 else 'range-yard'
        back = range_front(name)
        cx, cy = mx - nx * back, my - ny * back
        objs.append({'id': f'range-{k + 1}', 'kind': 'building', 'building': name, 'at': corner(cx, cy), 'front': 'S', 'turn': bearing(nx, ny),
                     'range': {'length': round(L * 0.6 + 0.6, 2)},
                     'name': ['the west range', 'the middle range: its gate on the pit\'s axis', 'the east range'][k] + ' (round the drill yard)'})
        chords.append((pa, pb, (nx, ny)))
    for k, a in enumerate(kinks[1:]):
        tx, ty = polar(RJ + TOWER_BACK, a)
        objs.append({'id': f'tower-{k + 1}', 'kind': 'building', 'building': 'yard-tower-end' if k == 2 else 'yard-tower', 'at': corner(tx, ty), 'front': 'S',
                     'turn': bearing(-tx / math.hypot(tx, ty), -ty / math.hypot(tx, ty)),
                     'name': 'the tower at the east end of the ranges' if k == 2 else f'the tower at the ranges\' {["west", "east"][k]} kink'})
    r, a = ARMOURY
    ax, ay = polar(r, a)
    objs.append({'id': 'armoury', 'kind': 'building', 'building': 'yard-armoury', 'at': corner(ax, ay), 'front': 'S',
                 'turn': bearing(-math.cos(math.radians(a + ARMOURY_FACE)), -math.sin(math.radians(a + ARMOURY_FACE))), 'name': 'the armoury: its door to the rack'})
    # the open gate on the lane in from the north road (the scene's marker 'gate'): a lodge each side, its leaves swung back
    # (shut since the drill moved to the gate guards' yard: design/2026-12-22-guards-yard-by-the-main-gate), and by it the
    # students' dead bench machines, off the lane's middle
    for k, (x, y, t) in enumerate(((47.75, 31.75, 82), (47.7, 33.55, 104), (49.65, 33.4, 12))):
        objs.append({'kind': 'setpiece', 'id': f'dead-machine-{k}', 'piece': 'setpiece.bench-machine', 'at': [x, y], 'front': 'S', 'turn': t, 'name': "a dead bench machine at the old yard's shut gate"})
    objs += road_gate.gate('gate-lane', 'the yard\'s gate on the lane in from the north road', **LANE_GATE)
    return objs, chords


def ground(u, v, chords):
    """What a corner of the old blocks becomes: 'front' (the pit's path), 'foot' (under a building) or 'behind'."""
    g = ground_(u, v, chords)
    # a tower's foot, with a corner's slack round it (yard-tower: 2.35 cells, 4.7 u across its middle)
    if g == 'behind' and any(math.hypot(u - tx, v - ty) < 6.5 for tx, ty in (polar(RJ + TOWER_BACK, a) for a in KINKS[1:])): return 'foot'
    return g


def ground_(u, v, chords):
    r, a = math.hypot(u, v), math.degrees(math.atan2(v, u)) % 360
    # the armoury's box, turned to its angle: 16 u along, 12 u deep, plus a corner's slack
    ar, aa = ARMOURY
    t = math.radians(aa + ARMOURY_FACE); cx, cy = polar(ar, aa)
    along, deep = -(u - cx) * math.sin(t) + (v - cy) * math.cos(t), (u - cx) * math.cos(t) + (v - cy) * math.sin(t)
    if abs(along) <= 10 and -7 <= deep <= 8: return 'foot' if deep > -6.2 else 'front'
    for pa, pb, (nx, ny) in chords:
        a0, a1 = (math.degrees(math.atan2(p[1], p[0])) % 360 for p in (pa, pb))
        if not (a0 - 3 <= a <= a1 + 3): continue
        d = -((u - pa[0]) * nx + (v - pa[1]) * ny)        # u behind the chord's front
        if d < -0.5: return 'front'
        if d <= DEPTH: return 'foot'
    return 'behind' if r > RJ else 'front'


def yard():
    path = os.path.join(SCENES, 'yard.scene.json')
    sc = json.load(open(path, encoding='utf-8'))
    objs, chords = layout()
    T = {t['id']: t for t in sc['terraces']}
    if 't-ranges' in T or 't-armoury' in T:
        gl = {t['glyph']: t['id'] for t in sc['terraces']}
        old = {T[i]['glyph'] for i in ('t-ranges', 't-armoury') if i in T}
        sc['terraces'] = [t for t in sc['terraces'] if t['id'] not in ('t-ranges', 't-armoury')]
        sc['terraces'] += [
            {'id': 't-ranges-foot', 'glyph': 'F', 'name': 'under the ranges and the armoury (the pit\'s paving runs on under their walls)', 'h': 3, 'mat': 'setts', 'edge': 'parapet', 'walk': False},
            {'id': 't-behind', 'glyph': 'H', 'name': 'meadow behind the ranges, level with the rim', 'h': 6, 'mat': 'meadow', 'edge': 'parapet', 'walk': False}]
        front = T['t-path-at-3-m']['glyph']
        rows = []
        for y, row in enumerate(sc['corners']):
            out = []
            for x, ch in enumerate(row):
                if ch in old:
                    g = ground(U0 + 2 * x, V0 + 2 * y, chords)
                    ch = {'front': front, 'foot': 'F', 'behind': 'H'}[g]
                out.append(ch)
            rows.append(list(out))
        # the pit's path reaches no further than it joins on to the pit: a pocket of it cut off by a building goes under it
        seen, todo = set(), [(x, y) for y, row in enumerate(sc['corners']) for x, ch in enumerate(row) if ch == front]
        while todo:
            x, y = todo.pop()
            if (x, y) in seen: continue
            seen.add((x, y))
            todo += [(x + dx, y + dy) for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)) if 0 <= y + dy < len(rows) and 0 <= x + dx < len(rows[0]) and rows[y + dy][x + dx] == front]
        rows = [['F' if ch == front and (x, y) not in seen else ch for x, ch in enumerate(row)] for y, row in enumerate(rows)]
        # the end tower's foot meets the north-east flight's paving, with no sliver of the meadow (bare at its edge) between:
        # the meadow on the flight's side of the tower becomes the flight's paving, level with it
        ex, ey = polar(RJ + TOWER_BACK, KINKS[-1]); flight = T['t-paving-at-6-m']['glyph']
        near = lambda x, y, g: any(rows[y + dy][x + dx] == g for dx in (-1, 0, 1) for dy in (-1, 0, 1) if 0 <= y + dy < len(rows) and 0 <= x + dx < len(rows[0]))
        for _ in range(3):
            for x, y in [(x, y) for y, row in enumerate(rows) for x, ch in enumerate(row)
                         if ch == 'H' and V0 + 2 * y >= ey and math.hypot(U0 + 2 * x - ex, V0 + 2 * y - ey) < 9 and near(x, y, flight)]:
                rows[y][x] = flight
        # and squarely: the block between the tower's drum and the flight's corner, so no diagonal edge leaves a sloped wedge
        cx_, cy_ = (ex - U0) / 2, (ey - V0) / 2
        for y, row in enumerate(rows):
            for x, ch in enumerate(row):
                if ch in ('H', 'F') and 2 <= x - cx_ <= 4.5 and 0.5 <= y - cy_ <= 4: rows[y][x] = flight
        sc['corners'] = [''.join(row) for row in rows]
        assert not set(gl) & {'F', 'H'}, 'glyph taken'
    # the pit's front edge sweeps round the arc only as far as the ranges reach: past the end tower the north-east
    # flight's corner is square (swept on, it left a sloped wedge of bare ground between the tower and the flight)
    for o in sc['objects']:
        if o.get('kind') == 'round' and o.get('r') == 14 and o.get('to') == 343: o['to'] = KINKS[-1]
    # (the gate's ids all go first: an older gate had walls of its own; the well stood by the range tower for no reason)
    ids = {o['id'] for o in objs}
    sc['objects'] = [o for o in sc['objects'] if o.get('id') not in ids | {'well'} and not str(o.get('id', '')).startswith('gate-lane-')] + objs
    tidy(sc)
    with open(path, 'w', encoding='utf-8', newline='\n') as f:
        f.write(dump(sc))


def tidy(sc):
    """The shut yard's ground and edge (safe to run again)."""
    T = {t['id']: t for t in sc['terraces']}
    if 't-lawn' not in T:
        sc['terraces'].append({'id': 't-lawn', 'glyph': 'L', 'name': 'the lawn outside the yard\'s wall', 'h': 6, 'mat': 'meadow', 'edge': 'open'})
    lane, paving = T['t-path-at-6-m']['glyph'], T['t-paving-at-6-m']['glyph']
    ends = road_gate.gate('gate-lane', '', **LANE_GATE)
    yn, ys = (next(o for o in ends if o['id'] == f'gate-lane-lodge-{k}')['at'][1] for k in 'ns')
    x = LANE_GATE['x']
    line = [(x, yn)] + ENCLOSURE + [(x, ys)]
    inside = Polygon(line)
    rows = [list(r) for r in sc['corners']]
    for j, row in enumerate(rows):
        for i, ch in enumerate(row):
            if ch in ('M', 'L'):
                p = Point(i, j)
                row[i] = 'M' if inside.contains(p) and inside.exterior.distance(p) > 0.4 else 'L'
    # flat ground under the towers' banners (one terrace either side of the gate's line)
    for y in (yn, ys):
        for j in range(int(y) - 1, int(y) + 3):
            for i in range(int(x) - 1, int(x) + 2):
                if rows[j][i] == 'M': rows[j][i] = 'L'
    # no saddle (two opposite corners on one terrace and neither other one on it, which compile.py can't build): one of
    # the other two takes that terrace, as compose.py does
    for _ in range(4):
        for j in range(len(rows) - 1):
            for i in range(len(rows[0]) - 1):
                a, b, c, d = rows[j][i], rows[j][i + 1], rows[j + 1][i], rows[j + 1][i + 1]
                if a == d and b != a and c != a: rows[j][i + 1] = a
                elif b == c and a != b and d != b: rows[j][i] = b
    # where the lane meets the round paving: the notch of bare ground at its south and north corners, paved
    for i, j in ((38, 34), (39, 34), (39, 33), (39, 32)):
        if rows[j][i] in ('M', 'L'): rows[j][i] = lane
    # the lane is as wide as the road it comes off, up to the gate
    for i in range(49, len(rows[0])):
        if rows[35][i] in ('M', 'L'): rows[35][i] = lane
    # the edge between the upper paving and the drill floor by the east range's tower: one straight diagonal, then one
    # straight line south (it was two radii meeting, which read as a zig-zag wall)
    for i, j in ((34, 18), (35, 18), (33, 23)):
        rows[j][i] = paving
    sc['corners'] = [''.join(r) for r in rows]
    # ... and the pit's circle leaves that stretch alone: where its curve met the straight run, the wall end came out
    # see-through
    for o in sc['objects']:
        if o.get('id') == 'r5': o['from'], o['to'] = 20, 340
    wall = {'id': 'yard-wall', 'kind': 'fence', 'name': 'the low wall round the shut drill yard', 'style': 'ringwall', 'h': 1.0,
            'pts': [list(p) for p in line]}
    under = {'s-yrim-0', 's-yrim-3', 's-yrim-18'}   # rim planting the wall's line runs through (compile.py warns)
    sc['objects'] = [o for o in sc['objects'] if o.get('id') != 'yard-wall' and o.get('id') not in under] + [wall]


def battery():
    path = os.path.join(SCENES, 'battery.scene.json')
    sc = json.load(open(path, encoding='utf-8'))
    T = {t['id']: t for t in sc['terraces']}
    if 't-store' in T:
        g, yd = T['t-store']['glyph'], T['t-yard']['glyph']
        cells = [(x, y) for y, row in enumerate(sc['corners']) for x, ch in enumerate(row) if ch == g]
        cx = (min(c[0] for c in cells) + max(c[0] for c in cells)) / 2; cy = (min(c[1] for c in cells) + max(c[1] for c in cells)) / 2
        sc['corners'] = [row.replace(g, yd) for row in sc['corners']]
        sc['terraces'] = [t for t in sc['terraces'] if t['id'] != 't-store']
        sc['objects'] = [o for o in sc['objects'] if o.get('id') != 'store'] + [
            {'id': 'store', 'kind': 'building', 'building': 'battery-store', 'at': [cx, cy], 'front': 'W', 'name': 'the storehouse in the rear yard, its door toward the well'}]
    with open(path, 'w', encoding='utf-8', newline='\n') as f:
        f.write(dump(sc))


if __name__ == '__main__':
    yard()
    battery()
    print('yard and battery scenes written')
