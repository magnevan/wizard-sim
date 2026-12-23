"""Planting by recipe along the opening's walks (why: code/2026-12-16-planting-by-rule; docs/explorations/2026-12-16-planting-recipe.md
has the recipe for every stretch; this module lays the stretches marked built). greybox.py calls plant(grid, ...) after
painting the ground and adds the objects it returns to the district scene.

A stretch is a walk's road line (the sheet's world units, as greybox.ROADS), its `keep` circles ((x, y), r: open spots
nothing is planted in: crossings, a door, a flight's landing, a set piece's view), its optional `lanes` (x0, y0, x1, y1
boxes nothing it draws reaches into: a way onto the lawn the gateway rule can't see) and its rules. Every stretch also
keeps clear of gateways, found by compile.py's own rule (`gateways()`: two groups of uprights, each with a pillar,
next to each other along a lawn's paved edge, 2 to 15 u apart), which compile warns on (`plant-in-way`). A rule is laid along the
stretch's line, or its own `line`, on one side: 'far' is north, away from the camera; 'near' is south, the camera's
side, which only ever gets low planting; 'west' and 'east' for a road running north and south. Each rule stands on the
plateau's meadow unless it names its own `ground` (glyphs).
  groves   trees in twos and threes of mixed size (or `size`, of `trees`) with shrubs at their feet (unless `feet` is
           off), a group tried every `every` u, its first tree `off` u out from the line, so its shade falls across the
           paving; a spot without room slides along the road (`slide`), steps back from it (`back`) or takes the
           smallest tree before it is given up
  borders  drifts that hug the road's edge: 3 to 6 plants touching, `length` u long, a gap of meadow between drifts,
           their ends and backs feathered with meadow flowers
  beds     a narrow bed along a building's foot, on its own ground (`ground`), clear of its walls and `avoid` boxes; with
           `run` (u), broken by a `gap` of lawn after every run
  rims     clusters of 2 to 4 low plants (`size`) on the meadow just in from a cliff top: where the meadow meets an
           `edge` glyph inside `area`, one cluster every `every` u at most
  clumps   the same clusters scattered over the lawn inside `area`, away from any edge, `every` u apart at least
A plant stands only where all it draws (reach(): a drift's spilled flowers, a shrub's leaves) and CLEAR u round it lie
on the ground the rule allows (so nothing reaches a road's paving, a building's ground, a yard or a grove) and on one
level (no overhang at a cliff top or a terrace's edge): the ground tested as the compiler draws it, terrace edges
through the cells' mid-edges (compile.py, marching squares). Nowhere in a built place's rectangle (the world file's
places, which compose.py sets over the district) or within PLACE_MARGIN of it. A shrub keeps CLEAR u off every
building; a tree's crown (crown()) keeps WALL_GAP clear of every building's outline and every solid set piece's
footprint (a tower, a bench), the district's and the places', and off every railed edge (a parapet or a wall standing
over lower ground: a bridge's or a terrace's balustrade); its trunk stands TRUNKS times the two crowns from any other
tree's; in a place's own scene, its crown stays over the place's rectangle. Pieces come from the kit (kit.json); nothing here makes geometry. No long grass: painted into the ground it
reads as a pale ghost (kit.json style wall-foot)."""
import json, math, os, random, re, sys

from shapely.geometry import LineString, Point, Polygon, box
from shapely.ops import unary_union

KIT_DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'kit')

MEADOW = ('A',)        # the academy plateau's meadow
ROOM = {'setpiece.tree-cherry': 2.0, 'setpiece.tree-bloom': 2.0, 'setpiece.tree-birch': 1.6, 'setpiece.tree-wisteria': 2.0,
        'setpiece.bush-laurel': 1.6, 'setpiece.bush-yellow': 1.0, 'setpiece.bush-lilac': 1.0, 'setpiece.bush-pink': 1.0, 'setpiece.bush-white': 0.8,
        'setpiece.lavender': 1.0, 'setpiece.meadow-flowers': 1.0, 'setpiece.topiary': 0.6, 'setpiece.flowerbed': 2.5, 'setpiece.flowerbed-long': 5.0}
TREES = ['setpiece.tree-cherry', 'setpiece.tree-bloom', 'setpiece.tree-birch']   # mixed size: 5, 3.6 and 7.5 m
FEET = ['setpiece.bush-yellow', 'setpiece.bush-lilac', 'setpiece.bush-white']
BORDER = ['setpiece.lavender', 'setpiece.bush-white']
FEATHER = 'setpiece.meadow-flowers'
# pieces that bring their own planter, so they may stand on paving (a formal rule lays nothing else)
CONTAINED = ('setpiece.topiary', 'setpiece.flowerbed', 'setpiece.flowerbed-long')
RIM = ['setpiece.meadow-flowers', 'setpiece.lavender', 'setpiece.bush-white', 'setpiece.bush-pink', 'setpiece.meadow-flowers']
WHITE, WHITE_SHARE = 'setpiece.bush-white', 0.25   # at most about one bush in four on a stretch is white (they read as pompoms en masse)
COLOURED = ['setpiece.bush-pink', 'setpiece.bush-lilac', 'setpiece.bush-yellow']
CLEAR = 0.3            # u of meadow kept between a plant's footprint and any other ground (a road's paving)
PLACE_MARGIN = 2.0     # u kept clear around a built place's rectangle: its own scene plants its own ground
WALL_GAP = 0.5         # u between a tree's crown and any building's wall: near a wall is fine, through it is not
TRUNK_CLEAR = 1.6   # u a tree's trunk keeps from a low wall its crown hangs over
TRUNKS = 0.6           # two trees' trunks stand at least this times the sum of their crowns apart: crowns touch, never fuse


def _kit():
    with open(os.path.join(KIT_DIR, 'kit.json'), encoding='utf-8') as f: return json.load(f)['pieces']


def reach(piece):
    """u: how far a low plant draws from its foot (world/kit-ground.ts and foliage.ts): a drift's spilled flowers to its
    recipe's r, a shrub's leaves; never less than its ROOM or its kit footprint. Recipes in metres, 0.6 m to the u."""
    pc = _kit()[piece]; g = pc.get('grow') or {}
    return max(ROOM[piece], max(pc.get('footprint', [0])) / 2, g.get('r', 0) / 0.6)


def crown(piece):
    """u: how far a piece's leaves reach from its foot as the game grows it (a tree's crown; anything else its ROOM).
    world/foliage.ts tree(): the side lobes reach 0.75 r out plus their own 0.62 r (a birch's 0.54 r); a set piece stands
    at scale 1 (compile.py gives set pieces no `vary`); recipes are in metres, 0.6 m to the u."""
    pc = _kit()[piece]; g = pc.get('grow') or {}
    if g.get('kind') != 'tree': return ROOM[piece]
    return g['r'] * (1.29 if g.get('birch') else 1.37) / 0.6

STRETCHES = [
    dict(id='s-yard', name='walk S: the start to the drill yard', built=True, seed=11,
         line=[(25, -98), (10, -98), (0, -102), (0, -116), (-62, -116)],
         # the north road's crossings; the yard's gate in view; the lodge's door (hall-2 faces the road)
         keep=[((0, -116), 7), ((0, -102), 6), ((-62, -116), 9), ((-24, -103), 2.5)],
         rules=[
             dict(kind='groves', side='far', off=7.5, every=8.5, phase=2.0, slide=8.0, back=8.0),
             dict(kind='borders', side='near', off=7.5, length=(6.0, 10.0), gap=(7.0, 11.0), step=1.7, phase=1.0),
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
             dict(kind='beds', side='west', off=7.6, step=1.6, ground=('A', 'k'), run=(8.0, 10.0), gap=2.4),
             # no tree fits between the halls and the road (a crown would reach the walls), so the trees stand up on
             # the ward field behind the hall, along its edge, where their crowns show over the hall from the road
             dict(kind='groves', side='far', line=[(-8, -154), (-52, -154)], ground=('F',), off=0.0, every=19.0, phase=2.0, size=2,
                  slide=4.0, back=4.0),
         ]),
    # the two empty walks of the route review (walk-2026-12-17): walk A from the court's east gate past the cistern road's
    # junction, and the shore walk down from the infirmary to the battery road's ramps. Groves on the far side (walk A: drifts on
    # the near side; the shore's east strip is too narrow for them, between the road and its wall); the field walls, lamps and benches are greybox.py's
    dict(id='s-gate-east', name="walk A east of the court: the gate to the gorge lawn", built=True, seed=21,
         line=[(109, -47), (160, -62)],
         # the junction with the cistern road; its lamps and bench
         # and the guards' yard, its steps and its wall (greybox.py guards_yard())
         keep=[((109, -51), 8), ((117, -42), 7), ((116, -72), 18), ((116, -56), 9)],
         # the walked line, 3 u each side: from the court's east kerb straight on east, then along the paving's south edge (the route cuts the curve)
         lanes=[(94, -50, 136, -44), (134, -55, 152, -46), (150, -62, 172, -52)],
         rules=[
             dict(kind='groves', side='far', off=12.0, every=15.0, phase=10.0, slide=6.0, back=6.0),
             dict(kind='borders', side='near', off=6.0, length=(5.0, 8.0), gap=(8.0, 12.0), step=1.7, phase=2.0),
         ]),
    # the grove that stood where the guards' yard is, planted again round it where it never stands between the camera and
    # the floor: north of its wall, and behind the guardhouse (on the court's sheet, as the court's rectangle ends at y -80)
    dict(id='s-guards', name="north of the guards' yard", built=True, seed=23,
         line=[(84, -90), (130, -90)], keep=[((57, -84), 6)],
         rules=[dict(kind='groves', side='far', off=3.0, every=11.0, phase=2.0, slide=5.0, back=5.0)]),
    dict(id='s-guardhouse', name='behind the guardhouse', built=True, seed=24, sheet='court',
         line=[(89, -58), (89, -80)],
         keep=[((72, -73), 7), ((76, -66), 7), ((76, -58), 7), ((81, -57), 7), ((87, -51), 7), ((77, -53), 8), ((93, -52), 8), ((64, -54), 3), ((82, -68), 4)],   # the young guard's way (greybox.py GUARD_WAY)
         rules=[dict(kind='groves', side='west', ground=('Z', 'V'), off=4.0, every=9.0, phase=3.0, size=2, slide=5.0, back=5.0)]),
    dict(id='s-shore', name='the shore walk from the infirmary to the battery road', built=True, seed=22,
         line=[(363, 55), (388, 22), (390, -48)],
         # the widening and its bench; the standing stone's ground; the ramps' foot
         keep=[((390, -5), 6), ((374, -6), 4), ((390, -46), 6)],
         rules=[
             dict(kind='groves', side='west', ground=('E',), off=9.0, every=22.0, phase=6.0, size=2, slide=6.0, back=6.0),
         ]),
    dict(id='s-bridge', name='walk A at the gorge: the bridge and the ramp', built=True, seed=13,
         line=[(160, -62), (225, -58), (260, -58), (260, -50)],
         # the bridge tower's view from the road (its footprint itself is kept clear as a set piece); the lookout over the ramp
         keep=[((252, -66), 4), ((260, -56), 3)],
         rules=[
             # one wisteria at each of the bridge's heads, north of the road where it doesn't hide the walk
             dict(kind='groves', side='far', line=[(210, -66), (240, -66)], trees=['setpiece.tree-wisteria'], size=1, feet=False,
                  off=0.0, every=29.0, phase=0.0, slide=4.0, back=4.0),
             # groves on the lawn north of the road past the tower, their shade across the lawn toward the road
             dict(kind='groves', side='far', line=[(238, -66), (290, -66)], off=8.0, every=17.0, phase=6.0, slide=6.0, back=6.0),
             # flower clusters where the lawns meet the gorge's and the shore's cliff tops
             dict(kind='rims', area=(140, -100, 290, -30), edge=('V', 'E'), every=7.0, size=(2, 4)),
             # a few clumps scattered on the lawn north of L04, away from the cliff (as the repaint has)
             dict(kind='clumps', area=(244, -96, 290, -68), every=9.0, count=4, size=(2, 3)),
         ]),
    dict(id='s-start', name="the graduation court's lawns", built=True, seed=14, sheet='start',
         line=[(34, -124), (34, -98), (8, -98)],
         # the walk's mouth onto the north road; the sundial on the west lawn
         keep=[((10, -98), 5.0), ((22, -110), 2.4)],
         rules=[
             # flowers all along where the lawns meet the court and its walk, low, so the walk out stays in plain sight;
             # white, yellow and blue as the approved painting has them
             dict(kind='rims', ground=('L',), area=(8, -118, 60, -86), edge=('C',), every=4.2, size=(3, 4), what="flowers along the walk",
                  pieces=['setpiece.meadow-flowers', 'setpiece.lavender', 'setpiece.bush-white', 'setpiece.bush-yellow', 'setpiece.meadow-flowers']),
             dict(kind='clumps', ground=('L',), area=(38, -114, 58, -86), every=8.0, count=4, size=(2, 3)),
         ]),
    dict(id='s-court', name="the courtyard's north lawn", built=True, seed=17, sheet='court',
         line=[(-46, -47), (94, -47)],
         # the gates (yard, north, battery), the great hall's arch, the lookout over the plaza; the stream bridge (its
         # deck is drawn wider than its cells, so the ground test can't see it)
         keep=[((-46, -47), 6), ((1, -61), 6), ((94, -47), 6), ((1, -38), 5), ((9, -19), 3), ((49, -44), 10),
               ((116, -72), 17), ((108, -58), 5),   # (the guards' yard's wall and its banner)
               # the young guard's way to the main gate (greybox.py GUARD_WAY), which this place's scene doesn't have
               *(((x, -76), 7) for x in range(2, 72, 8)), ((72, -73), 7), ((76, -66), 7), ((76, -58), 7), ((81, -57), 7), ((87, -51), 7), ((77, -53), 8), ((93, -52), 8), ((64, -54), 3)],
         rules=[
             # clusters where the lawn meets the court's roads and paving, as on the yard's rim; drifts on the open lawn
             dict(kind='rims', ground=('V',), area=(-94, -80, 110, -30), edge=('T', 'X', 'W', 'Y'), every=9.0, size=(2, 3),
                  what='shrubs along the rim'),
             dict(kind='clumps', ground=('V',), area=(-90, -76, 106, -34), every=12.0, count=10, size=(2, 3)),
         ]),
    dict(id='s-yrim', name='the drill yard rim', built=True, seed=15, sheet='yard',
         line=[(-150, -177), (-80, -177)],
         # the yard's gate from walk S (the gates builder's pillar); the rack by the armoury; the stations
         # (the last two: the pit's circles round its paving out past the corners the planting reads)
         keep=[((-64, -117), 7), ((-150, -127), 4), ((-81, -136), 1.5), ((-80, -132), 1.5)],
         rules=[
             # trees outside the rim on the north only, behind the ranges, where their crowns show over the roofs
             dict(kind='groves', side='far', ground=('H', 'M', 'L'), off=0.0, every=16.0, phase=4.0, slide=6.0, back=6.0),
             # shrubs and lilac along the rim: clusters on the meadow where it meets the rim's paving
             dict(kind='rims', ground=('M', 'H', 'L'), area=(-164, -182, -66, -84), edge=('K', 'N', 'J'), every=8.0, size=(2, 3),
                  pieces=['setpiece.bush-lilac', 'setpiece.bush-white', 'setpiece.bush-lilac', 'setpiece.lavender'], what='shrubs along the rim'),
             # drifts on the south meadow
             dict(kind='clumps', ground=('M', 'L'), area=(-158, -100, -72, -86), every=11.0, count=6, size=(2, 4)),
         ]),
    dict(id='s-wilds', name="the wilds' edge over the battery: the treeline the killing ground looks up to", built=True, seed=19,
         line=[(252, -259), (352, -259)], keep=[],
         rules=[dict(kind='groves', side='far', ground=('W',), off=2.0, every=10.0, phase=2.0, size=2, slide=3.0, back=2.0,
                     trees=['setpiece.tree-birch', 'setpiece.tree-cherry', 'setpiece.tree-birch'], feet=False)]),
    dict(id='s-belt', name='the belt of trees behind the gully, past the ward line', built=True, seed=23,
         line=[(52, -236), (212, -236)], keep=[((112, -242), 6), ((122, -236), 5), ((130, -236), 5), ((140, -236), 5)],
         rules=[dict(kind='groves', side='far', ground=('W',), off=3.5, every=7.0, phase=2.0, size=2, slide=2.0, back=2.5,
                     trees=['setpiece.tree-birch', 'setpiece.tree-cherry', 'setpiece.tree-birch'], feet=False)]),
    dict(id='s-battery', name="the battery wall's foot and walk B's lawn", built=True, seed=16, place_margin=0.5,
         line=[(256, -176), (340, -176)],
         # the road to the battery's south gate
         keep=[((298, -170), 9)],
         rules=[
             # a broken band of low planting along the wall's foot, outside the battery's own ground
             dict(kind='beds', side='near', off=3.4, step=1.6, ground=('A',), run=(3.0, 5.0), gap=6.0,
                  pieces=['setpiece.lavender', FEATHER, 'setpiece.bush-white', FEATHER], what="planting at the wall's foot"),
             # small flower tufts scattered over the lawn, no shrubs: the repaint's L03 keeps the lawn open
             dict(kind='clumps', area=(256, -170, 352, -150), every=10.0, count=8, size=(2, 2), pieces=[FEATHER]),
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
    """(places, walls, solids) in world u: each built place's rectangle by its id, as compose.py sets it over the
    district, the union of every building's outline and wall or fence run, the union of every solid set piece's and vignette's footprint (a
    tower, a bench; not a plant), the district's and the places' (moved as compose.py moves them), compile.py's own."""
    sys.path.insert(0, KIT_DIR)
    import compile as kc, compose
    w = json.load(open(os.path.join(KIT_DIR, 'worlds', world + '.world.json'), encoding='utf-8'))
    places, blds = {}, [o for o in objects if o.get('kind') == 'building']
    runs = [o for o in objects if o.get('kind') == 'fence']
    props = [o for o in objects if o.get('kind') in ('setpiece', 'vignette')]
    for p in w['places']:
        sc = compose.load(p['scene']); h, w_ = len(sc['corners']), len(sc['corners'][0])
        ox = math.floor(w['origin'][0] + p['centre'][0] / G - (w_ - 1) / 2 + 0.5)
        oy = math.floor(w['origin'][1] + p['centre'][1] / G - (h - 1) / 2 + 0.5)
        places[p['id']] = box(OX + ox * G, OY + oy * G, OX + (ox + w_ - 1) * G, OY + (oy + h - 1) * G)
        blds += [compose.moved(o, ox, oy) for o in sc.get('objects', []) if o.get('kind') == 'building']
        props += [compose.moved(o, ox, oy) for o in sc.get('objects', []) if o.get('kind') in ('setpiece', 'vignette')]
        runs += [compose.moved(o, ox, oy) for o in sc.get('objects', []) if o.get('kind') == 'fence']
    # every building stands on one big floor here: only its outline is wanted, not its terrace
    floor = {'_': box(-1e4, -1e4, 1e4, 1e4)}
    _, geo = kc.buildings(blds, floor, {'_': {'h': 0}}, G, lambda *a, **k: None, lambda o: o.get('id'))
    # and every wall or fence run (a gate's low walls among them), as thick as its style draws it (fences.py STYLES)
    import fences
    thick = lambda o: fences.STYLES.get(o.get('style', 'garden'), {}).get('thick', 0.3)
    line = lambda o: LineString([(OX + x * G, OY + y * G) for x, y in o['pts']]).buffer(thick(o) / 2)
    walls = unary_union([Polygon([(OX + x, OY + y) for x, y in v['poly']]) for b in geo for v in b['volumes'] if v['role'] != 'landing']
                        + [line(o) for o in runs if len(o.get('pts', [])) >= 2 and not o.get('overhung')])
    lows = unary_union([line(o) for o in runs if len(o.get('pts', [])) >= 2 and o.get('overhung')])   # a low wall a tree's crown may hang over
    feet = [kc.footprint(o, G)[0] for o in props if o.get('piece') not in ROOM and not str(o.get('piece', '')).startswith('setpiece.tree')]
    from shapely.affinity import affine_transform
    solids = unary_union([affine_transform(f, [G, 0, 0, G, OX, OY]) for f in feet if f is not None])
    return places, walls, solids, lows


_COMPILED = {}


def gates_of(sheet, objects, OX, OY):
    """The gateways on a sheet (compile.py `gateways()`, world u polygons), from compiling it once (per run) without the
    planting the stretches lay, which is laid again after; its dressing's lamps are known only then. The district is
    not compiled here (its scene isn't whole yet, and compiling it costs seconds): it has no pillars, and if it gets one
    this fails loudly rather than miss a gateway."""
    sys.path.insert(0, KIT_DIR)
    import compile as kc, compose
    from shapely.affinity import translate
    if sheet == 'district':
        if any(o.get('piece') in kc.UPRIGHTS and kc.UPRIGHTS[o['piece']] == 'pillar' for o in objects):
            raise ValueError('the district has a pillar: its gateways need the district compiled before it is planted')
        return []
    if sheet not in _COMPILED:
        sc = compose.load(sheet)
        bare = dict(sc, objects=[o for o in sc['objects'] if not re.match(r'^s-[a-z]+-\d+$', str(o.get('id', '')))])
        _COMPILED[sheet] = [Polygon(g) for g in kc.compile_scene(bare).get('gateways', [])]
    return [translate(g, OX, OY) for g in _COMPILED[sheet]]


def rails(grid, terraces, x, y, d, OX, OY, G):
    """The railed edges within d u of (x, y), world u: where a terrace with a parapet or a wall edge stands over lower
    ground (compile.py draws a balustrade or a wall there), as the line between the two."""
    out = []
    near = {grid[j][i] for j in range(max(0, math.floor((y - d - OY) / G)), min(len(grid), math.ceil((y + d - OY) / G) + 1))
            for i in range(max(0, math.floor((x - d - OX) / G)), min(len(grid[0]), math.ceil((x + d - OX) / G) + 1))}
    for g in near:
        h, edge = terraces[g]
        if edge not in ('parapet', 'wall'): continue
        lower = {c for c in near if terraces[c][0] < h}
        if not lower: continue
        up = unary_union(ground_cells(grid, set(terraces) - {g}, x, y, d, OX, OY, G))
        low = unary_union(ground_cells(grid, set(terraces) - lower, x, y, d, OX, OY, G))
        if up.is_empty or low.is_empty: continue
        line = up.boundary.intersection(low.buffer(0.05))
        if not line.is_empty: out.append(line)
    return out


LEVEL_GAP = 1.2   # u a plant keeps from ground at another level: room for the steps drawn down from the upper one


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


def plant(grid, OX, OY, G, cx, cy, objects=(), terraces=None, sheet='district', district=None):
    """The objects for every built stretch on one sheet: kit set pieces at the sheet's corners. `sheet`: 'district' (the
    grey walk, greybox.py) or a place's id (its own scene, place_scenes()); OX, OY: the world u of the sheet's corner
    (0, 0); cx, cy: world u to its corners. `objects`: the district's own (its buildings and set pieces, which tree
    crowns keep clear of; a place's own come in through standing()); `district`: the district sheet's (OX, OY), when
    the sheet is a place. `terraces`: each glyph's (height m, edge), so all a plant draws stands on one level and crowns
    keep off railed edges."""
    places, walls, solids, lows = standing(objects, *(district or (OX, OY)), G)
    gates = gates_of(sheet, objects, OX, OY)   # the ways onto a lawn between two pillars: nothing a plant draws reaches in
    own = places.get(sheet)   # a place plants its own ground, and its trees' crowns stay over it
    places = [r for pid, r in places.items() if pid != sheet]
    heights = {g: t[0] for g, t in (terraces or {}).items()}
    crowns = {p: crown(p) for p in ROOM}
    kit_pieces = _kit()
    foot = {p: (ROOM[p] if crowns[p] > ROOM[p] else reach(p)) for p in ROOM}   # what it draws on the ground
    def ground_ok(x, y, r, on):
        pt = Point(x, y)
        return all(pt.distance(c) >= r + CLEAR for c in ground_cells(grid, on, x, y, r + CLEAR, OX, OY, G))
    def level_ok(x, y, r, on):
        if not heights: return True
        # its level is the ground at its own spot, as the compiler stands it (ground within 0.35 m), not every height
        # the rule's ground comes at: a meadow at 6 m by a sand plot at 6.5 m is two levels with a step between
        i, j = round((x - OX) / G), round((y - OY) / G)
        here = grid[j][i] if 0 <= j < len(grid) and 0 <= i < len(grid[0]) else None
        if here not in heights: return False
        lv = {g for g, h in heights.items() if abs(h - heights[here]) <= 0.35}
        # and clear of another level by LEVEL_GAP besides: an upper terrace's steps are drawn out over the ground below
        pt = Point(x, y)
        return all(pt.distance(c) >= r + LEVEL_GAP for c in ground_cells(grid, lv, x, y, r + LEVEL_GAP, OX, OY, G))
    out, taken, trees_laid = [], [], []   # trees_laid: (x, y, crown) of every tree; taken: (x, y, r) of every plant laid, so rules don't pile up
    for st in [s for s in STRETCHES if s['built'] and s.get('sheet', 'district') == sheet]:
        rng = random.Random(st['seed']); n = [0]; bush_n = [0, 0]   # (bushes, white ones) laid on this stretch
        def put(x, y, piece, what, on=MEADOW, touch=None, avoid=(), nudge=None):
            """Lays a plant at (x, y), or `nudge`d (a unit vector) up to 1.5 u that way until all it draws fits."""
            if piece == WHITE and bush_n[1] + 1 > max(1, round(WHITE_SHARE * (bush_n[0] + 1))):
                piece = COLOURED[bush_n[0] % len(COLOURED)]     # white bushes read as pompoms en masse: a coloured one instead
            for k_ in range(4 if nudge else 1):
                if fits(x + (nudge[0] * k_ * 0.5 if nudge else 0), y + (nudge[1] * k_ * 0.5 if nudge else 0), piece, on, touch, avoid):
                    return lay(x + (nudge[0] * k_ * 0.5 if nudge else 0), y + (nudge[1] * k_ * 0.5 if nudge else 0), piece, what, touch)
            return False
        def fits(x, y, piece, on, touch, avoid):
            r, f = ROOM[piece], foot[piece]; t = touch if touch is not None else r
            if not ground_ok(x, y, f, on) or not level_ok(x, y, f, on): return False
            if any(Point(x, y).distance(pl) < f + st.get('place_margin', PLACE_MARGIN) for pl in places): return False
            if crowns[piece] > r:   # a tree: its crown clear of the walls, the set pieces, the rails and every other tree's
                c = crowns[piece]; pt = Point(x, y)
                if pt.distance(walls) < c + WALL_GAP or (not lows.is_empty and pt.distance(lows) < TRUNK_CLEAR) or (not solids.is_empty and pt.distance(solids) < c + WALL_GAP): return False
                if terraces and any(pt.distance(l) < c for l in rails(grid, terraces, x, y, c + 1, OX, OY, G)): return False
                if any(math.hypot(x - tx, y - ty) < TRUNKS * (c + tc) for tx, ty, tc in trees_laid): return False
                if own is not None and own.exterior.distance(pt) < c: return False
            else:   # a shrub or a drift: all it draws clear of the walls and of every solid set piece (a tower, a pier)
                pt = Point(x, y)
                if pt.distance(walls) < f + CLEAR or (not lows.is_empty and pt.distance(lows) < f + CLEAR) or (not solids.is_empty and pt.distance(solids) < f): return False
            if any(math.hypot(x - px, y - py) <= rr for (px, py), rr in st['keep']): return False
            if any(box(*ln).distance(Point(x, y)) < f for ln in st.get('lanes', ())): return False
            if any(z.distance(Point(x, y)) < f for z in gates): return False
            if any(x0 - r <= x <= x1 + r and y0 - r <= y <= y1 + r for x0, y0, x1, y1 in avoid): return False
            if any(math.hypot(x - px, y - py) < t + pr for px, py, pr in taken): return False
            return True
        def box_misfit(x, y, piece, front, on):
            """Why a formal piece's own box (kit footprint turned to `front`) does not fit, or None: it must stand wholly on
            `on` (so on its one level), clear of walls, set pieces, keep circles and every plant laid. A planter may stand
            right up against a parapet, unlike a shrub."""
            fw, fd = kit_pieces[piece]['footprint']; hw, hd = (fw / 2, fd / 2) if front in 'NS' else (fd / 2, fw / 2)
            b = box(x - hw, y - hd, x + hw, y + hd); d = max(hw, hd) + 0.5
            if any(b.intersection(c).area > 1e-6 for c in ground_cells(grid, on, x, y, d, OX, OY, G)): return 'off its ground'
            if not walls.is_empty and b.distance(walls) < CLEAR: return 'against a building'
            if not solids.is_empty and b.distance(solids) < CLEAR: return 'on a set piece'
            if any(b.distance(pl) < st.get('place_margin', PLACE_MARGIN) for pl in places): return 'in a place'
            if any(b.distance(Point(px, py)) <= rr for (px, py), rr in st['keep']): return 'in a keep circle'
            if any(b.intersects(box(*ln)) for ln in st.get('lanes', ())): return 'in a lane'
            if any(z.contains(Point(x, y)) for z in gates): return 'in a gateway'   # (a planter may flank one: compile's rule)
            if any(b.distance(Point(px, py)) < pr for px, py, pr in taken): return 'on another plant'
            return None
        def lay(x, y, piece, what, touch):
            r = ROOM[piece]; t = touch if touch is not None else r
            if crowns[piece] > r: trees_laid.append((x, y, crowns[piece]))
            taken.append((x, y, t))
            if piece.startswith('setpiece.bush-'): bush_n[0] += 1; bush_n[1] += piece == WHITE
            out.append({'kind': 'setpiece', 'id': f"{st['id']}-{n[0]}", 'piece': piece, 'at': [round(cx(x), 2), round(cy(y), 2)],
                        'front': 'NESW'[rng.randrange(4)], 'name': f"{st['name']}: {what}"})
            n[0] += 1; return True
        def cluster(sx, sy, ix, iy, size, what, on=MEADOW, pieces=RIM):
            """2 to 4 (`size`) low plants about (sx, sy), stepped in along (ix, iy); none at all if fewer than size[0] fit."""
            mark = (len(out), len(taken), bush_n[:]); want = rng.randint(*size); laid = 0
            for _try in range(want * 4):
                a = rng.uniform(0, 2 * math.pi); d = rng.uniform(0, 1.8); inn = rng.uniform(1.4, 2.6)
                if put(sx + ix * inn + math.cos(a) * d, sy + iy * inn + math.sin(a) * d, rng.choice(pieces), what, on=on, touch=0.55,
                       nudge=(ix, iy) if (ix or iy) else None): laid += 1
                if laid >= want: break
            if laid < size[0]:
                del out[mark[0]:]; del taken[mark[1]:]; bush_n[:] = mark[2]; return False   # the white cap counts only what stays
            return True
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
                        put(x + nx * o, y + ny * o, rng.choice(BORDER), 'a border drift', touch=0.55, nudge=(nx, ny))
                        if j % 2 == 0:   # feathered behind, toward the lawn
                            put(x + nx * (o + 2.0) + ux * 0.8, y + ny * (o + 2.0) + uy * 0.8, FEATHER, "a border drift's feathered edge", touch=0.55, nudge=(nx, ny))
                    for e, (x, y, ux, uy, nx, ny) in ((-1, drift[0]), (1, drift[-1])) if drift else ():   # and at its ends
                        put(x + nx * rule['off'] + ux * e * 1.8, y + ny * rule['off'] + uy * e * 1.8, FEATHER, "a border drift's feathered edge", touch=0.55, nudge=(nx, ny))
                    i += span + max(2, round(rng.uniform(*rule['gap']) / rule['step']))
            elif k == 'beds':
                run, since = rng.uniform(*rule['run']) if rule.get('run') else None, 0.0
                for x, y, ux, uy, nx, ny in _walk(st['line'], side, rule['step'], 0.5):
                    since += rule['step']
                    if run is not None and since > run:   # a gap of lawn, then the next run
                        if since > run + rule['gap']: since, run = 0.0, rng.uniform(*rule['run'])
                        continue
                    o = rule['off'] + rng.uniform(-0.2, 0.2)
                    put(x + nx * o, y + ny * o, rng.choice(rule.get('pieces', ['setpiece.bush-white', 'setpiece.lavender', FEATHER])), rule.get('what', "a bed along a hall's foot"),
                        on=rule['ground'], touch=0.5, avoid=rule.get('avoid', ()), nudge=(nx, ny))
            elif k == 'rims':
                # clusters where the meadow meets a cliff top: the meadow's corners in `area` beside an `edge` corner, a
                # cluster every `every` u at most, each `size` plants on the meadow just in from the edge
                x0, y0, x1, y1 = rule['area']
                NY_, NX_ = len(grid), len(grid[0])
                spots = []
                for j in range(max(1, math.ceil((y0 - OY) / G)), min(NY_ - 2, math.floor((y1 - OY) / G)) + 1):
                    for i in range(max(1, math.ceil((x0 - OX) / G)), min(NX_ - 2, math.floor((x1 - OX) / G)) + 1):
                        if grid[j][i] not in rule.get('ground', MEADOW): continue
                        near = [(a, b) for a in (-1, 0, 1) for b in (-1, 0, 1) if grid[j + b][i + a] in rule['edge']]
                        if near:   # inward: away from the edge corners
                            ix, iy = -sum(a for a, _ in near), -sum(b for _, b in near); L = math.hypot(ix, iy) or 1
                            spots.append((OX + i * G, OY + j * G, ix / L, iy / L))
                rng.shuffle(spots); centres = []
                for sx, sy, ix, iy in spots:
                    if any(math.hypot(sx - cx_, sy - cy_) < rule['every'] for cx_, cy_ in centres): continue
                    if cluster(sx, sy, ix, iy, rule['size'], rule.get('what', 'flowers on a cliff top'), rule.get('ground', MEADOW), rule.get('pieces', RIM)): centres.append((sx, sy))
            elif k == 'formal':
                # a formal garden's pieces where the recipe sets them (a pair of topiary at a gate, troughs against a
                # wall), each mirrored across y = `mirror_at` when given (a mirrored front turns N <-> S). The whole set is
                # laid or none: a piece that does not fit is the recipe's mistake, so it fails loudly. On paving only a
                # piece in its own planter (CONTAINED) may stand: a bare shrub on flags never does.
                flip = {'N': 'S', 'S': 'N', 'E': 'E', 'W': 'W'}
                spots = []
                for piece, x, y, front in rule['items']:
                    if piece not in CONTAINED:
                        raise ValueError(f"{st['id']}: formal piece {piece} has no planter; use one of {sorted(CONTAINED)}")
                    spots.append((piece, x, y, front))
                    if 'mirror_at' in rule: spots.append((piece, x, 2 * rule['mirror_at'] - y, flip[front]))
                for piece, x, y, front in spots:
                    why = box_misfit(x, y, piece, front, rule['ground'])
                    if why: raise ValueError(f"{st['id']}: formal {piece} at ({x}, {y}) does not fit, {why} ({rule.get('what')})")
                    lay(x, y, piece, rule.get('what', 'a formal bed'), None)
                    out[-1]['front'] = front
            elif k == 'clumps':
                # clusters scattered over the lawn: random spots in `area`, `every` u apart at least, `count` at most
                x0, y0, x1, y1 = rule['area']; centres = []
                for _try in range(rule['count'] * 12):
                    if len(centres) >= rule['count']: break
                    sx, sy = rng.uniform(x0, x1), rng.uniform(y0, y1)
                    if any(math.hypot(sx - cx_, sy - cy_) < rule['every'] for cx_, cy_ in centres): continue
                    if cluster(sx, sy, 0.0, 0.0, rule['size'], 'flowers on the lawn', rule.get('ground', MEADOW), rule.get('pieces', RIM)): centres.append((sx, sy))
    return out


def district_origin():
    """The district sheet's corner in world u, read from greybox.py's `OX, OY, ...` line (importing greybox would run it)."""
    import ast
    tree = ast.parse(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'greybox.py'), encoding='utf-8').read())
    for node in tree.body:
        if isinstance(node, ast.Assign) and isinstance(node.targets[0], ast.Tuple):
            names = [t.id for t in node.targets[0].elts]
            if names[:2] == ['OX', 'OY']: return tuple(ast.literal_eval(v) for v in node.value.elts[:2])
    raise ValueError('greybox.py sets no OX, OY')


def place_scenes(write=True):
    """Lays the stretches planted in the places' own scenes (`sheet`: a place's id) into tools/kit/scenes/<scene>.scene.json:
    their objects (ids <stretch>-<n>) replaced by what the rules lay now. The district's planting comes first (greybox.py),
    so its buildings and set pieces are known. Returns the scenes that differ (all written when `write`)."""
    sys.path.insert(0, KIT_DIR)
    import compose
    from scene import dump
    w = json.load(open(os.path.join(KIT_DIR, 'worlds', 'opening.world.json'), encoding='utf-8'))
    base = compose.load(w['base']); G = base['G']
    DOX, DOY = district_origin()
    stale = []
    for p in w['places']:
        mine = [s_ for s_ in STRETCHES if s_['built'] and s_.get('sheet') == p['id']]
        sc = compose.load(p['scene'])
        ids = re.compile(r'^(%s)-\d+$' % '|'.join(re.escape(s_['id']) for s_ in STRETCHES if s_.get('sheet') == p['id'])) if any(s_.get('sheet') == p['id'] for s_ in STRETCHES) else None
        if ids is None: continue
        h, w_ = len(sc['corners']), len(sc['corners'][0])
        ox = math.floor(w['origin'][0] + p['centre'][0] / G - (w_ - 1) / 2 + 0.5)
        oy = math.floor(w['origin'][1] + p['centre'][1] / G - (h - 1) / 2 + 0.5)
        OX, OY = DOX + ox * G, DOY + oy * G
        keep = [o for o in sc['objects'] if not ids.match(o['id'])]
        terr = {t['glyph']: (t['h'], t.get('edge', 'open')) for t in sc['terraces']}
        new = plant([list(r) for r in sc['corners']], OX, OY, G, lambda x: (x - OX) / G, lambda y: (y - OY) / G,
                    [o for o in base['objects'] if not re.match(r'^s-[a-z]+-\d+$', o['id'])], terr, sheet=p['id'], district=(DOX, DOY)) if mine else []
        out = dict(sc, objects=keep + new)
        path = os.path.join(KIT_DIR, 'scenes', p['scene'] + '.scene.json')
        text = dump(out)
        if open(path, encoding='utf-8').read() != text:
            stale.append(p['scene'])
            if write: open(path, 'w', encoding='utf-8').write(text)
    return stale


if __name__ == '__main__':
    # python tools/opening-paper-map/planting.py [--check]: lay the places' own planting (after greybox.py)
    stale = place_scenes(write='--check' not in sys.argv)
    if '--check' in sys.argv:
        if stale: sys.exit(f"{', '.join(stale)}: not what planting.py lays: rerun python tools/opening-paper-map/planting.py")
        print('the places\' planting is up to date')
    else:
        print('laid:', ', '.join(stale) or 'nothing changed')
