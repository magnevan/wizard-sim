"""usage: python tools/opening-paper-map/greybox.py [--check]   -> tools/kit/scenes/district.scene.json
(--check: write nothing, and fail if the committed scene is not what this generator makes)
The opening's grey walk: the whole district (docs/campaign/01-opening/district.md) as one kit scene, so the hour can
be walked end to end before any place is designed. Every stop is its footprint at the district's position and height,
joined by roads and flights; the built courtyard and infirmary are flat stand-ins here. Positions are the paper map's
(make.py): game units, x east, y south, the armillary at (0, 0). After it: python tools/opening-paper-map/planting.py
(the places' own planting), then python tools/kit/compile.py district --room."""
import json, math, os, sys

OX, OY, W, H, G = -310, -300, 746, 466, 2          # the sheet's corner, its size in u, the lattice
NX, NY = W // G + 1, H // G + 1

TERRACES = [   # glyph, id, name, h (m), mat, edge, walk
    ('S', 't-sea', 'the sea', -13, 'water', 'open', False),
    ('V', 't-river', 'the river in its gorge', -11, 'water', 'open', False),
    ('W', 't-wilds', 'the wilds', 4, 'woods', 'open', False),
    ('A', 't-plateau', 'the academy plateau', 0, 'meadow', 'open', True),
    ('R', 't-road', 'the roads', 0, 'weathered', 'parapet', True),
    ('d', 't-guard-way', "the young guard's way to the main gate, the road's own paving", 0, 'weathered', 'parapet', True),
    ('C', 't-court', 'the courtyard (a stand-in for the built one)', 0, 'plaza', 'parapet', True),
    ('D', 't-dais', "the armillary's dais", 0.6, 'plaza', 'steps', True),
    ('H', 't-start', 'the start: the graduation court', 0, 'flags', 'parapet', True),
    ('Y', 't-yard', 'the drill yard', 0, 'plaza', 'parapet', True),
    ('p', 't-pit', "the yard's pit", -0.6, 'dirt', 'steps', True),
    ('K', 't-basin', "the academy's basin, dry", -0.9, 'basin', 'steps', True),   # (why: code/2026-12-17-dry-basin)
    ('i', 't-channel', "the dry channel from the chain house to the basin", -0.3, 'flags', 'open', True),
    ('0', 't-guards-verge', "the grass the gate guards' yard's wall stands on", 0, 'meadow', 'retain', True),
    ('1', 't-guards-yard', "the gate guards' yard: its floor of packed earth", -0.5, 'earth', 'open', True),
    ('2', 't-guards-steps', "the head of the steps down into the guards' yard, the road's own paving", 0, 'weathered', 'steps', True),
    ('B', 't-campus', 'the academy buildings (placeholders)', 8, 'roof', 'wall', False),
    ('k', 't-halls', "the north road's academy halls' ground (the building academy-hall-rich stands on it)", 0, 'meadow', 'open', False),
    ('F', 't-ward', 'the ward line and its field', 4, 'meadow', 'parapet', True),
    ('e', 't-gorge-bridge', "the gorge bridge's deck, at the ward field's height", 4, 'weathered', 'parapet', True),
    ('P', 't-pylon', 'the pylons', 10, 'roof', 'wall', False),
    ('T', 't-battery', 'the battery', 6, 'sandsetts', 'parapet', True),
    ('3', 't-brink-e', "the battery's lawn out to the ravine", 6, 'meadow', 'open', True),
    ('4', 't-brink-w', "the ward field out to the ravine", 4, 'meadow', 'open', True),
    ('5', 't-brink-road', "the road from the battery to the head of the bridge steps", 6, 'weathered', 'parapet', True),
    # the shield fight's place, between the ravine and the log road (design/2026-12-23-shield-fight-on-the-map)
    ('6', 't-gully', "the dry gully along the ward line's outer side", -1, 'rock', 'open', False),
    ('8', 't-gully-mouth', "the gully's mouth, where it opens in the ravine's west bank", -6, 'rock', 'open', False),
    ('7', 't-felled', 'felled timber across the strip', 4, 'meadow', 'open', False),
    ('t', 't-battery-wall', "the battery's wall", 9, 'roof', 'wall', False),
    ('E', 't-shore', 'the low shore', -8.5, 'meadow', 'open', True),
    ('z', 't-grove', 'groves of birch and cherry along the coast road', 0, 'meadow', 'open', True),
    ('r', 't-shore-road', 'the shore roads', -8.5, 'coast', 'open', True),
    ('l', 't-ledge', "the infirmary road's ledge, half way down the cliff", -4.25, 'coast', 'parapet', True),
    ('I', 't-infirmary', 'the infirmary (a stand-in for the built one)', -8.5, 'sand', 'open', True),
    # the harbor, first half (design/2026-12-23-the-harbor-under-the-west-wall). The bay is floor: whether it is ice or water,
    # and what it does to whoever is on it, is the sim's (harbor.ts). Its region is how the sim finds it (code/2026-12-23-the-bay-on-the-map)
    ('b', 't-bay', 'the bay', -13, 'water', 'open', True),
    ('s', 't-quay-steps', "the stone landings cut in the quay's edge and the causeway's broken ends, with steps down to the bay", -12.5, 'flags', 'steps', True),
    ('Q', 't-quay', 'the harbor: the quay', -12, 'deck', 'open', True),
    ('x', 't-icehouse', "the icehouse's stone floor", -12, 'flags', 'open', True),
    ('c', 't-causeway', "the stone causeway to the lighthouse's rock, its middle gone", -12, 'flags', 'open', True),
    ('L', 't-islet', "the lighthouse's rock: the low, wet part the waves run over", -12, 'skerry', 'open', True),
    ('O', 't-islet-dry', "the lighthouse's rock: its dry top, out of the waves' reach", -10, 'skerry-dry', 'open', True),
    ('J', 't-tier-0', 'the foot of the haul road, under the ice', -12, 'quarry', 'open', True),
    ('G', 't-tier-shore', "the shore round the haul road's foot", -12, 'meadow', 'open', True),
    ('N', 't-tier-2', 'the haul road, the bend', -4, 'quarry', 'open', True),
    # the quarry in the cliff behind the harbor (design/2026-12-24-the-quarry-on-the-haul-road)
    ('9', 't-quarry', 'the quarry floor', -8, 'quarry', 'open', True),
    ('h', 't-quarry-bench', 'the benches cut in the quarry face', -5, 'quarry-bench', 'open', False),
    # each stop's fight ground (`arena`: sand drawn as a fight ground, kit-ground.ts groundArena: clear and calm in the
    # middle, frayed into the lawn and dressed at its margins; why: code/2026-12-17-fight-grounds), level with the ground
    # round it, and its machine (a brass block with a parapet edge, as
    # a wall edge dresses it as a building with windows), from the sheet's
    # fight rectangles and machine marks (make.py), so a walker can tell where each stop's beat happens
    ('g', 't-fight-battery', "the battery's fight ground, north of its wall", 6, 'arena', 'parapet', True),
    ('m', 't-m-bench', 'the bench machine that dies (the start)', 1.5, 'brass', 'parapet', False),
    ('n', 't-m-infirmary', "the infirmary's well (a stand-in)", -7, 'brass', 'parapet', False),
    ('o', 't-m-battery', "the battery's well (a stand-in)", 7.5, 'brass', 'parapet', False),
    ('q', 't-m-pylons', 'the three dark pylons: the gap in the ward line', 10, 'brass', 'wall', False),
    ('u', 't-m-water', "the ground the Water well stands on, under its round steps", 0.14, 'flags', 'open', False),
    ('v', 't-m-cold', "the floor under the icehouse's Cold source, where nobody walks", -11.98, 'flags', 'open', False),
]

grid = [['S'] * NX for _ in range(NY)]
def wpt(i, j): return OX + i * G, OY + j * G
def inside(pt, poly):
    x, y = pt; c = False
    for k in range(len(poly)):
        (x1, y1), (x2, y2) = poly[k], poly[(k + 1) % len(poly)]
        if (y1 > y) != (y2 > y) and x < (x2 - x1) * (y - y1) / (y2 - y1) + x1: c = not c
    return c
def seg_d(p, a, b):
    ax, ay = a; bx, by = b; dx, dy = bx - ax, by - ay; L = dx * dx + dy * dy
    t = 0 if L == 0 else max(0, min(1, ((p[0] - ax) * dx + (p[1] - ay) * dy) / L))
    return math.hypot(p[0] - ax - t * dx, p[1] - ay - t * dy)
def paint(g, test, only=None):
    for j in range(NY):
        for i in range(NX):
            if only and grid[j][i] not in only: continue
            if test(wpt(i, j)): grid[j][i] = g
def rect(g, x0, y0, x1, y1, only=None): paint(g, lambda p: x0 <= p[0] <= x1 and y0 <= p[1] <= y1, only)
def disc(g, c, r, only=None): paint(g, lambda p: math.hypot(p[0] - c[0], p[1] - c[1]) <= r, only)
def poly(g, pts, only=None): paint(g, lambda p: inside(p, pts), only)
def line(g, pts, half, only=None): paint(g, lambda p: any(seg_d(p, pts[k], pts[k + 1]) <= half for k in range(len(pts) - 1)), only)
def straight_legs(pts):
    """A shore road's legs run east-west, north-south or at exactly 45 degrees: any other angle steps a corner aside
    part way along, so the road loses a cell of width and the leg's join with the next one sticks out in a point."""
    for (x1, y1), (x2, y2) in zip(pts, pts[1:]):
        assert x1 == x2 or y1 == y2 or abs(x2 - x1) == abs(y2 - y1), f'road leg {(x1, y1)} to {(x2, y2)} is not at 0, 45 or 90 degrees'
    return pts
def trim_points(g, ground):
    """Where two road legs join, the lattice can leave one `g` corner sticking out of the edge, held by one neighbour
    with `ground` on the other three: take every such point back to the ground."""
    tips = []
    for j in range(1, NY - 1):
        for i in range(1, NX - 1):
            if grid[j][i] != g: continue
            near = (grid[j][i - 1], grid[j][i + 1], grid[j - 1][i], grid[j + 1][i])
            if near.count(g) == 1 and near.count(ground) == 3: tips.append((j, i))
    for j, i in tips: grid[j][i] = ground

# ---------------------------------------------------------------- the paper map's geometry (make.py)
COAST = [(-310, -300), (436, -300), (436, 96), (392, 86), (366, 76), (366, 52), (190, 52), (190, 72), (160, 70), (135, 50), (118, 20),
         (112, -10), (109, -37), (-95, -37), (-120, -20), (-150, -8), (-230, -5), (-310, 6)]
RIVER = [(228, -300), (226, -262), (225, -216), (223, -196), (224, -176), (222, -150), (228, -120), (228, -90), (220, -62), (200, -40), (180, -20), (176, 10), (172, 40), (166, 68), (164, 84)]
EAST_WOODS = [(352, -262), (436, -262), (436, -60), (410, -40), (402, -120), (364, -200)]
YC = (-96, -112)
def river_x(y):
    for (x1, y1), (x2, y2) in zip(RIVER, RIVER[1:]):
        if y1 <= y <= y2: return x1 + (x2 - x1) * (y - y1) / (y2 - y1)
    return RIVER[-1][0]

# the land: the plateau, the low shore east of the lower gorge, the wilds
poly('A', COAST)
paint('E', lambda p: p[1] >= -48 and p[0] > river_x(p[1]), only='A')
rect('W', -310, -300, 436, -260, only='A'); poly('W', EAST_WOODS, only='A')
# the ward line's field, +4 m, from the academy's back wall out past the pylons
rect('F', -196, -258, 196, -152)
# from the felled timber east it is a raised strip, STRIP_S its south edge: all of it lies under the archers' arrows, and
# the only ways off it are the bridge and the log road's ramp
STRIP_S, TIMBER_X, LOG_X, LOG_LOW = -188, (56, 62), 112, 108
rect('A', 50, STRIP_S + G, 196, -152)
rect('4', 50, -258, 196, STRIP_S, only='F')      # an open lawn with rock edges, as out to the ravine
# the haul road and the quarry it serves (design/2026-12-24-the-quarry-on-the-haul-road): up from the quay's north end along
# the cliff's foot over the bay to the quarry floor, open to the bay on its south so nothing stands between it and the camera;
# out of the floor's north-west corner by a cut up to the bend, and up on to the plateau. The benches reach to the bend's south
# edge, a little below it, for the same reason
rect('b', -310, -24, -142, 100, only='SA')
rect('h', -246, -80, -222, -54); rect('h', -226, -66, -212, -48); rect('h', -228, -56, -216, -44); rect('h', -264, -48, -252, -30); rect('h', -258, -34, -250, -28)
poly('9', [(-255, -27), (-255, -31), (-251, -31), (-251, -49), (-257, -49), (-259, -57), (-249, -57), (-249, -53), (-245, -53), (-245, -55), (-227, -55), (-227, -51), (-221, -51), (-221, -45), (-217, -45), (-217, -25), (-255, -25)])
rect('9', -256, -80, -248, -48); rect('N', -256, -90, -218, -82)
rect('J', -216, -36, -172, -26)
# its foot is a natural shore, the road worn over it from the quay's corner up to the ramp (harbor()'s wear)
poly('G', [(-189, -25), (-191, -21), (-190.5, -13), (-187, -8), (-186.5, -4), (-183, -1), (-171, -1), (-171, -40), (-183, -40), (-183, -25)])
rect('A', -170, -40, -140, -4); rect('A', -178, -24, -170, -12)
# the river and its gorge
line('V', RIVER, 9)
# the gorge bridge, at the ward field's height: paved between its rails from the battery's steps over the gorge and on to
# the first yards of the field, so the stone ends out on the lawn, not at a line across the crossing (pin p17, #415)
rect('e', 186, -196, 254, -188)
rect('R', 202, -64, 242, -56)                                        # the infirmary road's bridge
rect('R', 246, -78, 258, -60)                                        # the bridge tower's forecourt, off the road and round its foot (compile off-path)
# the courtyard's stand-in: the upper terrace, the plaza's half round on its headland, the sea landing
rect('C', -94, -80, 108, -38); paint('C', lambda p: p[1] >= -38 and math.hypot(p[0] - 6, p[1] + 38) <= 80); rect('C', -6, 40, 6, 58)
disc('D', (0, 0), 6)
# the battery on its bluff, its wall carrying the ward line east
rect('T', 256, -250, 340, -178); rect('t', 256, -216, 292, -214); rect('t', 304, -216, 340, -214)
rect('I', 190, -20, 366, 82)
# the ravine between them: both lawns run out to its brink, and the river winds between uneven banks (kit-ravine.ts leans
# rock out over the water from each; the shield's line, y -220, crosses with nothing standing in the gap)
rect('4', 195, -259, 222, -197, only='A')
poly('4', [(210, -259), (215, -259), (217, -252), (221, -245), (221, -236), (218, -229), (216, -222), (214, -213), (216, -206), (219, -201), (217, -197), (210, -197)], only='V')
poly('V', [(232, -259), (237, -251), (240, -241), (243, -230), (243, -216), (239, -208), (240, -202), (243, -197), (232, -197)], only='A')
poly('V', [(230, -187), (243, -187), (242, -181), (237, -174), (232, -168), (228, -168)], only='A')   # past the bridge too, so its steps climb over the drop
rect('3', 232, -259, 256, -178, only='A')
# the gully: a side arm of the ravine along the ward line's outer side, broken by the log road's neck. Its lips by sheet x,
# far and near: 8 u apart or more, so a dark floor shows between their rocks, and never under the archers (sim flame.ts FLAME.archers) or the ward line's kerb
LIPS = [(60, -234, -226), (74, -234, -224), (82, -232, -224), (90, -230, -222), (98, -232, -222), (104, -232, -224),
        (118, -230, -222), (140, -232, -222), (143, -234, -224), (148, -232, -224), (156, -232, -222), (163, -230, -222), (172, -232, -222), (180, -232, -224)]
def lips(x): return next(l for l in reversed(LIPS) if x >= l[0] or l is LIPS[0])[1:]
def gully(g, x0, x1, more=0): paint(g, lambda p: x0 <= p[0] <= x1 and lips(p[0])[0] - more <= p[1] <= lips(p[0])[1], only='F4')
gully('6', TIMBER_X[1] - 2, LOG_X - 6); gully('6', LOG_X + 6, 200); gully('8', 202, 212, more=2); gully('V', 214, 224, more=4)
# a belt of trees closes the view behind it, with the archers' shelf cut into it, and the strip ends in felled timber
rect('W', 50, -258, 216, -236, only='F4'); rect('4', LOG_X + 4, -240, 148, -234, only='W')
rect('W', 50, -236, TIMBER_X[1], -232, only='F4'); rect('W', 50, -232, TIMBER_X[0] + G, -224, only='F4')
rect('7', TIMBER_X[0], -222, TIMBER_X[1], STRIP_S, only='F4')
rect('5', 242, -196, 256, -188)
# the harbor: the quay runs down the bay's east side along the courtyard's west wall, so the bay lies beside whoever stands
# on it, never below them (the camera sees 14 u up the screen and 8 down, and the runes cover the 8). The icehouse stands
# in the cliff at its north end; at its south end a stone causeway ran to the lighthouse on its rock, and the storm has
# taken its middle: 20 u, wider than a wizard on either end sees across. The rock is steep and high in the north and west,
# where the sea breaks, and slopes to a low saddle in the east, which the causeway comes in over; a few steps lead up to its
# dry top (design/2026-12-23-the-lighthouse-rock)
EARTH_WELL, HAMMER, ANVIL = (-245.9, -45.5), (-238.4, -48), (-232, -48)     # the quarry's: the middles of the Earth source, clear of the hammer's tail, of the post the hammer swings on and of the slab (these two at the models' own distance: code/2026-12-24-quarry-models)
ICEHOUSE, CRYSTAL, LAMP_TOWER = (-162, -11.3), (-162, -9), (-239, 37)     # middles
LAMP_CRYSTAL = (LAMP_TOWER[0], LAMP_TOWER[1] + 2.6)     # under the arch: its source and the marker the game counts from
CAUSEWAY_Y, GAP_E, GAP_W = 46, -179, -203     # its middle line, and where the road stops at the broken ends: a step of rubble 2 u wide lies past each
SADDLE = [(-205, 43), (-208, 40), (-213, 37), (-219, 39), (-224, 36), (-230, 36), (-236, 44), (-243, 52), (-242, 57), (-236, 58), (-231, 60), (-224, 57), (-219, 58), (-214, 53), (-208, 53), (-207, 49)]
DRY_TOP = [(-228, 41), (-229, 36), (-234, 32), (-239, 29), (-244, 31), (-248, 35), (-249, 42), (-247, 48), (-244, 53), (-237, 54), (-231, 53), (-228, 51)]
# the only ways up from the bay are landings: two in the quay's edge and one at each of the causeway's broken ends
rect('Q', -170, -2, -144, 50); rect('Q', -170, -10, -154, -2); rect('x', -166, -16, -158, -8)
rect('c', GAP_E + 3, CAUSEWAY_Y - 2, -172, CAUSEWAY_Y + 2)
poly('L', SADDLE); poly('O', DRY_TOP); rect('O', -232, 44, -228, 50); rect('c', -210, CAUSEWAY_Y - 2, GAP_W - 3, CAUSEWAY_Y + 2)
rect('s', -172, 8, -166, 16); rect('s', -172, 26, -166, 34)
for x in (GAP_E + 1, GAP_W - 1): rect('s', x, CAUSEWAY_Y - 4, x, CAUSEWAY_Y + 4)   # (a step wider than the road, so that they go round its corners)

# the roads (the walks' lines), on the plateau and on the shore
lane, cW, cE1, cEdge, west_end = (0, -116), (-47, -47), (40, -47), (109, -47), (-128, -47)
ROADS = [
    [(34, -132), (30, -114), (25, -98), (10, -98), (0, -102), lane, (-62, -116)],                               # S: the start to the yard
    [(0, -150), (0, -90)],                                                                                    # the north road
    [cEdge, (160, -62), (225, -58), (260, -58), (260, -50)],                                                  # A: the main gate to the bridge
    [(390, -50), (390, -92), (326, -156), (298, -156)],                                                       # B: the plateau east of the gorge
    [(57, -80), (74, -110), (118, -128), (170, -128), (214, -128)],                                           # D: the gorge path, to the chain house's door
    [(168, -90), (133, -55)],                                                                                 # E: from the basin straight (45 degrees) to walk A by the main gate
    [(-95, -47), west_end, (-148, -27), (-148, -8)], [west_end, (-150, -58), (-150, -66), (-170, -86), (-218, -86)],                # the harbor road, the west road to the quarry's bend
]
# the infirmary road runs out of its place's east edge (x 364) at y 56: the shore road's stub starts at x 360 so its cap fills the full road width right at the place's seam, then
# runs level a few cells, then climbs at exactly 45 degrees (a 20 u run for a 20 u rise) and straight north to the cliff foot
SHORE_ROADS = [[(260, -48), (260, -20)], [(360, 56), (372, 56), (392, 36), (392, -48)]]
for r in ROADS: line('R', r, 4, only='A')
# the academy's basin and what fills it (design/2026-12-23-the-dry-basin): BASIN its middle and radius. Its paved walk is
# broad on the west, where road D comes in and road E leaves, and gone on the east, where the lawn runs up to the stone
# rim: the well stands there, between the basin and the gorge. North of the channel the road's paving runs down to the rim
BASIN, BASIN_R, WATER_WELL, CHAIN_HOUSE = (184, -106), 17, (206, -118), (215, -122)
BASIN_STEPS = (200.8, -108)   # the middle of the flight's curve, on the rim
paint('R', lambda p: math.hypot(p[0] - BASIN[0] + 2.5, p[1] - BASIN[1]) <= BASIN_R + 4.5 and (p[0] <= BASIN[0] + 4 or p[1] < BASIN[1] and p[0] + p[1] <= 80), only='A')
paint('R', lambda p: p[0] >= 174 and -126 <= p[1] <= -108 and p[0] + p[1] <= 80, only='A')
# the young guard's way from the north road to the main gate (#604): the road's own stone and width, swinging east off
# the north road, so the main road visibly goes where he goes. The court's passage is left a narrower side way off it.
# Painted over the court's stand-in too, as its own terrace so that the court can `keep` it and nothing else of the
# district's roads (opening.world.json)
GUARD_WAY = [(0, -94), (0, -88), (12, -76), (66, -76), (76, -66), (76, -62), (88, -50)]   # (south of the graduation court's railing)
# it stops at the kerb of the court's road (y -52), which runs on whole under its mouth; the mouth flares to meet it
paint('d', lambda p: p[1] <= -51 and any(seg_d(p, a, b) <= 4 for a, b in zip(GUARD_WAY, GUARD_WAY[1:])), only='AC')
rect('d', 78, -53, 93, -51, only='AC')
line('d', [(0, -90), (0, -84)], 4, only='A')     # full width through the turn
line('d', [(0, -90), (0, -80)], 2.5, only='A')   # the passage's own approach, narrower than the road, and unlit
# the log road: out of the trees, over the gully's neck, a step aside to its ramp and on to the gorge road. Two ruts in
# the grass (log_ruts), so on the sheet it is only the gap it takes through the trees
line('4', [(LOG_X, -258), (LOG_X, -236)], 2, only='W')
LOG_ROAD = [(LOG_X + 0.8, -256), (LOG_X - 0.6, -247), (LOG_X + 0.4, -238), (LOG_X, -229), (LOG_X, -219), (LOG_X - 0.4, -213), (LOG_X - 2.6, -205), (LOG_LOW + 0.2, -197), (LOG_LOW, STRIP_S)]
LOG_ROAD_LOW = [(LOG_LOW, -166), (LOG_LOW + 0.3, -159), (LOG_LOW - 0.9, -150), (LOG_LOW + 0.5, -141), (LOG_LOW + 0.2, -131)]
RUT, RUT_W = 1.05, 0.95   # u from the road's middle to each rut, and a rut's width


sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'kit'))
from road_fillet import fillet, pave_slivers  # noqa: E402

fillet(grid, 'R', 3, 'A')  # rounded junctions, no sliver islands between road legs
for r in SHORE_ROADS: line('r', straight_legs(r), 4, only='E')
trim_points('R', 'A')
# road D ends at the chain house: its north edge turns in at 45 degrees to the house's north door, and the brink past it is lawn
paint('A', lambda p: 208 <= p[0] <= 220 and -134 <= p[1] <= -124 and p[1] < p[0] - 340, only='R')
trim_points('r', 'E')
# one road from the infirmary camp's east edge to the battery: the shore road's stone and width, meeting the camp's own
# paving straight across. The world scene keeps these corners over the infirmary's place (opening.world.json `keep`)
rect('r', 300, 52, 366, 60, only='IEr')
# flights' heads and feet need one terrace each: a road pad above, the lower ground cut in below
rect('R', -6, -150, 6, -134); rect('r', 254, -48, 266, -10)
# walk A's way down the cliff to the infirmary: a hairpin of two ramps (1 in 5), east from the road's pad down to a ledge
# at half height, and back west under it to the shore road (the objects r-infirmary-1 and -2)
rect('R', 254, -62, 266, -54); rect('l', 268, -58, 306, -54); rect('l', 306, -58, 314, -48); rect('r', 254, -52, 304, -48)
# walk B's way up from the shore to the battery road: the same hairpin mirrored, east along the shore road under the cliff,
# up a ramp to the ledge, and back west up to the road's pad (r-battery-1 and -2)
rect('R', 384, -62, 396, -54); rect('l', 346, -58, 382, -54); rect('l', 338, -58, 346, -48); rect('r', 348, -52, 396, -48)
rect('r', 384, -48, 396, -10); rect('R', 290, -176, 306, -152)
rect('R', -152, -14, -144, -4, only='AR'); rect('R', -216, -90, -208, -82, only='AR')

# groves along the coast road (walks A and B): trees by the main gate road, and round the lawn run up to the battery,
# where walk B's ambush comes out of them (the scatter g-coast)
GROVES = (((140, -78), 10), ((196, -74), 7), ((300, -80), 8), ((350, -92), 10), ((394, -106), 8), ((336, -132), 9), ((374, -142), 7))
for c, r in GROVES:
    disc('z', c, r, only='A')
# the start, the yard, the basin
rect('H', 10, -148, 58, -116); rect('H', 12, -110, 38, -86)
disc('Y', YC, 28); disc('p', (YC[0], YC[1] + 2), 19)
# the basin, its coping (kit-steps.ts BANK) straight against the lawn and the road (the round object `basin-round` makes it a
# true circle), the one flight of steps on the side toward the well, the channel a
# corner wide from the chain house along the paving's edge and at 45 degrees up to the rim, and the well's foot
disc('K', BASIN, BASIN_R - 0.3, only='AR')
line('i', [(212, -122), (202, -122)], 0.8, only='AR'); paint('i', lambda p: 196 <= p[0] <= 202 and p[1] >= -122 and 78 <= p[0] + p[1] <= 80 and math.hypot(p[0] - BASIN[0], p[1] - BASIN[1]) > BASIN_R + 1.6, only='AR')   # (two corners to a row: one alone would break into dots)
disc('u', WATER_WELL, 2.1, only='AR')
# the gate guards' yard, beside the main gate (design/2026-12-22-guards-yard-by-the-main-gate): a round floor GY_R u
# across its half, sunk 0.5 m, whose only way in is the steps down from the road on its south, outside the round. The
# verge round it carries its wall (guards_yard() below); the round object makes both true circles
GY, GY_R, GY_STEPS, GY_HEAD = (116, -72), 14, 7, -55       # middle, radius, half the steps' width, the y of their head
GY_TREAD = 0.55       # m: broad treads, so all three steps show from the south
disc('0', GY, GY_R + 3.2, only='ARzC'); rect('0', GY[0] - GY_STEPS - 5, GY_HEAD - 3, GY[0] + GY_STEPS + 3, GY_HEAD - 1, only='ARzC')
rect('R', GY[0] - 8, GY_HEAD + 1, GY[0] + 12, GY_HEAD + 5, only='A')
disc('1', GY, GY_R + 0.5, only='0'); rect('1', GY[0] - GY_STEPS + 1, GY_HEAD - 7, GY[0] + GY_STEPS - 1, GY_HEAD - 1, only='0')
rect('2', GY[0] - GY_STEPS + 1, GY_HEAD + 1, GY[0] + GY_STEPS - 1, GY_HEAD + 1, only='R')
# the campus: placeholders for the academy's buildings, and the pylons
# the north road's two halls, west of it either side of the road to the yard: real buildings from the kit (the objects
# hall-1 and hall-2); the one south of the yard road is low, as the camera looks north over it onto the road
HALLS = [(-36, -146, 24, 24), (-36, -102, 24, 22)]   # (the lodge south of the road stands back from it behind its bed: low and set back on the camera side)
for x, y, w_, h_ in HALLS: rect('k', x, y, x + w_, y + h_, only='A')
# (only the far west's blocks are still stand-ins, left for the second half's build (M5); every block within sight of
# the slice's walks is a range below, and test_stand_in_route.py keeps it so: why: code/2026-12-17-stand-in-blocks-warn)
FRONTS = [(-310, -150, 104, 10), (-244, -140, 10, 26), (-310, -96, 22, 14)]
for x, y, w_, h_ in FRONTS: rect('B', x, y, x + w_, y + h_, only='A')
# the ring round the drill yard stops at the yard's east edge (x -62, where its place is set over it): past it a sliver stood on the lane gate's road
paint('B', lambda p: 24 <= math.hypot(p[0] - YC[0], p[1] - YC[1]) <= 38 and p[1] < YC[1] - 8 and p[0] < -61, only='AY')
disc('B', (-272, -108), 12, only='A')
# the academy's other ranges, where the grey walk had blocks standing in for them (x, y, w, h in u, storeys, name[, front]): each a
# range-academy on its own lawn, its front to the nearest road. Tall to the north, low to the south: a range north of
# its road (front S) stands 3 storeys, as the camera looks north over the walkers at it; the one south of the drill
# yard stands 2, as the yard's south rim is just north of it (why: code/2026-12-17-stand-in-blocks-warn)
RANGES = [
    (66, -146, 34, 12, 3, "east of the start court, north of the lawn to the basin road"),
    (-120, -74, 22, 18, 2, "above the harbor stair, south of the drill yard"),
    (-198, -146, 30, 10, 3, "west of the drill yard, its north range"),
    (-198, -100, 30, 10, 3, "west of the drill yard, its south range"),
    (296, -104, 34, 12, 3, "in the meadow north of walk A, west of walk B's lawn run", 'S'),   # (its nearest road, the battery's, is north: it fronts walk A, which sees it)
]
for x, y, w_, h_, *_ in RANGES: rect('k', x, y, x + w_, y + h_, only='A')
# a one-cell strip of lawn left between two paved floors is paved over by rule
# (why: code/2026-12-17-stand-in-blocks-warn)
pave_slivers(grid, ('H', 'Y', 'R', 'r'), 'A')
for i in range(9):
    if i >= 6: continue  # from the felled timber east the real ones stand (client view3d/shield-line.ts)
    px = 2 * round((-170 + 43 * i) / 2); rect('q' if i in (4, 5) else 'P', px - 2, -218, px, -216)

# each stop's fight ground and machine (sheet: make.py's 'fight' rects and 'mach' marks; the courtyard's armillary and
# the basin already stand). STOPS also places a marker per stop for the walk check and the map editor.
rect('g', 256, -250, 340, -218, only='T')
disc('v', (CRYSTAL[0], CRYSTAL[1] - 1), 2.1, only='x')
STOPS = [   # id, name, machine glyph or None, machine's rect (x0, y0, x1, y1) on the sheet
    ('stop-s', 'the start: the bench machine dies as the postings are read', 'm', (44, -142, 48, -138)),
    ('stop-0', 'the drill yard: the hands test', None, (-96, -112, -96, -112)),
    ('stop-1', "the infirmary: cut the vines off the well, Life", 'n', (258, 14, 262, 18)),
    ('stop-2', "the battery: drive the defence until its well runs dry, Fire", 'o', (294, -200, 300, -194)),
    ('stop-3', 'the ward line: burn the log cart out of the gap, Shield', None, (116, -212, 116, -212)),
    ('stop-4', "the dry basin: clear the burning creatures off the Water well and mend it, Water; the basin fills", None, (204, -112, 204, -112)),
    ('stop-5a', "the harbor: calm the icehouse's crystal, Cold", None, (-162, -5, -162, -5)),
    ('stop-5b', 'the harbor: the lighthouse on its rock, Lightning', None, (-236, 49, -236, 49)),
    ('stop-6', "the quarry: stop the hammer, Earth", None, (-238, -44, -238, -44)),
    ('stop-7', 'the finale: lock the armillary, Arcane', None, (0, 0, 0, 0)),
]
for sid, _n, g, (x0, y0, x1, y1) in STOPS:
    if g: rect(g, x0, y0, x1, y1)

# a cell with two opposite corners on one terrace and the other two on others is ambiguous to the compiler: settle it
for _ in range(20):
    fixed = 0
    for j in range(NY - 1):
        for i in range(NX - 1):
            a, b, c, d = grid[j][i], grid[j][i + 1], grid[j + 1][i], grid[j + 1][i + 1]
            if a == d and a != b and a != c: grid[j][i + 1] = a; fixed += 1
            elif b == c and b != a and b != d: grid[j][i] = b; fixed += 1
    if not fixed: break

def cx(x): return (x - OX) / G
def cy(y): return (y - OY) / G
def flight_s(fid, name, x0, x1, row):   # heading south from the corner row `row` (world y), the top terrace's last
    return {'id': fid, 'kind': 'flight', 'name': name, 'head': [[cx(x0), cy(row) + 0.5], [cx(x1), cy(row) + 0.5]]}
def flight_n(fid, name, x0, x1, row): return {'id': fid, 'kind': 'flight', 'name': name, 'head': [[cx(x0), cy(row) - 0.5], [cx(x1), cy(row) - 0.5]]}
RAMP = 0.2   # the roads' ramps: rise over run, 1 in 5
HAUL_FOOT = [(-195, -31), (-192, -31), (-187, -29), (-184, -23), (-183.5, -16), (-180.5, -9), (-175.5, -5.8), (-171.2, -5)]     # its line, off the ramp's last u and over the shore to the quay (the ramp has the quarry's own dust and ruts: RUTS)
HAUL = 0.25  # the haul road's: the lowest one's foot stays clear of the corner by the icehouse
def flight_e(fid, name, col, y0, y1): return {'id': fid, 'kind': 'flight', 'name': name, 'head': [[cx(col) - 0.5, cy(y0)], [cx(col) - 0.5, cy(y1)]]}
def flight_w(fid, name, col, y0, y1): return {'id': fid, 'kind': 'flight', 'name': name, 'head': [[cx(col) - 0.5, cy(y0)], [cx(col) - 0.5, cy(y1)]]}

def campus_buildings(rects, names, road='R', piece='range-academy', prefix='range'):
    """A building per rect (x, y, w, h in u[, storeys[, front]]): piece standing in its middle, its front to the side
    facing the nearest road cell unless the rect names one, its range as long as the rect along that front; storeys as
    the rect gives them, else 2 for the rect nearest a road and 3 behind it."""
    roads = [wpt(i, j) for j in range(NY) for i in range(NX) if grid[j][i] == road]
    found = []
    for r_ in rects:
        x, y, w_, h_ = r_[:4]; mx, my = x + w_ / 2, y + h_ / 2
        rx, ry = min(roads, key=lambda p: math.hypot(p[0] - mx, p[1] - my))
        dx, dy = rx - mx, ry - my
        front = ('E' if dx > 0 else 'W') if abs(dx) * h_ > abs(dy) * w_ else ('S' if dy > 0 else 'N')
        if len(r_) > 5: front = r_[5]
        found.append((math.hypot(dx, dy), (x, y, w_, h_, mx, my, front)))
    near = min(d for d, _ in found)
    out = []
    for k, ((d, (x, y, w_, h_, mx, my, front)), r) in enumerate(zip(found, rects), 1):
        length = (w_ if front in 'NS' else h_) / G * 1.2   # metres along the front (a range's length is in metres, building_range.py)
        storeys = r[4] if len(r) > 4 else 2 if d == near else 3
        out.append({'kind': 'building', 'id': f'{prefix}-{k}', 'building': piece, 'at': [cx(mx), cy(my)], 'front': front,
                    'range': {'length': length, 'storeys': storeys}, 'name': names[k - 1]})
    return out


def guards_yard():
    """The gate guards' yard's objects: its true circle, the wall round it (open only at the steps; the way through to the
    guardhouse's door is a shut gate), the guardhouse, the banner, the railings that make the main gate the way to it,
    its dressing and the sim's markers. Everything on the floor stands outside CLEAR_R of the drum."""
    gx, gy = GY; CLEAR_R = 13
    on = lambda r, a: (gx + r * math.cos(math.radians(a)), gy + r * math.sin(math.radians(a)))   # a: 0 east, 90 south
    c = lambda p: [round(cx(p[0]), 3), round(cy(p[1]), 3)]
    wall_r, leg = GY_R + 0.5, GY_STEPS - 0.7
    a0 = math.degrees(math.acos(-leg / wall_r))          # where the west leg, straight up beside the steps, meets the round
    gate = math.degrees(math.asin(2.6 / wall_r))         # half the straight stretch the guardhouse's gate hangs in
    arc = lambda a, b: [on(wall_r, a + (b - a) * k / n) for n in [round((b - a) / 9)] for k in range(n + 1)]
    wall = [(gx - leg, GY_HEAD - 0.75), *arc(a0, 180 - gate), *arc(180 + gate, 540 - a0), (gx + leg, GY_HEAD - 0.75)]
    house = (95, -74)                                    # the guardhouse's middle: 20 u long, 8 deep, its front at x 98
    out = [
        {'kind': 'round', 'id': 'guards-round', 'name': "the guards' yard's floor, a true circle", 'centre': c(GY), 'r': (wall_r + 0.3) / G, 'terrace': 't-guards-verge'},
        {'kind': 'fence', 'id': 'guards-wall', 'name': "the low wall round the guards' yard, open at its steps", 'style': 'ringwall', 'h': 1.4,   # (from the sunk floor: 0.9 over the grass)
         'pts': [c(p) for p in wall], 'gates': [{'at': c(on(wall_r * math.cos(math.radians(gate)), 180)), 'w': 1.9, 'shut': True}]},
        {'kind': 'building', 'id': 'guards-house', 'building': 'guardhouse', 'at': c(house), 'front': 'E', 'name': "the gate guards' house, its door to their yard"},
        {'kind': 'vignette', 'id': 'guards-banner', 'piece': 'dress.banner', 'at': c((gx + 13, GY_HEAD - 5)), 'front': 'S', 'scale': 1.4,
         'parts': {'cloth': 'banner-cloth', 'emblem': 'star'}, 'name': "the guards' banner by their steps, seen from the main gate"},
        # the lawns between the great hall and the yard: closed to the north and at the main gate's wall, so every way to the
        # yard's steps but the gorge path's gate goes out of the main gate (why: code/2026-12-22-guards-yard-on-the-map)
        {'kind': 'fence', 'id': 'guards-rail-lawn', 'name': "the railing from the graduation court's lawns along the courtyard's north lawn, with the gorge path's gate", 'style': 'railing',
         'pts': [c((47, -84.2)), c((47, -80)), c((91, -80))], 'gates': [{'at': c((57, -80)), 'w': 3.4}]},
        # the graduation court's lawns: closed behind, so its paved walk to the north road is the way out
        {'kind': 'fence', 'id': 'start-rail', 'name': "the railing round the graduation court's lawns, from the north road to its east range", 'style': 'railing',
         'pts': [c((9, -84.2)), c((49, -84.2)), c((56, -92)), c((56, -118.8))], 'bent': [c((34.7, -84.2)), c((40.4, -84.2))]},   # (goblins_garden)
        {'kind': 'fence', 'id': 'guards-rail-house', 'name': "the railing from the guardhouse to its yard's wall", 'style': 'railing', 'pts': [c((98, -80)), c((gx - math.sqrt((wall_r + 1.05) ** 2 - 64), -80))]},
        {'kind': 'fence', 'id': 'guards-rail-gate', 'name': "the railing from the main gate's lodge to the yard's wall", 'style': 'railing',
         'pts': [c((105, -54.6)), c((105, gy + math.sqrt((wall_r + 1.05) ** 2 - 11 ** 2)))]},
        {'kind': 'marker', 'id': 'drum', 'at': c(GY), 'tag': 'landmark', 'name': "the practice drum, at the guards' yard's middle"},
        {'kind': 'marker', 'id': 'yard-steps', 'at': c((gx, gy + GY_R)), 'name': "the foot of the steps down into the guards' yard"},
        {'kind': 'marker', 'id': 'orderly', 'at': c(on(11, 157.5)), 'name': "the infirmary's orderly, inside the yard's wall"},
    ]
    def by_wall(k, piece, a, r, scale, name):   # against the wall inside, its front to the drum
        out.append({'kind': 'vignette', 'id': f'guards-{k}', 'piece': piece, 'at': c(on(r, a)), 'front': 'N', 'turn': round((a + 270) % 360, 2), 'scale': scale, 'name': name})
    for k, a in enumerate((205, 250, 290, 335)): by_wall(f'bench-{k}', 'dress.bench', a, 13.45, 0.75, "a bench against the guards' yard's wall")
    for k, a in enumerate((216, 301)): by_wall(f'butt-{k}', 'dress.barrel', a, 13.45, 0.72, "a water butt by the guards' yard's wall")
    for k, a in enumerate((219.6, 324)): by_wall(f'bucket-{k}', 'dress.buckets', a, 13.4, 0.9, "buckets by the guards' yard's wall")
    for k, a in enumerate((270, 350)): by_wall(f'rack-{k}', 'dress.weapon-rack', a, 13.6, 1, "a rack of practice arms against the guards' yard's wall")
    out.append({'kind': 'vignette', 'id': 'guards-bales', 'piece': 'dress.straw-bales', 'at': c((93.4, -61.9)), 'front': 'S', 'turn': -14, 'name': "straw bales for the goblins, at the guardhouse's end"})
    return out


def goblins_garden():
    """What the goblins left on the walk from the graduation court to the main gate, seen on the way after the young guard (docs/decisions/
    design/2026-12-23-goblins-in-the-garden.md): they climbed in over the lawn's railing (start-rail's `bent`), trampled its flowers and
    ran on along the way's north side, past the gardener and the barrow they knocked over; and the bushes one of them vanishes into."""
    c = lambda p: [round(cx(p[0]), 3), round(cy(p[1]), 3)]
    prop = lambda k, piece, at, name, **more: {'kind': 'setpiece' if piece.startswith('setpiece') else 'vignette', 'id': f'garden-{k}', 'piece': piece, 'at': c(at), 'front': 'S', 'name': name, **more}
    over, bed, way = [(35.5, -95), (36.6, -91), (37.2, -88)], [(31.8, -87.3), (37.5, -87.6), (43, -87.1)], [(37.8, -83.3), (40.5, -81), (45, -79.6), (51, -79), (57, -78.7), (62, -78.4)]
    return [
        {'kind': 'wear', 'id': 'garden-bed-earth', 'name': 'the flower bed the goblins ran through', 'w': 4, 'pts': [c(p) for p in bed]},
        {'kind': 'wear', 'id': 'garden-lawn-earth', 'name': 'the lawn they came over', 'w': 1.8, 'pts': [c(p) for p in over]},
        {'kind': 'wear', 'id': 'garden-verge-earth', 'name': 'where they came down over the railing', 'w': 2.2, 'pts': [c(p) for p in way[:2]]},
        {'kind': 'trample', 'id': 'garden-bed', 'name': 'its crushed flowers', 'w': 4.4, 'thick': 26, 'soil': True, 'pts': [c(p) for p in bed]},
        {'kind': 'trample', 'id': 'garden-lawn', 'name': 'their prints over the lawn', 'w': 1.8, 'thick': 9, 'prints': 3, 'pts': [c(p) for p in over]},
        {'kind': 'trample', 'id': 'garden-trail', 'name': 'the trail they left along the way', 'w': 2, 'thick': 13, 'prints': 4, 'pts': [c(p) for p in way]},
        prop('bed-0', 'setpiece.bush-pink', (32.4, -90.6), 'what is left of the bed'), prop('bed-1', 'setpiece.bush-yellow', (41.2, -91.2), 'what is left of the bed'),
        prop('bed-2', 'setpiece.bush-lilac', (40.4, -94.4), 'what is left of the bed'),
        {'kind': 'marker', 'id': 'garden-hook', 'at': c((72.4, -63.6)), 'name': "under the round tower's bare hook, where the goblin sets off with its lantern"},
        prop('barrow', 'dress.tipped-barrow', (39.4, -72.6), "the gardener's barrow, knocked over", scale=0.85),
        prop('laurel-0', 'setpiece.bush-laurel', (89.7, -61.4), 'the bushes the goblin with the lantern dives into'),
        prop('laurel-1', 'setpiece.bush-laurel', (89.6, -64.6), 'the bushes the goblin with the lantern dives into'),
    ]


def harbor():
    """The harbor's own pieces: the icehouse, the crystal's foot, the steps up the
    rock, and the markers the sim and later work start from."""
    c = lambda p: [round(cx(p[0]), 3), round(cy(p[1]), 3)]
    # the fishers' things, u from the crystal: against the stair's wall and the quay's ends, clear of the landings, of where goblins stand
    # (sim harbor.ts BAY.spots) and of the way from the stair's foot to the icehouse
    things = [dict(kind='loose', id=f'fishers-{k}', piece='dress.' + piece, at=c((CRYSTAL[0] + x, CRYSTAL[1] + y)), h=-12, bearing=bearing, name='what the fishers left on the quay', **({'solid': True} if piece != 'rope-coil' else {}))
              for k, (piece, x, y, bearing) in enumerate((
                  ('barrel', 9.2, 4.6, 20), ('barrel', 8.0, 4.2, 140), ('crates', 8.5, 6.7, 82), ('barrel', 9.3, 32.2, 60), ('crates', 8.6, 30.4, 97), ('rope-coil', 8.4, 32.6, 0),
                  ('catch', 16.4, 53.2, 80), ('barrel', 17.0, 50.0, 75), ('rope-coil', 13.6, 54.6, 0), ('crates', 12.0, 55.6, 85),
                  ('catch', 2.6, 55.6, 95), ('barrel', 5.6, 56.2, 30), ('rope-coil', 0.2, 54.4, 0)))]
    return things + [
        {'kind': 'loose', 'id': 'fishing-boat', 'piece': 'dress.fishing-boat', 'at': c((CRYSTAL[0] - 20, CRYSTAL[1] + 26.6)), 'h': -13, 'bearing': 80, 'solid': True, 'live': True, 'name': "the boat the bay froze round (it floats: view3d/harbor.ts)"},
        {'kind': 'loose', 'id': 'icehouse', 'piece': 'setpiece.icehouse', 'at': c(ICEHOUSE), 'h': -12.03, 'bearing': 90, 'solid': True, 'name': "the icehouse: its arch frames the source, and its back is in the cliff"},
        # (the source's claws and the doors are drawn by the client, which finds them by these ids: view3d/harbor.ts)
        *[{'kind': 'loose', 'id': f'icehouse-claw-{k}', 'piece': 'setpiece.cold-claw', 'at': c((CRYSTAL[0] + x, CRYSTAL[1] - 1.2)), 'h': -12, 'bearing': 90, 'solid': True, 'live': True, 'name': f"the claw {k} of the icehouse's Cold source"} for k, x in (('west', -2.15), ('east', 2.15))],
        {'kind': 'loose', 'id': 'icehouse-leaf', 'piece': 'setpiece.icehouse-door', 'at': c((CRYSTAL[0] + 2.95, CRYSTAL[1] + 1)), 'h': -12, 'bearing': 90, 'live': True, 'name': "the hinge of the icehouse's doors, east: the west leaf is its mirror"},
        # (a true circle, as small as the hole the building leaves for it: Fire is stopped where the floor nobody walks on begins, and has to come this near)
        {'kind': 'round', 'id': 'cold-round', 'name': "the floor under the icehouse's Cold source, a true circle", 'centre': c((CRYSTAL[0], CRYSTAL[1] - 1.2)), 'r': 1.9 / G, 'terrace': 't-m-cold'},
        flight_e('f-rock-steps', "the steps up the lighthouse's rock, out of the waves", -226, 44, 50) | {'style': 'rock'},
        {'kind': 'marker', 'id': 'cold-well', 'at': c(CRYSTAL), 'tag': 'landmark', 'name': "the Cold source's middle, in the icehouse"},
        {'kind': 'marker', 'id': 'icehouse-door', 'at': c((ICEHOUSE[0], 1)), 'name': "just outside the icehouse's doorway"},
        {'kind': 'marker', 'id': 'quay-stair-foot', 'at': c((-148, 39)), 'name': 'the foot of the stair, on the quay'},
        {'kind': 'marker', 'id': 'causeway-gap-e', 'at': c((GAP_E + 1, CAUSEWAY_Y)), 'name': "the gap in the causeway, the quay's side"},
        {'kind': 'marker', 'id': 'causeway-gap-w', 'at': c((GAP_W - 1, CAUSEWAY_Y)), 'name': "the gap in the causeway, the rock's side"},
        {'kind': 'marker', 'id': 'lighthouse', 'at': c(LAMP_TOWER), 'tag': 'landmark', 'name': "the lighthouse's middle, on the dry top of its rock"},
        {'kind': 'wear', 'id': 'haul-foot', 'name': "the haul road's foot, worn by wagons (drawn by the client: view3d/haul-road.ts)", 'w': 6.4, 'pts': [c(p) for p in HAUL_FOOT]},
        {'kind': 'marker', 'id': 'lightning-well', 'at': c(LAMP_CRYSTAL), 'tag': 'landmark', 'name': "the Lightning source's middle, under the lighthouse's arch: counted from here, drawn 1.1 u nearer the camera"},
        {'kind': 'marker', 'id': 'cliff-road-foot', 'at': c((-184, -12)), 'name': "the foot of the haul road, under the ice"},
    ]


# the wagons' ways through the quarry (sheet): up from the haul road past the slab and on by the cut and the bend to the plateau; and off it to the crane and the wagon left there
RUTS = {'main': [(-190, -31), (-216, -31), (-225, -33), (-232, -41), (-245, -41.5), (-251.5, -46), (-252, -58), (-252, -80), (-251, -86), (-240, -86), (-208, -86)],
        'crane': [(-210, -31), (-221, -32), (-229, -36.5), (-239, -35), (-249, -36.5)]}


def quarry():
    """The quarry's models and the markers its fight starts from (sim quarry.ts). The hammer moves, so the game draws it and
    what hangs in the Earth source (view3d/quarry.ts); the source's stones and the hammer's post block, and the slab is level with the floor."""
    c = lambda p: [round(cx(p[0]), 3), round(cy(p[1]), 3)]
    floor = -8
    def loose(k, piece, at, bearing, name, h=0, **more):
        return {'kind': 'loose', 'id': f'quarry-{k}', 'piece': piece, 'at': c(at), 'h': floor + h, 'bearing': bearing, 'name': name, **more}
    return [
        loose('well', 'setpiece.earth-stones', EARTH_WELL, 90, 'the five stones that hold the Earth source', solid=True),
        loose('hammer', 'setpiece.quarry-hammer', HAMMER, 90, 'the great hammer: only its post blocks', solid=True, live=True),
        loose('slab', 'setpiece.hammer-slab', ANVIL, 90, 'the slab it comes down on, level with the floor'),
        loose('trough', 'setpiece.quarry-trough-iced', (-224.6, -48.0), 90, 'the water trough, frozen as it burst', solid=True),
        loose('steps', 'setpiece.quarry-steps', (-243.6, -54), 90, 'what shuts the gap behind the well, which is too narrow for a brute: only blocks (the next pieces are what is drawn there)', solid=True, live=True),
        loose('steps-drawn', 'dress.quarry-stack', (-242.6, -52.3), 90, 'cut blocks on their sledge behind the well'),
        loose('steps-pair', 'dress.quarry-block-pair', (-245.7, -51.8), 80, 'two cut blocks beside it'),
        loose('stack', 'dress.quarry-stack', (-219.7, -41), 100, 'cut blocks on their sledge', solid=True),
        loose('wagon', 'dress.quarry-wagon', (-252.8, -36.4), 104, 'a wagon left on the floor', solid=True),
        loose('rubble', 'dress.quarry-rubble', (-251, -28.4), 30, 'quarry waste', solid=True),
        loose('crane', 'setpiece.quarry-crane', (-241, -28.2), 90, 'the crane by the edge, for loading boats', solid=True),
        loose('block-0', 'dress.quarry-block-long', (-234.6, -28.6), 160, 'a cut block', solid=True),
        loose('block-1', 'dress.quarry-block-pair', (-223, -43.4), 30, 'two cut blocks', solid=True),
        loose('corner', 'dress.quarry-block-cube', (-216.9, -25.4), 12, "a cut block set on the floor's corner, where the haul road's railing ends"),
        # along the brink over the bay, outside where anyone walks: blocks left to keep the wagons in
        *[loose(f'brink-{k}', 'dress.quarry-block-' + piece, (x, -24.5), turn, 'a cut block at the brink') for k, (piece, x, turn) in enumerate((
            ('long', -221.4, 4), ('cube', -225.2, 30), ('long', -229.6, 176), ('pair', -234.8, 95), ('long', -244.6, 7), ('cube', -249, 60), ('long', -252.4, 2)))],
        # up on the benches, where nobody walks: what is cut and waits to go down
        *[loose(f'bench-{k}', 'dress.quarry-' + piece, at, turn, name, h=3) for k, (piece, at, turn, name) in enumerate((
            ('stack', (-219.6, -52.6), 82, 'cut blocks on their sledge'), ('block-long', (-223.6, -57.6), 8, 'a cut block'),
            ('block-pair', (-232.4, -58.4), 100, 'two cut blocks'), ('stack', (-239.4, -61), 96, 'cut blocks on their sledge'), ('block-cube', (-228.4, -60.4), 25, 'a cut block'),
            ('block-long', (-233, -70), 170, 'a cut block'), ('block-pair', (-226, -72), 88, 'two cut blocks'),
            ('block-pair', (-253.4, -44.6), 60, 'two cut blocks'), ('stack', (-255.4, -38.6), 4, 'cut blocks on their sledge')))],
        {'kind': 'marker', 'id': 'earth-well', 'at': c(EARTH_WELL), 'tag': 'landmark', 'name': "the Earth source's middle, which drives the hammer"},
        {'kind': 'marker', 'id': 'anvil', 'at': c(ANVIL), 'tag': 'landmark', 'name': "the slab's middle, under the hammer's head"},
        *[{'kind': 'rut', 'id': f'quarry-rut-{k}', 'name': "a wagon's ruts through the quarry", 'pts': [c(p) for p in pts]} for k, pts in RUTS.items()],
        {'kind': 'marker', 'id': 'quarry-mouth', 'at': c((-219, -31)), 'name': "the top of the haul road, where you come in on the quarry floor"},
        {'kind': 'marker', 'id': 'quarry-cut', 'at': c((-252, -56)), 'name': "the foot of the cut, the way out of the quarry floor"},
        {'kind': 'marker', 'id': 'quarry-bend', 'at': c((-250, -86)), 'name': "the bend above the quarry"},
        {'kind': 'marker', 'id': 'quarry-top', 'at': c((-212, -86)), 'name': "where the haul road comes up on to the plateau"},
    ]


def wagons_and_bend():
    """The bend above the quarry: the trough that leaks on whoever stands under its burst end (sim bend.ts BEND.leak). The haul road's
    wagons are the game's own (sim wagons.ts, from the marker quarry-mouth)."""
    x, y = -250, -86      # the marker quarry-bend
    return [
        {'kind': 'loose', 'id': 'bend-trough', 'piece': 'setpiece.quarry-trough', 'at': [round(cx(x + 2.7), 3), round(cy(y - 3.5), 3)], 'h': -4, 'bearing': 90, 'solid': True, 'low': True,
         'name': "the leaking trough at the bend above the quarry"},
        *[{'kind': 'loose', 'id': f'haul-wagon-{k}', 'piece': 'dress.quarry-wagon', 'at': [round(cx(-219 + dx), 3), round(cy(-31 + dy), 3)], 'h': -9, 'bearing': 0, 'live': True,
           'name': "one of the haul road's runaway wagons: the game moves it (view3d/wagons.ts)"} for k, (dx, dy) in enumerate(((17, -1.6), (7, 1.5)))],
        {'kind': 'loose', 'id': 'haul-stack', 'piece': 'dress.quarry-stack', 'at': [round(cx(-219 + 40), 3), round(cy(-31 - 0.6), 3)], 'h': -12, 'bearing': 0, 'solid': True,
         'name': "cut blocks waiting for a boat at the haul road's foot, which its runaway wagons end against (sim wagons.ts WAGON_END)"},
        {'kind': 'marker', 'id': 'west-gate', 'at': [cx(-136), cy(-29)], 'name': 'the west gate, where the road from the quarry comes in to the court'},
    ]


def lighthouse_rock():
    """The lighthouse, its rock and the broken causeway: models set to a height and a bearing of their own (0 east, 90 south),
    since they stand in the sea or hang over an edge. The ground under them says where wizards walk."""
    def loose(k, piece, x, y, h, bearing, name, **more):
        return {'kind': 'loose', 'id': f'rock-{k}', 'piece': piece, 'at': [round(cx(x), 3), round(cy(y), 3)], 'h': h, 'bearing': bearing, 'name': name, **more}
    own = lambda x0, x1, half: [round(v, 3) for v in (cx(x0), cy(CAUSEWAY_Y - half), cx(x1), cy(CAUSEWAY_Y + half))]
    e, w = GAP_E + 2, GAP_W - 2     # where the paving stops
    (tx, ty), out = LAMP_TOWER, []
    out += [
        loose('end-e', 'setpiece.causeway-end-quay', e + 3.5, CAUSEWAY_Y, -12, 180, "the causeway's broken end at the quay", floors=[own(e - 5, e + 1.2, 6), own(e + 1, e + 5.5, 3)]),
        loose('end-w', 'setpiece.causeway-end-rock', w - 3.8, CAUSEWAY_Y, -12, 0, "the causeway's broken end at the rock", floors=[own(w - 1.2, w + 5, 6), own(w - 7, w - 1, 3)]),
        loose('lighthouse', 'setpiece.lighthouse', tx, ty, -10, 90, 'the lighthouse', solid=True),
        # (the client puts a coil on each side of this and hangs the source between them: view3d/harbor-rock.ts)
        loose('crystal', 'setpiece.lightning-coil', *LAMP_CRYSTAL, -9.75, 90, "the lighthouse's Lightning source", live=True),
        loose('hut', 'setpiece.keepers-hut', -246, 50.5, -10, 20, "the keeper's hut", solid=True),
        loose('boat', 'dress.old-boat', -230.5, 39.5, -10, 60, "the keeper's old boat", solid=True),
        loose('road-fall', 'dress.skerry-boulder', -184.5, -14, -12, 90, "the rocks over the haul road's foot", live=True),
    ]
    for k, (piece, dx, dy, h, bearing) in enumerate((
            ('pier-stump-capped', 4.5, -0.4, -13.9, 80), ('pier-stump-split', 9.2, 0.6, -13.95, 290), ('pier-stump-low', 13.6, -0.2, -13.35, 60),
            ('road-block-kerb', 7, 3.4, -13.5, 40), ('road-block-slab', 11.6, -2.8, -13.2, 120), ('road-block-pair', 3, -3.4, -13.7, 10),
            ('road-block-slab', 16, 4.6, -13.15, 300), ('road-block-kerb', 15.6, -4, -13.5, 200), ('road-block-pair', 9.8, 4.8, -13.9, 170))):
        stump = {'solid': True, 'low': True} if 'stump' in piece else {}     # (nobody stands on one: they pass on either side)
        out.append(loose(f'gap-{k}', 'dress.' + piece, GAP_E - 2 - dx, CAUSEWAY_Y + dy, h, bearing, "what is left of the causeway's middle, awash", **stump))
    # what lies at the broken ends' feet, in place of steps: slabs and rock tipped into the water, which wizards climb out over
    for side, foot, (d, turn) in (('e', GAP_E, (-1, 0)), ('w', GAP_W, (1, 180))):
        for k, (piece, dx, dy, h, bearing) in enumerate((
                ('skerry-slab', 0.4, -3.1, -13.25, 95), ('skerry-slab', 0.5, 3.2, -13.3, 265), ('skerry-ledge', 0.9, 0.2, -13.4, 180), ('road-block-slab', 2.4, -1.7, -13.15, 60),
                ('road-block-kerb', 2.2, 2.2, -13.4, 130), ('skerry-boulder', -0.6, 5.2, -13.7, 40), ('road-block-pair', -0.9, -5, -13.5, 200))):
            out.append(loose(f'foot-{side}{k}', 'dress.' + piece, foot + d * dx, CAUSEWAY_Y + dy, h, (bearing + turn) % 360, "rubble at the causeway's broken end"))
    for k, (x, bearing) in enumerate(((e + 2.8, 270), (w - 2.7, 90))): out.append(loose(f'rail-{k}', 'dress.causeway-rail', x, CAUSEWAY_Y - 3.3, -11.8, bearing, "the causeway's railing"))
    for k, (x, bearing) in enumerate(((e + 0.8, 270), (w - 0.7, 90))): out.append(loose(f'torn-{k}', 'dress.causeway-rail-bent', x, CAUSEWAY_Y - 3.3, -11.8, bearing, "the causeway's railing, torn"))
    # the old road's stones go on over the saddle, sunk in the rock and scattered wider the further they are from the causeway: the way to the steps
    for k, (piece, x, y, h, bearing, scale) in enumerate((
            ('skerry-slab', -212.7, 43, -12.32, 150, 0.7), ('skerry-slab', -212.9, 49.2, -12.35, 30, 0.75),
            ('road-block-slab', -212.4, 45.6, -12.25, 4, 1), ('road-block-slab', -212.9, 47.4, -12.27, 96, 0.9), ('road-block-slab', -214.4, 46.3, -12.26, 12, 1.05), ('road-block-slab', -214.2, 44.4, -12.29, 80, 0.85),
            ('road-block-slab', -215.2, 48.3, -12.28, 340, 0.95), ('road-block-slab', -216.4, 46.9, -12.26, 100, 1), ('road-block-slab', -216.7, 44.9, -12.30, 25, 0.8), ('road-block-slab', -218.2, 47.8, -12.28, 60, 0.95),
            ('road-block-slab', -218.4, 45.9, -12.27, 350, 1), ('road-block-slab', -215.9, 50.3, -12.31, 50, 0.7), ('road-block-slab', -218, 43.6, -12.31, 115, 0.7))):
        out.append(loose(f'old-road-{k}', 'dress.' + piece, x, y, h, bearing, "the old road's paving, sunk in the rock", scale=scale))
    # drawn only, since bodies come out of the water there: over the shore's bare corner beside the quay, where the last floe's
    # goblins land (sim floes.ts), and along the causeway's south foot, so that it doesn't end in a line (sim ice.ts nearestEdge)
    for k, (piece, x, y, h, bearing) in enumerate((('dry-boulder', -174.4, 1.5, -12.75, 40), ('dry-boulder', -177.1, 0.9, -12.9, 250),
            ('skerry-slab', -173.6, 49.6, -12.9, 10), ('skerry-tooth', -170.9, 50.3, -13.1, 140), ('skerry-ledge', -177, 50.1, -12.9, 185))):
        out.append(loose(f'edge-{k}', 'dress.' + piece, x, y, h, bearing, "a rock at the water's edge"))
    # against the courtyard's corner buttress, where the sea's bed shows beside the wall
    for k, (x, y, h, bearing) in enumerate(((-136.6, 51.4, -12.7, 30), (-136.9, 53.9, -12.8, 95))): out.append(loose(f'buttress-{k}', 'dress.skerry-boulder', x, y, h, bearing, "a rock at the courtyard wall's foot", solid=True))
    for k, (piece, x, y, h, bearing) in enumerate((
            ('skerry-ledge', -213, 37.6, -12.35, 80), ('skerry-ledge', -220, 57, -12.3, 275), ('skerry-slab', -207, 53.6, -12.35, 20),
            ('skerry-boulder', -205, 38.6, -12.5, 0), ('skerry-tooth', -222, 37, -12.3, 200), ('skerry-tooth', -204.5, 53.5, -12.7, 90),
            ('skerry-boulder', -213.5, 54.5, -12.6, 120), ('skerry-slab', -226, 56.5, -12.3, 100), ('dry-ledge', -231.5, 33.8, -10.4, 120),
            ('dry-boulder', -227.6, 41.6, -11, 40), ('dry-cluster', -229.8, 51.8, -10.2, 90), ('dry-ledge', -240.5, 53.4, -10.6, 100),
            ('dry-boulder', -247.8, 44.5, -10.5, 10), ('dry-cluster', -246.5, 35.5, -10.2, 200),
            # and along the saddle's edges, half in the water, so that it ends as rock does and not in a line
            ('skerry-slab', -216.6, 36.6, -12.9, 70), ('skerry-boulder', -209.6, 37.2, -12.9, 200), ('skerry-ledge', -225.8, 33.8, -12.8, 95), ('skerry-ledge', -206, 41, -12.7, 40),
            ('skerry-ledge', -211, 56, -12.8, 300), ('skerry-slab', -216.5, 59.3, -12.9, 200), ('skerry-tooth', -222, 59.6, -12.8, 10), ('skerry-ledge', -228, 61.2, -12.9, 265),
            ('skerry-boulder', -233.5, 60.6, -12.7, 70), ('skerry-slab', -239.5, 59.4, -12.9, 330), ('skerry-tooth', -243.6, 56, -12.6, 150),
            # closing the steps in on both sides, wet at their foot and dry above
            ('dry-boulder', -225, 42.2, -11.3, 75), ('skerry-boulder', -222.2, 42.3, -12.5, 160), ('dry-boulder', -224.6, 51.9, -11.5, 200), ('skerry-boulder', -221.4, 51.8, -12.6, 20),
            # filling two pockets that a wizard could walk into and not see why they were held: under the boat beside the steps, and between the causeway's end and the rubble south of it
            ('dry-boulder', -227.2, 38.3, -11.3, 130), ('skerry-boulder', -224.6, 39.4, -12.5, 250), ('skerry-boulder', -206.2, 50.6, -12.7, 300),
            # the sea's edge of the haul road's foot, its open side left to whoever comes in over the ice
            ('dry-ledge', -187.4, -2.9, -12.9, 215), ('dry-boulder', -183.6, -0.4, -12.9, 60), ('dry-cluster', -188.6, -9.5, -12.8, 150),
            ('dry-ledge', -179.2, -0.5, -12.9, 5), ('dry-boulder', -175.8, 0.6, -13.1, 130), ('dry-boulder', -190.6, -15.5, -12.9, 200), ('dry-ledge', -191.2, -21, -12.9, 95))):
        out.append(loose(f'stone-{k}', 'dress.' + piece, x, y, h, bearing, 'a rock of the skerry' if piece[0] == 's' else 'a rock above the waves', solid=True))
    return out


def log_ruts():
    """The log road's two ruts, above and below its ramp: a worn path each, a cart's width apart along the road's middle."""
    out = []
    for part, pts in (('up', LOG_ROAD), ('low', LOG_ROAD_LOW)):
        for side in (-1, 1):
            run = []
            for k, (x, y) in enumerate(pts):
                (ax, ay), (bx, by) = pts[max(0, k - 1)], pts[min(len(pts) - 1, k + 1)]
                d = math.hypot(bx - ax, by - ay)
                run.append([cx(x - side * RUT * (by - ay) / d), cy(y + side * RUT * (bx - ax) / d)])
            out.append({'kind': 'wear', 'id': f"log-rut-{part}-{'we'[side > 0]}", 'name': "a rut of the log road", 'w': RUT_W, 'pts': run})
    return out


objects = [
    *guards_yard(),
    *goblins_garden(),
    *log_ruts(),
    *lighthouse_rock(),
    # (0.2 u wider than the cells' own edges: a circle just touching them leaves slivers the steps' check trips on)
    {'kind': 'round', 'id': 'basin-round', 'name': "the basin, a true circle", 'centre': [cx(BASIN[0]), cy(BASIN[1])], 'r': (BASIN_R + 0.2) / G},
    # (3 u of steps bulging into the basin, their middle on its rim; and the low round steps the Water well stands on)
    {'kind': 'round-steps', 'id': 'basin-flight', 'name': "the flight into the basin by the well", 'at': [cx(BASIN_STEPS[0]), cy(BASIN_STEPS[1])], 'r': 2.2, 'n': 3, 'low': -0.9, 'h': -0.08, 'tread': 0.36},
    {'kind': 'round-steps', 'id': 'water-well-steps', 'name': "the Water well's steps", 'at': [cx(WATER_WELL[0]), cy(WATER_WELL[1])], 'r': 2.7, 'n': 4, 'low': 0, 'h': 0.6, 'tread': 0.2},
    {'kind': 'round', 'id': 'water-well-round', 'name': "the Water well's foot, a true circle", 'centre': [cx(WATER_WELL[0]), cy(WATER_WELL[1])], 'r': 2.5 / G, 'terrace': 't-m-water'},
    {'kind': 'marker', 'id': 'water-well', 'at': [cx(WATER_WELL[0]), cy(WATER_WELL[1])], 'tag': 'landmark', 'name': "the Water well: it turns the chain of buckets"},
    {'kind': 'marker', 'id': 'bucket-chain', 'at': [cx(221.3), cy(CHAIN_HOUSE[1])], 'name': "where the chain of buckets hangs over the river"},
    {'kind': 'marker', 'id': 'basin-spout', 'at': [cx(197.6), cy(-117.8)], 'name': "the spout: the channel's end on the basin's rim"},
    {'kind': 'building', 'id': 'chain-house', 'building': 'chain-house', 'at': [cx(CHAIN_HOUSE[0]), cy(CHAIN_HOUSE[1])], 'front': 'S', 'name': "the chain house at the gorge's brink"},
    {'kind': 'building', 'id': 'basin-shed', 'building': 'battery-store', 'at': [cx(180), cy(-74)], 'front': 'S', 'name': "a low shed between the basin and walk A"},
    *campus_buildings([r[:5] + r[6:] for r in RANGES], names=[f"an academy range {r[5]}" for r in RANGES]),
    *[{'kind': 'building', 'id': f'hall-{i}', 'building': 'academy-hall-rich' if i == 1 else 'academy-lodge', 'at': [cx(x + w_ / 2), cy(y + h_ / 2)], 'front': 'E' if i == 1 else 'N',
       'name': f"an academy {'hall' if i == 1 else 'lodge'} on the north road ({'north' if i == 1 else 'south'} of the road to the yard), its front to the {'north road' if i == 1 else 'road to the yard'}"}
      for i, (x, y, w_, h_) in enumerate(HALLS, 1)],
    flight_s('f-back-gate', 'the back gate: up to the ward field', -4, 4, -152),
    flight_w('f-battery-bridge', 'the gorge bridge up into the battery', 242, -196, -188),
    flight_s('f-battery-south', "the battery's south gate", 294, 302, -178),
    dict(flight_e('r-infirmary-1', 'the road down to the infirmary: the upper ramp', 268, -58, -54), style='ramp', gradient=RAMP),
    dict(flight_w('r-infirmary-2', 'the road down to the infirmary: the lower ramp', 306, -52, -48), style='ramp', gradient=RAMP),
    dict(flight_w('r-battery-1', 'the road up from the shore: the upper ramp', 384, -58, -54), style='ramp', gradient=RAMP),
    dict(flight_e('r-battery-2', 'the road up from the shore: the lower ramp', 348, -52, -48), style='ramp', gradient=RAMP),
    dict(flight_s('r-log', 'the log road down from the ward line', LOG_LOW - 2, LOG_LOW + 2, STRIP_S), style='ramp', gradient=RAMP, mat='dirt'),
    {'kind': 'marker', 'id': 'dark-pylon', 'at': [cx(182.3), cy(-220)], 'name': 'the dark pylon: the next one past the last lit, its well on the strip south of it'},
    {'kind': 'marker', 'id': 'glass-halt', 'at': [cx(146), cy(-220)], 'name': 'where the ward line stops short of the log cart'},
    {'kind': 'marker', 'id': 'log-cart', 'at': [cx(LOG_X), cy(-220)], 'name': "the log cart's middle, on the log road in the ward line's gap"},
    *[{'kind': 'vignette', 'id': f'felled-{k}', 'piece': 'dress.mossy-log', 'at': [cx(x), cy(y)], 'front': 'E', 'turn': t, 'scale': 2.2, 'name': 'a felled trunk across the strip'}
      for k, (x, y, t) in enumerate(((58, -214, 8), (60, -209, -12), (58, -204, 5), (60, -199, 14), (58, -194, -6)))],
    {'kind': 'marker', 'id': 'ambush-b', 'at': [cx(373), cy(-94)], 'name': "walk B's ambush (planned, not built): a few enemies on the lawn run up to the battery (pin p17)"},
    # the last pylon the battery's returning glass reaches (game sim battery-glass.ts), over the gorge; the next one west is dark
    {'kind': 'marker', 'id': 'glass-end', 'at': [cx(193.3), cy(-220)], 'name': "where the battery's glass stops: the last lit pylon"},
    # the brink on each side of the water: the glass's last pylon before it and its first after (battery-glass.ts: nothing
    # stands between them), each with an outcrop out to the very edge, so nobody walks round behind
    {'kind': 'marker', 'id': 'glass-brink-e', 'at': [cx(248), cy(-220)], 'name': "the glass's last pylon on the battery's side of the ravine"},
    {'kind': 'marker', 'id': 'glass-brink-w', 'at': [cx(211.6), cy(-220)], 'name': "the glass's first pylon on the ward's side of the ravine"},
    {'kind': 'vignette', 'id': 'brink-rock-e', 'piece': 'dress.outcrop', 'at': [cx(245.2), cy(-220)], 'front': 'S', 'name': 'an outcrop at the brink, between the last pylon and the drop'},
    {'kind': 'vignette', 'id': 'brink-rock-w', 'piece': 'dress.outcrop', 'at': [cx(214), cy(-220)], 'front': 'S', 'name': 'an outcrop at the brink, between the pylon and the drop'},
    flight_s('f-harbor-stair', 'the stair down to the quay', -152, -144, -4),
    dict(flight_w('f-cliff-top', 'the haul road: up on to the plateau', -216, -90, -82), style='ramp', gradient=HAUL, mat='quarry'),
    dict(flight_s('f-cliff-mid', 'the haul road: the cut out of the quarry', -256, -248, -82), style='ramp', gradient=HAUL, mat='quarry'),
    dict(flight_e('f-cliff-low', 'the haul road: down to the quay', -216, -36, -26), style='ramp', gradient=HAUL, mat='quarry'),
    *harbor(),
    *quarry(),
    *wagons_and_bend(),
    {'kind': 'scatter', 'id': 'g-coast', 'name': 'the coast road groves', 'terrace': 't-grove', 'seed': 7, 'spacing': 3.5, 'margin': 0.5,
     # the newer, grown tree family (planting.py TREES), spaced by the recipe's crowns (compile.py scatter)
     'pieces': ['setpiece.tree-birch', 'setpiece.tree-cherry', 'setpiece.tree-birch', 'setpiece.tree-bloom', 'setpiece.bush-yellow']},
    {'kind': 'dress', 'id': 'd-coast', 'name': 'the coast road: vines down the cliff, benches over the sea', 'style': 'coast-road', 'seed': 4,
     'area': [cx(120), cy(-140), cx(400), cy(-10)]},
    # every retaining wall settled into the ground (kit.json style wall-foot; why: code/2026-12-15-masonry-walls-by-rule)
    {'kind': 'dress', 'id': 'd-wall-foot', 'name': 'every retaining wall: planting at its foot, climbers on some bays', 'style': 'wall-foot', 'seed': 7},
    # walk B's cue on the lawn run (pin p7: the battery's stack is out of view until about 35 u off): a beacon at the
    # road's bend, and lantern posts along it, each in view of the next
    {'kind': 'setpiece', 'id': 'bend-beacon', 'piece': 'setpiece.road-beacon', 'at': [cx(374), cy(-122)], 'front': 'W', 'name': "the beacon at walk B's bend"},
    # walk A's cue at the gorge bridge, seen from the main gate (pin p4): a bell tower at the bridge's east head
    {'kind': 'setpiece', 'id': 'bridge-tower', 'piece': 'setpiece.bridge-tower', 'at': [cx(252), cy(-72)], 'front': 'S', 'name': 'the tower at the gorge bridge'},
    # its open arches are a gate (kit.json gateway: compile's lone-gateway): a garden wall runs from each flank, west to the
    # gorge's rim and east along the plateau, so the tower stands as the gate of the walled lawn north of the road, not as
    # two lone piers on the path (walk-2026-12-18b gap 8, A-11; why: code/2026-12-18-inlay-bands)
    {'kind': 'fence', 'id': 'wall-bridge-tower-w', 'name': "the bridge tower's garden wall, west to the gorge", 'style': 'garden',
     'pts': [[cx(237), cy(-72)], [cx(252), cy(-72)]]},
    {'kind': 'fence', 'id': 'wall-bridge-tower-e', 'name': "the bridge tower's garden wall, east along the plateau", 'style': 'garden',
     'pts': [[cx(252), cy(-72)], [cx(280), cy(-72)]]},
    # dressing in the meadows the walks cross (2026-12-15 Meshy batch): something to look at in the long open runs
    {'kind': 'setpiece', 'id': 'meadow-ruin', 'piece': 'setpiece.meadow-ruin', 'at': [cx(345), cy(-160)], 'front': 'S', 'name': "a ruined tower in the meadow under the battery's wall"},
    {'kind': 'vignette', 'id': 'wayside-shrine', 'piece': 'dress.wayside-shrine', 'at': [cx(308), cy(-66)], 'front': 'N', 'name': 'a wayside shrine above the road down to the infirmary'},
    {'kind': 'vignette', 'id': 'standing-stone', 'piece': 'dress.standing-stone', 'at': [cx(374), cy(-6)], 'front': 'W', 'name': 'a standing stone on the shore'},
    {'kind': 'vignette', 'id': 'mossy-log', 'piece': 'dress.mossy-log', 'at': [cx(368), cy(-78)], 'front': 'S', 'name': "a fallen log beside walk B's lawn run"},
    {'kind': 'marker', 'id': 'armillary', 'at': [cx(0), cy(0)], 'tag': 'landmark', 'name': 'the armillary'},
    # the two walks the route review found empty (walk-2026-12-17, A-08 to A-09 and B-03 to B-05), dressed by recipe: a
    # field wall along one side (the far side on walk A), lamps at walk A's junction with the basin's road, a bench where each path widens
    # (the planting is planting.py's s-gate-east and s-shore)
    # (on the far side: the walked line keeps to the road's south edge, and the junction's fillet widens the paving south)
    {'kind': 'fence', 'id': 'wall-gate-east', 'name': "a field wall along walk A's north side, past the road from the basin", 'style': 'field',
     'pts': [[cx(160.5), cy(-69.6)], [cx(171), cy(-68.6)]]},
    {'kind': 'fence', 'id': 'wall-shore', 'name': "a field wall along the shore walk's east side", 'style': 'field',
     'pts': [[cx(398.5), cy(14)], [cx(399), cy(-36)]]},
    # a carved door in the academy's wall where the ramps come down to the shore road (tools/kit/compile.py wall_portals; #256)
    {'kind': 'portal', 'id': 'sun-door', 'name': 'the sun door at the ramps\' foot', 'design': 'sun', 'at': [cx(258), cy(-53)]},
    # a band of carved spells on the wall above the ramp there, one to a bay (tools/kit/compile.py wall_friezes; #255)
    {'kind': 'frieze', 'id': 'spell-frieze', 'name': 'the carved spells above the ramp', 'design': 'spells', 'at': [cx(290), cy(-53)]},
    # a compass set in the paving where the ramps from the academy come down to the shore road (tools/kit/roundels.py; #254)
    {'kind': 'roundel', 'id': 'compass-shore', 'name': 'a compass in the paving at the ramps\' foot', 'design': 'compass', 'at': [cx(260), cy(-41)]},
    # (east of x 110: the court place's rectangle ends there and compose drops district objects inside it; the north
    # corner is the junction's fillet, so the lamp stands on the south side, the bench west of it; the lamp on the
    # road's paving, inside compile's LAMP_VERGE)
    # (none west of the bench: it stood between the camera and the fight at the main gate, sim gate-fight.ts)
    {'kind': 'vignette', 'id': 'lamp-junction-e', 'piece': 'dress.lamp', 'at': [cx(122), cy(-48.2)], 'front': 'N', 'name': "a lamp at walk A's junction with the basin's road, east"},
    {'kind': 'vignette', 'id': 'bench-junction', 'piece': 'dress.bench', 'at': [cx(117), cy(-46.1)], 'front': 'N', 'name': "a bench at walk A's junction, facing the road"},   # (on the paving's edge, as the lamps: on the verge it read as a seat dumped on the lawn, A-08)
    {'kind': 'vignette', 'id': 'bench-shore', 'piece': 'dress.bench', 'at': [cx(397.6), cy(-5)], 'front': 'W', 'name': "a bench where the shore walk widens, facing the road"},
]
# the pull-out test's lookouts (the client's ?lookout=; docs/decisions/design/2026-12-10-camera-pulls-out-at-lookouts.md):
# the three the sheet drew, each with the spot it shows (<id>-at)
LOOKOUTS = [
    ('lookout-infirmary', 'the last bend above the infirmary', (260, -56), (260, 16), 'the infirmary well'),
    ('lookout-harbor', 'the head of the harbor stair', (-148, -8), (-164, 18), 'the quay'),
    ('lookout-ward', "the ward line's back gate", (0, -156), (0, -217), 'the pylons'),
]
ROAD_LAMP = {'post': 'lamp-post-stone', 'lantern': 'lantern-gold'}     # one kind all the way to the battery
LAMP_REACH = 8       # u: the furthest a lamp stands from its road's middle
LAMP_EVERY, LAMP_CLEAR = 16, 1.8     # u along the road between lamps, and from a lamp to the nearest paved corner
def lamps(name, pts, last=None):
    """Street lamps along a road's left edge as it is walked from the infirmary to the battery, each LAMP_EVERY u from
    the one before (from `last`, a lamp already standing; else the road's first end) and just off the paving abreast of
    it: a road that moves or widens takes its lamps along. Spaced post to post, so a bend doesn't bunch them."""
    out, prev = [], last or pts[0]
    def paved_near(x, y):
        ci, cj = round((x - OX) / G), round((y - OY) / G)
        return any(grid[j][i] in 'rR' and math.hypot(x - OX - i * G, y - OY - j * G) <= LAMP_CLEAR
                   for j in range(cj - 2, cj + 3) for i in range(ci - 2, ci + 3))
    def one_ground(x, y):      # a post stands on one terrace, not across the seam of two
        return len({grid[round((y + dy - OY) / G)][round((x + dx - OX) / G)] for dx in (-0.5, 0.5) for dy in (-0.5, 0.5)}) == 1
    for (ax, ay), (bx, by) in zip(pts, pts[1:]):
        L = math.hypot(bx - ax, by - ay); ux, uy = (bx - ax) / L, (by - ay) / L
        for k in range(int(L * 4)):
            x, y = ax + ux * k / 4, ay + uy * k / 4
            d = 0
            while d <= LAMP_REACH and paved_near(x + uy * d, y - ux * d): d += 0.25
            if d > LAMP_REACH: continue      # a ramp's pad or a junction, not the road's own edge
            x, y = x + uy * d, y - ux * d
            if math.hypot(x - prev[0], y - prev[1]) < LAMP_EVERY or not one_ground(x, y): continue
            out.append({'kind': 'vignette', 'id': f'lamp-{name}-{len(out)}', 'piece': 'dress.lamp', 'at': [cx(x), cy(y)], 'front': 'S', 'parts': ROAD_LAMP})
            prev = (x, y)
    return out
# the shore road's rhythm carries on from the infirmary road's last lamp (infirmary.scene.json road-lamp-4; the first of
# these stands inside the infirmary place's rectangle, so opening.world.json `spare`s it), and the battery road starts
# its own at its foot; the ramps between them are too narrow for posts
objects += lamps('shore', [(350, 56)] + SHORE_ROADS[1][1:-1] + [(392, -34)], last=(350, 50.4))
objects += lamps('battery', ROADS[3][:-1])
# (on its south side: the ranges stand close along its north) the west road's go out one after another towards the court (sim bend.ts westLamps, view3d/west-lamps.ts), so each has a marker
west = lamps('west', [(-136, -47), (-150, -58), (-150, -66), (-170, -86), (-206, -86)])[::-1]
for k, o in enumerate(west): o['id'] = f'lamp-west-{k}'
objects += west + [{'kind': 'marker', 'id': f'west-lamp-{k}', 'at': o['at'], 'name': f"the west road's lamp {k}, from the quarry's side"} for k, o in enumerate(west)]
# one of the same lamps where the guard turns for the main gate (#604)
objects.append({'kind': 'vignette', 'id': 'lamp-guard-turn', 'piece': 'dress.lamp', 'at': [cx(12), cy(-82)], 'front': 'S', 'parts': ROAD_LAMP})
for lid, where, (x, y), (ax, ay), what in LOOKOUTS:
    objects.append({'kind': 'marker', 'id': lid, 'at': [cx(x), cy(y)], 'tag': 'lookout', 'name': f'a lookout: {where}'})
    objects.append({'kind': 'marker', 'id': lid + '-at', 'at': [cx(ax), cy(ay)], 'name': f'what {where} shows: {what}'})
for sid, name, g, (x0, y0, x1, y1) in STOPS:   # a stop's marker stands just south of its machine, on the walkable ground
    objects.append({'kind': 'marker', 'id': sid, 'at': [cx((x0 + x1) / 2), cy(y1 + (3 if g else 0))], 'name': name})
for k, (dx, dy) in enumerate(((0, 0), (2, 0), (-1, 1.6), (3, 1.6))):
    objects.append({'kind': 'marker', 'id': f'start-{k}', 'at': [cx(32 + dx), cy(-132 + dy)], 'name': f"seat {k}'s start, in the teaching court"})

# the gully's near lip: broken rock standing up through the turf's edge, in uneven clumps with gaps, so there is a brink to look over
LIP = [(x, y, size, turn) for k, x in enumerate((66, 69.4, 76, 85, 88, 95, 101, 122, 125.2, 133, 141, 144, 152, 161, 164, 172, 180, 183, 192, 198))
       for size, turn in [((0.55 if k % 3 == 0 else 0.7) + 0.25 * abs(math.sin(x * 0.9)), 14 * math.sin(x * 47) + (180 if k % 2 else 0))]
       for y in [next((-226 + 0.1 * q for q in range(60) if all(grid[round(cy(-226 + 0.1 * q + dy))][round(cx(x + dx))] == '4' for dx in (-2.6, 0, 2.6) for dy in (-1.7, 0, 1.7))), None)] if y is not None]
for k, (x, y, size, turn) in enumerate(LIP):
    objects.append({'kind': 'vignette', 'id': f'gully-lip-{k}', 'piece': 'dress.outcrop' if k % 3 == 0 else 'dress.lawn-stone', 'at': [cx(x), cy(y)], 'front': 'S', 'turn': round(turn), 'scale': round(size, 2),
                    'name': "broken rock on the gully's near lip"})

# and on the far rim, fewer, so its turf doesn't end in one ruled line
for k, x in enumerate((67.5, 74, 82, 93, 99, 121.5, 128, 139, 149, 157, 169, 177, 188)):
    y = next((-228 - 0.1 * q for q in range(80) if all(grid[round(cy(-228 - 0.1 * q + dy))][round(cx(x + dx))] == '4' for dx in (-2.4, 0, 2.4) for dy in (-1.6, 1.6))), None)
    if y is not None: objects.append({'kind': 'vignette', 'id': f'gully-rim-{k}', 'piece': 'dress.lawn-stone', 'at': [cx(x), cy(y)], 'front': 'S', 'turn': round(18 * math.sin(x * 31)), 'scale': round(0.65 + 0.3 * abs(math.sin(x * 1.1)), 2), 'name': "broken rock on the gully's far rim"})

# the lawns by the ravine: rock through the turf, singly and uneven, most of it low, none in the way of the road
for k, (x, y, big, turn) in enumerate(((250.5, -207.5, 1, 20), (247.2, -231.5, 1, -35), (253, -241, 0, 60), (247.5, -212.8, 0, 10), (252.2, -214, 0, -20), (246, -201.5, 0, 75),
                                       (209, -206.5, 1, 40), (212.5, -211.8, 0, -50), (201, -214.5, 0, 15), (207, -200.8, 0, 80))):
    objects.append({'kind': 'vignette', 'id': f'brink-stone-{k}', 'piece': 'dress.outcrop' if big else 'dress.lawn-stone', 'at': [cx(x), cy(y)], 'front': 'S', 'turn': turn,
                    'name': 'an outcrop in the lawn by the ravine' if big else 'a low stone in the lawn by the ravine'})

# plants and trees along the walks, by recipe, on the settled ground (planting.py)
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import planting
objects += planting.plant(grid, OX, OY, G, cx, cy, objects, {t[0]: (t[3], t[5]) for t in TERRACES})

used = {g for row in grid for g in row}
scene = {'schema': 1, 'name': 'district', 'G': G,
         'notes': "The opening's grey walk: the whole district on one sheet, generated by tools/opening-paper-map/greybox.py from docs/campaign/01-opening/district.md. Don't edit by hand: change the generator.",
         'terraces': [dict({'id': i, 'glyph': g, 'name': n, 'h': h, 'mat': m, 'edge': e}, **({} if wk else {'walk': False}), **({'flush': True} if i == 't-m-cold' else {}), **({'tread': GY_TREAD} if i == 't-guards-steps' else {}), **({'over': True} if i == 't-shore-road' else {}), **({'banks': 'ravine'} if i == 't-river' else {'banks': 'gully'} if i == 't-gully' else {}), **({'unlit': True, 'flush': True} if i == 't-guard-way' else {}), **({'shots': 'over', 'region': 'bay'} if i == 't-bay' else {}), **({'worked': True} if i in ('t-quarry', 't-quarry-bench', 't-tier-2') else {})) for g, i, n, h, m, e, wk in TERRACES if g in used],
         'corners': [''.join(r) for r in grid], 'objects': objects}
out = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'kit', 'scenes', 'district.scene.json')
# the scene files' one layout (tools/kit/scene.py dump, the same as the map editor's), so the editor's test holds
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'kit'))
import scene as kit_scene
text = kit_scene.dump(scene)
if '--check' in sys.argv:
    with open(out, encoding='utf-8') as f: now = f.read().replace('\r\n', '\n')
    if now != text: sys.exit('district.scene.json is not what greybox.py makes: rerun it, or change the generator, not the scene')
    print('district.scene.json is up to date'); sys.exit(0)
with open(out, 'w', encoding='utf-8', newline='\n') as f:
    f.write(text)
print(NX, 'x', NY, 'corners,', len(used), 'terraces,', len(objects), 'objects')
