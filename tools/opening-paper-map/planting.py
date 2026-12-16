"""Planting by recipe along the opening's walks (why: code/2026-12-16-planting-by-rule; docs/explorations/2026-12-16-planting-recipe.md
has the recipe for every stretch; this module lays the stretches marked built). greybox.py calls plant(grid, ...) after
painting the ground and adds the objects it returns to the district scene.

A stretch is a walk's road line (the sheet's world units, as greybox.ROADS) and its rules, each laid along the line on
one side: 'far' is north, away from the camera; 'near' is south, the camera's side, which only ever gets low planting.
  groves   trees in twos and threes of mixed size with shrubs at their feet, a group tried every `every` u, its first
           tree `off` u out from the line, so its shade falls across the paving; a spot without room slides along the
           road (`slide`), steps back from it (`back`) or takes the smallest tree before it is given up
  borders  drifts that hug the road's edge: 3 to 6 plants touching, `length` u long, a gap of meadow between drifts,
           their ends and backs feathered with meadow flowers
  beds     a narrow continuous bed along a building's foot, on its own ground (`ground`), clear of its walls (`avoid`)
A plant stands only where its whole footprint (its `ROOM` radius) and CLEAR u around it are ground the rule allows (by
default the plateau's open meadow, so nothing lands on or overhangs a road, a building's ground, a yard or a grove):
the ground tested as the compiler draws it, terrace edges through the cells' mid-edges (compile.py, marching squares).
Nowhere within `keep` of a stretch's open spots (the crossings, the end that shows the next place, a door), nowhere in
a built place's rectangle (the world file's places, which compose.py sets over the district) or within PLACE_MARGIN of
it, and a tree's crown (crown()) WALL_GAP clear of every building's outline, the district's and the places', its trunk
TRUNKS times the two crowns from any other tree's. Pieces come from the
kit (kit.json); nothing here makes geometry. No long grass: painted into the ground it reads as a pale ghost (kit.json
style wall-foot)."""
import json, math, os, random, sys

from shapely.geometry import Point, Polygon, box
from shapely.ops import unary_union

KIT_DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'kit')

MEADOW = ('A',)        # the academy plateau's meadow
ROOM = {'setpiece.tree-cherry': 2.0, 'setpiece.tree-bloom': 2.0, 'setpiece.tree-birch': 1.6, 'setpiece.tree-wisteria': 2.0,
        'setpiece.bush-yellow': 1.0, 'setpiece.bush-lilac': 1.0, 'setpiece.bush-pink': 1.0, 'setpiece.bush-white': 0.8,
        'setpiece.lavender': 1.0, 'setpiece.meadow-flowers': 1.0}
TREES = ['setpiece.tree-cherry', 'setpiece.tree-bloom', 'setpiece.tree-birch']   # mixed size: 5, 3.6 and 7.5 m
FEET = ['setpiece.bush-yellow', 'setpiece.bush-lilac', 'setpiece.bush-white']
BORDER = ['setpiece.lavender', 'setpiece.bush-white']
FEATHER = 'setpiece.meadow-flowers'
RIM = ['setpiece.meadow-flowers', 'setpiece.lavender', 'setpiece.bush-white', 'setpiece.bush-pink', 'setpiece.meadow-flowers']
CLEAR = 0.3            # u of meadow kept between a plant's footprint and any other ground (a road's paving)
PLACE_MARGIN = 2.0     # u kept clear around a built place's rectangle: its own scene plants its own ground
WALL_GAP = 0.5         # u between a tree's crown and any building's wall: near a wall is fine, through it is not
TRUNKS = 0.6           # two trees' trunks stand at least this times the sum of their crowns apart: crowns touch, never fuse


def crown(piece):
    """u: how far a piece's leaves reach from its foot as the game grows it (a tree's crown; anything else its ROOM).
    lab/foliage.ts tree(): the side lobes reach 0.75 r out plus their own 0.62 r (a birch's 0.54 r); a set piece stands
    at scale 1 (compile.py gives set pieces no `vary`); recipes are in metres, 0.6 m to the u."""
    with open(os.path.join(KIT_DIR, 'kit.json'), encoding='utf-8') as f: pc = json.load(f)['pieces'][piece]
    g = pc.get('grow') or {}
    if g.get('kind') != 'tree': return ROOM[piece]
    return g['r'] * (1.29 if g.get('birch') else 1.37) / 0.6

STRETCHES = [
    dict(id='s-yard', name='walk S: the start to the drill yard', built=True, seed=11,
         line=[(25, -98), (10, -98), (0, -102), (0, -116), (-62, -116)],
         # the north road's crossings; the yard's gate in view; the lodge's door (hall-2 faces the road)
         keep=[((0, -116), 7), ((0, -102), 6), ((-62, -116), 9), ((-24, -109), 2.5)],
         rules=[
             dict(kind='groves', side='far', off=7.5, every=8.5, phase=2.0, slide=8.0, back=8.0),
             dict(kind='borders', side='near', off=6.5, length=(6.0, 10.0), gap=(7.0, 11.0), step=1.7, phase=1.0),
             # the halls' feet: hall-1's ground west of its block (north), the lodge's strip by the road (south)
             dict(kind='beds', side='far', off=6.3, step=1.6, ground=('k',), avoid=[(-23.8, -146, -12, -122)]),
             dict(kind='beds', side='near', off=6.3, step=1.6, ground=('A', 'k'), avoid=[(-35.8, -108.6, -12.2, -98)]),
         ]),
    dict(id='s-north', name='the north road past the academy hall and lodge', built=True, seed=12,
         line=[(0, -82), (0, -150)],
         # walk S's crossing; the back gate's flight, its foot and its landing on the ward field; the hall's porch steps (it faces the road)
         keep=[((0, -116), 7), ((0, -150), 6), ((0, -157), 8), ((-9, -134), 4.5)],
         rules=[
             # the halls' feet facing the road, on their own ground and the meadow strip before it
             dict(kind='beds', side='west', off=7.6, step=1.6, ground=('A', 'k')),
             # no tree fits between the halls and the road (a crown would reach the walls), so the trees stand up on
             # the ward field behind the hall, along its edge, where their crowns show over the hall from the road
             dict(kind='groves', side='far', line=[(-8, -154), (-52, -154)], ground=('F',), off=0.0, every=19.0, phase=2.0, size=2,
                  slide=4.0, back=4.0),
         ]),
    dict(id='s-bridge', name='walk A at the gorge: the bridge and the ramp', built=True, seed=13,
         line=[(160, -62), (225, -58), (260, -58), (260, -50)],
         # the bridge tower; the lookout over the ramp; the ramp's head
         keep=[((252, -72), 8), ((260, -56), 3)],
         rules=[
             # one wisteria at each of the bridge's heads, north of the road where it doesn't hide the walk
             dict(kind='groves', side='far', line=[(210, -66), (240, -66)], trees=['setpiece.tree-wisteria'], size=1, feet=False,
                  off=0.0, every=29.0, phase=0.0, slide=4.0, back=4.0),
             # groves on the lawn north of the road past the tower, their shade across the lawn toward the road
             dict(kind='groves', side='far', line=[(238, -66), (290, -66)], off=8.0, every=17.0, phase=6.0, slide=6.0, back=6.0),
             # flower clusters where the lawns meet the gorge's and the shore's cliff tops
             dict(kind='rims', area=(140, -100, 290, -30), edge=('V', 'E'), every=7.0, size=(2, 4)),
         ]),
]


def _walk(line, side, every, phase):
    """Points every `every` u along the line from `phase`: (x, y, ux, uy, nx, ny), n the normal toward `side`."""
    acc = phase
    for (ax, ay), (bx, by) in zip(line, line[1:]):
        L = math.hypot(bx - ax, by - ay); ux, uy = (bx - ax) / L, (by - ay) / L
        nx, ny = uy, -ux
        if side in ('west', 'east'):
            if (nx < 0) != (side == 'west'): nx, ny = -nx, -ny
        elif (ny < 0) != (side == 'far'): nx, ny = -nx, -ny    # far: toward -y (north); near: toward +y (south)
        t = acc
        while t < L:
            yield ax + ux * t, ay + uy * t, ux, uy, nx, ny
            t += every
        acc = t - L


def standing(objects, OX, OY, G, world='opening'):
    """(places, walls) in world u: each built place's rectangle as compose.py sets it over the district, and the union of
    every building's outline (the district's and the places', moved as compose.py moves them), compile.py's own."""
    sys.path.insert(0, KIT_DIR)
    import compile as kc, compose
    w = json.load(open(os.path.join(KIT_DIR, 'worlds', world + '.world.json'), encoding='utf-8'))
    places, blds = [], [o for o in objects if o.get('kind') == 'building']
    for p in w['places']:
        sc = compose.load(p['scene']); h, w_ = len(sc['corners']), len(sc['corners'][0])
        ox = math.floor(w['origin'][0] + p['centre'][0] / G - (w_ - 1) / 2 + 0.5)
        oy = math.floor(w['origin'][1] + p['centre'][1] / G - (h - 1) / 2 + 0.5)
        places.append(box(OX + ox * G, OY + oy * G, OX + (ox + w_ - 1) * G, OY + (oy + h - 1) * G))
        blds += [compose.moved(o, ox, oy) for o in sc.get('objects', []) if o.get('kind') == 'building']
    # every building stands on one big floor here: only its outline is wanted, not its terrace
    floor = {'_': box(-1e4, -1e4, 1e4, 1e4)}
    _, geo = kc.buildings(blds, floor, {'_': {'h': 0}}, G, lambda *a, **k: None, lambda o: o.get('id'))
    walls = unary_union([Polygon([(OX + x, OY + y) for x, y in v['poly']]) for b in geo for v in b['volumes'] if v['role'] != 'landing'])
    return places, walls


def ground_cells(grid, on, x, y, d, OX, OY, G):
    """The ground not in `on` within d u of (x, y), as the compiler draws it: per cell, the corners off `on` and the
    mid-edges between (compile.py's marching squares); off the sheet counts as off `on`. World u."""
    NY, NX = len(grid), len(grid[0])
    at = lambda i, j: grid[j][i] if 0 <= i < NX and 0 <= j < NY else None
    out = []
    for j in range(math.floor((y - d - OY) / G) - 1, math.ceil((y + d - OY) / G) + 1):
        for i in range(math.floor((x - d - OX) / G) - 1, math.ceil((x + d - OX) / G) + 1):
            P = [(i, j), (i + 1, j), (i + 1, j + 1), (i, j + 1)]
            M = [(i + .5, j), (i + 1, j + .5), (i + .5, j + 1), (i, j + .5)]
            off = [at(*c) not in on for c in P]
            if not any(off): continue
            if all(off) or off in ([True, False, True, False], [False, True, False, True]): pts = P   # a saddle: the whole cell
            else:
                pts = []
                for q in range(4):
                    if off[q]: pts.append(P[q])
                    if off[q] != off[(q + 1) % 4]: pts.append(M[q])
            out.append(Polygon([(OX + a * G, OY + b * G) for a, b in pts]))
    return out


def plant(grid, OX, OY, G, cx, cy, objects=(), heights=None):
    """The objects for every built stretch: kit set pieces at scene corners. `objects`: the district's own so far (its
    buildings, whose walls tree crowns keep clear of). `heights`: each glyph's height (m), so a plant's whole kit footprint
    stands on one level (compile.py's own check), as well as its ROOM on the allowed ground."""
    places, walls = standing(objects, OX, OY, G)
    crowns = {p: crown(p) for p in ROOM}
    with open(os.path.join(KIT_DIR, 'kit.json'), encoding='utf-8') as f: kit = json.load(f)['pieces']
    foot = {p: max(kit[p]['footprint']) / 2 for p in ROOM}   # compile.py's footprint: on one flat level
    def ground_ok(x, y, r, on):
        pt = Point(x, y)
        return all(pt.distance(c) >= r + CLEAR for c in ground_cells(grid, on, x, y, r + CLEAR, OX, OY, G))
    def level_ok(x, y, r, on):
        if not heights: return True
        lv = {g for g, h in heights.items() if h in {heights[c] for c in on}}
        pt = Point(x, y)
        return all(pt.distance(c) >= r for c in ground_cells(grid, lv, x, y, r, OX, OY, G))
    out, taken, trees_laid = [], [], []   # trees_laid: (x, y, crown) of every tree; taken: (x, y, r) of every plant laid, so rules don't pile up
    for st in [s for s in STRETCHES if s['built']]:
        rng = random.Random(st['seed']); n = [0]
        def put(x, y, piece, what, on=MEADOW, touch=None, avoid=()):
            r = ROOM[piece]; t = touch if touch is not None else r
            if not ground_ok(x, y, r, on) or not level_ok(x, y, foot[piece], on): return False
            if any(Point(x, y).distance(pl) < r + PLACE_MARGIN for pl in places): return False
            tree = crowns[piece] > r
            if tree:   # a tree: its crown clear of the walls, and of every other tree's
                if Point(x, y).distance(walls) < crowns[piece] + WALL_GAP: return False
                if any(math.hypot(x - tx, y - ty) < TRUNKS * (crowns[piece] + tc) for tx, ty, tc in trees_laid): return False
            elif Point(x, y).distance(walls) < r + CLEAR: return False   # a shrub or a drift: its footprint clear of them
            if any(math.hypot(x - px, y - py) <= rr for (px, py), rr in st['keep']): return False
            if any(x0 - r <= x <= x1 + r and y0 - r <= y <= y1 + r for x0, y0, x1, y1 in avoid): return False
            if any(math.hypot(x - px, y - py) < t + pr for px, py, pr in taken): return False
            if tree: trees_laid.append((x, y, crowns[piece]))
            taken.append((x, y, t))
            out.append({'kind': 'setpiece', 'id': f"{st['id']}-{n[0]}", 'piece': piece, 'at': [round(cx(x), 2), round(cy(y), 2)],
                        'front': 'NESW'[rng.randrange(4)], 'name': f"{st['name']}: {what}"})
            n[0] += 1; return True
        for rule in st['rules']:
            k, side = rule['kind'], rule.get('side')
            if k == 'groves':
                # every `every` u a grove is tried: its first tree slid along the road (up to `slide` u either way), set
                # back from it (up to `back` u more), and swapped for the smallest tree before the spot is given up
                kinds, on = rule.get('trees', TREES), rule.get('ground', MEADOW)
                small = min(kinds, key=lambda t: crowns[t])
                for g, (x, y, ux, uy, nx, ny) in enumerate(_walk(rule.get('line', st['line']), side, rule['every'], rule['phase'])):
                    first = kinds[g % len(kinds)]
                    tries = sorted(((abs(sl) + bk, sl, bk, t) for sl in range(-int(rule['slide']), int(rule['slide']) + 1, 2)
                                    for bk in range(0, int(rule['back']) + 1, 2) for t in dict.fromkeys((first, small))),
                                   key=lambda q: (q[0], q[3] != first))
                    trees = []
                    for _, sl, bk, t in tries:
                        gx, gy = x + ux * sl + nx * (rule['off'] + bk), y + uy * sl + ny * (rule['off'] + bk)
                        if put(gx, gy, t, 'a grove', on=on, touch=1.4): trees.append((gx, gy, t)); break
                    for m in range(1, rule.get('size') or rng.choice((2, 3, 3)) if trees else 0):
                        t = kinds[(g + m) % len(kinds)]
                        for _try in range(10):
                            ax_, ay_, at_ = trees[rng.randrange(len(trees))]
                            a = rng.uniform(0, 2 * math.pi); d = TRUNKS * (crowns[t] + crowns[at_]) * rng.uniform(1.0, 1.2)
                            tx, ty = ax_ + math.cos(a) * d, ay_ + math.sin(a) * d
                            if (tx - x) * nx + (ty - y) * ny < rule['off'] - 0.5: continue   # never nearer the road than the first tree
                            if put(tx, ty, t, 'a grove', on=on, touch=1.4): trees.append((tx, ty, t)); break
                    for tx, ty, _t in (trees if rule.get('feet', True) else ()):
                        for _ in range(rng.choice((1, 2))):
                            a = rng.uniform(0, 2 * math.pi); d = rng.uniform(1.6, 2.4)
                            put(tx + math.cos(a) * d, ty + math.sin(a) * d, rng.choice(FEET), "shrubs at a grove's feet", on=on, touch=0.6)
            elif k == 'borders':
                pts = list(_walk(st['line'], side, rule['step'], rule['phase']))
                i = 0
                while i < len(pts):   # a drift, then a gap of meadow
                    span = max(3, min(6, round(rng.uniform(*rule['length']) / rule['step'])))
                    drift = pts[i:i + span]
                    for j, (x, y, ux, uy, nx, ny) in enumerate(drift):
                        o = rule['off'] + rng.uniform(-0.3, 0.3)
                        put(x + nx * o, y + ny * o, rng.choice(BORDER), 'a border drift', touch=0.55)
                        if j % 2 == 0:   # feathered behind, toward the lawn
                            put(x + nx * (o + 2.0) + ux * 0.8, y + ny * (o + 2.0) + uy * 0.8, FEATHER, "a border drift's feathered edge", touch=0.55)
                    for e, (x, y, ux, uy, nx, ny) in ((-1, drift[0]), (1, drift[-1])) if drift else ():   # and at its ends
                        put(x + nx * rule['off'] + ux * e * 1.8, y + ny * rule['off'] + uy * e * 1.8, FEATHER, "a border drift's feathered edge", touch=0.55)
                    i += span + max(2, round(rng.uniform(*rule['gap']) / rule['step']))
            elif k == 'beds':
                for x, y, ux, uy, nx, ny in _walk(st['line'], side, rule['step'], 0.5):
                    o = rule['off'] + rng.uniform(-0.2, 0.2)
                    put(x + nx * o, y + ny * o, rng.choice(['setpiece.bush-white', 'setpiece.lavender', FEATHER]), "a bed along a hall's foot",
                        on=rule['ground'], touch=0.5, avoid=rule.get('avoid', ()))
            elif k == 'rims':
                # clusters where the meadow meets a cliff top: the meadow's corners in `area` beside an `edge` corner, a
                # cluster every `every` u at most, each `size` plants on the meadow just in from the edge
                x0, y0, x1, y1 = rule['area']
                NY_, NX_ = len(grid), len(grid[0])
                spots = []
                for j in range(max(1, math.ceil((y0 - OY) / G)), min(NY_ - 1, math.floor((y1 - OY) / G)) + 1):
                    for i in range(max(1, math.ceil((x0 - OX) / G)), min(NX_ - 1, math.floor((x1 - OX) / G)) + 1):
                        if grid[j][i] not in MEADOW: continue
                        near = [(a, b) for a in (-1, 0, 1) for b in (-1, 0, 1) if grid[j + b][i + a] in rule['edge']]
                        if near:   # inward: away from the edge corners
                            ix, iy = -sum(a for a, _ in near), -sum(b for _, b in near); L = math.hypot(ix, iy) or 1
                            spots.append((OX + i * G, OY + j * G, ix / L, iy / L))
                rng.shuffle(spots); centres = []
                for sx, sy, ix, iy in spots:
                    if any(math.hypot(sx - cx_, sy - cy_) < rule['every'] for cx_, cy_ in centres): continue
                    laid = 0
                    for _try in range(rng.randint(*rule['size']) * 3):
                        a = rng.uniform(0, 2 * math.pi); d = rng.uniform(0, 1.6); inn = rng.uniform(1.4, 2.6)
                        if put(sx + ix * inn + math.cos(a) * d, sy + iy * inn + math.sin(a) * d, rng.choice(RIM), 'flowers on a cliff top', touch=0.55):
                            laid += 1
                        if laid >= rule['size'][1]: break
                    if laid: centres.append((sx, sy))
    return out
