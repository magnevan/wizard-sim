"""Compile a kit scene (tools/kit/scenes/*.scene.json) into made-piece instances, and check it.

  python tools/kit/compile.py patch-b [out.json]      # a scene, or an old layout (tools/kit/layouts/*.py)

The scene gives a terrace per grid corner. Each cell takes the piece for its four corners (marching squares): a
straight edge where two neighbouring corners are higher, a 45-degree chamfer where one or three are. Edges are chained
into runs; a joint (pier, newel, pilaster) stands at every vertex of a run, turned to the bisector of its two sections,
and a run that stops (at a flight's head, at a curve) ends in a newel. Flights, curves, edge overrides (a door, a
window, a niche on one section) and vignettes are objects in the scene and placed by rule. The validators report a
scene that would show a broken join:
  saddle cells (two opposite corners high: ambiguous), a flight that doesn't land, a curve whose ends aren't on its
  terrace's edge, a drop over 1 m left unguarded unless the terrace says 'open', a vignette off flat ground or in a
  flight's landing, ground no flight reaches, an instance that doesn't fit its piece in kit.json.
A scene with errors still compiles as far as it can (the map editor shows the result with the errors on it).

Output (x, y and lengths in u, heights in metres): {G, size, floors, instances, findings, errors, warnings, pieces}, and
  in the written file (main(), not the map editor's worker) bake: the static ground data bake.py derives from it.
  findings: [{code, severity, msg, at: [x, y] in corners or None, refs: [ids]}]; errors/warnings are their messages.
  instances: each names its source: src (the terrace, flight, curve or vignette id) and, for an edge section, e (its
  midpoint, in corners) and o (the id of an edge override on it, if any).
The greybox page (game/.../lab/kit3d.ts) and the map editor (game/.../editor/) draw it. Scene format: tools/kit/README.md.
"""
import collections, itertools, json, math, os, random, re, runpy, sys
import shapely.prepared
from shapely.geometry import Polygon, Point, LineString, box
from shapely.ops import unary_union

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from fences import fences  # noqa: E402  (walls and fences drawn as runs: fences.py)

HERE = os.path.dirname(os.path.abspath(__file__))
from slopes import Slopes  # noqa: E402
KIT = json.load(open(os.path.join(HERE, 'kit.json'), encoding='utf-8'))
import stone_styles  # noqa: E402
# stone ground laid stone by stone (tess_layout.py LAID), and stone ground drawn as one flat colour (kit-render.ts FLOOR):
# the flat kind is a stand-in, a compile warning (why: code/2026-12-17-stand-in-blocks-warn)
LAID_STONE = stone_styles.LAID
FLAT_STONE = ('paving', 'plaza', 'plinth')
RISE, GOING = 0.15, 0.5          # m per step, u per tread (kit.json connector.flight)
RAMP_GRADE, M_PER_U = 0.1, 0.6   # a ramp's default rise over run (a flight with style ramp: a sloped road), metres per u
CLIFF_MIN = 2.0                  # m: an open edge dropping this far is a cliff (cliff.face): out over the sea (water, or the rock and sand at its edge), set back over other ground
# the share of a cliff's drop that is cut stone where its foot is a quarry's ground (a terrace with `worked`): all of it if the ground on top is a quarry's too, else up to one height along that whole level's edge, its highest foot's share
CUT_SHARE = 0.65
CUT_MIN = 0.4                    # m: the least drop drawn as cut stone there
CLIFF_FOOT = ('water', 'plinth', 'rock', 'sand', 'arena')
RAMP_PAVED = ('road', 'paving', 'basin', 'plaza', 'cobble', 'cobbles', 'setts', 'sandsetts', 'flags', 'coast', 'weathered', 'dirt')   # a ramp takes its foot's paving if it is one of these, else it is a road
RUT_GAUGE = 2.5                  # u between a wagon's two ruts (kit-ground.ts RUT)
FALL_MIN = 0.5                   # m: water this far above lower water pours into it as a fall (fall.curtain)
OUT = {'S': (0, 1), 'N': (0, -1), 'E': (1, 0), 'W': (-1, 0)}
# gateways (planting.py keeps them clear; compile warns on a blocking plant in one; why: code/2026-12-16-planting-by-rule):
# where a lawn meets paving, two groups of uprights standing along that edge mark a way onto the lawn between them. A
# group: a pillar (UPRIGHTS) and the lamps on its level within GATE_GROUP u of it (a pier with its
# lamp, as at the court's road edges; lamps alone along a kerb are a row, not a gate; each pillar its own group). Two groups are a gateway when they
# stand along the same lawn edge, next to each other along it (so a row of piers gives one gateway per gap, never one
# across another), on one level with no wall or parapet between, their gap along the edge GATE_GAP u. The gateway is
# the edge between them, open GATE_LAWN u onto the lawn and GATE_PAVE u onto the paving.
UPRIGHTS = {'setpiece.gate-pier': 'pillar', 'setpiece.pier-round': 'pillar', 'setpiece.post': 'pillar', 'setpiece.gate-tower': 'pillar',
            'vignette.lamp': 'lamp', 'dress.lamp': 'lamp', 'dress.lantern-post': 'lamp'}
GATE_GROUP, GATE_ANCHOR, GATE_GAP, GATE_LAWN, GATE_PAVE = 6.0, 5.0, (2.0, 15.0), 12.0, 3.0
LAWN_MATS = ('meadow', 'lawn', 'woods')
# Ways kept clear of standing pieces (why: code/2026-12-17-pieces-in-the-way). A path mouth: a run of kerb or seam (a step
# of 0.3 m or less) between two paved walkable levels, or a run of steps along an edge, no longer than MOUTH_MAX cells:
# where a path meets a road or a plaza end-on, or a short stair goes down; the zone is MOUTH_PAD cells round the run. A flight's head or foot: WAY_PAD cells round its line.
MOUTH_MAX, MOUTH_PAD, WAY_PAD = 5.0, 0.75, 0.5
# A wizard passes a standing piece where it leaves PASS u (a wizard is 0.9 u across) to the walkable ground's edge on
# some side; a piece that cuts the walkable ring round it into two parts each over PASS_PART u2 closes a way
# (`narrows-path`). Smaller parts are slivers against a wall, not ways.
PASS, PASS_PART = 1.2, 4.0
PINCH = 0.3   # u: a dress piece this close to a wall or parapet stands against it
# Pieces meant to stand where a way is narrow (the only exemptions from `in-way` and `narrows-path`), one reason each:
STANDS = {
    'setpiece.plaza-inlay': "the court's armillary centrepiece on its dais: the plaza is laid round it",
    'setpiece.purifier-tower': "the infirmary's purifier, a structure entered from its jetty",
    'setpiece.purifier-drum': "the purifier's drum, part of the same structure",
    'setpiece.great-hall': "a building: its ways run through its own gate passage",
    'dress.rockslide': "a rockslide shuts its road: that is what it's for",
    'dress.planter': "the court's formal planters at flight heads and balustrade ends: its identity, set by the flight rules",
}


def gateways(inst, floors, buildings=()):
    """The gateways of a compiled scene (its instances, floors and buildings, all in u): a list of shapely polygons."""
    from shapely.ops import linemerge
    lawn = unary_union([Polygon(p[0], p[1:]).buffer(0) for f in floors if f['mat'] in LAWN_MATS for p in f['polys']])
    hard = unary_union([Polygon(p[0], p[1:]).buffer(0) for f in floors if f['mat'] in RAMP_PAVED + ('plaza',) for p in f['polys']])
    if lawn.is_empty or hard.is_empty: return []
    cut = lawn.boundary.intersection(hard.buffer(0.3))
    parts = [g for g in getattr(cut, 'geoms', [cut]) if g.geom_type in ('LineString', 'MultiLineString')]
    parts = [q for g in parts for q in getattr(g, 'geoms', [g])]
    edge = linemerge(parts) if len(parts) > 1 else (parts[0] if parts else None)
    lines = [g for g in getattr(edge, 'geoms', [edge]) if g is not None and g.geom_type == 'LineString' and g.length > 0]
    walls = unary_union([LineString([(i['x'], i['y']), (i['x2'], i['y2'])]) for i in inst
                         if re.match(r'^edge\.(wall|parapet|retain)', i['p']) and 'x2' in i] +
                        [Polygon(v['poly']) for b in buildings for v in b['volumes'] if v['role'] != 'landing'])
    ups = [(UPRIGHTS[i['p']], i['x'], i['y'], i.get('h', 0), max(KIT['pieces'][i['p']].get('footprint', [0, 0])) / 2) for i in inst if i['p'] in UPRIGHTS]
    # a group: each pillar with the lamps standing within GATE_GROUP u of it (a lamp joins its nearest pillar)
    pillars = [u for u in ups if u[0] == 'pillar']
    groups = {k: [p] for k, p in enumerate(pillars)}
    for u in ups:
        if u[0] == 'pillar': continue
        near = [(math.hypot(u[1] - p[1], u[2] - p[2]), k) for k, p in enumerate(pillars) if abs(u[3] - p[3]) <= 0.35]
        if near and min(near)[0] <= GATE_GROUP: groups[min(near)[1]].append(u)
    out = []
    for ln in lines:
        on = []   # (from, to along the line, the group's level) of each group with a pillar standing along this edge
        for g in groups.values():
            if ln.distance(Point(g[0][1], g[0][2])) > GATE_ANCHOR: continue   # its pillar stands along this edge
            ss = [(ln.project(Point(u[1], u[2])), u[4]) for u in g]
            on.append((min(t - r for t, r in ss), max(t + r for t, r in ss), g[0][3], g))
        on.sort(key=lambda q: q[0])
        for (a0, a1, ha, ga), (b0, b1, hb, gb) in zip(on, on[1:]):
            if abs(ha - hb) > 0.35 or not (GATE_GAP[0] <= b0 - a1 <= GATE_GAP[1]): continue
            pa, pb = ln.interpolate(a1), ln.interpolate(b0)
            if not walls.is_empty and LineString([pa, pb]).crosses(walls): continue
            from shapely.ops import substring
            gap = substring(ln, a1, b0)
            out.append(unary_union([gap.buffer(GATE_LAWN, cap_style='flat').intersection(lawn), gap.buffer(GATE_PAVE, cap_style='flat')]))
    return out


def affinity_scale(g, k):
    """A shapely geometry in cells scaled about the origin to u."""
    from shapely import affinity
    return affinity.scale(g, k, k, origin=(0, 0))


def standing_foot(i):
    """u: the turned footprint of an instance a wizard walks round (a dress piece, set piece or vignette standing on
    the floor, over 0.3 m: not a flat inlay, a vine, or a piece on a socket), or None. Plants have their own check."""
    pre = str(i['p']).split('.')[0]
    pc = KIT['pieces'].get(i['p'], {})
    if pre not in ('dress', 'setpiece', 'vignette') or i.get('up') or 'x2' in i or pc.get('grow') or pc.get('walk'): return None
    if pc.get('class') == 'inlay' or pc.get('height', 1.0) <= 0.3 or not pc.get('footprint'): return None
    from shapely import affinity
    sc = i.get('scale', 1.0); w, d = pc['footprint'][0] * sc / 2, pc['footprint'][1] * sc / 2
    return affinity.translate(affinity.rotate(Polygon([(-w, -d), (w, -d), (w, d), (-w, d)]), i.get('rot', 0.0), origin=(0, 0), use_radians=True), i['x'], i['y'])


def in_a_building(i, inside):
    """Whether a piece's instance stands inside one of the `inside` polygons (u): its standing foot, or for a plant and
    what a wizard steps over a round of its width, less IN_WALL of it. why: code/2026-12-23-nothing-in-a-house"""
    pc = KIT['pieces'].get(i['p'], {})
    if not inside or 'footprint' not in pc: return False
    from shapely import affinity
    foot = standing_foot(dict(i, rot=i.get('rot', 0.0) - math.pi / 2))   # (turned back a quarter: #622)
    body = Point(i['x'], i['y']).buffer(max(pc['footprint']) * i.get('scale', 1) * (0.5 - IN_WALL)) if foot is None else affinity.scale(foot, 1 - 2 * IN_WALL, 1 - 2 * IN_WALL)
    return any(g.intersects(body) for g in inside)


# u: how far a balustrade's own stone reaches back from its edge's line (why: code/2026-12-18-clear-of-the-rail)
RAIL_U = 0.6
# seats: never along a bridge's rail, where the deck is the way across (BRIDGE_SEAT_U: how near counts as along it)
BRIDGE_SEAT_U = 2.5
# street lamps, and how far off paving (u) one may stand: on its verge, not out on the lawn
LAMPS = ('dress.lamp',)
IN_WALL = 0.1        # of a piece's width: how much of it may lean over a building's wall (in-building)
HUNG = ('dress.banner',)   # hung on a wall, not standing at its foot
LAMP_VERGE = 1.5
SEATS = ('dress.bench', 'dress.stone-bench', 'vignette.bench-planter')


PARAPETS = ('edge.parapet', 'sweep.parapet')   # a balustrade's pieces, straight and curved
BRIDGE_RUN = 24   # u: a parapet in line with a bridge's face this far along it still rails the crossing (its deck over the gorge)


def bridge_rails(inst):
    """The parapet sections (as their edge instances' midpoints, u) that rail a crossing: a bridge's own faces
    (v: 'bridge') and those in line with one within BRIDGE_RUN u, where the deck runs on over the drop past its arch."""
    pars = [i for i in inst if str(i['p']).startswith(PARAPETS) and 'x2' in i]
    faces = [i for i in pars if i.get('v') == 'bridge']
    out = set()
    for i in pars:
        mx, my = (i['x'] + i['x2']) / 2, (i['y'] + i['y2']) / 2
        for f in faces:
            fx, fy = f['x2'] - f['x'], f['y2'] - f['y']; L = math.hypot(fx, fy) or 1; ux, uy = fx / L, fy / L
            if abs((i['x2'] - i['x']) * uy - (i['y2'] - i['y']) * ux) > 1e-3: continue      # not parallel
            if abs((mx - f['x']) * uy - (my - f['y']) * ux) > 0.05 or abs(i['h'] - f['h']) > 0.35: continue   # not on its line and level
            t = (mx - f['x']) * ux + (my - f['y']) * uy
            if -BRIDGE_RUN <= t <= L + BRIDGE_RUN: out.add((round(mx, 3), round(my, 3))); break
    return out


def rail_foot(i):
    """u: the ground a shrub or a seat standing by a balustrade must keep clear of the rail's line (its leaves' reach or
    its footprint, grown by the rail's depth), and what it does there; (None, None) for anything else: a vine, a piece on
    a socket (a pier cap's urn), a tree (its crown is above it), low drifts, lamps, piers and towers. A seat is also kept
    off a bridge's rails (BRIDGE_SEAT_U)."""
    pre = str(i['p']).split('.')[0]
    pc = KIT['pieces'].get(i['p'], {})
    if pre not in ('dress', 'setpiece', 'vignette') or i.get('up') or 'x2' in i or pc.get('socket') or not pc.get('footprint'): return None, None
    g = pc.get('grow') or {}
    if g.get('kind') in ('tree', 'patch', 'field') or pc.get('height', 1.0) <= 0.3 or pc.get('class') == 'inlay': return None, None
    sc = i.get('scale', 1.0)
    if g:   # a grown plant: its leaves' reach round its foot
        return Point(i['x'], i['y']).buffer(pc['footprint'][0] * sc / 2 + RAIL_U, 16), 'a shrub grows through'
    if i['p'] not in SEATS: return None, None   # (lamps, piers and towers may stand at a rail: a gateway, a newel's lamp)
    from shapely import affinity
    # (its width across its front, its depth along `rot`, the way it faces: a bench by a rail runs along it)
    w, d = pc['footprint'][0] * sc / 2, pc['footprint'][1] * sc / 2
    foot = affinity.translate(affinity.rotate(Polygon([(-d, -w), (d, -w), (d, w), (-d, w)]), i.get('rot', 0.0), origin=(0, 0), use_radians=True), i['x'], i['y'])
    return foot.buffer(RAIL_U, join_style='mitre'), 'stands against'


def narrows(foot, h, floors):
    """Whether a standing footprint (u) closes a way: it cuts the walkable ground round it (its level, within 0.3 m;
    a ring PASS + 1.5 u past it) into two parts each over PASS_PART u2 where a wizard (PASS across) fits, which
    before were one. A sliver against a wall is no way."""
    minx, miny, maxx, maxy = foot.bounds
    ring = foot.centroid.buffer(math.hypot(maxx - minx, maxy - miny) / 2 + PASS + 1.5, 24)
    reg = unary_union([g.intersection(ring) for hh, g in floors if abs(hh - h) <= 0.31 and g.intersects(ring)]).buffer(0.01).buffer(-0.01)   # (heals hairline seams between floor pieces)
    if reg.is_empty or not reg.buffer(0.05).contains(foot.centroid): return False
    def ways(g):
        g = g.buffer(-PASS / 2)
        return [] if g.is_empty else [p for p in getattr(g, 'geoms', [g]) if p.area > PASS_PART]
    return len(ways(reg.difference(foot))) > max(1, len(ways(reg)))


def blocking(piece):
    """A plant that stops a walker (room.py walls off what stands over 0.3 m): a shrub or a tree, not a drift or flowers."""
    pc = KIT['pieces'].get(piece, {})
    return bool((pc.get('grow') or {}).get('kind')) and pc.get('height', 0) > 0.3


def tree_reach(piece):
    """u: how far a grown tree's crown reaches from its trunk (planting.py crown()), or 0 for anything else."""
    g = (KIT['pieces'].get(piece, {}).get('grow') or {})
    return g['r'] * (1.29 if g.get('birch') else 1.37) / 0.6 if g.get('kind') == 'tree' else 0.0


# the game camera looks north and down at this pitch (view3d/camera3d.ts PITCH), so what stands south of a road hides it
CAMERA_PITCH = math.radians(46)


def hidden_band(it, G):
    """The ground in cells a tree hides from the game camera: as wide as its crown, from its trunk north as far as its top
    throws, or None for anything that isn't a tree. why: code/2026-12-22-scatter-clear-of-roads"""
    reach = tree_reach(it['p']) * it.get('scale', 1)
    if not reach: return None
    pc_ = KIT['pieces'][it['p']]
    far = pc_['height'] * it.get('scale', 1) / M_PER_U / math.tan(CAMERA_PITCH)
    return box((it['x'] - reach) / G, (it['y'] - far) / G, (it['x'] + reach) / G, it['y'] / G)


def crown_disc(it, G):
    """A tree's forest floor in cells: a ragged patch under the heart of its crown, its size varied per tree (0.45 to 0.8
    of the reach) and set a little off the trunk, with one to three bites of grass in it; or None for anything but a
    tree. Returns (patch, bites). A grown tree's reach as planting.py crown() measures it (0.6 m to the u); a modelled
    one's shade or footprint."""
    pc = KIT['pieces'].get(it['p'], {})
    if pc.get('class') != 'setpiece' or 'tree' not in it['p']: return None
    g = pc.get('grow') or {}
    if g.get('kind') == 'tree': r = g['r'] * (1.29 if g.get('birch') else 1.37) / 0.6
    elif g: return None
    else: r = pc.get('shade', pc.get('footprint', [0])[0]) / 2
    rng = random.Random(f"floor:{it['x']:.2f}:{it['y']:.2f}")
    r *= it.get('scale', 1) * rng.uniform(0.45, 0.8) / G   # the litter under the crown's heart; the meadow runs in between the trunks
    cx, cy = it['x'] / G, it['y'] / G
    oa = rng.uniform(0, math.tau); cx, cy = cx + math.cos(oa) * r * 0.2, cy + math.sin(oa) * r * 0.2
    harm = [(k, rng.uniform(0.05, 0.2) / (k / 2), rng.uniform(0, math.tau)) for k in (2, 3, 5, 7, 11)]
    rad = lambda a: r * (1 + sum(amp * math.sin(k * a + ph) for k, amp, ph in harm))
    patch = Polygon([(cx + rad(a) * math.cos(a), cy + rad(a) * math.sin(a)) for a in (k * math.tau / 36 for k in range(36))]).buffer(0)
    bites = []
    for _ in range(rng.randint(1, 3)):     # grass breaking in: small meadow islands in the litter
        a, d, br = rng.uniform(0, math.tau), r * rng.uniform(0.45, 0.95), r * rng.uniform(0.12, 0.25)
        bites.append(Point(it['x'] / G + math.cos(a) * d, it['y'] / G + math.sin(a) * d).buffer(br, 6))
    return patch, bites


VARIANTS = {'wall': ('plain', 'window', 'door'), 'retain': ('plain', 'niche'), 'parapet': ('plain', 'niche')}


# ---- scenes: the data the editor and Claude edit; old .py layouts convert to them ----
def slug(s):
    return re.sub(r'[^a-z0-9]+', '-', s.lower().replace('the ', '')).strip('-') or 'x'


def layout_to_scene(name):
    """An old Python layout as a scene dict (ids minted here, once)."""
    L = runpy.run_path(os.path.join(HERE, 'layouts', name + '.py'))
    rows = [r for r in L['CORNERS'].strip('\n').split('\n')]
    terraces, used = [], set()
    for g, t in L['TERRACES'].items():
        tid = 't-' + slug(t.get('name', g))
        while tid in used: tid += '-' + g.lower()
        used.add(tid)
        terraces.append(dict(id=tid, glyph=g, **t))
    tid_of = {t['glyph']: t['id'] for t in terraces}
    objs = []
    for n, f in enumerate(L.get('FLIGHTS', []), 1):
        objs.append(dict(id=f'f{n}', kind='flight', name=f['name'], head=[list(p) for p in f['head']]))
    for n, c in enumerate(L.get('CURVES', []), 1):
        objs.append(dict(id=f'c{n}', kind='curve', name=c['name'], terrace=tid_of[c['terrace']], centre=list(c['centre']),
                         r=c['r'], ends=[list(p) for p in c['ends']], out=c['out']))
    for n, d in enumerate(L.get('DOORS', []), 1):
        objs.append(dict(id=f'e{n}', kind='edge', name=d.get('name', 'a door'), at=list(d['at']), v='door'))
    for n, v in enumerate(L.get('VIGNETTES', []), 1):
        objs.append(dict(id=f'v{n}', kind='vignette', piece=v['piece'], at=list(v['at']), front=v['front']))
    return dict(schema=1, name=name, G=L['G'], terraces=terraces, corners=rows, objects=objs,
                notes=(L.get('__doc__') or '').strip())


def load_scene(name):
    p = os.path.join(HERE, 'scenes', name + '.scene.json')
    if os.path.exists(p): return json.load(open(p, encoding='utf-8'))
    return layout_to_scene(name)


def flight_frame(f, rows, T):
    """A flight's top and bottom glyphs and its direction, from the corners either side of its head (unless given)."""
    (ax, ay), (bx, by) = f['head']
    if 'top' in f and 'bottom' in f and 'out' in f: return f['top'], f['bottom'], f['out']
    try:
        if abs(ay - by) < 1e-9 and abs(ay % 1 - 0.5) < 1e-9:        # along a row: between corner rows r and r+1
            r, c = int(math.floor(ay)), int(math.floor((ax + bx) / 2))
            g1, g2 = rows[r][c], rows[r + 1][c]
            return (g1, g2, 'S') if T[g1]['h'] >= T[g2]['h'] else (g2, g1, 'N')
        if abs(ax - bx) < 1e-9 and abs(ax % 1 - 0.5) < 1e-9:        # along a column: between corner columns c and c+1
            c, r = int(math.floor(ax)), int(math.floor((ay + by) / 2))
            g1, g2 = rows[r][c], rows[r][c + 1]
            return (g1, g2, 'E') if T[g1]['h'] >= T[g2]['h'] else (g2, g1, 'W')
    except (IndexError, KeyError):
        pass
    return None


LOOSE_UP = 0.001                 # m: what marks a loose piece as not standing on the floor (as a piece on a socket is)
PIPE_H, PIPE_R = 0.5, 0.22       # a pipe's default height above the floor (m) and radius (u)
PIPE_SADDLE = 3.0                # u between the sandstone saddles under a level run
PIPE_FLOAT = 1.0                 # m: a level run higher than this over its floor (away from its ends) is a warning


def footprint(v, G):
    """A placed piece's footprint in corners (a box turned to its front and turn, or a circle) and its kit.json entry."""
    pc = KIT['pieces'].get(v.get('piece'))
    if not pc or 'footprint' not in pc: return None, pc
    sc = v.get('scale', 1); fw, fd = pc['footprint'][0] * sc, pc['footprint'][1] * sc; dx, dy = OUT[v.get('front', 'S')]
    hw, hd = (fw / 2 / G, fd / 2 / G) if dy else (fd / 2 / G, fw / 2 / G)
    cx0, cy0 = v['at']
    if pc.get('shape') == 'round': return Point(v['at']).buffer(hw * 0.98, 24), pc
    box = [(cx0 - hw, cy0 - hd), (cx0 + hw, cy0 - hd), (cx0 + hw, cy0 + hd), (cx0 - hw, cy0 + hd)]
    if v.get('turn'):
        t = math.radians(v['turn']); c0, s0 = math.cos(t), math.sin(t)
        box = [(cx0 + (px - cx0) * c0 - (py - cy0) * s0, cy0 + (px - cx0) * s0 + (py - cy0) * c0) for px, py in box]
    return Polygon(box), pc


def pipes(objs, floor_u, T, G, nx, ny, placed, err, label):
    """Conduit pipes ({kind: pipe, pts: [[x, y] or [x, y, z m]], h?, r?}): dressing the renderer draws to size along
    their route (kit-pipe.ts), never models. Each becomes one pipe.run: pts resolved to [x u, y u, z m] (a point without
    z sits h above the floor there), what each end does (open: a mouth with a collar; plug: stops at a set piece's or
    vignette's footprint; tee: joins another pipe's run), and saddles [x u, y u, floor m, pipe z m, angle] under level runs.
    Checks: pipe-point (a point off the map or over no floor), pipe-wall (through a building), pipe-setpiece (through a set
    piece other than at an end), and warnings pipe-float (a run over one floor, more than PIPE_FLOAT above it away from its
    ends; a hop over a drop is fine) and pipe-sink (dipping into its floor)."""
    from shapely.prepared import prep
    if not objs: return []
    fl = [(T[ch]['h'], ch, prep(u.buffer(1e-6))) for ch, u in floor_u.items()]

    def floor_at(x, y):
        """the topmost floor at (x, y), in corners: (height m, glyph), or (None, None) over nothing"""
        p, best = Point(x, y), (None, None)
        for h, ch, pu in fl:
            if (best[0] is None or h > best[0]) and pu.contains(p): best = (h, ch)
        return best
    solids = []      # (object, footprint, top m, a set piece?)
    for v in placed:
        box, pc = footprint(v, G)
        if box is None: continue
        fh = floor_at(*v['at'])[0]
        solids.append((v, box, (fh or 0.0) + pc.get('height', 2.0), v.get('kind') == 'setpiece'))
    lerp = lambda a, b, t: [a[i] + (b[i] - a[i]) * t for i in range(3)]
    done = []
    for o in objs:
        h, r = o.get('h', PIPE_H), o.get('r', PIPE_R)
        raw = o.get('pts') or []
        if len(raw) < 2:
            err('pipe-point', f"{label(o)}: a pipe needs two points or more", raw[0][:2] if raw else None, [o['id']]); continue
        P, bad = [], False
        for p in raw:
            x, y = p[0], p[1]
            if not (0 <= x <= nx and 0 <= y <= ny):
                err('pipe-point', f"{label(o)}: its point ({x},{y}) is off the map", (x, y), [o['id']]); bad = True; continue
            fh = floor_at(x, y)[0]
            if len(p) < 3 and fh is None:
                err('pipe-point', f"{label(o)}: no floor under its point ({x},{y}) to sit on (give it a height: [x, y, z])", (x, y), [o['id']]); bad = True; continue
            q = [float(x), float(y), float(p[2]) if len(p) > 2 else fh + h]
            if not P or max(abs(q[i] - P[-1][i]) for i in range(3)) > 1e-6: P.append(q)
        if bad or len(P) < 2: continue
        ends, plugs = ['open', 'open'], [None, None]
        # an end on (or in) a placed piece's footprint plugs into it: the run is cut where it meets the footprint
        for k, (i, j) in enumerate(((0, 1), (-1, -2))):
            e, nb = P[i], P[j]
            for v, box, top, _ in solids:
                if not box.buffer(0.15).contains(Point(e[0], e[1])) or e[2] > top: continue
                ends[k], plugs[k] = 'plug', v['id']
                if math.hypot(nb[0] - e[0], nb[1] - e[1]) < 1e-6: break       # a vertical run into it: as it is
                seg = LineString([e[:2], nb[:2]]); L = seg.length
                outside = seg.difference(box)
                if outside.is_empty:
                    err('pipe-setpiece', f"{label(o)}: its end run lies wholly inside {label(v)}", e[:2], [o['id'], v['id']]); break
                ts = [seg.project(Point(c)) for g in getattr(outside, 'geoms', [outside]) for c in g.coords]
                t = max(0.0, (min(ts) - 0.08) / L)                                 # just inside the footprint's face
                P[i] = lerp(e, nb, t)
                break
        done.append(dict(o=o, P=P, r=r, ends=ends, plugs=plugs))
    out = []
    for d in done:
        o, P, r = d['o'], d['P'], d['r']
        U = lambda q: (q[0] * G, q[1] * G, q[2] / 0.6)                            # corners and metres -> u
        tees = []
        for k, i in enumerate((0, -1)):
            if d['ends'][k] != 'open': continue
            ex, ey, ez = U(P[i])
            for d2 in done:
                if d2 is d: continue
                for a, b in zip(d2['P'], d2['P'][1:]):
                    a, b = U(a), U(b); ab = [b[n] - a[n] for n in range(3)]; LL = sum(c * c for c in ab) or 1e-9
                    t = max(0.0, min(1.0, ((ex - a[0]) * ab[0] + (ey - a[1]) * ab[1] + (ez - a[2]) * ab[2]) / LL))
                    c = [a[n] + ab[n] * t for n in range(3)]
                    if math.dist((ex, ey, ez), c) <= max(d2['r'], 0.15) + 0.05:
                        # the branch runs on to the main's centre line; the main's collar there is turned along the main
                        P[i] = [c[0] / G, c[1] / G, c[2] * 0.6]; Lab = math.sqrt(LL)
                        d['ends'][k] = 'tee'
                        tees.append(dict(end=k, into=d2['o']['id'], r=d2['r'], at=[round(c[0], 4), round(c[1], 4), round(c[2] * 0.6, 4)],
                                         dir=[round(ab[n] / Lab, 5) for n in range(3)]))
                        break
                if d['ends'][k] == 'tee': break
        saddles, flagged = [], set()
        e0, e1 = P[0][:2], P[-1][:2]
        for n, (a, b) in enumerate(zip(P, P[1:])):
            L = math.hypot(b[0] - a[0], b[1] - a[1])
            if L < 1e-6: continue                                                  # a vertical run: on a wall face, held by it
            k = max(2, int(L / 0.25) + 1)
            under = [floor_at(*lerp(a, b, s / k)[:2])[0] for s in range(1, k)]
            flat = None not in under and max(under) - min(under) < 0.3            # over one floor (a hop over a drop may float)
            for s in range(1, k):
                t = s / k; x, y, z = lerp(a, b, t)
                fh, g = floor_at(x, y)
                near_end = min(math.hypot(x - e0[0], y - e0[1]), math.hypot(x - e1[0], y - e1[1])) < 0.5
                if g and T[g].get('edge') == 'wall' and z < T[g]['h'] - 0.05 and not near_end and ('wall', n) not in flagged:
                    flagged.add(('wall', n))
                    err('pipe-wall', f"{label(o)}: runs through {T[g].get('name', g)} (a building) at ({x:.1f},{y:.1f})", (x, y), [o['id']])
                for v, box, top, is_sp in solids:
                    if not is_sp or v['id'] in d['plugs'] and near_end or z > top or ('sp', n, v['id']) in flagged: continue
                    if box.contains(Point(x, y)):
                        flagged.add(('sp', n, v['id']))
                        err('pipe-setpiece', f"{label(o)}: runs through {label(v)} at ({x:.1f},{y:.1f}); end it at the piece (it plugs in) or go round",
                            (x, y), [o['id'], v['id']])
                if fh is None: continue
                if z - r * 0.6 < fh - 0.05 and T[g].get('edge') != 'wall' and ('sink', n) not in flagged:   # (in a building: pipe-wall says it)
                    flagged.add(('sink', n))
                    err('pipe-sink', f"{label(o)}: sinks into the floor at ({x:.1f},{y:.1f}) ({z:.2f} m, the floor {fh:.2f} m)", (x, y), [o['id']], 'warning')
                if flat and z - fh > PIPE_FLOAT and min(t, 1 - t) * L > 0.6 and ('float', n) not in flagged:
                    flagged.add(('float', n))
                    err('pipe-float', f"{label(o)}: floats {z - fh:.1f} m over the floor at ({x:.1f},{y:.1f}) with nothing under it", (x, y), [o['id']], 'warning')
            # saddles: a level run (slope under 1 in 7) stands on one every PIPE_SADDLE u, where the floor is close below
            Lu = L * G
            if Lu < 1.0 or abs(b[2] - a[2]) / 0.6 > 0.15 * Lu: continue
            m = max(1, round(Lu / PIPE_SADDLE))
            for s in range(m):
                x, y, z = lerp(a, b, (s + 0.5) / m)
                fh, g = floor_at(x, y)
                if fh is None or T[g].get('mat') == 'water' or not (-0.01 <= z - r * 0.6 - fh <= 1.2): continue
                if any(box.contains(Point(x, y)) for _, box, _, _ in solids): continue
                saddles.append([round(x * G, 3), round(y * G, 3), fh, round(z, 3), round(math.atan2(b[1] - a[1], b[0] - a[0]), 4)])
        out.append(dict(p='pipe.run', x=P[0][0] * G, y=P[0][1] * G, h=min(q[2] for q in P), rot=0, r=r, src=o['id'], name=label(o),
                        pts=[[round(q[0] * G, 4), round(q[1] * G, 4), round(q[2], 4)] for q in P],
                        ends=d['ends'], tees=tees, plugs=d['plugs'], saddles=saddles))
    return out


GLYPH_W = 0.9                    # u: a glyph path's default width
GLYPH_TINT = '#7ee05a'           # Life green, the infirmary's (docs/world/elements.md)
GLYPH_DRAPE = 0.3                # m: a run drapes over a change of floor this high or less (a kerb); more needs points with z
GLYPH_STATES = ('lit', 'dim', 'dark')


def wears(objs, G, nx, ny, err, label):
    """Worn footpaths ({kind: wear, pts: [[x, y], ...] corners, w?: u wide, default 1.2}): where people have trodden
    the lawn down to bare earth, along a line (door to road, tent to tent). Each becomes one ground.wear with pts in u;
    the renderer paints it into the ground (kit-ground.ts). Dressing only: it never blocks.
    Checks: wear-point (fewer than two points, or a point off the map)."""
    out = []
    for o in objs:
        raw = o.get('pts') or []
        if len(raw) < 2:
            err('wear-point', f"{label(o)}: a worn path needs two points or more", raw[0][:2] if raw else None, [o['id']]); continue
        off = [p for p in raw if not (0 <= p[0] <= nx and 0 <= p[1] <= ny)]
        if off:
            err('wear-point', f"{label(o)}: its point ({off[0][0]},{off[0][1]}) is off the map", tuple(off[0][:2]), [o['id']]); continue
        pts = [[round(p[0] * G, 3), round(p[1] * G, 3)] for p in raw]
        out.append({'p': 'ground.wear', 'x': pts[0][0], 'y': pts[0][1], 'h': 0.0, 'rot': 0.0, 'pts': pts,
                    'w': float(o.get('w', 1.2)), 'src': o['id'], **({'lawn': True} if o.get('lawn') else {})})
    return out


def round_steps(objs, err, label, G):
    """Steps all round a small round floor ({kind: round-steps, at: [x, y] corners, r: u to the floor's edge, n: how many, low and h: the
    ground's and the floor's heights in m, tread?: m, default 0.3}): a well's foot, or a flight bulging out of a wall it stands
    half inside. One steps.round each, drawn and stood on (kit-steps.ts roundSteps); the room ignores it, so what blocks there
    is the ground's own. Check: round-steps (no steps, or none of their height)."""
    out = []
    for o in objs:
        if int(o.get('n', 0)) < 1 or o.get('h', 0) <= o.get('low', 0) or o.get('r', 0) <= 0:
            err('round-steps', f"{label(o)}: needs r over 0, n of 1 or more, and h above low", o.get('at'), [o['id']]); continue
        out.append({'p': 'steps.round', 'x': round(o['at'][0] * G, 3), 'y': round(o['at'][1] * G, 3), 'h': o['h'], 'low': o['low'], 'rot': 0.0,
                    'r': o['r'], 'n': int(o['n']), 'tread': o.get('tread', 0.3), 'src': o['id']})
    return out


def tramples(objs, floor_u, T, G, nx, ny, err, label):
    """What feet that ran through a flower bed left behind ({kind: trample, pts: [[x, y], ...] corners, w?: u wide, default 2,
    prints?: lines of muddy footprints, default 0, thick?: how much lies per u, default 10, soil?: on a bed's dark earth}): crushed flowers, clods and small bare
    prints, thinning out toward its last point. One ground.trample each, pts in [x u, y u, floor m]; the renderer scatters them
    (kit-trample.ts). Dressing only: it never blocks. Lay a `wear` under it for the bared earth.
    Checks: trample-point (fewer than two points, or a point over no floor)."""
    out = []
    for o in objs:
        raw, pts = o.get('pts') or [], []
        for q in raw:
            hs = [T[ch]['h'] for ch, u in floor_u.items() if u.covers(Point(q[0], q[1]))]
            if hs: pts.append([round(q[0] * G, 3), round(q[1] * G, 3), max(hs)])
        if len(raw) < 2 or len(pts) < len(raw):
            err('trample-point', f"{label(o)}: needs two points or more, each over a floor", raw[0][:2] if raw else None, [o['id']]); continue
        soil = {'soil': True} if o.get('soil') else {}
        out.append({'p': 'ground.trample', 'x': pts[0][0], 'y': pts[0][1], 'h': pts[0][2], 'rot': 0.0, 'pts': pts, 'w': float(o.get('w', 2)),
                    'prints': int(o.get('prints', 0)), 'thick': float(o.get('thick', 10)), **soil, 'src': o['id']})
    return out


PORTALS = ('sun',)               # the designs the renderer has (game/packages/client/src/world/building/portal.ts PORTALS)
PORTAL_DROP = 4.4                # m: a wall lower than this has no room for one, even at its smallest (kit-masonry.ts portalBay)
PORTAL_CLEAR = 5.0               # m: no vine hangs over the wall this near a portal's place: half a portal, and half a bay that the renderer may move it


def wall_near(allsegs, T, at, drop):
    """The section of a retaining wall at least `drop` m tall nearest `at` (corners), within a cell and a half, and its middle; or None."""
    mid = lambda s: ((s[0][0] + s[1][0]) / 2, (s[0][1] + s[1][1]) / 2)
    near = [(math.dist(mid(s), at), k, s) for k, s in enumerate(allsegs) if len(s) == 5 and s[4] in ('retain', 'parapet') and T[s[2]]['h'] - s[3] >= drop]
    far, _, s = min(near, default=(9, 0, None))
    return (s, mid(s)) if far <= 1.5 else None


def wall_run(s, allsegs, T):
    """The sections of the wall `s` belongs to, by id(): those of one height and foot joined end to end, up to where three
    or more meet, as the renderer joins them (kit-masonry.ts wallRuns)."""
    k = lambda p: (round(p[0], 4), round(p[1], 4))
    like = [q for q in allsegs if len(q) == 5 and q[4] in ('retain', 'parapet') and (T[q[2]]['h'], q[3]) == (T[s[2]]['h'], s[3])]
    ends = {}
    for q in like:
        for p in q[:2]: ends.setdefault(k(p), []).append(q)
    run, todo = {id(s)}, [s]
    while todo:
        for p in todo.pop()[:2]:
            for q in ends[k(p)]:
                if len(ends[k(p)]) == 2 and id(q) not in run: run.add(id(q)); todo.append(q)
    return run


def wall_portals(objs, allsegs, T, low_of, G, err, label):
    """Carved portals ({kind: portal, design, at: [x, y] corners}): a grand doorway in a tall retaining wall, in the bay
    nearest `at`; the renderer builds it to that bay (building/portal.ts). Each becomes {src, design, x, y} (u), the middle
    of the wall section it is asked for on. Dressing: it never blocks and leads nowhere. Checks: portal-design (no such
    design), portal-wall (no straight section of a retaining wall PORTAL_DROP tall within a cell and a half),
    portal-foot (what lies at the wall's foot isn't walked ground), portal-overlap (a second one on the
    same wall: the renderer gives a wall one). Returns them and their walls' sections (wall_run)."""
    out, walls = [], set()
    for o in objs:
        at = o.get('at') or [0, 0]
        if o.get('design') not in PORTALS:
            err('portal-design', f"{label(o)}: no design {o.get('design')!r}; there are {', '.join(PORTALS)}", at, [o['id']]); continue
        s, m = wall_near(allsegs, T, at, PORTAL_DROP) or (None, None)
        if not s:
            err('portal-wall', f"{label(o)}: no retaining wall {PORTAL_DROP} m tall or more within a cell and a half of it", at, [o['id']]); continue
        lo = T.get(low_of.get((round(s[0][0], 4), round(s[0][1], 4), round(s[1][0], 4), round(s[1][1], 4))), {})
        if not lo.get('walk', True) or lo.get('mat') in (None, 'water'):
            err('portal-foot', f"{label(o)}: the wall's foot there isn't ground anyone walks", at, [o['id']]); continue
        x, y = (round(v * G, 3) for v in m)
        if id(s) in walls:
            err('portal-overlap', f"{label(o)}: that wall has a portal already", at, [o['id']]); continue
        walls |= wall_run(s, allsegs, T)
        out.append(dict(src=o['id'], design=o['design'], x=x, y=y))
    return out, walls


FRIEZES = ('spells',)            # the designs the renderer has (game/packages/client/src/world/building/frieze.ts FRIEZES)
FRIEZE_DROP = 3.6                # m: a wall lower than this has no room for one between its string course and its cornice (kit-masonry.ts friezeBays)


def wall_friezes(objs, allsegs, T, taken, G, err, label):
    """Carved bands ({kind: frieze, design, at: [x, y] corners}): a panel in every bay of the retaining wall nearest `at`,
    between its string course and its cornice (building/frieze.ts), in place of blind arches and vines. Each becomes
    {src, design, x, y} (u), the middle of the section it is asked for on. `taken`: the sections of walls with a portal.
    Checks: frieze-design (no such design), frieze-wall (no retaining wall FRIEZE_DROP tall within a cell and a half),
    frieze-overlap (that wall has a frieze or a portal). Returns them and their walls' sections (wall_run)."""
    out, walls = [], set()
    for o in objs:
        at = o.get('at') or [0, 0]
        if o.get('design') not in FRIEZES:
            err('frieze-design', f"{label(o)}: no design {o.get('design')!r}; there are {', '.join(FRIEZES)}", at, [o['id']]); continue
        s, m = wall_near(allsegs, T, at, FRIEZE_DROP) or (None, None)
        if not s:
            err('frieze-wall', f"{label(o)}: no retaining wall {FRIEZE_DROP} m tall or more within a cell and a half of it", at, [o['id']]); continue
        if id(s) in taken | walls:
            err('frieze-overlap', f"{label(o)}: that wall has a frieze or a portal already", at, [o['id']]); continue
        walls |= wall_run(s, allsegs, T)
        out.append(dict(src=o['id'], design=o['design'], x=round(m[0] * G, 3), y=round(m[1] * G, 3)))
    return out, walls


ROUNDEL_EDGE = 1.0   # u: the paving a roundel needs round it (a threshold course is 0.9 deep: tess_layout.py COURSE_D)


def road_roundels(objs, floors, inst, G, err, label):
    """Roundels ({kind: roundel, design, at: [x, y] corners, size?: u across, turn?: degrees}): round glyphs of cut stone
    set in the paving, from the library in roundels.py; tess_layout.py lays them. Each becomes {src, design, x, y, h,
    size, turn} (u). Never block. Checks: roundel-design (no such design), roundel-floor (its circle, and
    ROUNDEL_EDGE round it for a course or a kerb, isn't wholly on one laid paving), roundel-overlap; warnings roundel-small (so small its stones crowd) and
    roundel-under (a piece stands on it)."""
    import roundels
    out = []
    laid = [(f['h'], unary_union([Polygon(p[0], p[1:]).buffer(0) for p in f['polys']])) for f in floors if f['mat'] in LAID_STONE] if objs else []
    for o in objs:
        at = o.get('at') or [0, 0]; x, y = at[0] * G, at[1] * G; size = float(o.get('size') or (roundels.size_of(o['design']) if o.get('design') in roundels.DESIGNS else roundels.SIZE))
        if o.get('design') not in roundels.DESIGNS:
            err('roundel-design', f"{label(o)}: no design {o.get('design')!r}; there are {', '.join(roundels.DESIGNS)}", at, [o['id']]); continue
        r = dict(src=o['id'], design=o['design'], x=round(x, 3), y=round(y, 3), size=size, turn=float(o.get('turn', 0)))
        c = roundels.circle(r).buffer(ROUNDEL_EDGE); on = [h for h, g in laid if g.contains(c)]
        if not on:
            err('roundel-floor', f"{label(o)}: its circle ({size} u across) and {ROUNDEL_EDGE} u round it aren't wholly on one paved floor laid stone by stone", at, [o['id']]); continue
        if any(math.hypot(q['x'] - x, q['y'] - y) < (q['size'] + size) / 2 + 0.2 for q in out):
            err('roundel-overlap', f"{label(o)}: it overlaps another roundel", at, [o['id']]); continue
        most = roundels.crowded(roundels.stones('', 0, r))
        if most > roundels.CANDS:
            err('roundel-small', f"{label(o)}: at {size} u across {most} of its stones can meet in one half-unit cell, where the renderer draws {roundels.CANDS}, so some may go missing: make it bigger", at, [o['id']], 'warning')
        for i in inst:
            if str(i['p']).startswith(('setpiece.', 'dress.', 'vignette.')) and math.hypot(i['x'] - x, i['y'] - y) < size / 2:
                err('roundel-under', f"{label(o)}: {i['p']} stands on it", at, [o['id'], i.get('src')], 'warning')
        out.append(dict(r, h=max(on)))
    return out


def floor_ribbons(objs, floors, rounds, inst, G, nx, ny, err, label):
    """Ribbons ({kind: ribbon, pts: [[x, y], ...] corners, w?: u between its bands, r?: u, a turn's radius}): a walk drawn
    in the paving by two inlaid bands (ribbons.py); tess_layout.py lays them. Each becomes {src, pts, w, r, h} (u).
    Never block. Checks: ribbon-point (fewer than two points, or one off the map), ribbon-turn (a turn too tight for its
    width), ribbon-floor (its bands aren't wholly
    on one laid paving, or lie at a height of their own); a warning ribbon-under (a piece stands on a band)."""
    import ribbons, roundels
    out = []
    laid = [(f['h'], unary_union([Polygon(p[0], p[1:]).buffer(0) for p in f['polys']])) for f in floors if f['mat'] in LAID_STONE] if objs else []
    for o in objs:
        P = [p[:2] for p in o.get('pts') or []]
        if len(P) < 2 or any(not (0 <= x <= nx and 0 <= y <= ny) for x, y in P) or any(a == b for a, b in zip(P, P[1:])):
            err('ribbon-point', f"{label(o)}: a ribbon needs two points or more, all on the map and none twice in a row", P[0] if P else None, [o['id']]); continue
        r = dict(src=o['id'], pts=[[round(x * G, 3), round(y * G, 3)] for x, y in P], w=float(o.get('w', ribbons.W)), r=float(o.get('r', ribbons.R)))
        if ribbons.too_tight(r):
            err('ribbon-turn', f"{label(o)}: it turns too tightly for its width: give it longer legs or a smaller w", P[0], [o['id']]); continue
        band = ribbons.bands(r); off = band.difference(unary_union([roundels.circle(q) for q in rounds])) if rounds else band
        on = [h for h, g in laid if g.buffer(0.01).contains(band)]
        if not on:
            err('ribbon-floor', f"{label(o)}: its bands aren't wholly on one paved floor laid stone by stone", P[0], [o['id']]); continue
        for i in inst:
            if str(i['p']).startswith(('setpiece.', 'dress.', 'vignette.')) and off.distance(Point(i['x'], i['y'])) < 0.3:
                err('ribbon-under', f"{label(o)}: {i['p']} stands on it", [i['x'] / G, i['y'] / G], [o['id'], i.get('src')], 'warning')
        out.append(dict(r, h=max(on)))
    return out


BUILDINGS = os.path.join(HERE, 'buildings')
if HERE not in sys.path: sys.path.insert(0, HERE)
from building_features import ground_volumes  # noqa: E402
LOW_BLOCK = 0.75                 # m: a flat-topped volume this tall or less, standing on the ground, is a landing one walks on (mesh.ts's low block)


def load_building(name):
    p = os.path.join(BUILDINGS, f'{name}.building.json')
    return json.load(open(p, encoding='utf-8')) if re.match(r'^[a-z0-9][a-z0-9-]*$', name or '') and os.path.exists(p) else None


def columns_at(v, doc):
    """Where a colonnade's columns stand (plan points, metres): world/building/columns.ts columnsAt, line for line
    (building-columns.test.ts holds the two to the same answer)."""
    col = v.get('colonnade')
    if not col: return []
    cell = doc.get('cell', 1.0)
    pts = [list(p) for p in v['poly']]
    if Polygon(pts).exterior.is_ccw is False: pts = pts[::-1]
    poly = [(p[0] * cell, p[1] * cell) for p in pts]
    inset = ((1.55 if col.get('capitals') and col.get('round') else 1.25) * col['width']) / 2 + 0.02
    zb = v['top'] - col['beam']
    others = [Polygon([(q[0] * cell, q[1] * cell) for q in o['poly']]) for o in doc['volumes']
              if o is not v and len(o.get('poly') or []) >= 3 and not o.get('colonnade') and o.get('base', 0) < zb and o.get('top', 0) > v.get('base', 0) + 0.3]
    m = max(1, round(col['cluster'] if col.get('cluster') is not None else (2 if col.get('paired') else 1)))
    every = 0 if col.get('paired') and col.get('cluster') is None else col['spacing']
    gap, seen, out = col['width'] * 1.7, set(), []
    for i, a in enumerate(poly):
        if col.get('walls') and i not in col['walls']: continue
        b = poly[(i + 1) % len(poly)]; L = math.hypot(b[0] - a[0], b[1] - a[1])
        if L < 2 * inset + 0.1: continue
        d = ((b[0] - a[0]) / L, (b[1] - a[1]) / L)
        n = 1 if every <= 0 else max(1, round((L - 2 * inset) / max(0.5, every)))
        stops = [inset + (L - 2 * inset) * k / n for k in range(n + 1)]
        fits = m > 1 and (L - 2 * inset) / n >= m * gap * 1.2
        ts = stops if not fits else [t + j * gap if k == 0 else t - j * gap if k == n else t + (j - (m - 1) / 2) * gap for k, t in enumerate(stops) for j in range(m)]
        for t in ts:
            c = (a[0] + d[0] * t - d[1] * inset, a[1] + d[1] * t + d[0] * inset)
            key = f'{c[0]:.2f},{c[1]:.2f}'
            if key in seen or any(pl.contains(Point(c)) for pl in others): continue
            seen.add(key); out.append(c)
    return out


from building_range import RANGE_ROOFS, RANGE_MAX_LENGTH, RANGE_MAX_STOREYS, range_problem, range_of  # noqa: E402,F401  (range pieces)


def _wound_m(v, cell):
    pts = [list(p) for p in v['poly']]
    if Polygon(pts).exterior.is_ccw is False: pts = pts[::-1]
    return [(p[0] * cell, p[1] * cell) for p in pts]


def _frames(v, cell):
    poly = _wound_m(v, cell); out = []
    for i, a in enumerate(poly):
        b = poly[(i + 1) % len(poly)]; L = math.hypot(b[0] - a[0], b[1] - a[1]) or 1; d = ((b[0] - a[0]) / L, (b[1] - a[1]) / L)
        out.append(dict(a=a, d=d, n=(d[1], -d[0]), len=L))
    return out


def _rise(head, w):
    return w / 2 if head == 'round' else w * 0.866 if head == 'pointed' else w * 0.56 if head == 'low' else 0


def _clip(poly, f):
    """The part of a convex polygon where f <= 0 (world/building/arcade.ts clip, line for line)."""
    out = []
    for i in range(len(poly)):
        a, b = poly[i], poly[(i + 1) % len(poly)]; fa, fb = f(a), f(b)
        if fa <= 1e-9: out.append(a)
        if (fa < -1e-9 and fb > 1e-9) or (fa > 1e-9 and fb < -1e-9):
            t = fa / (fa - fb); out.append((a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t))
    return out


def _area(p):
    return sum(a[0] * p[(i + 1) % len(p)][1] - p[(i + 1) % len(p)][0] * a[1] for i, a in enumerate(p)) / 2


def _inset(poly, by):
    """Every edge of a polygon (positive area) moved `by` inward (world/building/openings.ts inset)."""
    n = len(poly)
    def line(i):
        a, b = poly[i], poly[(i + 1) % n]; L = math.hypot(b[0] - a[0], b[1] - a[1]) or 1; d = ((b[0] - a[0]) / L, (b[1] - a[1]) / L)
        return (a[0] - d[1] * by, a[1] + d[0] * by), d
    out = []
    for i in range(n):
        (p0, d0), (p1, d1) = line((i - 1) % n), line(i); den = d0[0] * d1[1] - d0[1] * d1[0]
        if abs(den) < 1e-9: out.append(p1); continue
        t = ((p1[0] - p0[0]) * d1[1] - (p1[1] - p0[1]) * d1[0]) / den
        out.append((p0[0] + d0[0] * t, p0[1] + d0[1] * t))
    return out


def arcade_bays(v, doc):
    """Where an arcade's arches stand, (wall, t0, t1) in metres along each wall: world/building/arcade.ts arcadeBays, line
    for line (building-arcade.test.ts holds the two to the same answer)."""
    a = v.get('arcade')
    if not a or v.get('colonnade'): return []
    out = []
    for i, f in enumerate(_frames(v, doc.get('cell', 1.0))):
        if a.get('walls') is not None and i not in a['walls']: continue
        e = max(a['pier'], a['thick'] + 0.15); span = f['len'] - 2 * e; pier = max(0.2, a['pier'])
        if span < 0.6: continue
        n = max(1, _round((span + pier) / max(0.5, a['bay']))); w = (span - (n - 1) * pier) / n
        while n > 1 and w < 0.6: n -= 1; w = (span - (n - 1) * pier) / n
        if w < 0.6: continue
        rise = _rise(a['head'], w); zs = min(a['spring'] + rise, v['top'] - v.get('base', 0) - 0.2) - rise
        if zs < 0.8: continue
        for k in range(n):
            t0 = e + k * (w + pier); out.append((i, t0, t0 + w))
    return out


def _round(x):
    """JavaScript's Math.round (halves up)."""
    return math.floor(x + 0.5)


def passage_cuts(v, doc):
    """Where a volume's gate passages run, (wall, t0, t1): world/building/arcade.ts passageCuts, line for line."""
    if v.get('colonnade') or v.get('arcade') or not v.get('passages'): return []
    fs = _frames(v, doc.get('cell', 1.0)); out = []
    def exit_(o, r, skip):
        best = None
        for j, f in enumerate(fs):
            if j == skip: continue
            den = r[0] * f['d'][1] - r[1] * f['d'][0]
            if abs(den) < 1e-9: continue
            wx, wy = f['a'][0] - o[0], f['a'][1] - o[1]; s_ = (wx * f['d'][1] - wy * f['d'][0]) / den; u = (wx * r[1] - wy * r[0]) / den
            if s_ > 1e-6 and -1e-6 < u < f['len'] + 1e-6 and (best is None or s_ < best[0]): best = (s_, j)
        return best
    for p in v['passages']:
        if p.get('hidden') or not (0 <= p['wall'] < len(fs)) or p['width'] < 0.6: continue
        f = fs[p['wall']]; tc = f['len'] / 2 + p.get('shift', 0); t0, t1 = tc - p['width'] / 2, tc + p['width'] / 2
        if t0 < 0.3 or t1 > f['len'] - 0.3 or p['height'] > v['top'] - v.get('base', 0) - 0.2 or p['height'] - _rise(p['head'], p['width']) < 0.8: continue
        back = (-f['n'][0], -f['n'][1])
        e0 = exit_((f['a'][0] + f['d'][0] * t0, f['a'][1] + f['d'][1] * t0), back, p['wall']); e1 = exit_((f['a'][0] + f['d'][0] * t1, f['a'][1] + f['d'][1] * t1), back, p['wall'])
        if not e0 or not e1 or e0[1] != e1[1]: continue
        out.append((p['wall'], t0, t1))
    return out


def arch_problem(v):
    """What is wrong with a volume's arcade or gate passages, or None: the fields arcade.ts and walk_solids need, each
    of the right kind. A volume with a problem is compiled as a plain block (and the problem reported)."""
    num = lambda x: isinstance(x, (int, float)) and not isinstance(x, bool) and math.isfinite(x)
    walls_ok = lambda w: w is None or (isinstance(w, list) and all(isinstance(i, int) and not isinstance(i, bool) for i in w))
    a = v.get('arcade')
    if a is not None:
        if not isinstance(a, dict): return 'arcade is not an object'
        for k in ('bay', 'pier', 'thick', 'spring'):
            if not num(a.get(k)): return f'arcade.{k} is not a number'
        if a.get('head') not in ('round', 'pointed', 'low', 'flat'): return 'arcade.head is not round, pointed, low or flat'
        if not walls_ok(a.get('walls')): return 'arcade.walls is not a list of wall numbers'
    ps = v.get('passages')
    if ps is not None:
        if not isinstance(ps, list): return 'passages is not a list'
        for k_, p in enumerate(ps):
            if not isinstance(p, dict): return f'passage {k_} is not an object'
            if not isinstance(p.get('wall'), int) or isinstance(p.get('wall'), bool): return f'passage {p.get("id", k_)}: wall is not a wall number'
            for k in ('width', 'height'):
                if not num(p.get(k)): return f'passage {p.get("id", k_)}: {k} is not a number'
            if p.get('shift') is not None and not num(p['shift']): return f'passage {p.get("id", k_)}: shift is not a number'
            if p.get('head') not in ('round', 'pointed', 'low', 'flat'): return f'passage {p.get("id", k_)}: head is not round, pointed, low or flat'
    return None


def walk_solids(v, doc):
    """The parts of a volume's plan that stand in the way (metres), or None when its whole footprint does: an arcade's
    piers and shut walls, a pierced volume less its passages' ways. world/building/arcade.ts walkSolids, line for line."""
    cuts = passage_cuts(v, doc)
    if not v.get('arcade') and not cuts: return None
    fs = _frames(v, doc.get('cell', 1.0))
    def gaps(pc, f, spans):
        t_of = lambda p: (p[0] - f['a'][0]) * f['d'][0] + (p[1] - f['a'][1]) * f['d'][1]
        pieces = [pc]
        for t0, t1 in spans:
            pieces = [q for q_ in pieces for q in (_clip(q_, lambda p, t0=t0: t_of(p) - t0), _clip(q_, lambda p, t1=t1: t1 - t_of(p))) if len(q) >= 3 and abs(_area(q)) > 1e-6]
        return pieces
    if v.get('arcade'):
        bays = arcade_bays(v, doc); inner = _inset([f['a'] for f in fs], max(0.1, v['arcade']['thick'])); out = []
        for i, f in enumerate(fs):
            strip = [f['a'], fs[(i + 1) % len(fs)]['a'], inner[(i + 1) % len(inner)], inner[i]]
            out += gaps(strip, f, [(t0, t1) for w, t0, t1 in bays if w == i])
        return out
    pieces = [[f['a'] for f in fs]]
    for w, t0, t1 in cuts: pieces = [q for pc in pieces for q in gaps(pc, fs[w], [(t0, t1)])]
    return pieces


def front_of(o):
    """A building object's front as a unit (dx, dy) in the scene's x, y (y down the screen, south): its compass bearing
    `turn` in degrees (0 north, 90 east, 180 south) when it has one, else its `front` N/E/S/W.
    why: code/2026-12-16-building-turn"""
    t = o.get('turn')
    if isinstance(t, (int, float)) and not isinstance(t, bool):
        a = math.radians(t); return (round(math.sin(a), 12), round(-math.cos(a), 12))
    return OUT.get(o.get('front', 'S'), OUT['S'])


def buildings(objs, floor_u, T, G, err, label):
    """Buildings made in building mode ({kind: building, building: <name>, at: [x, y] corners, front: N|E|S|W, turn?:
    degrees}), placed by reference: the footprint's middle on `at`, the building's plan +y side toward `front`, or toward
    the compass bearing `turn` when it has one (0 north, 90 east: front_of), standing on the terrace
    under it (world/building/place.ts draws it so). Each becomes one instance `building.<name>` (the client builds it from
    the building's file) and an entry in the result's `buildings`: its volumes' outlines in u, for room.py.
    A volume standing on the ground blocks, except a landing (flat, LOW_BLOCK tall or less), which is walked on at its
    top: `steps` names its stepped walls (open), the rest are walls. Volumes standing higher (a porch on a landing, a
    lantern on a tower) don't touch the ground.
    An arcade or a volume with gate passages is 'open': only its `solid` pieces (walk_solids) stand in the way.
    A placement with `range: {length?, storeys?, roof?}` stands its file as a range piece (range_of), before its
    features grow. One with `look: <name>` wears that look (tools/kit/looks/<name>.json); a look dresses only, so nothing
    here depends on it.
    Checks: building (no such file), building-look (no such look), building-ground (partly off the terraces), building-arches (a malformed arcade or
    passage: arch_problem), building-range (a malformed range: range_problem). It stands on the terrace under most of
    its ground floor; an instance's `footings` gives the metres of footing under each volume over lower ground."""
    inst, geo = [], []
    for o in objs:
        doc = load_building(o.get('building'))
        if not doc or not doc.get('volumes'):
            err('building', f"{label(o)}: no building {o.get('building')!r} in tools/kit/buildings", o.get('at'), [o['id']]); continue
        look = o.get('look') or doc.get('look')
        if look and not os.path.exists(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'looks', f'{look}.json')):
            err('building-look', f"{label(o)}: no look {look!r} in tools/kit/looks", o.get('at'), [o['id']])
        if o.get('range') is not None:
            bad = range_problem(doc, o['range'])
            if bad: err('building-range', f"{label(o)}: {bad}; placed as its file stands", o.get('at'), [o['id']])
            else:
                # a length (metres) shorter than the file's ends and 30% of its middle is clamped there (range_of): the
                # range stands longer than asked, so whatever was laid out round it no longer fits (why: code/2026-12-17-stand-in-blocks-warn)
                if o['range'].get('length') is not None:
                    xs0 = [p[0] for v in doc['volumes'] if len(v.get('poly') or []) >= 3 for p in v['poly']]
                    x0, x1 = (doc['range'].get('stretch') or (min(xs0), max(xs0)))
                    least = (max(xs0) - min(xs0) - 0.7 * (x1 - x0)) * doc.get('cell', 1.0)
                    if o['range']['length'] < least - 1e-3:
                        err('building-range', f"{label(o)}: range.length {o['range']['length']:g} m is shorter than {o.get('building')} can stand ({least:.1f} m: its ends and 30% of its middle); it stands {least:.1f} m long",
                            o.get('at'), [o['id']], 'warning')
                doc = range_of(doc, o['range'])
        cell = doc.get('cell', 1.0)
        own = [v for v in doc['volumes'] if len(v.get('poly') or []) >= 3]
        # centred on its own volumes (place.ts footprint); its features' ground parts (a porch, a tower, a pavilion) join them
        xs = [p[0] * cell for v in own for p in v['poly']]; ys = [p[1] * cell for v in own for p in v['poly']]
        doc = dict(doc, volumes=ground_volumes(doc))
        vols = [v for v in doc['volumes'] if len(v.get('poly') or []) >= 3]
        for k_, v in enumerate(vols):
            bad = arch_problem(v)
            if bad:
                err('building-arches', f"{label(o)}: {v.get('name', v.get('id'))}: {bad}; compiled as a plain block", o.get('at'), [o['id']])
                vols[k_] = {x: y for x, y in v.items() if x not in ('arcade', 'passages')}
        mx, my = (min(xs) + max(xs)) / 2, (min(ys) + max(ys)) / 2
        dx, dy = front_of(o)
        ax, ay = o['at'][0] * G, o['at'][1] * G
        # the plan's +x runs along (dy, -dx) and its +y along the front (dx, dy): as kit-render turns a piece
        place_m = lambda p: [round(ax + ((p[0] - mx) * dy + (p[1] - my) * dx) / 0.6, 4), round(ay + (-(p[0] - mx) * dx + (p[1] - my) * dy) / 0.6, 4)]
        place = lambda p: place_m((p[0] * cell, p[1] * cell))
        out = []
        for v in vols:
            ground = v.get('base', 0) <= 0.05
            low = ground and v.get('roof', {}).get('kind') == 'flat' and v.get('top', 0) - v.get('base', 0) <= LOW_BLOCK
            # the poly's walls in its own winding (model.ts wound(): counter-clockwise), so steps' wall indices match
            pts = [list(p) for p in v['poly']]
            if Polygon(pts).exterior.is_ccw is False: pts = pts[::-1]
            out.append(dict(id=v['id'], name=v.get('name', v['id']), poly=[place(p) for p in pts], base=v.get('base', 0), top=v.get('top', 0),
                            role='landing' if low else 'open' if ground and walk_solids(v, doc) is not None else 'block' if ground and not v.get('colonnade') else 'above',
                            **({'steps': sorted(v['steps']['walls'])} if low and v.get('steps', {}).get('walls') else {})))
        # a colonnade's columns stand in the way, each as its pedestal's (or plinth's) square, turned with its wall
        cols = []
        for v in vols:
            col = v.get('colonnade')
            if not col: continue
            cpts = columns_at(v, doc)
            if not cpts: continue
            h_ = (1.55 if col.get('pedestal') else 1.25) * col['width'] / 2
            pts = [list(p) for p in v['poly']]
            if Polygon(pts).exterior.is_ccw is False: pts = pts[::-1]
            for c in cpts:
                # the wall the column stands by gives its square's turn: the nearest of the poly's walls
                walls = [((pts[i][0] * cell, pts[i][1] * cell), (pts[(i + 1) % len(pts)][0] * cell, pts[(i + 1) % len(pts)][1] * cell)) for i in range(len(pts))]
                a, b = min(walls, key=lambda w: LineString(w).distance(Point(c)))
                L = math.hypot(b[0] - a[0], b[1] - a[1]); ux, uy = (b[0] - a[0]) / L, (b[1] - a[1]) / L
                sq = [(c[0] + su * ux * h_ - sv * uy * h_, c[1] + su * uy * h_ + sv * ux * h_) for su, sv in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
                cols.append(dict(vol=v['id'], poly=[place_m(p) for p in sq], base=v.get('base', 0)))
        # an arcade's piers and shut walls, a pierced volume less its passages: what stands in the way of an open volume
        solid = [dict(vol=v['id'], poly=[place_m(p) for p in pc]) for v in vols if v.get('base', 0) <= 0.05 for pc in (walk_solids(v, doc) or [])]
        # it stands on the terrace under most of its ground floor, and may reach over others (a lower terrace beside, the
        # cut corner of its own); a volume over lower ground gets a footing down to it. why: code/2026-12-15-buildings-across-terraces
        gpoly = lambda v: Polygon([(p[0] / G, p[1] / G) for p in v['poly']])
        foot = unary_union([gpoly(v) for v in out if v['role'] not in ('above', 'open')] + [gpoly(s_) for s_ in solid])
        share = {ch: u.intersection(foot).area for ch, u in floor_u.items()}
        under = {ch: a for ch, a in share.items() if a > 1e-4}
        if not under or sum(under.values()) < foot.area - 1e-3:
            err('building-ground', f"{label(o)}: stands partly off the terraces (over a flight, a gap or the map's edge)", o['at'], [o['id']]); continue
        main = max(under, key=lambda ch: (under[ch], T[ch]['h']))
        h = T[main]['h']
        drops = {}
        # an open volume (an arcade, a pierced range) gets one too, under its whole outline: a podium its piers stand on
        for v in out:
            if v['role'] == 'above': continue
            lows = [T[ch]['h'] for ch, u in floor_u.items() if under.get(ch) and u.intersection(gpoly(v)).area > 1e-4]
            if lows and h - min(lows) > 0.01: drops[v['id']] = round(h - min(lows), 4)
        inst.append(dict(p=f"building.{o['building']}", x=ax, y=ay, h=h, rot=math.atan2(dy, dx), src=o['id'], **({'range': o['range']} if o.get('range') else {}), **({'look': o['look']} if o.get('look') else {}), **({'footings': drops} if drops else {})))
        # each arcaded wall standing on the ground, for dressing in front of it (dress along: arcade): its outer face from
        # a to b (u), the outward normal, and its piers' middles (u along a to b), the corner piers included
        fronts = []
        for v in vols:
            if v.get('base', 0) > 0.05: continue
            bays = arcade_bays(v, doc)
            if not bays: continue
            fs = _frames(v, cell)
            for w in sorted({b_[0] for b_ in bays}):
                f = fs[w]; a_ = place_m(f['a']); b_ = place_m((f['a'][0] + f['d'][0] * f['len'], f['a'][1] + f['d'][1] * f['len']))
                o_ = place_m((f['a'][0] + f['n'][0], f['a'][1] + f['n'][1])); nu = (o_[0] - a_[0], o_[1] - a_[1]); nl = math.hypot(*nu) or 1
                ts = sorted((t0, t1) for w_, t0, t1 in bays if w_ == w)
                piers = [ts[0][0] / 2] + [(ts[k][1] + ts[k + 1][0]) / 2 for k in range(len(ts) - 1)] + [(ts[-1][1] + f['len']) / 2]
                fronts.append(dict(vol=v['id'], a=a_, b=b_, n=[round(nu[0] / nl, 4), round(nu[1] / nl, 4)], piers=[round(t / 0.6, 4) for t in piers],
                                   bays=[[round(t0 / 0.6, 4), round(t1 / 0.6, 4)] for t0, t1 in ts]))
        geo.append(dict(src=o['id'], building=o['building'], h=h, volumes=out, **({'columns': cols} if cols else {}), **({'solid': solid} if solid else {}),
                        **({'arcades': fronts} if fronts else {})))
    return inst, geo


def glyphs(objs, floor_u, T, G, nx, ny, placed, err, label):
    """Glyph paths ({kind: glyph, pts: [[x, y] or [x, y, z m]], w?, tint?, state?}): runes carved flush into the floor
    that carry a well's power, drawn to size by the renderer (kit-glyph.ts). Each becomes one glyph.run: pts resolved to
    [x u, y u, z m] along the floor (draped over kerbs: a vertical step at the kerb's line; two points with the same x, y
    and different z climb a wall face as a vertical inlay), nodes [x u, y u, z m, kind] (pad at a free end, junction where
    an end lies on another glyph's run, bend at a corner), s0 (u: how far its start lies from its network's root, so the
    pulse runs on through a junction), w, tint, state. Dressing for walking: they never block.
    Checks: glyph-point (a point off the map, or over no walkable floor, or fewer than two), glyph-floor (a run over no
    walkable floor or water), glyph-drop (a run crossing a drop of more than GLYPH_DRAPE without points with z), glyph-state;
    warnings glyph-wall (a run over a building) and glyph-setpiece (through a set piece or a piece of dressing)."""
    from shapely.prepared import prep
    if not objs: return []
    fl = [(T[ch]['h'], ch, prep(u.buffer(1e-6))) for ch, u in floor_u.items()]
    near = {ch: prep(u.buffer(0.35)) for ch, u in floor_u.items()}

    def floor_at(x, y):
        p, best = Point(x, y), (None, None)
        for h, ch, pu in fl:
            if (best[0] is None or h > best[0]) and pu.contains(p): best = (h, ch)
        return best
    walkable = lambda g: g is not None and T[g].get('walk', True) and T[g].get('mat') != 'water'
    building = lambda g: g is not None and T[g].get('edge') == 'wall'
    solids = []
    for v in placed:
        # set pieces and dressing alike: a stretcher left across a rune line reads as dropped on the road (the user,
        # 2026-11-27: "beds placed randomly right on the rune road")
        if v.get('kind') not in ('setpiece', 'vignette'): continue
        box, pc = footprint(v, G)
        # a piece the line feeds (kit.json "glyph_fed": the infirmary's healing devices) stands on it by design
        if box is not None and not (pc or {}).get('glyph_fed'): solids.append((v, box))
    done = []
    for o in objs:
        raw = o.get('pts') or []
        if len(raw) < 2:
            err('glyph-point', f"{label(o)}: a glyph path needs two points or more", raw[0][:2] if raw else None, [o['id']]); continue
        state = o.get('state', 'lit')
        if state not in GLYPH_STATES:
            err('glyph-state', f"{label(o)}: state {state!r} is not one of {', '.join(GLYPH_STATES)}", raw[0][:2], [o['id']]); state = 'lit'
        P, bad = [], False
        for p in raw:
            x, y = p[0], p[1]
            if not (0 <= x <= nx and 0 <= y <= ny):
                err('glyph-point', f"{label(o)}: its point ({x},{y}) is off the map", (x, y), [o['id']]); bad = True; continue
            fh, g = floor_at(x, y)
            if len(p) > 2:      # on a wall face: it needs a floor beside it
                if not any(pu.contains(Point(x, y)) for pu in near.values()):
                    err('glyph-point', f"{label(o)}: its point ({x},{y}, {p[2]} m) is nowhere near a floor", (x, y), [o['id']]); bad = True; continue
                q = [float(x), float(y), float(p[2]), True]
            else:
                if not (walkable(g) or building(g)):
                    err('glyph-point', f"{label(o)}: its point ({x},{y}) is over no walkable floor", (x, y), [o['id']]); bad = True; continue
                q = [float(x), float(y), fh, False]
            if not P or max(abs(q[i] - P[-1][i]) for i in range(3)) > 1e-6: P.append(q)
        if bad or len(P) < 2: continue
        # along the floor: each level run sampled, a vertical step put in where the floor under it changes (a kerb)
        R, flagged = [P[0][:3]], set()
        for n, (a, b) in enumerate(zip(P, P[1:])):
            L = math.hypot(b[0] - a[0], b[1] - a[1])
            if L < 1e-6 or a[3] or b[3]:          # a climb, or a run to or from a point on a wall face: as given
                R.append(b[:3]); continue
            k = max(2, int(L / 0.05) + 1)
            prev = (a[0], a[1], a[2])
            for s in range(1, k + 1):
                t = s / k; x, y = a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t
                fh, g = floor_at(x, y)
                if not (walkable(g) or building(g)):
                    if ('floor', n) not in flagged:
                        flagged.add(('floor', n)); err('glyph-floor', f"{label(o)}: runs over no walkable floor at ({x:.1f},{y:.1f})", (x, y), [o['id']])
                    continue
                if building(g) and ('wall', n) not in flagged:
                    flagged.add(('wall', n)); err('glyph-wall', f"{label(o)}: runs over {T[g].get('name', g)} (a building) at ({x:.1f},{y:.1f})", (x, y), [o['id']], 'warning')
                for v, box in solids:
                    if ('sp', v['id']) not in flagged and box.contains(Point(x, y)):
                        flagged.add(('sp', v['id'])); err('glyph-setpiece', f"{label(o)}: runs through {label(v)} at ({x:.1f},{y:.1f})", (x, y), [o['id'], v['id']], 'warning')
                if abs(fh - prev[2]) > 1e-6:
                    if abs(fh - prev[2]) > GLYPH_DRAPE + 1e-6:
                        if ('drop', n) not in flagged:
                            flagged.add(('drop', n))
                            err('glyph-drop', f"{label(o)}: crosses a drop of {abs(fh - prev[2]):.2f} m at ({x:.1f},{y:.1f}); climb it with points [x, y, z]", (x, y), [o['id']])
                    else:   # the kerb's line: bisect between the last sample and this one
                        lo, hi = 0.0, 1.0
                        for _ in range(20):
                            m = (lo + hi) / 2
                            if abs(floor_at(prev[0] + (x - prev[0]) * m, prev[1] + (y - prev[1]) * m)[0] - prev[2]) < 1e-6: lo = m
                            else: hi = m
                        ex, ey = prev[0] + (x - prev[0]) * hi, prev[1] + (y - prev[1]) * hi
                        R += [[ex, ey, prev[2]], [ex, ey, fh]]
                prev = (x, y, fh)
            R.append([b[0], b[1], prev[2]])
        Q = []
        for q in R:
            if not Q or max(abs(q[i] - Q[-1][i]) for i in range(3)) > 1e-6: Q.append(q)
        done.append(dict(o=o, P=Q, corners=[p[:3] for p in P], state=state))
    out = []
    U = lambda q: [round(q[0] * G, 4), round(q[1] * G, 4), round(q[2], 4)]
    plen = lambda P: [0.0] + list(itertools.accumulate(math.dist((a[0] * G, a[1] * G, a[2] / 0.6), (b[0] * G, b[1] * G, b[2] / 0.6)) for a, b in zip(P, P[1:])))
    for d in done:
        d['s'] = plen(d['P']); d['s0'] = 0.0; d['parent'] = None
    # ends: on another glyph's run (in plan, within its half width) a junction; else a pad
    for d in done:
        d['ends'] = ['pad', 'pad']
        for k, i in enumerate((0, -1)):
            ex, ey, ez = d['P'][i]
            for d2 in done:
                if d2 is d: continue
                hw = d2['o'].get('w', GLYPH_W) / 2 / G
                for n, (a, b) in enumerate(zip(d2['P'], d2['P'][1:])):
                    if abs(a[2] - ez) > 0.31 and abs(b[2] - ez) > 0.31: continue
                    seg = LineString([a[:2], b[:2]])
                    if seg.length < 1e-9 or seg.distance(Point(ex, ey)) > hw + 0.02: continue
                    t = seg.project(Point(ex, ey))
                    c = seg.interpolate(t)
                    d['ends'][k] = 'junction'
                    if k == 0: d['parent'] = (d2, d2['s'][n] + t * G)
                    d.setdefault('joins', []).append(dict(end=k, into=d2['o']['id'], at=[round(c.x * G, 4), round(c.y * G, 4), round(ez, 4)]))
                    break
                if d['ends'][k] == 'junction': break
    for _ in range(len(done)):     # the pulse runs on from the main into each branch whose start joins it
        for d in done:
            if d['parent']: d['s0'] = d['parent'][0]['s0'] + d['parent'][1]
    for d in done:
        o, P = d['o'], d['P']
        nodes = []
        for k, i in enumerate((0, -1)):
            if d['ends'][k] == 'pad': nodes.append(U(P[i]) + ['pad'])
            else:
                j = next(j for j in d['joins'] if j['end'] == k)
                nodes.append(j['at'] + ['junction'])
        C = d['corners']
        for a, b, c in zip(C, C[1:], C[2:]):        # a bend: a corner between two level runs that turns
            h1, h2 = (b[0] - a[0], b[1] - a[1]), (c[0] - b[0], c[1] - b[1])
            l1, l2 = math.hypot(*h1), math.hypot(*h2)
            if l1 < 1e-6 or l2 < 1e-6: continue
            if (h1[0] * h2[0] + h1[1] * h2[1]) / (l1 * l2) > math.cos(math.radians(10)): continue
            z = floor_at(b[0], b[1])[0]
            nodes.append(U([b[0], b[1], z if z is not None else b[2]]) + ['bend'])
        out.append(dict(p='glyph.run', x=P[0][0] * G, y=P[0][1] * G, h=min(q[2] for q in P), rot=0, src=o['id'], name=label(o),
                        pts=[U(q) for q in P], nodes=nodes, ends=d['ends'], joins=d.get('joins', []), w=o.get('w', GLYPH_W),
                        col=o.get('tint', GLYPH_TINT), state=d['state'], s0=round(d['s0'], 4), len=round(d['s'][-1], 4)))
    return out


def compile_scene(sc):
    G = sc['G']; rows = sc['corners']; own_land = sc.get('land'); own_top = sc.get('landTop'); own_melt = sc.get('landMelt'); own_slopes = sc.get('slopes'); own_story = sc.get('story'); own_whole = sc.get('wholeFloors')
    T = {t['glyph']: t for t in sc['terraces']}
    # an `unlit` paving lights itself by hand: no dressing rule stands a lamp within 10 u of it
    unlit = [(i, j) for j, row in enumerate(rows) for i, g in enumerate(row) if T.get(g, {}).get('unlit')]
    lit = lambda px, py: all(math.hypot(px - i, py - j) > 10 / G for i, j in unlit)
    gid = {t['glyph']: t['id'] for t in sc['terraces']}
    glyph_of = {t['id']: t['glyph'] for t in sc['terraces']}
    objs = sc.get('objects', [])
    kind = lambda k: [o for o in objs if o.get('kind') == k]
    label = lambda o: o.get('name') or o['id']
    findings = []

    def err(code, msg, at=None, refs=(), sev='error'):
        findings.append(dict(code=code, severity=sev, msg=msg, at=[round(at[0], 3), round(at[1], 3)] if at else None, refs=list(refs)))

    def result(**kw):
        errs = [f['msg'] for f in findings if f['severity'] == 'error']; warns = [f['msg'] for f in findings if f['severity'] != 'error']
        base = dict(G=G, size=[(len(rows[0]) - 1) * G, (len(rows) - 1) * G] if rows else [0, 0], floors=[], instances=[], pieces={})
        if own_whole: base['wholeFloors'] = True   # (whole_floors.py)
        if own_top: base['landTop'] = [round(v * G, 2) for v in own_top]
        if own_melt: base['landMelt'] = [round(v * G, 2) for v in own_melt]
        if own_slopes: base['slopes'] = own_slopes   # the ground's true height over its shelves (slopes.py, client world/slopes.ts)
        if own_story: base['story'] = own_story   # what went wrong there (tools/wilds/land-story.mjs); `from` and `to`: a land next to it that it came from or leads on to
        if own_land: base['land'] = own_land   # the kind of land, for its ground (client world/land-look.ts)
        return dict(base, **kw, findings=findings, errors=errs, warnings=warns)

    if not rows or len({len(r) for r in rows}) != 1:
        err('rows', 'every corner row must be the same length'); return result()
    ny, nx = len(rows) - 1, len(rows[0]) - 1          # cells
    for i, r in enumerate(rows):
        for j, ch in enumerate(r):
            if ch not in T: err('glyph', f'corner ({j},{i}) is {ch!r}, not a terrace', (j, i))
    if findings: return result()
    # terraces by height: a cell's levels. At one height a terrace with `over` comes last: a road running past two lawns
    # that meet then keeps a straight edge, where their seam would otherwise pull a point out of it
    order = sorted(T, key=lambda c: (T[c]['h'], T[c].get('over', False), c))
    rank = {c: k for k, c in enumerate(order)}

    # ---- marching squares, per cell and per level ----
    floors = {c: [] for c in T}
    segs = []        # (a, b, upper terrace, lower height): a->b with the higher side on the left
    low_of = {}      # a straight segment's lower terrace, by its ends
    for i in range(ny):
        for j in range(nx):
            cs = [rows[i][j], rows[i][j + 1], rows[i + 1][j + 1], rows[i + 1][j]]       # TL TR BR BL
            P = [(j, i), (j + 1, i), (j + 1, i + 1), (j, i + 1)]
            M = [(j + .5, i), (j + 1, i + .5), (j + .5, i + 1), (j, i + .5)]            # mids T R B L
            ks = sorted({rank[c] for c in cs})
            polys = {}
            for k in ks:
                inside = [rank[c] >= k for c in cs]
                if inside == [True, False, True, False] or inside == [False, True, False, True]:
                    err('saddle', f'cell ({j},{i}) has two opposite corners on {order[k]!r} and two not: ambiguous; change one corner',
                        (j + .5, i + .5), [gid[order[k]]])
                    continue
                pts = []
                for q in range(4):
                    if inside[q]: pts.append(P[q])
                    if inside[q] != inside[(q + 1) % 4]: pts.append(M[q])
                polys[k] = Polygon(pts)
                if k != ks[0] and not all(inside):
                    # the boundary: the two mids where inside changes, oriented with the inside on the left
                    ms = [q for q in range(4) if inside[q] != inside[(q + 1) % 4]]
                    a, b = M[ms[0]], M[ms[1]]
                    cen = polys[k].centroid
                    cross = (b[0] - a[0]) * (cen.y - a[1]) - (b[1] - a[1]) * (cen.x - a[0])
                    if cross > 0: a, b = b, a
                    lower = max(T[c]['h'] for c, ins in zip(cs, inside) if not ins)
                    low_of[(round(a[0], 4), round(a[1], 4), round(b[0], 4), round(b[1], 4))] = max((c for c, ins in zip(cs, inside) if not ins), key=lambda c: T[c]['h'])
                    segs.append([a, b, order[k], lower])
            for n, k in enumerate(ks):
                p = polys.get(k)
                if p is None: continue
                for k2 in ks[n + 1:]:
                    if k2 in polys: p = p.difference(polys[k2])
                if not p.is_empty: floors[order[k]].append(p)

    # ---- decks: a bridge's floor laid over the grid's own at any angle ({kind: deck, terrace, at: [x, y] corners, way: the
    # unit vector over the water, half: [u along it, u to its side]}); the ground under it is taken out. why: code/2026-12-28-bridges-square-to-the-river ----
    spans = []
    for d in kind('deck'):
        tg = glyph_of.get(d['terrace'], d['terrace'])
        if tg not in T: err('deck', f"{label(d)}: there is no terrace {d['terrace']!r}", d['at'], [d['id']]); continue
        (x, y), (ux, uy), (hl, hw) = d['at'], d['way'], (v / G for v in d['half'])
        deck = Polygon([(x + ux * hl * a - uy * hw * b, y + uy * hl * a + ux * hw * b) for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1))])
        for ch in floors:   # (the water runs on under it, in two pieces so that its shore has a corner where the bank's has)
            floors[ch] = [q for p in floors[ch] for q in ([p.difference(deck)] + ([p.intersection(deck)] if T[ch]['mat'] == 'water' else []) if p.intersects(deck) else [p]) if not q.is_empty and q.area > 0]
        inner_ = deck.buffer(1e-6)
        segs = [s for s in segs if not inner_.contains(LineString([s[0], s[1]]))]
        floors[tg].append(deck); spans.append([x * G, y * G, ux, uy, *d['half']])

    on_seg = lambda pt, a, b: LineString([a, b]).distance(Point(pt)) < 1e-6
    ends_at = []     # vertices where a run must end in a newel

    # ---- flights: cut their heads out of the edge, check they land ----
    flights = []
    for f in kind('flight'):
        (ax, ay), (bx, by) = f['head']; mid = ((ax + bx) / 2, (ay + by) / 2)
        fr = flight_frame(f, rows, T)
        if fr is None or fr[0] == fr[1]:
            err('flight-head', f"{label(f)}: its head ({ax},{ay})-({bx},{by}) isn't along an edge between two terraces", mid, [f['id']]); continue
        top_g, bot_g, out = fr
        dx, dy = OUT[out]
        top, bot = T[top_g]['h'], T[bot_g]['h']
        if f.get('style') == 'ramp':     # a sloped road: its run from the drop and its gradient (rise over run)
            length = (top - bot) / f.get('gradient', RAMP_GRADE) / M_PER_U / G; n = 1
        else:
            n = round((top - bot) / RISE); length = n * GOING / G            # cells
        cut = [s for s in segs if s[2] == top_g and on_seg(s[0], (ax, ay), (bx, by)) and on_seg(s[1], (ax, ay), (bx, by))]
        width = math.hypot(bx - ax, by - ay)
        if abs(sum(math.hypot(s[1][0] - s[0][0], s[1][1] - s[0][1]) for s in cut) - width) > 1e-6:
            err('flight-head', f"{label(f)}: its head ({ax},{ay})-({bx},{by}) isn't all on {top_g!r}'s edge", mid, [f['id']]); continue
        for s in cut: segs.remove(s)
        ends_at += [(ax, ay), (bx, by)]

        # landings: one cell back from the head on the top terrace, one cell past the foot on the bottom
        def flat(x0, y0, x1, y1, ch, what):
            ok = all(rows[i][j] == ch for i in range(int(math.floor(min(y0, y1))), int(math.ceil(max(y0, y1))) + 1)
                     for j in range(int(math.floor(min(x0, x1))), int(math.ceil(max(x0, x1))) + 1) if 0 <= i <= ny and 0 <= j <= nx)
            if not ok: err('flight-landing', f"{label(f)}: its {what} isn't clear {ch!r} ground", ((x0 + x1) / 2, (y0 + y1) / 2), [f['id']])
        flat(ax - dx * 1.5, ay - dy * 1.5, bx - dx * 0.5, by - dy * 0.5, top_g, 'top landing')
        fx, fy = ax + dx * length, ay + dy * length
        flat(fx + dx * 0.5, fy + dy * 0.5, bx + dx * (length + f.get('landing', 1.5)), by + dy * (length + f.get('landing', 1.5)), bot_g, 'bottom landing')   # (`landing`: cells kept clear, less on a bench too shallow for it)
        flights.append(dict(f, name=label(f), top=top_g, bottom=bot_g, a=(ax, ay), b=(bx, by), dx=dx, dy=dy, length=length, n=n, top_h=top, bot_h=bot))

    # (slopes.py: where a generated land's shelves are joined by a slope)
    lie = Slopes(own_slopes, nx + 1, ny + 1) if own_slopes else None

    _grown = {}
    def grown(u):
        """A floor and a hair round it, to ask what stands on it (made once for each: a generated land has dozens of floors and thousands of plants)."""
        if id(u) not in _grown: _grown[id(u)] = (u, shapely.prepared.prep(u.buffer(1e-6)))
        return _grown[id(u)][1]

    # ---- curves: a terrace bulging past its grid edge along a circle ----
    sweeps = []
    for c in kind('curve'):
        tg = glyph_of.get(c['terrace'], c['terrace'])
        (cx, cy), r = c['centre'], c['r']; (ax, ay), (bx, by) = c['ends']; dx, dy = OUT[c['out']]
        cut = [s for s in segs if s[2] == tg and on_seg(s[0], (ax, ay), (bx, by)) and on_seg(s[1], (ax, ay), (bx, by))]
        if tg not in T or not cut or abs(sum(math.hypot(s[1][0] - s[0][0], s[1][1] - s[0][1]) for s in cut) - math.hypot(bx - ax, by - ay)) > 1e-6:
            err('curve-ends', f"{label(c)}: its ends aren't both on {tg!r}'s edge", (cx, cy), [c['id']]); continue
        lower = min(s[3] for s in cut)
        for s in cut: segs.remove(s)
        a0 = math.atan2(ay - cy, ax - cx); a1 = math.atan2(by - cy, bx - cx)
        mid = math.atan2(dy, dx)
        # go from a to b through the 'out' side
        da = (a1 - a0) % (2 * math.pi)
        if abs(((a0 + da / 2) - mid + math.pi) % (2 * math.pi) - math.pi) > math.pi / 2: da -= 2 * math.pi
        arclen = abs(da) * r * G
        k = max(1, round(arclen / 2.0))
        pts = [(cx + r * math.cos(a0 + da * t / k), cy + r * math.sin(a0 + da * t / k)) for t in range(k + 1)]
        floors[tg].append(Polygon(pts))
        for p, q in zip(pts, pts[1:]):
            s = [p, q, tg, lower]
            cross = (q[0] - p[0]) * (cy - p[1]) - (q[1] - p[1]) * (cx - p[0])
            if cross > 0: s[0], s[1] = q, p
            s.append(('sweep', c['id'])); sweeps.append(s)
        # the plaza under the bastion is covered: take it out of the lower floors
        bulge = Polygon(pts)
        for ch in floors:
            if ch != tg: floors[ch] = [p.difference(bulge) for p in floors[ch]]

    # ---- rounds: a true circle the grid's stepped edges stand in for; every edge along it is snapped onto the arc ----
    # {kind: round, centre, r, tol? (cells, default 0.75), terrace? (only its edges), from?/to? (degrees: 0 east, 90 south)}
    # Works whichever side is higher (convex or concave): the floors between the stepped edge and the arc change hands.
    from shapely.validation import make_valid
    from shapely.strtree import STRtree
    # lines: the same for a straight line at any angle ({kind: line, a: [x, y], b: [x, y], tol?, terrace?}), which the grid
    # can only draw as 45-degree zig-zags (pin p33: the middle terrace's radial end)
    rounds = kind('round') + kind('line')
    if rounds:   # every floor cell in one index: a round's pieces only touch the cells near its arc
        cells = [[g, f] for g in floors for f in floors[g]]
        tree = STRtree([f for _, f in cells])
    for rd in rounds:
        is_line = rd.get('kind') == 'line'
        tol = rd.get('tol', 0.75)
        only = glyph_of.get(rd.get('terrace'), rd.get('terrace'))
        if is_line:
            LA, LB = rd['a'], rd['b']; seg_ab = LineString([LA, LB]); cx, cy = (LA[0] + LB[0]) / 2, (LA[1] + LB[1]) / 2; r = 0
            ang_ok = lambda p: True
            near = lambda p: seg_ab.distance(Point(p)) <= tol
        else:
            (cx, cy), r = rd['centre'], rd['r']
            def ang_ok(p):
                if 'from' not in rd: return True
                a = math.degrees(math.atan2(p[1] - cy, p[0] - cx)) % 360; a0, a1 = rd['from'] % 360, rd['to'] % 360
                return (a0 <= a <= a1) if a0 <= a1 else (a >= a0 or a <= a1)
            near = lambda p: abs(math.hypot(p[0] - cx, p[1] - cy) - r) <= tol
        cand = [s for s in segs if (only is None or s[2] == only) and near(s[0]) and near(s[1]) and ang_ok(((s[0][0] + s[1][0]) / 2, (s[0][1] + s[1][1]) / 2))]
        if not cand:
            err('round', f"{label(rd)}: no edge lies along its {'line' if is_line else 'circle'}" + ('' if is_line else f" (centre {rd['centre']}, r {r})"), (cx, cy), [rd['id']], 'warning'); continue
        # chain them into runs, one per (upper terrace, lower height), in edge direction (higher side on the left)
        k4 = lambda p: (round(p[0], 4), round(p[1], 4))
        groups = {}
        for s in cand: groups.setdefault((s[2], s[3]), []).append(s)
        runs = []
        for (tg, lower), ss in groups.items():
            start = {k4(s[0]): s for s in ss}; ends = {k4(s[1]) for s in ss}
            used = set()
            for h0 in [s for s in ss if k4(s[0]) not in ends] or ss[:1]:
                if id(h0) in used: continue
                chain, s = [], h0
                while s is not None and id(s) not in used:
                    used.add(id(s)); chain.append(s); s = start.get(k4(s[1]))
                if len(chain) >= 3: runs.append((tg, lower, chain))      # a single step is fine as straight pieces
        # an end where only this circle's own edges meet goes on the circle too: a full circle's first point straight out, and
        # two grounds joining on the rim along their seam (a level edge, whose end moves with it). An end that any other
        # edge shares stays on the lattice, and so does a run too short to bend
        rim = {}
        if not is_line:
            at = lambda ss_: collections.Counter(k4(e) for s in ss_ for e in s[:2])
            own, every = at(s for _, _, chain in runs for s in chain), at(segs + sweeps)
            bent = {id(s) for _, _, chain in runs for s in chain}
            for p in sorted({k4(e) for _, _, chain in runs for e in (chain[0][0], chain[-1][1])}):
                seams = [s for s in segs if p in (k4(s[0]), k4(s[1])) and abs(T[s[2]]['h'] - s[3]) < 1e-6 and id(s) not in bent] if every[p] == 3 else []
                if own[p] != 2 or every[p] != 2 + len(seams): continue
                d = math.hypot(p[0] - cx, p[1] - cy)
                if not seams: rim[p] = (cx + (p[0] - cx) * r / d, cy + (p[1] - cy) * r / d); continue
                s = seams[0]; end = 0 if k4(s[0]) == p else 1; q = s[1 - end]
                L = math.hypot(p[0] - q[0], p[1] - q[1]); ux, uy = (p[0] - q[0]) / L, (p[1] - q[1]) / L
                b = ux * (p[0] - cx) + uy * (p[1] - cy); disc = b * b - d * d + r * r      # where the seam's line crosses the circle
                if disc < 0: continue
                t = min((-b - math.sqrt(disc), -b + math.sqrt(disc)), key=abs)
                if abs(t) > tol or L + t < 0.1: continue
                was = tuple(v for e in s[:2] for v in k4(e)); s[end] = rim[p] = (p[0] + ux * t, p[1] + uy * t)
                if was in low_of: low_of[tuple(v for e in s[:2] for v in k4(e))] = low_of[was]
        on_rim = lambda p: rim.get(k4(p), p)
        for tg, lower, chain in runs:
            pts = [chain[0][0]] + [c[1] for c in chain]
            for c in chain: segs.remove(c)
            # the arc through the run's angles, unwrapped along the chain
            angs = [math.atan2(p[1] - cy, p[0] - cx) for p in [on_rim(pts[0])] + pts[1:-1] + [on_rim(pts[-1])]]
            for i in range(1, len(angs)):
                while angs[i] - angs[i - 1] > math.pi: angs[i] -= 2 * math.pi
                while angs[i] - angs[i - 1] < -math.pi: angs[i] += 2 * math.pi
            a0, a1 = angs[0], angs[-1]
            if is_line:     # straight from the run's first point to its last
                (sx, sy), (ex, ey) = pts[0], pts[-1]
                mk = lambda k: [pts[0]] + [(sx + (ex - sx) * t / k, sy + (ey - sy) * t / k) for t in range(1, k)] + [pts[-1]]
                span = math.hypot(ex - sx, ey - sy)
            else:
                mk = lambda k: [on_rim(pts[0])] + [(cx + r * math.cos(a0 + (a1 - a0) * t / k), cy + r * math.sin(a0 + (a1 - a0) * t / k)) for t in range(1, k)] + [on_rim(pts[-1])]
                span = abs(a1 - a0) * r
            fits = lambda arc: all(1.4 <= math.hypot(b[0] - a[0], b[1] - a[1]) * G <= 2.6 for a, b in zip(arc, arc[1:]))
            k0 = max(1, round(span * G / 2.0))                       # sections of about 2 u; sweeps fit 1.4 to 2.6
            arc = next((mk(k) for k in sorted(range(max(1, k0 - 3), k0 + 4), key=lambda k: abs(k - k0)) if fits(mk(k))), mk(k0))
            # the ground between the stepped edge and the arc: on the higher side of the arc it's the upper terrace's
            z = make_valid(Polygon(pts + arc[::-1]))
            mid = len(arc) // 2; p, q = arc[mid - 1], arc[mid]
            ux, uy = q[0] - p[0], q[1] - p[1]
            up_inside = True if is_line else (ux * (cy - p[1]) - uy * (cx - p[0])) < 0      # the higher (left) side faces the centre
            lowg = [g for g in T if g != tg and abs(T[g]['h'] - lower) < 1e-6]      # (never the run's own terrace: at a seam both sides are at one height)
            for piece in [g for q_ in getattr(z, 'geoms', [z]) for g in getattr(q_, 'geoms', [q_])]:      # (a full circle's ring can come back as a MultiPolygon inside a collection)
                if piece.geom_type != 'Polygon' or piece.area < 1e-9: continue
                rp = piece.representative_point()
                if is_line:     # on the line's higher (left) side: the compiler's edges keep the upper side at cross <= 0
                    inside = ((pts[-1][0] - pts[0][0]) * (rp.y - pts[0][1]) - (pts[-1][1] - pts[0][1]) * (rp.x - pts[0][0])) < 0
                else:
                    inside = Point(cx, cy).distance(rp) < r
                pb = piece.buffer(0.05)
                near_i = [i for i in tree.query(pb) if cells[i][1].intersects(pb)]
                if inside == up_inside: to = tg
                else:
                    share = {g: sum(cells[i][1].intersection(pb).area for i in near_i if cells[i][0] == g) for g in lowg}
                    to = max(share, key=share.get) if share else None
                for i in near_i:
                    if cells[i][1].intersects(piece): cells[i][1] = cells[i][1].difference(piece)
                if to: cells.append([to, piece])     # not in the index: a later piece of the same arc never overlaps it
            lg = max(lowg, key=lambda g: sum(1 for c in chain if low_of.get((round(c[0][0], 4), round(c[0][1], 4), round(c[1][0], 4), round(c[1][1], 4))) == g)) if lowg else None
            for a, b in zip(arc, arc[1:]):
                if lg: low_of[(round(a[0], 4), round(a[1], 4), round(b[0], 4), round(b[1], 4))] = lg
                sweeps.append([a, b, tg, lower, ('sweep', rd['id'])])

    if rounds:
        floors = {g: [] for g in floors}
        for g, f in cells:
            if not f.is_empty: floors[g].append(f)

    # ---- edge treatment per segment ----
    def treat(s):
        up = T[s[2]]; drop = round(up['h'] - s[3], 6)   # (rounded: a scene raised by compose.py keeps a 0.3 m kerb a kerb)
        lo = T.get(low_of.get((round(s[0][0], 4), round(s[0][1], 4), round(s[1][0], 4), round(s[1][1], 4)), ''), {})
        if 0.3 < drop <= 1.0 and 'steps' in (up.get('edge'), lo.get('edge')) and up.get('walk', True) and lo.get('walk', True)                 and up.get('edge') != 'wall':
            return 'steps'                  # a short drop either side asks to step over: steps all along it
        if up.get('mat') == 'water' and lo.get('mat') == 'water': return 'open'    # water over lower water: a fall pours over it (falls, below)
        if up.get('edge') == 'steps' and drop > 1.0: return 'parapet'
        if up.get('edge') == 'wall': return 'wall'
        if drop < 0.01: return 'open'      # two levels at one height (woods beside a lawn): a seam, no edge piece
        if drop <= 0.3: return 'open' if up.get('flush') else 'kerb'   # (`flush`: a side road's mouth onto a road, no kerb across it)
        if up.get('edge') == 'open': return 'open'
        if drop > 1.0 and up.get('edge') != 'parapet':
            err('unguarded', f"{up.get('name', s[2])}: a {drop:.1f} m drop at ({s[0][0]:.1f},{s[0][1]:.1f}) with edge {up.get('edge')!r}: guard it (parapet) or mark it 'open'",
                s[0], [gid[s[2]]])
        return up.get('edge', 'retain')
    allsegs = segs + sweeps
    for s in allsegs: s.insert(4, treat(s))   # s = [a, b, terrace, lower, treatment, (('sweep', curve id))]
    # ---- path mouths (cells): short runs of kerb or seam between two walkable levels (see MOUTH_MAX) ----
    from shapely.ops import linemerge
    by_up = {}
    for s in allsegs:
        stair = s[4] == 'steps'   # a short run of steps along an edge is a way down, whatever it joins
        if not stair and (s[4] not in ('kerb', 'open') or T[s[2]]['h'] - s[3] > 0.3) or not T[s[2]].get('walk', True) or T[s[2]]['mat'] == 'water': continue
        lo = T.get(low_of.get((round(s[0][0], 4), round(s[0][1], 4), round(s[1][0], 4), round(s[1][1], 4)), ''), {})
        if not lo or not lo.get('walk', True) or lo.get('mat') == 'water': continue
        if not stair and (lo.get('mat') == T[s[2]]['mat'] or {lo.get('mat'), T[s[2]]['mat']} & set(LAWN_MATS)): continue   # (paving meeting paving: a lawn's edge is no mouth)
        by_up.setdefault((s[2], stair), []).append(LineString([s[0], s[1]]))
    mouths = []
    for ls in by_up.values():
        m_ = linemerge(ls) if len(ls) > 1 else ls[0]
        mouths += [ln.buffer(MOUTH_PAD) for ln in getattr(m_, 'geoms', [m_]) if 0 < ln.length <= MOUTH_MAX]

    portals, portal_walls = wall_portals(kind('portal'), allsegs, T, low_of, G, err, label)
    friezes, frieze_walls = wall_friezes(kind('frieze'), allsegs, T, portal_walls, G, err, label)

    # ---- runs and joints ----
    key = lambda p: (round(p[0], 4), round(p[1], 4))
    at_vertex = {}
    for s in allsegs:
        for end in (0, 1): at_vertex.setdefault((key(s[end]), s[4], s[2]), []).append((s, end))
    PIER_SET = 0.3     # u: how far a balustrade post stands in from the edge line (its face then sits at the wall's, the coping over it a little proud)
    joints = {}
    meets = {}   # every run touching a vertex, of any terrace: a run may end where another one goes on
    for s in allsegs:
        for end in (0, 1): meets[key(s[end])] = meets.get(key(s[end]), 0) + 1
    for (v, tr, ter), lst in at_vertex.items():
        if tr in ('kerb', 'open', 'steps'): continue
        dirs = []
        for s, end in lst:
            o = s[1 - end]; dirs.append(math.atan2(o[1] - v[1], o[0] - v[0]))
        dead = len(lst) == 1 and 0 < v[0] < nx and 0 < v[1] < ny
        if dead and meets.get(v, 0) < 2 and not any(key(e) == v for e in ends_at):
            err('run-end', f"an edge run of {ter!r} stops at ({v[0]},{v[1]}) with nothing to end on", v, [gid[ter]])
        if len(dirs) == 2: rot = math.atan2(math.sin(dirs[0]) + math.sin(dirs[1]), math.cos(dirs[0]) + math.cos(dirs[1]))
        else: rot = dirs[0]
        piece = {'wall': 'joint.pilaster', 'parapet': 'joint.newel' if len(lst) == 1 else 'joint.pier', 'retain': None}.get(tr)
        straight_on = len(dirs) == 2 and abs(abs(dirs[0] - dirs[1]) - math.pi) < 1e-3
        if tr == 'wall' and straight_on and (round(v[0]) + round(v[1])) % 2: piece = None   # a pilaster every other bay, and at every corner
        # where runs of two terraces meet, the post is the higher run's, so neither railing ends against a short post
        # (pin p25: a 6 m parapet started at the 5 m terrace's newel)
        if piece and (v not in joints or T[ter]['h'] > joints[v]['h']):
            joints[v] = dict(p=piece, x=v[0] * G, y=v[1] * G, h=T[ter]['h'], low=max(s[3] for s, _ in lst), rot=rot, src=gid[ter])
            if tr == 'parapet':
                # a post stands on the upper floor, set back so its face is flush with the wall: its centre lies PIER_SET u inside
                # each section's edge line (pin p35: piers hung half over the drop). The upper side of a section a->b is (dy, -dx).
                ups = []
                for s, end in lst:
                    ex, ey = s[1][0] - s[0][0], s[1][1] - s[0][1]; el = math.hypot(ex, ey) or 1
                    ups.append((ey / el, -ex / el))
                if len(ups) == 1 or abs(ups[0][0] * ups[1][1] - ups[0][1] * ups[1][0]) < 1e-3:
                    ox, oy = ups[0][0] * PIER_SET, ups[0][1] * PIER_SET
                else:      # on a bend: inside both lines by PIER_SET (o . n1 = o . n2 = PIER_SET)
                    (a1, b1), (a2, b2) = ups[0], ups[1]; det = a1 * b2 - a2 * b1
                    ox, oy = PIER_SET * (b2 - b1) / det, PIER_SET * (a1 - a2) / det
                    m = math.hypot(ox, oy)
                    if m > 3 * PIER_SET: ox, oy = ox * 3 * PIER_SET / m, oy * 3 * PIER_SET / m
                joints[v]['ox'], joints[v]['oy'] = round(ox, 4), round(oy, 4)
    # newels at flight heads that end a run
    for e in ends_at:
        v = key(e)
        if v in joints: joints[v]['p'] = 'joint.newel'

    # ---- arches: shapes the renderer builds to size and dresses in the painted stone, never fixed models ----
    def arches(allsegs, inst):
        """Bridges: a walkable level whose two parallel faces stand over the same water is crossing it, so the water runs
        on under an arch (arch.through, one arch per 6 m of span at most; the faces' sections there get v='bridge': only
        their coping and railing are drawn). Blind arches: tall walls that rise from ground no one walks (the sea) get a
        shallow arched recess over a bay of three sections, a plain section between bays (v='blind' with bay=3 on the middle, 'blind-side' either side)."""
        lowt = lambda s: low_of.get((round(s[0][0], 4), round(s[0][1], 4), round(s[1][0], 4), round(s[1][1], 4)))
        by_e = {tuple(i['e']): i for i in inst if 'e' in i}
        mid = lambda s: (round((s[0][0] + s[1][0]) / 2, 4), round((s[0][1] + s[1][1]) / 2, 4))
        out, k_sweep = [], {}
        # blind arches: a bay of three sections, the arch on the middle one (v='blind', bay=3) and its two neighbours
        # drawing their part of the front (v='blind-side'), so the arch is wide enough to reach down a tall wall
        ok = []
        for s in allsegs:
            it = by_e.get(mid(s))
            if not it or it.get('v') or it['p'] not in ('edge.retain.straight', 'edge.parapet.straight', 'sweep.retain', 'sweep.parapet'): continue
            lo = T.get(lowt(s), {}) if len(s) == 5 else {}
            drop = T[s[2]]['h'] - s[3]
            under = [t for t in T.values() if abs(t['h'] - s[3]) < 1e-6]
            if drop < 3.0 or any(t.get('walk', True) and t['mat'] not in ('water',) for t in ([lo] if lo else under)): continue
            ok.append(s)
        pk = lambda p: (round(p[0], 4), round(p[1], 4))
        at_end = {}
        for s in ok:
            for e in (0, 1): at_end.setdefault(pk(s[e]), []).append(s)
        def along(a, b):        # the same wall going on: same level, drop and treatment; on a curve, the same curve
            if a[2] != b[2] or abs(a[3] - b[3]) > 1e-6 or a[4] != b[4] or (len(a) > 5) != (len(b) > 5): return False
            if len(a) > 5: return a[5][1] == b[5][1]
            ua = (a[1][0] - a[0][0], a[1][1] - a[0][1]); ub = (b[1][0] - b[0][0], b[1][1] - b[0][1])
            return abs(ua[0] * ub[1] - ua[1] * ub[0]) < 1e-6          # straight on
        used = set()
        for s in ok:
            if id(s) in used: continue
            ends = [[o for o in at_end.get(pk(s[e]), []) if o is not s and along(s, o) and id(o) not in used] for e in (0, 1)]
            if len(ends[0]) != 1 or len(ends[1]) != 1: continue       # a neighbour at each end
            nb = [ends[0][0], ends[1][0]]
            for o in nb: used.add(id(o)); by_e[mid(o)]['v'] = 'blind-side'
            used.add(id(s)); it = by_e[mid(s)]; it['v'] = 'blind'; it['bay'] = 3
            # the sections either side of a bay are left plain: a bay, a pause, a bay
            for o in nb:
                for e in (0, 1):
                    for q in at_end.get(pk(o[e]), []):
                        if q is not o and q is not s and along(o, q): used.add(id(q))
        # bridges: straight faces of a walkable level over water, grouped into runs along one line
        runs = {}
        for s in allsegs:
            if len(s) > 5 or s[4] == 'open': continue
            up, lo = T[s[2]], T.get(lowt(s), {})
            if not up.get('walk', True) or lo.get('mat') != 'water': continue
            (ax, ay), (bx, by) = s[0], s[1]; L = math.hypot(bx - ax, by - ay); ux, uy = (bx - ax) / L, (by - ay) / L
            if (ux, uy) < (0, 0) or (abs(ux) < 1e-9 and uy < 0): ux, uy = -ux, -uy      # one sense per line
            ux, uy = round(ux, 6) + 0.0, round(uy, 6) + 0.0
            off = round(ax * uy - ay * ux, 4)                                           # which parallel line
            t0, t1 = sorted((ax * ux + ay * uy, bx * ux + by * uy))
            runs.setdefault((s[2], lowt(s), ux, uy, off), []).append((t0, t1, s))
        lines = {}
        for (ter, lg, ux, uy, off), segs_ in runs.items():
            segs_.sort(key=lambda r: r[0]); cur = None
            for t0, t1, s in segs_:
                if cur and t0 <= cur[1] + 1e-6: cur[1] = max(cur[1], t1); cur[2].append(s)
                else:
                    cur = [t0, t1, [s]]; lines.setdefault((ter, lg, ux, uy), []).append((off, cur))
        parts = {}
        def part(g, p):
            """which connected body of level g (corners, 4-neighbour) the corner nearest p is in"""
            if g not in parts:
                lab, n = {}, 0
                for y0, r in enumerate(rows):
                    for x0, c in enumerate(r):
                        if c != g or (x0, y0) in lab: continue
                        n += 1; stack = [(x0, y0)]; lab[(x0, y0)] = n
                        while stack:
                            x, y = stack.pop()
                            for q in ((x + 1, y), (x - 1, y), (x, y + 1), (x, y - 1)):
                                if q not in lab and 0 <= q[1] < len(rows) and 0 <= q[0] < len(rows[q[1]]) and rows[q[1]][q[0]] == g:
                                    lab[q] = n; stack.append(q)
                parts[g] = lab
            return parts[g].get((math.floor(p[0] + 0.5), math.floor(p[1] + 0.5)))
        seen = set()
        for (ter, lg, ux, uy), faces in lines.items():
            for i, (oa, ra) in enumerate(faces):
                for ob, rb in faces[i + 1:]:
                    d = abs(ob - oa); t0, t1 = max(ra[0], rb[0]), min(ra[1], rb[1])
                    if d < 0.5 or d > 6 or t1 - t0 < 0.99 or (id(ra), id(rb)) in seen: continue
                    seen.add((id(ra), id(rb)))
                    nx, ny = uy, -ux                       # the line's normal; off grows along it
                    if ob < oa: nx, ny = -nx, -ny
                    at = lambda t, o: (ux * t + uy * o, uy * t - ux * o)      # a point: t along the line, o across it
                    def glyph(t, o):
                        x, y = at(t, o); x, y = math.floor(x + 0.5), math.floor(y + 0.5)
                        return rows[y][x] if 0 <= y < len(rows) and 0 <= x < len(rows[y]) else None
                    # a crossing, not two banks facing over the water (the level itself lies between its faces) nor a
                    # pier (the water each side is one body already, round its end; under a bridge it is two)
                    lo_o, hi_o = min(oa, ob), max(oa, ob); tm = (t0 + t1) / 2
                    if glyph(tm, (oa + ob) / 2) != ter: continue
                    sides = [next((part(lg, at(tm, o)) for o in os_ if glyph(tm, o) == lg), None)
                             for os_ in ([lo_o - k for k in (0.5, 1.5, 2.5)], [hi_o + k for k in (0.5, 1.5, 2.5)])]
                    if None in sides or sides[0] == sides[1]: continue
                    px, py = at(t0, oa); qx, qy = at(t1, oa)                 # face A's start and end
                    up, lo = T[ter], T[lg]
                    span = (t1 - t0) * G; n = max(1, math.ceil(span / 6.0 - 1e-6))
                    # a crossing floored in grass reads as a field that happens to have water under it, not a bridge
                    # (why: code/2026-12-21-no-grass-bridges)
                    if up['mat'] in LAWN_MATS:
                        c = at(tm, (oa + ob) / 2)
                        err('grass-bridge', f"{up.get('name', ter)} at ({c[0]:.1f},{c[1]:.1f}): the bridge over {lo.get('name', lg)} is floored in {up['mat']}; "
                            f"paint its deck as a terrace of its own in a laid stone ({', '.join(LAID_STONE)}) or a deck of planks", c, [gid[ter]], 'warning')
                    if up['h'] - lo['h'] < 1.2:
                        err('arch-low', f"{up.get('name', ter)} crosses {lo.get('name', lg)} only {up['h'] - lo['h']:.2f} m above it: no room for an arch",
                            (px, py), [gid[ter]], 'warning')
                        continue
                    out.append(dict(p='arch.through', x=px * G, y=py * G, x2=qx * G, y2=qy * G, nx=nx, ny=ny, depth=d * G, n=n,
                                    h=up['h'], low=lo['h'], mat=lo['mat'], rot=math.atan2(uy, ux), len=span, src=gid[ter]))
                    for r in (ra, rb):
                        for s in r[2]:
                            m = mid(s); tm = m[0] * ux + m[1] * uy
                            if t0 - 1e-6 <= tm <= t1 + 1e-6 and by_e.get(m): by_e[m]['v'] = 'bridge'
        return out

    # ---- instances ----
    inst = []
    overrides = {key(o['at']): o for o in kind('edge')}
    used_over = set()
    for s in allsegs:
        (ax, ay), (bx, by), ter, lower, tr = s[:5]
        if tr == 'open': continue
        ln = math.hypot(bx - ax, by - ay)
        rot = math.atan2(by - ay, bx - ax)     # along the edge; the front (+n) is to its right (the lower side)
        mid = ((ax + bx) / 2, (ay + by) / 2)
        over = overrides.get(key(mid))
        src = gid[ter]
        if len(s) > 5: piece = f'sweep.{tr}'; src = s[5][1]
        else: piece = f"edge.{tr}.{'straight' if abs(ln - 1) < 1e-6 else 'chamfer'}"
        var = None
        if piece == 'edge.wall.straight':
            var = 'window' if (math.floor(mid[0]) + math.floor(mid[1])) % 2 == 0 else 'plain'     # by position, so an edit elsewhere never flips it
        # (no niche by rule: a plaque every few sections read as a repeat along a long wall; a scene asks for one where it
        # means something, by an edge override. why: code/2026-12-15-masonry-walls-by-rule)
        if over:
            used_over.add(over['id'])
            v = over.get('v', 'plain')
            if piece.startswith('edge.') and piece.endswith('.straight') and v in VARIANTS.get(tr, ()):
                if v == 'door': piece, var = 'edge.wall.door', None
                else: var = v
            else:
                err('edge-variant', f"{label(over)}: a {tr} section here can't be {v!r} (it can be {', '.join(VARIANTS.get(tr, ())) or 'nothing else'})",
                    mid, [over['id']], 'warning')
        it = dict(p=piece, x=ax * G, y=ay * G, x2=bx * G, y2=by * G, h=T[ter]['h'], low=lower, rot=rot, len=ln * G,
                  src=src, e=[round(mid[0], 4), round(mid[1], 4)])
        if tr == 'steps' and 'tread' in T[ter]: it['tread'] = T[ter]['tread']     # m: broader treads than the steps' own (kit-steps.ts STEP.tread)
        if var: it['v'] = var
        if over: it['o'] = over['id']
        inst.append(it)
    for o in kind('edge'):
        if o['id'] not in used_over: err('edge-missing', f"{label(o)}: no edge section at {o['at']}", o['at'], [o['id']], 'warning')
    inst += arches(allsegs, inst)

    # ---- falls: water pouring over an edge into lower water, drawn to size by the renderer (kit-fall.ts), never a model ----
    def falls(allsegs):
        """Wherever a level of water meets a lower level of water across an edge, the upper pours over it: one fall.curtain
        per unbroken run of that edge (pts: the lip, in u, the lower water on its right; h and low: the two waters). So a
        fall is painted, not placed: water at two heights side by side. A drop under FALL_MIN is a ripple, not a fall."""
        lowt = lambda s: low_of.get((round(s[0][0], 4), round(s[0][1], 4), round(s[1][0], 4), round(s[1][1], 4)))
        k4 = lambda p: (round(p[0], 4), round(p[1], 4))
        groups, out = {}, []
        for s in allsegs:
            up, lg = T[s[2]], lowt(s); lo = T.get(lg, {})
            if up.get('mat') != 'water' or lo.get('mat') != 'water' or up['h'] - lo['h'] < FALL_MIN: continue
            groups.setdefault((s[2], lg), []).append(s)
        for (ter, lg), ss in groups.items():
            start = {k4(s[0]): s for s in ss}; ends = {k4(s[1]) for s in ss}; used = set()
            for h0 in [s for s in ss if k4(s[0]) not in ends] or ss[:1]:
                chain, s = [], h0
                while s is not None and id(s) not in used:
                    used.add(id(s)); chain.append(s); s = start.get(k4(s[1]))
                if not chain: continue
                pts = [chain[0][0]] + [c[1] for c in chain]
                out.append(dict(p='fall.curtain', x=pts[0][0] * G, y=pts[0][1] * G, pts=[[round(x * G, 4), round(y * G, 4)] for x, y in pts],
                                h=T[ter]['h'], low=T[lg]['h'], rot=0, len=sum(math.hypot(b[0] - a[0], b[1] - a[1]) for a, b in zip(pts, pts[1:])) * G,
                                src=gid[ter]))
        return out
    inst += falls(allsegs)

    # ---- cliffs: an open edge dropping CLIFF_MIN or more (CUT_MIN on to a quarry's ground) is a cliff (over the sea, or inland onto lower ground), laid by the renderer (kit-cliff.ts)
    # from the cliff kit (Meshy, one sheet: runs, a fissured run, an outside corner, a buttress), scaled to its drop ----
    def cliffs(allsegs):
        """One cliff.face per unbroken run of open edge over water: pts (the top's line in u, the water on its right),
        h (the top) and low (the water). The flat rock side stays behind it, so a gap between pieces shows rock."""
        lowt = lambda s: low_of.get((round(s[0][0], 4), round(s[0][1], 4), round(s[1][0], 4), round(s[1][1], 4)))
        k4 = lambda p: (round(p[0], 4), round(p[1], 4))
        groups, out = {}, []
        for s in allsegs:
            up, lg = T[s[2]], lowt(s); lo = T.get(lg, {})
            if s[4] != 'open' or up.get('mat') == 'water' or not lo or lo.get('mat') == 'roof' or up['h'] - lo['h'] < (CUT_MIN if lo.get('worked') else lie.step - 0.1 if lie and lo.get('mat') != 'water' else CLIFF_MIN): continue   # (where shelves run into one another, an edge that is left is a cliff, however low)
            if lie and lie.joined((s[0][0] + s[1][0]) / 2, (s[0][1] + s[1][1]) / 2, up['h'], lo['h']): continue
            groups.setdefault((s[2], lg), []).append(s)
        for (ter, lg), ss in groups.items():
            start = {k4(s[0]): s for s in ss}; ends = {k4(s[1]) for s in ss}; used = set()
            for h0 in [s for s in ss if k4(s[0]) not in ends] + ss:
                if id(h0) in used: continue
                chain, s = [], h0
                while s is not None and id(s) not in used:
                    used.add(id(s)); chain.append(s); s = start.get(k4(s[1]))
                pts = [chain[0][0]] + [c[1] for c in chain]
                closed = k4(pts[0]) == k4(pts[-1])
                # over ground people walk on (a meadow, a road at the cliff's foot), the face stands mostly behind the edge,
                # under the upper floor, overlapping the walkable foot by about a u (CLIFF.inset); over the sea and its rocks it stands out in front
                inset = T[lg].get('mat') not in CLIFF_FOOT
                out.append(dict(p='cliff.face', x=pts[0][0] * G, y=pts[0][1] * G, pts=[[round(x * G, 4), round(y * G, 4)] for x, y in pts],
                                closed=closed, h=T[ter]['h'], low=T[lg]['h'], rot=0, src=gid[ter], **({'inset': 1} if inset else {}),
                                **({'cut': {'top': T[ter]['h'] if T[ter].get('worked') or T[ter]['h'] - T[lg]['h'] < CLIFF_MIN else round(max(T[lo]['h'] + CUT_SHARE * (T[ter]['h'] - T[lo]['h']) for t, lo in groups if t == ter and T[lo].get('worked')), 2),   # (one height all along a level's edge, or the rock over the lower cut shows through the higher one's back)
                                            'steps': T[lg].get('walk') is False}} if T[lg].get('worked') else {}),   # cut by people (kit-cut.ts): how high, and whether blocks may stand before it
                                **({T[lg]['banks']: 1} if T[lg].get('banks') in ('ravine', 'gully') else {})))   # rock leaning out over the water (kit-ravine.ts), or a narrow drop gone dark (kit-render.ts GULLY)
        return out
    inst += cliffs(allsegs)
    inst += list(joints.values())
    for f in flights:
        inst.append(dict(p='connector.flight', x=f['a'][0] * G, y=f['a'][1] * G, x2=f['b'][0] * G, y2=f['b'][1] * G,
                         dx=f['dx'], dy=f['dy'], len=f['length'] * G, n=f['n'], h=f['top_h'], low=f['bot_h'], rot=0, name=f['name'], src=f['id'],
                         **({'style': 'ramp', **({'bare': True} if f.get('bare') else {}), 'mat': f.get('mat') or (T[f['bottom']]['mat'] if T[f['bottom']]['mat'] in RAMP_PAVED else 'road')} if f.get('style') == 'ramp' else {'style': 'rock'} if f.get('style') == 'rock' else {})))   # (rock: steps cut into the rock, with no cheeks or balustrade); a ramp is paved as it says (`mat`), as the ground at its foot, or as a road

    # ---- vignettes: on flat ground, clear of flights and their landings ----
    fl_zones, fl_paths = [], []
    for f in flights:
        poly = Polygon([f['a'], f['b'], (f['b'][0] + f['dx'] * f['length'], f['b'][1] + f['dy'] * f['length']), (f['a'][0] + f['dx'] * f['length'], f['a'][1] + f['dy'] * f['length'])])
        fl_zones.append(poly.buffer(1.5, join_style='mitre'))   # the flight and a cell-and-a-half landing round it
        (ax, ay), (bx, by), dx, dy, L = f['a'], f['b'], f['dx'], f['dy'], f['length']
        fl_paths.append(Polygon([(ax - dx * 1.5, ay - dy * 1.5), (bx - dx * 1.5, by - dy * 1.5),
                                 (bx + dx * (L + 1.5), by + dy * (L + 1.5)), (ax + dx * (L + 1.5), ay + dy * (L + 1.5))]))   # its width only, landings ahead and behind
    # flights (with their cheek walls) never overlap each other
    bodies = []
    for f in flights:
        (ax, ay), (bx, by) = f['a'], f['b']; w = math.hypot(bx - ax, by - ay); ux, uy = (bx - ax) / w, (by - ay) / w
        c = 0.6 / G                                               # a cheek wall's width, in cells
        ox, oy = f['dx'] * f['length'], f['dy'] * f['length']
        p0, p1 = (ax - ux * c, ay - uy * c), (bx + ux * c, by + uy * c)
        bodies.append((f, Polygon([p0, p1, (p1[0] + ox, p1[1] + oy), (p0[0] + ox, p0[1] + oy)])))
    for i in range(len(bodies)):
        for j in range(i + 1, len(bodies)):
            ov = bodies[i][1].intersection(bodies[j][1])
            if ov.area > 1e-6:
                c = ov.centroid
                err('flight-overlap', f"{bodies[i][0]['name']} and {bodies[j][0]['name']} overlap (their steps or cheek walls)", (c.x, c.y),
                    [bodies[i][0]['id'], bodies[j][0]['id']])
    floor_u = {ch: unary_union(ps) for ch, ps in floors.items() if ps}
    # a flight's run-out: open, flat ground of its bottom terrace in front of its foot, its width and two cells deep.
    # Something there is legal but awkward (the user: 'more awkward than a hard block'), so it's a warning.
    for f, body in bodies:
        (ax, ay), (bx, by) = f['a'], f['b']; ox, oy = f['dx'] * f['length'], f['dy'] * f['length']
        run = Polygon([(ax + ox, ay + oy), (bx + ox, by + oy), (bx + ox + f['dx'] * 2, by + oy + f['dy'] * 2), (ax + ox + f['dx'] * 2, ay + oy + f['dy'] * 2)])
        rc = run.centroid
        ground = floor_u.get(f['bottom'])
        miss = run.difference(ground) if ground is not None else run
        if miss.area > 0.05 * run.area:
            err('flight-runout', f"{f['name']}: the ground in front of its foot isn't clear {f['bottom']!r} for two cells ({miss.area / run.area:.0%} is a wall, a drop or another level)",
                (rc.x, rc.y), [f['id']], 'warning')
        for f2, b2 in bodies:
            if f2 is not f and b2.intersection(run).area > 1e-6:
                err('flight-runout', f"{f['name']}: {f2['name']} is in front of its foot", (rc.x, rc.y), [f['id'], f2['id']], 'warning')

    # steps need room for their treads on the lower side (0.5 u of going for every 0.15 m of drop); squeezed between two
    # edges they turn into a jumble (the overlook, pin p24, 2026-11-24)
    low_u = {}
    step_ends = {}
    for s in allsegs:
        if s[4] == 'steps':
            for e in (s[0], s[1]): step_ends[key(e)] = step_ends.get(key(e), 0) + 1
    for s in allsegs:
        if s[4] != 'steps': continue
        (ax, ay), (bx, by) = s[0], s[1]; dx, dy = bx - ax, by - ay; L = math.hypot(dx, dy)
        if L <= 1.0 + 1e-6 and min(step_ends[key(s[0])], step_ends[key(s[1])]) < 2: continue   # a short piece ending a run: it turns the corner, its treads shared
        depth = (T[s[2]]['h'] - s[3]) / RISE * GOING / G * T[s[2]].get('tread', 0.3) / 0.3      # cells
        nx_, ny_ = -dy / L, dx / L                                                  # toward the lower side
        ux, uy = dx / L * 0.1 * L, dy / L * 0.1 * L                                  # trimmed at the ends: corners share their treads
        strip = Polygon([(ax + ux, ay + uy), (bx - ux, by - uy), (bx - ux + nx_ * depth, by - uy + ny_ * depth), (ax + ux + nx_ * depth, ay + uy + ny_ * depth)])
        if s[3] not in low_u: low_u[s[3]] = unary_union([u for c, u in floor_u.items() if abs(T[c]['h'] - s[3]) < 1e-6])
        miss = strip.difference(low_u[s[3]]).area
        if miss > 0.2 * strip.area:
            c = strip.centroid
            err('steps-runout', f"steps down from {T[s[2]].get('name', s[2])} at ({c.x:.1f},{c.y:.1f}) need {depth:.1f} cells of ground below for their treads; {miss / strip.area:.0%} of it isn't there",
                (c.x, c.y), [gid[s[2]]])

    for v in kind('vignette') + kind('setpiece'):       # a set piece is a vignette at the scale of a landmark: one model on a footprint
        pc = KIT['pieces'].get(v['piece'])
        if pc is None: err('piece', f"no piece {v['piece']!r} in kit.json", v['at'], [v['id']]); continue
        if pc.get('made'):
            # a greybox piece with a made piece to stand for it (kit.json 'made': vignette.lamp -> dress.lamp's iron post
            # and gilt lantern) ships as that piece, in every room (why: code/2026-12-16-greybox-lamps-made)
            mk = pc['made']; v = dict(v, piece=mk['piece'], parts=v.get('parts') or mk.get('parts')); pc = KIT['pieces'][mk['piece']]
        elif pc.get('class') == 'vignette':
            err('greybox', f"{v['piece']} at {v['at']}: a greybox stand-in ships as boxes; give it a made piece in kit.json ('made') or place a dress piece",
                v['at'], [v['id']], 'warning')
        sc = v.get('scale', 1)      # a placed set piece drawn larger or smaller than its kit.json size (the court's armillary and its dais)
        fw, fd = pc['footprint'][0] * sc, pc['footprint'][1] * sc; dx, dy = OUT[v.get('front', 'S')]
        scaled = {'scale': sc} if sc != 1 else {}
        hw, hd = (fw / 2 / G, fd / 2 / G) if dy else (fd / 2 / G, fw / 2 / G)
        box = Polygon([(v['at'][0] - hw, v['at'][1] - hd), (v['at'][0] + hw, v['at'][1] - hd), (v['at'][0] + hw, v['at'][1] + hd), (v['at'][0] - hw, v['at'][1] + hd)])
        if v.get('turn'):     # degrees past its front, clockwise on the map (the library faces the armillary, 2026-11-24)
            t = math.radians(v['turn']); c0, s0 = math.cos(t), math.sin(t); cx0, cy0 = v['at']
            box = Polygon([(cx0 + (px - cx0) * c0 - (py - cy0) * s0, cy0 + (px - cx0) * s0 + (py - cy0) * c0) for px, py in box.exterior.coords[:-1]])
            dx, dy = dx * c0 - dy * s0, dx * s0 + dy * c0
        if pc.get('shape') == 'round': box = Point(v['at']).buffer(hw * 0.98, 24)      # a round piece stands on its circle
        if pc.get('class') == 'decal':
            # a decal is a picture laid over whatever lies under its footprint, steps and all (the plaza's channels run up
            # its ring of steps); it needs no flat ground, only walkable ground under its centre, whose height it carries
            under = [ch for ch, u in floor_u.items() if grown(u).contains(Point(v['at'])) and T[ch].get('walk', True)]
            if not under: err('vignette-ground', f"{v['piece']} at {v['at']}: no walkable ground under its centre", v['at'], [v['id']]); continue
            inst.append(dict(p=v['piece'], x=v['at'][0] * G, y=v['at'][1] * G, h=T[under[0]]['h'], rot=math.atan2(dy, dx), src=v['id'], **scaled))
            continue
        on = [ch for ch, u in floor_u.items() if grown(u).contains(box)]
        if not on and v['kind'] == 'setpiece':     # a set piece's plinth takes up a kerb: ground within 0.35 m will do
            under = [ch for ch, u in floor_u.items() if u.intersection(box).area > 1e-6]
            hs = [T[ch]['h'] for ch in under]
            if under and max(hs) - min(hs) <= 0.35 and abs(unary_union([floor_u[c] for c in under]).intersection(box).area - box.area) < 1e-3:
                on = [max(under, key=lambda c: T[c]['h'])]
        if not on and lie and lie.whole(*box.bounds):     # on a slope over several shelves: it carries the height of the one under its centre, and is drawn as high as the ground lies there
            under = [ch for ch, u in floor_u.items() if u.intersects(box)]
            if abs(unary_union([floor_u[c] for c in under]).intersection(box).area - box.area) < 1e-3:
                on = [c for c in under if grown(floor_u[c]).contains(Point(v['at']))][:1]
        if not on:
            err('vignette-ground', f"{v['piece']} at {v['at']}: not wholly on one flat terrace" + (' (or ground within 0.35 m)' if v['kind'] == 'setpiece' else ''),
                v['at'], [v['id']]); continue
        zones = fl_paths if v['kind'] == 'setpiece' else fl_zones      # a set piece may flank a flight (gateway piers); never stand in its path
        if any(z.intersects(box) for z in zones): err('vignette-flight', f"{v['piece']} at {v['at']}: in a flight or its landing", v['at'], [v['id']])
        # a dress piece placed by hand names its parts (a banner's emblem); one that doesn't gets one of each, seeded by its
        # id (the infirmary's road lamps stood as bare stand-in poles: their parts were never picked)
        parts = v.get('parts') or ({k: __import__('random').Random(v['id'] + k).choice(o) for k, o in pc['parts'].items()} if pc.get('parts') else None)
        inst.append(dict(p=v['piece'], x=v['at'][0] * G, y=v['at'][1] * G, h=T[on[0]]['h'] + v.get('raise', 0), rot=math.atan2(dy, dx), src=v['id'],   # 'raise': m, lying on another piece
                         **({'parts': parts} if parts else {}), **scaled,
                         **({'roll': v['roll']} if v.get('roll') else {}),   # degrees: tipped toward its front
                         **({'live': True} if v.get('live') else {})))   # drawn by the game itself (a camp's fire: view3d/campfire.ts)

    # ---- loose pieces: set by hand to a height and a bearing of their own, over water or across an edge, where no floor
    # carries them. Drawn only unless `solid`: the ground under them says where bodies go. `low`: shots fly over a solid one. `live`: drawn by the game itself, which moves it.
    for v in kind('loose'):
        if v['piece'] not in KIT['pieces']: err('piece', f"no piece {v['piece']!r} in kit.json", v['at'], [v['id']]); continue
        inst.append(dict(p=v['piece'], x=v['at'][0] * G, y=v['at'][1] * G, h=v['h'], rot=round(math.radians(v.get('bearing', 90)), 4), src=v['id'],
                         **({} if v.get('solid') else {'up': LOOSE_UP}), **({'scale': v['scale']} if v.get('scale', 1) != 1 else {}), **({'live': True} if v.get('live') else {}), **({'low': True} if v.get('low') else {})))

    # ---- scatter: a level filled with pieces at a spacing (the woods' trees), jittered and seeded, so a scene always
    # gives the same woods: {kind: scatter, terrace, pieces: [...], spacing (u, default 7), margin (cells, default 1), seed,
    # jitter (of a step, default 0.4; 0.5 hides the grid), chance (each spot kept, default 1: below it, drifts with gaps)}
    import random

    def vary(piece, rng):
        """A piece's seeded variation (kit.json 'vary'): scale and tint, and one of each of its 'parts'."""
        pc_ = KIT['pieces'].get(piece, {}); v = pc_.get('vary', {}); out = {}
        if 'scale' in v: out['scale'] = round(rng.uniform(*v['scale']), 3)
        if v.get('tints'): out['tint'] = rng.choice(v['tints'])
        if pc_.get('parts'): out['parts'] = {k: rng.choice(opts) for k, opts in pc_['parts'].items()}
        return out

    # (a scattered shrub keeps out of a balustrade: rail-crowded below; why: code/2026-12-18-clear-of-the-rail)
    rails_s = [(LineString([(i['x'], i['y']), (i['x2'], i['y2'])]), i['h']) for i in inst if str(i['p']).startswith(PARAPETS) and 'x2' in i] if kind('scatter') else []
    roads = [(T[c_]['h'], u_) for c_, u_ in floor_u.items() if T[c_]['mat'] in RAMP_PAVED] if kind('scatter') else []
    # buildings first: scattered woods and dressing keep out of them, and dress dresses their arcades' fronts (along: arcade)
    b_inst, b_geo = buildings(kind('building'), floor_u, T, G, err, label)
    inside = [Polygon(v['poly']).buffer(0) for b in b_geo for v in b['volumes'] if v['role'] == 'block']
    for s_ in kind('scatter'):
        tg = glyph_of.get(s_.get('terrace'), s_.get('terrace'))
        ground = floor_u.get(tg)
        pieces = [p for p in s_.get('pieces', []) if p in KIT['pieces']]
        if ground is None or not pieces:
            err('scatter', f"{label(s_)}: no floor for {s_.get('terrace')!r} or no known pieces", None, [s_['id']], 'warning'); continue
        rng = random.Random(s_.get('seed', s_['id']))
        step = s_.get('spacing', 7.0) / G; inner = ground.buffer(-s_.get('margin', 1.0)); jit = s_.get('jitter', 0.4); keep = s_.get('chance', 1.0)
        off_ = unary_union([LineString(l) for l in s_['off']['lines']]).buffer(s_['off']['by'] / G) if s_.get('off', {}).get('lines') else None   # a road that runs on through it
        x0, y0, x1, y1 = ground.bounds; n = 0; trees_ = []
        yy = y0
        while yy <= y1 and n < 600:
            xx = x0
            while xx <= x1 and n < 600:
                px, py = xx + rng.uniform(-jit, jit) * step, yy + rng.uniform(-jit, jit) * step
                if inner.contains(Point(px, py)) and (keep >= 1 or rng.random() < keep):
                    pc_ = rng.choice(pieces)
                    # a grown tree keeps the planting recipe's room: its trunk at least 0.6 of the two crowns from every
                    # other tree of the scatter (crowns touch, never fuse), else the smallest tree there, else nothing
                    # (why: code/2026-12-17-scatter-grown-trees)
                    if tree_reach(pc_):
                        fit = lambda t: all(math.hypot(px * G - tx, py * G - ty) >= 0.6 * (tree_reach(t) + tr) for tx, ty, tr in trees_)
                        if not fit(pc_):
                            small = min((p for p in pieces if tree_reach(p)), key=tree_reach)
                            if not fit(small): xx += step; continue
                            pc_ = small
                        trees_.append((px * G, py * G, tree_reach(pc_)))
                    it_ = dict(p=pc_, x=px * G, y=py * G, h=T[tg]['h'], rot=rng.uniform(-math.pi, math.pi), src=s_['id'], **vary(pc_, rng))
                    clear_, _ = rail_foot(it_)
                    if clear_ is not None and any(abs(rh - it_['h']) <= 0.35 and clear_.intersects(rl) for rl, rh in rails_s): xx += step; continue
                    if in_a_building(it_, inside): xx += step; continue   # (its draws are spent too)
                    if off_ is not None and off_.contains(Point(px, py)): xx += step; continue
                    # a tree never stands where it hides a road from the camera: a shrub of the scatter instead, or nothing.
                    # (the tree's draws are spent all the same, so the rest of the scatter stands as it did)
                    hid = hidden_band(it_, G)
                    if hid is not None and any(rh <= it_['h'] + 0.35 and hid.intersects(u_) for rh, u_ in roads):
                        low = [p for p in pieces if not p.startswith('setpiece.tree-')]   # (an oak grows no crown here but is no shrub)
                        if not low: xx += step; continue
                        own = random.Random(f"{s_['id']}:{px:.3f}:{py:.3f}")
                        pc_ = own.choice(low)
                        it_ = dict(p=pc_, x=it_['x'], y=it_['y'], h=it_['h'], rot=it_['rot'], src=s_['id'], **vary(pc_, own))
                        if in_a_building(it_, inside): xx += step; continue   # (a shrub can be wider than the tree it replaces)
                    # swap: {piece: piece} inside swap_area [x0, y0, x1, y1]: a low tree for a tall one beside a fight, where
                    # the woods stand below the road and the rule above doesn't look (every other draw stays as it was)
                    if pc_ in s_.get('swap', {}) and s_['swap_area'][0] <= px <= s_['swap_area'][2] and s_['swap_area'][1] <= py <= s_['swap_area'][3]:
                        own = random.Random(f"{s_['id']}:{px:.3f}:{py:.3f}")
                        it_ = dict(p=s_['swap'][pc_], x=it_['x'], y=it_['y'], h=it_['h'], rot=it_['rot'], src=s_['id'], **vary(s_['swap'][pc_], own))
                        if in_a_building(it_, inside): xx += step; continue
                    inst.append(it_)
                    n += 1
                xx += step
            yy += step

    # ---- dress: a style's rules put small pieces on sockets, at places and along roads (kit.json 'styles';
    # docs/explorations/2026-11-24-dressing-variation.md): {kind: dress, style, seed, terrace? (only there), area? [x0, y0, x1, y1] (only inside)}
    walk_u = [(T[c_]['h'], affinity_scale(u_, G)) for c_, u_ in floor_u.items() if T[c_].get('walk', True) and T[c_]['mat'] != 'water' and not u_.is_empty]
    railed = unary_union([LineString([s[0], s[1]]) for s in allsegs if s[4] not in ('kerb', 'open', 'steps')])   # what a wizard can't step over
    ways = mouths + [LineString(e).buffer(WAY_PAD) for f in flights
                     for e in ((f['a'], f['b']), ((f['a'][0] + f['dx'] * f['length'], f['a'][1] + f['dy'] * f['length']), (f['b'][0] + f['dx'] * f['length'], f['b'][1] + f['dy'] * f['length'])))]
    for d_ in kind('dress'):
        style = KIT.get('styles', {}).get(d_.get('style'))
        if style and style.get('extends'):    # a style built on another: its rules after the other's
            base_ = KIT['styles'].get(style['extends'])
            style = dict(style, rules=(base_['rules'] if base_ else []) + style['rules'])
        if not style: err('dress', f"{label(d_)}: no style {d_.get('style')!r} in kit.json", None, [d_['id']], 'warning'); continue
        dseed = f"{d_['id']}:{d_.get('seed', '')}"
        def local(*key):
            """A stream of its own for each place a rule works (a wall run, a section, a marker, a piece's spot), so
            dressing added in one place never re-rolls another's (why: code/2026-12-17-killing-ground)."""
            return random.Random(':'.join([dseed, str(ri)] + [f'{k:.3f}' if isinstance(k, float) else str(k) for k in key]))
        ri = 0; rng = local()
        only_g = glyph_of.get(d_.get('terrace'), d_.get('terrace'))
        only = floor_u.get(only_g) if only_g else None
        if d_.get('area'):    # area: [x0, y0, x1, y1] (corners), a part of the map to dress on its own (a bay's cliffs)
            x0, y0, x1, y1 = d_['area']
            box_ = Polygon([(x0, y0), (x1, y0), (x1, y1), (x0, y1)])
            only = box_ if only is None else only.intersection(box_)
        def ok_at(px, py):    # in scope, clear of every flight's path, and out of the ways (path mouths, flight heads and feet)
            pt = Point(px, py)
            return (only is None or only.buffer(1e-6).contains(pt)) and not any(z.contains(pt) for z in fl_paths) and not any(z.contains(pt) for z in ways)
        solid = [Point(o['at']).buffer(KIT['pieces'][o['piece']]['footprint'][0] * o.get('scale', 1) / 2 / G) for o in kind('setpiece')
                 if o.get('piece') in KIT['pieces'] and KIT['pieces'][o['piece']].get('class') in ('setpiece', 'inlay')]   # (an inlay's channels take no planter)
        # never in a building: its walls, and an arcade's walk under its roof (a building is drawn after dressing's floor)
        solid += [Polygon([(p_[0] / G, p_[1] / G) for p_ in v['poly']]).buffer(0) for b in b_geo for v in b['volumes'] if v['role'] != 'above']
        def fits(pc_, px, py, h, post=False, rot=0.0):
            """A floor piece needs flat ground at its height under its whole footprint, clear of set pieces (no planter on a
            stoop's edge, pin-free fix 2026-11-24)."""
            fw = KIT['pieces'][pc_].get('footprint', [1, 1])[0] / 2 / G
            foot = Point(px, py).buffer(fw, 12)
            ground = [u for c_, u in floor_u.items() if abs(T[c_]['h'] - h) < 1e-6 and T[c_].get('walk', True)]
            if not (bool(ground) and unary_union(ground).buffer(1e-6).contains(foot) and not any(s.intersects(foot) for s in solid)): return False
            if pc_ not in HUNG and in_a_building(dict(p=pc_, x=px * G, y=py * G, rot=rot), inside): return False   # (the check below's own test)
            if pc_ not in STANDS:   # (a dress piece never closes a way: why: code/2026-12-17-pieces-in-the-way)
                sf = standing_foot(dict(p=pc_, x=px * G, y=py * G, rot=rot))
                if sf is not None and narrows(sf, h, walk_u): return False
            if not post: return True
            # a free-standing post (a road lamp) stands against a wall or parapet, or a wizard's width (PASS) clear of it:
            # never a gap a wizard snags in (benches and stores stand against what they face, by their own rules)
            gap = foot.distance(railed) * G if not railed.is_empty else 99.0
            return pc_ in STANDS or not (PINCH < gap < PASS)
        def put(pieces, px, py, h, rot, up=0.0, on_floor=False, post=False):
            r_ = local(float(px), float(py))
            pc_ = r_.choice(pieces)
            if on_floor and not fits(pc_, px, py, h, post, rot): return
            inst.append(dict(p=pc_, x=px * G, y=py * G, h=h, up=up, rot=rot, src=d_['id'], **vary(pc_, r_)))
        for ri, rule in enumerate(style['rules']):
            if 'on' in rule:      # sockets on joints, spread evenly: a joint is taken only if no taken one is within 'gap' u
                sock = KIT['pieces'][rule['on']].get('sockets', {}).get('cap', {})
                js = sorted((j for j in joints.values() if j['p'] == rule['on']), key=lambda j: (round(j['y'], 3), round(j['x'], 3)))
                gap = rule.get('gap', 0.0); taken = []
                for j in js:
                    if only is not None and not only.buffer(0.6).contains(Point(j['x'] / G, j['y'] / G)): continue
                    if any(math.hypot(j['x'] - t[0], j['y'] - t[1]) < gap for t in taken): continue
                    taken.append((j['x'], j['y']))
                    put(rule['put'], j['x'] / G, j['y'] / G, j['h'], j['rot'], sock.get('up', 0.0))
            elif rule.get('at') in ('flight-head', 'flight-foot'):
                for f in flights:
                    (ax, ay), (bx, by) = f['a'], f['b']; w = math.hypot(bx - ax, by - ay); ux, uy = (bx - ax) / w, (by - ay) / w
                    head = rule['at'] == 'flight-head'
                    back = -0.8 if head else f['length'] + 0.8
                    for (ex, ey), sgn in (((ax, ay), -1), ((bx, by), 1)):
                        px, py = ex + ux * sgn * 0.7 + f['dx'] * back, ey + uy * sgn * 0.7 + f['dy'] * back
                        if only is None or only.buffer(1e-6).contains(Point(px, py)):
                            put(rule['put'], px, py, f['top_h'] if head else f['bot_h'], math.atan2(f['dy'], f['dx']), on_floor=True)
            elif 'drape' in rule or 'grow' in rule:
                # vines on wall faces (docs/explorations/2026-11-24-dressing-variation.md, Vines). Painted pieces keep their
                # real size (kit.json size_m), so a tall wall gets more vine, never bigger leaves.
                # drape: a strip hung from the coping, cut to a share of the drop. grow: a seeded path that falls from
                # the coping with gravity, wanders and branches, on which the renderer stamps painted clusters.
                treat_ok = rule.get('drape') or rule.get('grow')
                niche_at = {tuple(i['e']) for i in inst if i.get('v') == 'niche' and 'e' in i}
                # a section another dress object already hung a vine on is theirs: two dressings over one wall (the
                # opening's wall foot and a place's own style) never stack two vines on a bay (why: code/2026-12-16-battery-dressed)
                k4s = lambda x, y, x2, y2: (round(x, 3), round(y, 3), round(x2, 3), round(y2, 3))
                vined = {k4s(i['x'], i['y'], i['x2'], i['y2']) for i in inst if i['p'].startswith('vine.') and i.get('src') != d_['id']}
                def usable(s):
                    if s[4] not in treat_ok or T[s[2]]['h'] - s[3] < rule.get('min_drop', 1.0): return False
                    if k4s(s[0][0] * G, s[0][1] * G, s[1][0] * G, s[1][1] * G) in vined: return False
                    mid = (round((s[0][0] + s[1][0]) / 2, 4), round((s[0][1] + s[1][1]) / 2, 4))
                    if mid in niche_at: return False
                    if any(math.hypot(mid[0] * G - p['x'], mid[1] * G - p['y']) * 0.6 < PORTAL_CLEAR for p in portals): return False   # nor over a portal's carving
                    if id(s) in frieze_walls: return False   # nor over a frieze
                    if any(z.intersects(LineString([s[0], s[1]]).buffer(0.3)) for z in fl_zones): return False   # never over a flight
                    return only is None or ok_at(*mid)
                # runs: consecutive usable sections of one wall (same level, same drop), in order along the wall
                k4_ = lambda p: (round(p[0], 4), round(p[1], 4))
                cand = [s for s in allsegs if usable(s)]
                nxt = {}
                for s in cand: nxt[(k4_(s[0]), s[2], s[3])] = s
                has_prev = {(k4_(s[1]), s[2], s[3]) for s in cand}
                runs, seen_ = [], set()
                for s in sorted(cand, key=lambda s: (k4_(s[0]), s[2])):
                    if id(s) in seen_ or (k4_(s[0]), s[2], s[3]) in has_prev and nxt.get((k4_(s[0]), s[2], s[3])) is not s: continue
                    run, cur = [], s
                    while cur is not None and id(cur) not in seen_:
                        seen_.add(id(cur)); run.append(cur); cur = nxt.get((k4_(cur[1]), cur[2], cur[3]))
                    runs.append(run)
                for s in cand:
                    if id(s) not in seen_: seen_.add(id(s)); runs.append([s])
                lens = lambda s: math.hypot(s[1][0] - s[0][0], s[1][1] - s[0][1]) * G * 0.6      # m
                # a vine over a parapet hangs from under its balustrade: no crown or root clump on the top, where they'd
                # grow up through the balusters (kit-render.ts vinePiece; why: code/2026-12-18-clear-of-the-rail)
                rail_ = lambda s: {'rail': 1} if s[4] == 'parapet' else {}
                for run in runs:
                    rng = local(*map(float, run[0][0]), *map(float, run[0][1]))
                    drop = T[run[0][2]]['h'] - run[0][3]
                    i0 = 0
                    while i0 < len(run):
                        # a clump: 1 to 4 sections in a row, then a gap; how often depends on the chance
                        span = rng.randint(1, rule.get('span', 4)); clump = run[i0:i0 + span]; i0 += span + rng.randint(1, 3)
                        if rng.random() > rule.get('chance', 0.3): continue
                        pc_ = rng.choice(rule['put']); v_ = vary(pc_, rng)
                        if 'drape' in rule:     # one strip across the clump: the same length, the painting continuing section to section
                            tall = KIT['pieces'][pc_].get('size_m', [1, 3])[1]
                            ln = round(min(drop * rng.uniform(*rule.get('share', [0.3, 0.85])), tall * rng.uniform(0.7, 1.0)), 2)
                            flip = rng.random() < 0.5; acc = rng.random()
                            for n_, s in enumerate(clump):
                                inst.append(dict(p=pc_, x=s[0][0] * G, y=s[0][1] * G, x2=s[1][0] * G, y2=s[1][1] * G, h=T[s[2]]['h'],
                                                 low=s[3], src=d_['id'], len=ln, flip=flip, offset=round(acc % 1, 3),
                                                 fade_l=n_ == 0, fade_r=n_ == len(clump) - 1, **rail_(s), **v_))
                                acc += lens(s) / KIT['pieces'][pc_].get('size_m', [1, 3])[0]
                        else:     # grown vines: paths along the whole clump, in metres from its first section's start
                            total = sum(lens(s) for s in clump); paths = []
                            for _ in range(rng.randint(2, rule.get('branches', 3))):
                                sx, z = rng.uniform(0.1, 0.9) * total, 0.0; pts = [[round(sx, 2), 0.0]]
                                target = drop * rng.uniform(*rule.get('share', [0.4, 1.0])); drift = rng.uniform(-0.4, 0.4)
                                while z < target and len(pts) < 80:
                                    step = rng.uniform(0.15, 0.3); z += step
                                    drift = max(-0.8, min(0.8, drift + rng.uniform(-0.2, 0.2)))
                                    sx = max(0.05, min(total - 0.05, sx + drift * step))
                                    pts.append([round(sx, 2), round(min(z, drop - 0.05), 2)])
                                paths.append(pts)
                            # each section carries the stretch of the paths over it, in its own metres (the renderer
                            # stamps per section, so curved walls bend the vine with them)
                            at = 0.0
                            for s in clump:
                                L = lens(s); mine = []
                                for pts in paths:
                                    seg = [[round(p[0] - at, 2), p[1]] for p in pts if at - 0.2 <= p[0] <= at + L + 0.2]
                                    if len(seg) >= 2: mine.append(seg)
                                if mine:
                                    inst.append(dict(p=pc_, x=s[0][0] * G, y=s[0][1] * G, x2=s[1][0] * G, y2=s[1][1] * G, h=T[s[2]]['h'],
                                                     low=s[3], src=d_['id'], paths=mine, **rail_(s), **v_))
                                at += L
            elif rule.get('along') == 'foot':    # planting against a wall's foot: tufts, flowers, small shrubs on the ground below
                # {along: foot, edges: [edge kinds], min_drop (m), spacing (u), chance, inset (cells out from the face),
                # mats: [lower floor mats]}: along each section, points spacing apart (jittered), each kept by chance
                on_ = rule.get('edges', ['retain', 'parapet']); step = rule.get('spacing', 3.0) / G; mats = rule.get('mats')
                for s in allsegs:
                    if s[4] not in on_ or T[s[2]]['h'] - s[3] < rule.get('min_drop', 1.0): continue
                    lg = low_of.get((round(s[0][0], 4), round(s[0][1], 4), round(s[1][0], 4), round(s[1][1], 4)))
                    if mats and T.get(lg, {}).get('mat') not in mats: continue
                    (ax, ay), (bx, by) = s[0], s[1]; L = math.hypot(bx - ax, by - ay)
                    if L < 1e-6: continue
                    ux, uy = (bx - ax) / L, (by - ay) / L; nx_, ny_ = -uy, ux          # toward the lower floor
                    rng = local(float(ax), float(ay), float(bx), float(by))
                    t = rng.uniform(0, step)
                    while t < L:
                        if rng.random() < rule.get('chance', 0.5):
                            out = rule.get('inset', 0.35) * rng.uniform(0.8, 1.3)
                            px, py = ax + ux * t + nx_ * out, ay + uy * t + ny_ * out
                            # (low planting, walked through: only the point need be on walkable ground at the foot, clear of set pieces)
                            g_ = [u for c_, u in floor_u.items() if abs(T[c_]['h'] - s[3]) < 1e-6 and T[c_].get('walk', True)]
                            pt_ = Point(px, py)
                            if ok_at(px, py) and any(grown(u).contains(pt_) for u in g_) and not any(z.contains(pt_) for z in solid):
                                put(rule['put'], px, py, s[3], rng.uniform(0, 2 * math.pi))
                                inst[-1]['scale'] = round(inst[-1].get('scale', 1.0) * rule.get('scale', 1.0), 3)
                        t += step * rng.uniform(0.7, 1.3)
            elif rule.get('along') == 'inner-foot':    # an open paved square's margins: clumps of stores against its walls
                # {along: inner-foot, edges: [edge kinds], sides: [lower/upper], min_drop (m), mats: [floor mats], spacing (u
                # between clumps), chance, clump: [min, max], tall: [...], low: [...], upper: [...] (or put: [...])}: on the lower floor at a wall's foot, a clump of pieces side
                # by side along the face, backs to it, every 'spacing' u by chance; never in the walked middle (each piece
                # within 0.3 u of the face plus its own depth), and clear of markers (doors, circles, seams), glyph lines,
                # flights and their landings, set pieces and what this rule already laid (why: code/2026-12-17-square-margins)
                on_ = rule.get('edges', ['retain', 'parapet']); mats = rule.get('mats'); step = rule.get('spacing', 10.0) / G
                lo_n, hi_n = rule.get('clump', [2, 3])
                keep_out = [Point(o['at']).buffer((2.0 if o.get('tag') == 'circle' else 1.5) / G) for o in kind('marker') if o.get('at')]
                keep_out += [LineString(o['pts']).buffer(1.2 / G) for o in kind('glyph') if len(o.get('pts', [])) >= 2]
                keep_out += [Point(o['at']).buffer(KIT['pieces'][o['piece']]['footprint'][0] * o.get('scale', 1) / 2 / G + 0.4 / G)
                             for o in kind('vignette') if o.get('piece') in KIT['pieces']]
                keep_out += [Point(i['x'] / G, i['y'] / G).buffer(max(KIT['pieces'][i['p']].get('footprint', [1, 1])) / 2 / G)
                             for i in inst if i['p'].startswith('dress.') and i['p'] in KIT['pieces']]     # (benches, planters laid before)
                laid = []
                k4_ = lambda p: (round(p[0], 4), round(p[1], 4))
                cand = []
                sides = rule.get('sides', ['lower'])
                for s in allsegs:
                    if s[4] not in on_ or T[s[2]]['h'] - s[3] < rule.get('min_drop', 1.0): continue
                    if math.hypot(s[1][0] - s[0][0], s[1][1] - s[0][1]) < 1e-6: continue
                    lg = low_of.get((round(s[0][0], 4), round(s[0][1], 4), round(s[1][0], 4), round(s[1][1], 4)))
                    # lower: at a wall face's foot; upper: against a parapet's inner side, on the floor it guards
                    if 'lower' in sides and (not mats or T.get(lg, {}).get('mat') in mats): cand.append(s)
                    if 'upper' in sides and s[4] == 'parapet' and (not mats or T[s[2]].get('mat') in mats):
                        cand.append((s[1], s[0], s[2], T[s[2]]['h'], s[4], 'upper'))   # reversed: its 'lower' side is now the upper floor
                clear = rule.get('clear', 3.0) / G     # the walked middle: this much floor left beyond a piece
                # runs: the sections of one wall face end to end (same upper floor, same foot), walked as one line
                nxt = {(k4_(s[0]), s[2], s[3]): s for s in cand}
                has_prev = {(k4_(s[1]), s[2], s[3]) for s in cand}
                runs, seen_ = [], set()
                for s0 in sorted(cand, key=lambda s: (k4_(s[0]), s[2])):
                    if id(s0) in seen_ or (k4_(s0[0]), s0[2], s0[3]) in has_prev: continue
                    run, cur = [], s0
                    while cur is not None and id(cur) not in seen_:
                        seen_.add(id(cur)); run.append(cur); cur = nxt.get((k4_(cur[1]), cur[2], cur[3]))
                    runs.append(run)
                runs += [[s] for s in cand if id(s) not in seen_]     # (closed loops: each section its own run)
                for run in runs:
                    rng = local(*map(float, run[0][0]), *map(float, run[0][1]))
                    line = LineString([run[0][0]] + [s[1] for s in run]); L = line.length; h0 = run[0][3]
                    def frame(d):     # a point on the face and its along/out directions there
                        d = max(0.0, min(L, d)); acc = 0.0
                        for s in run:
                            l_ = math.hypot(s[1][0] - s[0][0], s[1][1] - s[0][1])
                            if acc + l_ >= d or s is run[-1]:
                                ux, uy = (s[1][0] - s[0][0]) / l_, (s[1][1] - s[0][1]) / l_; f = d - acc
                                return s[0][0] + ux * f, s[0][1] + uy * f, ux, uy, -uy, ux     # -uy, ux: toward the lower floor
                            acc += l_
                    t = rng.uniform(0, step)
                    while t < L:
                        if rng.random() < rule.get('chance', 0.5):
                            along = t; clump = []
                            # one tall piece (stacked crates) among low ones (barrel, bucket, coil); against a parapet,
                            # whose floor the camera looks across, low pieces and benches only (`upper`)
                            n_ = rng.randint(lo_n, hi_n)
                            if run[0][5:]: seq = [rng.choice(rule.get('upper', rule.get('low', rule.get('put')))) for _ in range(n_)]
                            elif rule.get('tall'):
                                seq = [rng.choice(rule['tall'])] + [rng.choice(rule['low']) for _ in range(n_ - 1)]     # (the tall one first: it needs the room)
                            else: seq = [rng.choice(rule['put']) for _ in range(n_)]
                            tries, tried = 0, set()
                            while seq:
                                pc_ = seq[0]
                                fw, fd = KIT['pieces'][pc_].get('footprint', [1, 1])
                                hw, hd = fw / 2 / G, fd / 2 / G
                                if along + 2 * hw > L: break
                                fx, fy, ux, uy, nx_, ny_ = frame(along + hw)
                                out = (0.6 if run[0][5:] else 0.15) / G + hd     # (a parapet stands on its floor's edge)
                                px, py = fx + nx_ * out, fy + ny_ * out
                                foot = Polygon([(px + ux * a + nx_ * b, py + uy * a + ny_ * b) for a, b in ((-hw, -hd), (hw, -hd), (hw, hd), (-hw, hd))])
                                bx_, by_ = px + nx_ * (hd + clear), py + ny_ * (hd + clear)
                                room_ = any(abs(T[c_]['h'] - h0) < 1e-6 and grown(u).contains(Point(bx_, by_)) for c_, u in floor_u.items())
                                if (room_ and ok_at(px, py) and fits(pc_, px, py, h0) and not any(z.intersects(foot) for z in keep_out)
                                        and not any(z.intersects(foot) for z in fl_zones) and not any(z.intersects(foot) for z in laid)):
                                    v_ = vary(pc_, rng)
                                    inst.append(dict(p=pc_, x=px * G, y=py * G, h=h0, up=0.0, rot=math.atan2(ny_, nx_) + rng.uniform(-0.3, 0.3),
                                                     src=d_['id'], **v_))
                                    clump.append(foot); seq.pop(0); tries = 0
                                    # the next piece touches or overlaps this one in plan: a clump, not evenly spaced singles
                                    along += 2 * hw - rng.uniform(0.05, 0.3) / G
                                elif tries < 3 and not clump:     # (not clear here: the clump's first piece edges on along the wall)
                                    tries += 1; along += 0.5 / G
                                elif not clump and pc_ in rule.get('tall', ()) and [o for o in rule['tall'] if o not in tried | {pc_}]:
                                    tried.add(pc_); seq[0] = next(o for o in rule['tall'] if o not in tried); tries = 0; along -= 1.5 / G   # (a smaller tall one)
                                else: seq.pop(0); tries = 0
                            if len(clump) < 2: del inst[len(inst) - len(clump):]; clump = []     # a clump or nothing: never a lone piece
                            laid += [f.buffer(0.3 / G) for f in clump]
                            t = max(t, along)
                        t += step * rng.uniform(0.7, 1.3)
            elif 'lanes' in rule:     # worn lanes trodden from markers (a treeline's gaps) to the nearest higher ground (a wall)
                # {lanes: <marker tag>, w: [min, max] u wide, wander (cells), step (cells), stop (u), clear?: <marker tag>,
                # clear_piece?: the piece drawn at those markers (its footprint)}: one ground.wear per
                # marker in a slow S, its width wandering, thinning out short of the wall (no apron there)
                # (why: code/2026-12-17-killing-ground)
                from shapely.ops import nearest_points
                clear_lines, clear_r = [], 0.0     # the markers to keep clear of, in lines (each within 1.5 cells of the next)
                if rule.get('clear'):
                    pc_ = KIT['pieces'].get(rule.get('clear_piece', ''), {}); clear_r = max(pc_.get('footprint', [1.0]) or [1.0]) / 2 / G
                    for o in sorted((o for o in kind('marker') if o.get('tag') == rule['clear'] and o.get('at')), key=lambda o: (o['at'][1], o['at'][0])):
                        near = next((l_ for l_ in clear_lines if any(math.dist(o['at'], q) < 1.5 for q in l_)), None)
                        if near is None: clear_lines.append([tuple(o['at'])])
                        else: near.append(tuple(o['at']))
                for o in kind('marker'):
                    if o.get('tag') != rule['lanes'] or not o.get('at') or not ok_at(*o['at']): continue    # (only the dress object's terrace/area)
                    rng = local(str(o.get('id')))
                    a = Point(o['at']); base_h = sorted(T[c_]['h'] for c_, u in floor_u.items() if grown(u).contains(a))
                    if not base_h: continue
                    higher = [u for c_, u in floor_u.items() if T[c_]['h'] > base_h[0] + 0.5]
                    if not higher: continue
                    b = nearest_points(a, unary_union(higher))[1]
                    L = a.distance(b)
                    if L < 1e-6: continue          # a marker on the higher ground's edge: nowhere to run
                    ux, uy = (b.x - a.x) / L, (b.y - a.y) / L
                    stop = rule.get('stop', 1.2) / G                   # it fades out this far short of the wall
                    n = max(4, int((L - stop) / rule.get('step', 1.0)))
                    amp = rule.get('wander', 1.2) * rng.uniform(0.6, 1.0); ph = rng.uniform(0, 2 * math.pi)
                    bends = rng.uniform(0.8, 1.3)                       # a slow S: about one bend each way along the lane
                    w0, w1 = rule.get('w', [1.6, 2.8]); wk = rng.uniform(w0, w1); pts, ws = [], []
                    sides_ = [amp * math.sin(ph + k / n * bends * 2 * math.pi) * math.sin(math.pi * min(0.5, k / n * 1.6)) for k in range(n + 1)]
                    # clear: the lane bends round each line of these markers (the barricades drawn at the battery's
                    # stakes) through the nearer end, rather than running under it
                    for line_ in clear_lines:
                        ts = [(mx - a.x) * ux + (my - a.y) * uy for mx, my in line_]; ss = [-(mx - a.x) * uy + (my - a.y) * ux for mx, my in line_]
                        tc = sum(ts) / len(ts)
                        if not -2 < tc < L + 2: continue
                        kc_ = min(range(n + 1), key=lambda k: abs(k / n * (L - stop) - tc)); sc_ = sides_[kc_]
                        pad = w1 / 2 / G + clear_r + 0.6
                        lo_, hi_ = min(ss) - pad, max(ss) + pad
                        if not lo_ < sc_ < hi_: continue
                        d = hi_ - sc_ if hi_ - sc_ < sc_ - lo_ else lo_ - sc_
                        sides_ = [sv + d * math.exp(-((k / n * (L - stop) - tc) / 3.0) ** 2) for k, sv in enumerate(sides_)]
                    for k in range(n + 1):
                        f = k / n; along = f * (L - stop)
                        side = sides_[k]
                        pts.append([round((a.x + ux * along - uy * side) * G, 3), round((a.y + uy * along + ux * side) * G, 3)])
                        wk = min(w1, max(w0, wk + rng.uniform(-0.35, 0.35)))      # its width wanders between w0 and w1
                        ws.append(round(wk * (1.0 if f < 0.7 else max(0.25, 1 - (f - 0.7) / 0.3 * 0.75)), 2))   # thinning out to its end
                    inst.append({'p': 'ground.wear', 'x': pts[0][0], 'y': pts[0][1], 'h': 0.0, 'rot': 0.0, 'pts': pts,
                                 'w': max(ws), 'ws': ws, 'apron': [True, False], 'src': d_['id']})
            elif rule.get('along') == 'road':    # kerbs between a pavement and a road: lamps on the pavement side
                step = rule.get('spacing', 9) / G; inset = rule.get('inset', 0.6); acc = step / 2
                for s in allsegs:
                    if s[4] != 'kerb': continue
                    lo = T.get(low_of.get((round(s[0][0], 4), round(s[0][1], 4), round(s[1][0], 4), round(s[1][1], 4)), ''), {})
                    if lo.get('mat') != 'road' or T[s[2]].get('mat') == 'road': continue
                    (ax, ay), (bx, by) = s[0], s[1]; L = math.hypot(bx - ax, by - ay)
                    if L < 1e-6: continue
                    nx_, ny_ = (by - ay) / L, -(bx - ax) / L          # toward the upper (pavement) side
                    t = acc
                    while t < L:
                        px, py = ax + (bx - ax) * t / L + nx_ * inset, ay + (by - ay) * t / L + ny_ * inset
                        if ok_at(px, py) and lit(px, py): put(rule['put'], px, py, T[s[2]]['h'], math.atan2(-ny_, -nx_), on_floor=True, post=True)
                        t += step
                    acc = t - L
            elif rule.get('along') == 'view':    # benches behind a parapet over a drop, facing out over it
                # {along: view, edges: [edge kinds], min_drop (m), spacing (u), inset (cells), min_run (cells)}: one per
                # 'spacing' along each straight run long enough to hold it, centred on the run, clear of flights
                on_ = rule.get('edges', ['parapet']); step = rule.get('spacing', 20) / G; inset = rule.get('inset', 1.0)
                taken = []
                # never on a bridge: its deck is the way across, and a seat there sits against the rail in the walkers'
                # path (why: code/2026-12-18-clear-of-the-rail)
                on_bridge = bridge_rails(inst)
                rail_segs = [(LineString([(r[0][0] * G, r[0][1] * G), (r[1][0] * G, r[1][1] * G)]), T[r[2]]['h'],
                              (round((r[0][0] + r[1][0]) / 2 * G, 3), round((r[0][1] + r[1][1]) / 2 * G, 3)) in on_bridge) for r in allsegs if r[4] == 'parapet']
                for s in allsegs:
                    if s[4] not in on_ or T[s[2]]['h'] - s[3] < rule.get('min_drop', 2.0) or not T[s[2]].get('walk', True): continue
                    if (round((s[0][0] + s[1][0]) / 2 * G, 3), round((s[0][1] + s[1][1]) / 2 * G, 3)) in on_bridge: continue
                    (ax, ay), (bx, by) = s[0], s[1]; L = math.hypot(bx - ax, by - ay)
                    if L < rule.get('min_run', 0.9): continue
                    nx_, ny_ = (by - ay) / L, -(bx - ax) / L          # toward the upper (walkable) side
                    px, py = (ax + bx) / 2 + nx_ * inset, (ay + by) / 2 + ny_ * inset
                    if any(math.hypot(px - tx, py - ty) < step for tx, ty in taken) or not ok_at(px, py): continue
                    if any(z.contains(Point(px, py)) for z in fl_zones): continue
                    n0 = len(inst)
                    put(rule['put'], px, py, T[s[2]]['h'], math.atan2(-ny_, -nx_), on_floor=True)
                    if len(inst) > n0:
                        # (in a corner, clear of the other rail too, and off a bridge's rail round the corner: rail-crowded below)
                        clear_, _ = rail_foot(inst[-1]); near_ = clear_.buffer(BRIDGE_SEAT_U - RAIL_U) if clear_ is not None else None
                        if clear_ is not None and any(abs(rh - inst[-1].get('h', 0)) <= 0.35 and (near_ if rb else clear_).intersects(rl) for rl, rh, rb in rail_segs):
                            del inst[n0:]; continue
                        taken.append((px, py))
            elif rule.get('at') == 'flight-cheek':    # a wide flight: urns along its cheeks, lamps flanking its head and foot
                # {at: flight-cheek, min_w (cells, the flight's width), urn: [pieces], every (cheek piers), lamp: [pieces],
                # out (cells: a lamp's middle beyond the cheek's outer face), back (cells onto the landing)}: the renderer
                # (kit-render.ts, connector) stands a pier on each cheek every ~1.75 u down the slope (0.85 of a joint's pier)
                # and a newel at the foot (1.25): an urn goes on every 'every'-th cheek pier and on each foot newel, never on a
                # tread; a lamp stands on the landing outside each cheek at the head and the foot, where the ground is flat
                # (fits) and clear of the flight's way (ok_at). why: code/2026-12-18-square-corners
                PIER_TOP, NEWEL_TOP = 1.2, 1.45      # m: a cheek pier's cap over its foot at scale 1, a foot newel's (joint.newel's socket)
                for f in flights:
                    if f.get('style') == 'ramp': continue
                    (ax, ay), (bx, by) = f['a'], f['b']; w = math.hypot(bx - ax, by - ay)
                    if w < rule.get('min_w', 6.0): continue
                    if only is not None and not only.buffer(1e-6).contains(Point((ax + bx) / 2, (ay + by) / 2)): continue
                    ux, uy = (bx - ax) / w, (by - ay) / w; dx_, dy_ = f['dx'], f['dy']
                    Lu = f['length'] * G; top, low = f['top_h'], f['bot_h']
                    nb = max(1, round(Lu / 1.75)); lb = Lu / nb
                    for ex, ey, sg in ((ax, ay, -1), (bx, by, 1)):
                        cx_, cy_ = ex + ux * sg * 0.3 / G, ey + uy * sg * 0.3 / G      # the cheek's middle line (0.6 u wide, outside the treads)
                        for i in range(1, nb):
                            z = i * lb
                            if i % max(1, int(rule.get('every', 2))) or z > Lu - 2.5: continue    # (none crowding the foot newel's urn)
                            base = top + 0.1 - (top - low) * z / Lu - 0.06
                            put(rule['urn'], cx_ + dx_ * z / G, cy_ + dy_ * z / G, low, 0.0, round(base + PIER_TOP * 0.85 - low, 3))
                        zf = Lu - 0.4
                        put(rule['urn'], cx_ + dx_ * zf / G, cy_ + dy_ * zf / G, low, 0.0, NEWEL_TOP)
                    if not rule.get('lamp'): continue
                    o_ = rule.get('out', 1.6); bk = rule.get('back', 1.0)
                    for along_, h in ((-bk, top), (f['length'] + bk, low)):    # the head's landing, then the foot's: a pair or none
                        n0 = len(inst)
                        for ex, ey, sg in ((ax, ay, -1), (bx, by, 1)):
                            px, py = ex + ux * sg * o_ + dx_ * along_, ey + uy * sg * o_ + dy_ * along_
                            paved = any(abs(T[c_]['h'] - h) < 1e-6 and T[c_]['mat'] not in LAWN_MATS and T[c_]['mat'] != 'water' and grown(u_).contains(Point(px, py))
                                        for c_, u_ in floor_u.items())     # (a street lamp stands on paving: off-path)
                            # (clear of what already stands there: the flight's planters, another flight's lamps)
                            near = any(not b.get('up') and 'x2' not in b and abs(b.get('h', 0) - h) < 0.3 and str(b['p']).startswith(('dress.', 'vignette.'))
                                       and math.hypot(b['x'] - px * G, b['y'] - py * G) < (KIT['pieces'].get(b['p'], {}).get('footprint', [1, 1])[0] + KIT['pieces'][rule['lamp'][0]]['footprint'][0]) / 2
                                       for b in inst)
                            if paved and not near and ok_at(px, py) and lit(px, py): put(rule['lamp'], px, py, h, math.atan2(dy_, dx_), on_floor=True, post=True)
                        if len(inst) - n0 < 2: del inst[n0:]
            elif rule.get('at') == 'square-corner':    # an open square's corners: a shade tree in a tub, a bench, lavender
                # {at: square-corner, mats: [floor mats], edges: [edge kinds], min_side (cells), angle: [min, max] (deg, the
                # inside angle), clear (cells from a building, a flight or a way), tree: [pieces], seat: [pieces], seat_scale,
                # pots: [pieces], inset (cells, the tree's middle from each edge)}: where two straight edges of a walkable paved
                # level meet at a convex corner and both are guarded drops (a parapet or retaining wall, never a building's
                # face, steps or a kerb), the corner gets a group: the tree on the corner's bisector, a bench against the
                # longer edge beside it facing the square, a pot of lavender past the bench's far end and one along the other
                # edge. With mid_min (cells), a guarded side at least that long also gets the tree at its middle with a seat
                # each side (a long parapet between two corners). The square's middle stays open (fights); every piece still
                # passes ok_at and fits.
                # why: code/2026-12-18-square-corners
                mats = rule.get('mats', ['cobble', 'paving', 'plaza', 'flags']); on_ = set(rule.get('edges', ['parapet', 'retain']))
                lo_a, hi_a = rule.get('angle', [45, 150]); min_side = rule.get('min_side', 6.0); clear_c = rule.get('clear', 3.0)
                inset = rule.get('inset', 1.7); sc_ = rule.get('seat_scale')
                b_polys = unary_union([Polygon([(p_[0] / G, p_[1] / G) for p_ in v['poly']]).buffer(0) for b in b_geo for v in b['volumes'] if v['role'] != 'above'])
                keep_off = unary_union([b_polys] + fl_zones + mouths) if not b_polys.is_empty or fl_zones or mouths else None
                def crowded(i0):
                    """Whether the piece just put (inst[i0]) stands on another floor piece already put (a bench of along: view,
                    a lamp): their footprints' half widths overlap."""
                    a = inst[i0]; ra = KIT['pieces'][a['p']].get('footprint', [1, 1])[0] * a.get('scale', 1) / 2
                    for b in inst[:i0]:
                        if b.get('up') or 'x2' in b or not str(b['p']).startswith(('dress.', 'vignette.', 'setpiece.')) or abs(b.get('h', 0) - a['h']) > 0.3: continue
                        pc = KIT['pieces'].get(b['p'], {})
                        if pc.get('socket') or pc.get('class') == 'inlay': continue
                        rb = pc.get('footprint', [1, 1])[0] * b.get('scale', 1) / 2
                        if math.hypot(a['x'] - b['x'], a['y'] - b['y']) < ra + rb: return True
                    return False
                def put_free(pieces, px, py, h, rot, scale=None):
                    """put, on the floor, then taken back if it stands on what is there: whether it stands."""
                    if not ok_at(px, py): return False      # (in scope, off every flight's path and out of the ways)
                    n0 = len(inst)
                    put(pieces, px, py, h, rot, on_floor=True)
                    if len(inst) == n0: return False
                    if scale: inst[-1]['scale'] = scale
                    if crowded(n0): del inst[n0:]; return False
                    return True
                edge_at = {}
                for s in allsegs:
                    edge_at.setdefault(s[2], []).append((LineString([s[0], s[1]]), s[4]))
                def guarded(g, p, q):
                    """Whether the edge p-q of level g (simplified: within 0.75 cells of the true one) is a guarded drop along at
                    least 0.6 of its length (a flight's head along the rest is kept clear by 'clear')."""
                    L = math.hypot(q[0] - p[0], q[1] - p[1]); n_ = max(2, int(L))
                    good = 0
                    for k in range(n_):
                        t = (k + 0.5) / n_; pt = Point(p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t)
                        best = min(((ls.distance(pt), kd) for ls, kd in edge_at.get(g, [])), default=(9, None))
                        good += best[0] < 0.9 and best[1] in on_
                    return good >= 0.6 * n_
                for g, u_ in sorted(floor_u.items()):
                    if T[g]['mat'] not in mats or not T[g].get('walk', True) or u_.is_empty: continue
                    if only is not None and not only.intersects(u_): continue
                    for poly in getattr(u_, 'geoms', [u_]):
                        if poly.geom_type != 'Polygon': continue
                        ring = poly.simplify(0.75)
                        if ring.is_empty or ring.geom_type != 'Polygon': continue
                        for ring_ in [ring.exterior]:
                            pts = list(ring_.coords)[:-1]
                            ccw = ring_.is_ccw; m_ = len(pts)
                            for k in range(m_):
                                P0, C, P1 = pts[k - 1], pts[k], pts[(k + 1) % m_]
                                e0 = (P0[0] - C[0], P0[1] - C[1]); e1 = (P1[0] - C[0], P1[1] - C[1])
                                l0, l1 = math.hypot(*e0), math.hypot(*e1)
                                if min(l0, l1) < min_side: continue
                                cross = e1[0] * e0[1] - e1[1] * e0[0]   # (convex on a ccw ring when the turn at C is to the left)
                                convex = (cross > 0) if ccw else (cross < 0)
                                ang = math.degrees(math.acos(max(-1, min(1, (e0[0] * e1[0] + e0[1] * e1[1]) / (l0 * l1)))))
                                if not convex or not (lo_a <= ang <= hi_a): continue
                                if not (guarded(g, P0, C) and guarded(g, C, P1)): continue
                                if keep_off is not None and keep_off.distance(Point(C)) < clear_c: continue
                                u0, u1 = (e0[0] / l0, e0[1] / l0), (e1[0] / l1, e1[1] / l1)
                                bx_, by_ = u0[0] + u1[0], u0[1] + u1[1]; bl = math.hypot(bx_, by_) or 1; bx_, by_ = bx_ / bl, by_ / bl
                                half_ = math.radians(ang) / 2
                                tx, ty = C[0] + bx_ * inset / math.sin(half_), C[1] + by_ * inset / math.sin(half_)
                                along_ = inset / math.tan(half_)      # where the tree stands along each edge, from the corner
                                h = T[g]['h']; n0 = len(inst)
                                if not put_free(rule['tree'], tx, ty, h, 0.0): continue
                                # the bench against the longer edge, facing in; its inward normal: the bisector's side of the edge
                                (ua, la, ub) = (u0, l0, u1) if l0 >= l1 else (u1, l1, u0)
                                nx_, ny_ = -ua[1], ua[0]
                                if nx_ * bx_ + ny_ * by_ < 0: nx_, ny_ = -nx_, -ny_
                                seat_half = max(KIT['pieces'][p_]['footprint'][0] for p_ in rule['seat']) * (sc_ or 1) / 2 / G
                                tree_half = KIT['pieces'][inst[n0]['p']]['footprint'][0] * inst[n0].get('scale', 1) / 2 / G
                                sa = along_ + tree_half + 0.6 + seat_half
                                sd = rule.get('seat_out', 1.1)
                                put_free(rule['seat'], C[0] + ua[0] * sa + nx_ * sd, C[1] + ua[1] * sa + ny_ * sd, h, math.atan2(ny_, nx_), sc_)
                                for p_a, uu, dd in ((sa + seat_half + 0.75, ua, sd), (along_ + tree_half + 0.9, ub, None)):
                                    if dd is None:
                                        mx, my = -uu[1], uu[0]
                                        if mx * bx_ + my * by_ < 0: mx, my = -mx, -my
                                        dd = inset * 0.8
                                    else: mx, my = nx_, ny_
                                    put_free(rule['pots'], C[0] + uu[0] * p_a + mx * dd, C[1] + uu[1] * p_a + my * dd, h, 0.0)
                            # a long guarded side (mid_min cells or more) gets a tree at its middle with a seat each side of it
                            for k in range(m_ if rule.get('mid_min') else 0):
                                P, Q = pts[k], pts[(k + 1) % m_]; L = math.hypot(Q[0] - P[0], Q[1] - P[1])
                                if L < rule['mid_min'] or not guarded(g, P, Q): continue
                                ux_, uy_ = (Q[0] - P[0]) / L, (Q[1] - P[1]) / L; Mx, My = (P[0] + Q[0]) / 2, (P[1] + Q[1]) / 2
                                nx_, ny_ = -uy_, ux_
                                if not poly.contains(Point(Mx + nx_ * 0.5, My + ny_ * 0.5)): nx_, ny_ = -nx_, -ny_
                                if keep_off is not None and keep_off.distance(Point(Mx, My)) < clear_c: continue
                                h = T[g]['h']; n0 = len(inst)
                                if not put_free(rule['tree'], Mx + nx_ * inset, My + ny_ * inset, h, 0.0): continue
                                tree_half = KIT['pieces'][inst[n0]['p']]['footprint'][0] * inst[n0].get('scale', 1) / 2 / G
                                seat_half = max(KIT['pieces'][p_]['footprint'][0] for p_ in rule['seat']) * (sc_ or 1) / 2 / G
                                sd = rule.get('seat_out', 1.1)
                                for sg in (-1, 1):
                                    a_ = sg * (tree_half + 0.6 + seat_half)
                                    put_free(rule['seat'], Mx + ux_ * a_ + nx_ * sd, My + uy_ * a_ + ny_ * sd, h, math.atan2(ny_, nx_), sc_)
            elif rule.get('along') == 'arcade':    # an arcade's front on a square: tubs and benches in front of its piers
                # {along: arcade, out (m, the face to a piece's middle), every (piers), put: [pieces], seat: [pieces],
                # seat_scale, door (m), door_put: [pieces], end_put: [pieces], board: {door, put}}: every 'every'-th pier
                # but the corner ones (the arcade's entrances stay clear), counted from the run's middle out, gets a piece
                # standing 'out' in front of it, turn about 'put' (a tree in a tub) and 'seat' (a bench, its back to the
                # arcade). The bay before a door (a marker whose id starts door-, the bay nearest it within 'door' m) is kept
                # clear and its two piers get 'door_put' where it fits; the door named in 'board' gets its piece (a notice board) at the
                # next pier out. The piers next to the corners hold a group: a seat with an 'end_put' each side of it. Nothing
                # in a way, a flight's path, or where it leaves a wizard under PASS to get by (fits). why: code/2026-12-18-arcade-dressing
                every = max(1, int(rule.get('every', 2))); out_m = rule.get('out', 1.2); door_m = rule.get('door', 4.5)
                marks = {str(o.get('id', '')).split('--')[-1]: Point(o['at']) for o in kind('marker')}   # (a composed place's markers are <place>--<id>)
                doors = {k_: v_ for k_, v_ in marks.items() if k_.startswith('door-')}
                board = rule.get('board') or {}
                def clear_of_doors(px, py): return not any(d.distance(Point(px, py)) < 1.0 for d in doors.values())   # (1 cell: a door's way and a piece's half)
                placed = []     # (x, y, half its footprint's width, cells) of what this rule stood, so no two overlap
                def half(pc_, scale=None): return KIT['pieces'][pc_].get('footprint', [1, 1])[0] / 2 * (scale or 1) / G
                def place(pieces, px, py, h, rot, scale=None):
                    if not (ok_at(px, py) and clear_of_doors(px, py)): return
                    n0 = len(inst)
                    put(pieces, px, py, h, rot, on_floor=True)
                    if len(inst) == n0: return
                    it_ = inst[-1]
                    if scale and it_['p'] in rule.get('seat', []): it_['scale'] = scale
                    r_ = half(it_['p'], it_.get('scale'))
                    if any(math.hypot(px - qx, py - qy) < r_ + qr - 1e-6 for qx, qy, qr in placed): del inst[n0:]; return
                    placed.append((px, py, r_))
                for b in b_geo:
                    for fr in b.get('arcades', []):
                        (ax, ay), (bx, by) = (fr['a'][0] / G, fr['a'][1] / G), (fr['b'][0] / G, fr['b'][1] / G)
                        L = math.hypot(bx - ax, by - ay)
                        if L < 1e-6: continue
                        ux, uy = (bx - ax) / L, (by - ay) / L; nx_, ny_ = fr['n']; off = out_m / 0.6 / G
                        at_t = lambda t, o_: (ax + ux * t + nx_ * o_, ay + uy * t + ny_ * o_)
                        piers = [t / G for t in fr['piers']]; n = len(piers); mid = round((n - 1) / 2); face = math.atan2(ny_, nx_)
                        # the bay a door opens behind: the one nearest each door within door_m of the arcade's line
                        door_bays = {}
                        for name, d in doors.items():
                            dist = [(d.distance(Point(*at_t((t0 + t1) / 2 / G, 0))), k) for k, (t0, t1) in enumerate(fr['bays'])]
                            if dist and min(dist)[0] < door_m / 0.6 / G: door_bays[min(dist)[1]] = name
                        near_door = set(door_bays) | {k + 1 for k in door_bays}    # pier k stands before bay k
                        boards = {}
                        for k, name in door_bays.items():
                            if name == board.get('door'):     # the next pier out from the door's, toward the run's nearer end
                                kb = k - 1 if k < mid else k + 2
                                if 0 < kb < n - 1: boards[kb] = board['put']
                        ends = {1, n - 2} if rule.get('end_put') and n > 4 else set()
                        for k in range(1, n - 1):
                            if k in near_door: continue
                            px, py = at_t(piers[k], off)
                            if k in boards:     # (stood out far enough that its width clears the piers: fits takes its width round)
                                ob = max(off, KIT['pieces'][boards[k]]['footprint'][0] / 2 / G + 0.15)
                                place([boards[k]], *at_t(piers[k], ob), b['h'], face)
                            elif k in ends:     # a seat with a pot each side, along the face
                                place(rule['seat'], px, py, b['h'], face, rule.get('seat_scale'))
                                reach = max(half(p_, rule.get('seat_scale')) for p_ in rule['seat']) + max(half(p_) for p_ in rule['end_put'])
                                for sg in (-1, 1):     # (just clear of the longest seat's end)
                                    qx, qy = at_t(piers[k] + sg * reach, off)
                                    place(rule['end_put'], qx, qy, b['h'], face)
                            elif (k - mid) % every == 0:
                                seat = rule.get('seat') and (k - mid) // every % 2 != 0
                                place(rule['seat'] if seat else rule['put'], px, py, b['h'], face, rule.get('seat_scale'))
                        for k in sorted(near_door):
                            if rule.get('door_put') and 0 < k < n - 1:
                                px, py = at_t(piers[k], off * 0.8)
                                place(rule['door_put'], px, py, b['h'], face)

    inst += pipes(kind('pipe'), floor_u, T, G, nx, ny, kind('setpiece') + kind('vignette'), err, label)
    inst += glyphs(kind('glyph'), floor_u, T, G, nx, ny, kind('setpiece') + kind('vignette'), err, label)
    inst += wears(kind('wear'), G, nx, ny, err, label)
    inst += [dict(r, p='ground.rut') for r in wears([{'w': RUT_GAUGE, **o} for o in kind('rut')], G, nx, ny, err, label)]   # a wagon's two ruts along a road's middle (kit-ground.ts groundQuarry), w u; `lawn`: a country road's, worn into the meadow (grCountry) apart
    inst += round_steps(kind('round-steps'), err, label, G)
    inst += tramples(kind('trample'), floor_u, T, G, nx, ny, err, label)
    inst += b_inst
    inst += fences(kind('fence'), floor_u, T, G, nx, ny, flights, kind('setpiece') + kind('vignette'), footprint, b_geo, err, label)

    # ---- reachability: cells by terrace, joined where steps are small, plus flights ----
    walk = {c for c in T if T[c].get('edge') != 'wall' and T[c].get('walk', True)}
    nodes = {c for c in walk if floors[c]}
    links = {c: set() for c in nodes}
    for s in allsegs:
        if s[4] in ('kerb', 'steps') or (lie and s[4] == 'open' and lie.joined((s[0][0] + s[1][0]) / 2, (s[0][1] + s[1][1]) / 2, T[s[2]]['h'], s[3])):
            low = [c for c in nodes if abs(T[c]['h'] - s[3]) < 1e-6]
            for c in low:
                if s[2] in links: links[s[2]].add(c); links[c].add(s[2])
    for f in flights:
        if f['top'] in links and f['bottom'] in links: links[f['top']].add(f['bottom']); links[f['bottom']].add(f['top'])
    for c in nodes:   # same height, no edge between: one walkable ground
        for d in nodes:
            if c != d and abs(T[c]['h'] - T[d]['h']) < 0.3: links[c].add(d)
    seen, todo = set(), [next(iter(sorted(nodes)))] if nodes else []
    while todo:
        c = todo.pop()
        if c in seen: continue
        seen.add(c); todo += list(links[c])
    for c in sorted(nodes - seen):
        rp = floor_u[c].representative_point()
        err('unreachable', f"{T[c].get('name', c)} ({c!r}) can't be reached: no flight or small step joins it", (rp.x, rp.y), [gid[c]])

    # ---- the asset contract ----
    for it in inst:
        if it['p'].startswith('building.'): continue     # drawn from its own file, not a kit piece
        pc = KIT['pieces'].get(it['p'])
        at = (it['x'] / G, it['y'] / G)
        if pc is None: err('piece', f"no piece {it['p']!r} in kit.json", at, [it['src']]); continue
        if 'len' in it and pc['class'] in ('edge',):
            if abs(it['len'] - pc['length'] * G / KIT['G']) > 1e-3: err('piece-fit', f"{it['p']} at ({it['x']:.1f},{it['y']:.1f}) is {it['len']:.2f} u long, the piece {pc['length']}", at, [it['src']])
        if pc['class'] == 'sweep':
            lo, hi = pc['length']
            if not lo * G / KIT['G'] - 1e-3 <= it['len'] <= hi * G / KIT['G'] + 1e-3: err('piece-fit', f"{it['p']} at ({it['x']:.1f},{it['y']:.1f}): {it['len']:.2f} u is outside the piece's range", at, [it['src']])

    out_floors = []
    # water at one height is one body however many terraces make it (a place's sea composed into the district's), so
    # no shore foam runs along the seam between them: each body's ground goes to the first such terrace
    # (keyed on what tells such terraces apart in the picture: height and edge. A bay that is walked is still one body with
    # the sea; room.py tells their cells apart by the corners)
    wkey = lambda ch: (T[ch]['h'], T[ch].get('edge'))
    first_water = {}
    for ch in floors:
        if T[ch]['mat'] == 'water' and floors[ch]: first_water.setdefault(wkey(ch), ch)
    for ch in list(floors):
        lead = first_water.get(wkey(ch)) if T[ch]['mat'] == 'water' else None
        if lead and lead != ch: floors[lead] = floors[lead] + floors[ch]; floors[ch] = []
    # ---- forest floor only under the crowns: a woods level is meadow except under the trees standing on it (each crown a
    # ragged disc), so a treeless stretch of woods never reads as a flat band of leaf litter (why: code/2026-12-17-killing-ground)
    crowns = None
    if any(T[ch]['mat'] == 'woods' for ch in floors):
        cds = [c for c in (crown_disc(i, G) for i in inst) if c is not None]
        # neighbouring patches run into one irregular patch (closed over gaps under 1.2 cells), then the grass bites in
        crowns = unary_union([p_ for p_, _ in cds]).buffer(0.6, 6).buffer(-0.6, 6).difference(unary_union([b_ for _, bs in cds for b_ in bs]))
    # loose pieces that bring their own floor (`floors`: boxes in corners) hide the drawn one there, and the steps down
    # from it; bodies still stand at its height
    own_floor = unary_union([Polygon([(x0, y0), (x1, y0), (x1, y1), (x0, y1)]) for v in kind('loose') for x0, y0, x1, y1 in v.get('floors', ())])
    if not own_floor.is_empty:
        inst = [i for i in inst if not (str(i['p']).startswith('edge.steps') and own_floor.buffer(1e-6).contains(LineString([(i['x'] / G, i['y'] / G), (i['x2'] / G, i['y2'] / G)])))]
    def emit(ch, ps, mat):
        u = unary_union(ps).buffer(0)
        if mat not in ('water', 'hidden') and not own_floor.is_empty and u.intersects(own_floor):
            emit(ch, [u.intersection(own_floor)], 'hidden'); u = u.difference(own_floor)
        geoms = getattr(u, 'geoms', [u])
        polys = [[[[x * G, y * G] for x, y in g.exterior.coords]] + [[[x * G, y * G] for x, y in r.coords] for r in g.interiors] for g in geoms if g.area > 1e-6]
        if polys: out_floors.append(dict(t=ch, id=gid[ch], h=T[ch]['h'], mat=mat, polys=polys))
        geoms = [g for g in geoms if g.area > 1e-6]
        if not geoms: return
        # a terrace of roofing nobody walks on is a building stood in by a block (a white box with a flat grey top):
        # each block is named, so what's left to build shows in every compile and in the map editor's findings (why: code/2026-12-17-stand-in-blocks-warn)
        if mat == 'roof' and not T[ch].get('walk', True):
            for g in geoms:
                if g.area < 1: continue
                c = g.representative_point()
                err('stand-in', f"{T[ch].get('name', ch)} at ({c.x:.1f},{c.y:.1f}): a block of {g.area * G * G:.0f} sq u stands in for a building; place the building (a range piece or a building file) and paint the ground under it",
                    (c.x, c.y), [gid[ch]], 'warning')
        # and stone ground the renderer draws as one flat colour (no stones laid: tess_layout.py LAID) stands in for paving
        if mat in FLAT_STONE and T[ch].get('walk', True):
            c = max(geoms, key=lambda g: g.area).representative_point()
            err('stand-in', f"{T[ch].get('name', ch)} at ({c.x:.1f},{c.y:.1f}): {mat} is drawn as one flat colour; give it a laid stone ({', '.join(LAID_STONE)})",
                (c.x, c.y), [gid[ch]], 'warning')
    for ch, ps in floors.items():
        if not ps: continue
        if T[ch]['mat'] != 'woods': emit(ch, ps, T[ch]['mat']); continue
        u = unary_union(ps).buffer(0)
        emit(ch, [u.intersection(crowns)], 'woods'); emit(ch, [u.difference(crowns)], 'meadow')
    rounds = road_roundels(kind('roundel'), out_floors, inst, G, err, label)
    ribs = floor_ribbons(kind('ribbon'), out_floors, rounds, inst, G, nx, ny, err, label)
    counts = {}
    for it in inst: counts[it['p']] = counts.get(it['p'], 0) + 1
    # ---- a blocking plant in a gateway, or within 1 u of a door, a stair's head or foot: warn (planting.py keeps clear
    # of them by rule; a plant set by hand or by another rule is caught here and in the map editor's findings)
    gates = gateways(inst, out_floors, b_geo or ())
    zones = [(z, 'a gateway') for z in gates]
    for i in inst:
        if i['p'] == 'connector.flight':
            ln = math.hypot(i['dx'], i['dy']) or 1; ox, oy = i['dx'] / ln * i['len'], i['dy'] / ln * i['len']
            for a_, b_ in (((i['x'], i['y']), (i['x2'], i['y2'])), ((i['x'] + ox, i['y'] + oy), (i['x2'] + ox, i['y2'] + oy))):
                zones.append((LineString([a_, b_]).buffer(1.0), f"{i.get('name', 'a flight')}'s head or foot"))
        elif i['p'] == 'edge.wall.door' and 'x2' in i:
            zones.append((LineString([(i['x'], i['y']), (i['x2'], i['y2'])]).buffer(1.0), 'a door'))
    for o in kind('marker'):
        if str(o.get('id', '')).startswith('door'): zones.append((Point(o['at'][0] * G, o['at'][1] * G).buffer(1.0), f"door {o['id']}"))
    for i in inst:
        if not str(i['p']).startswith('setpiece.') or not blocking(i['p']): continue
        for z, what in zones:   # its stem in the way (its leaves may brush a gateway's edge)
            if z.contains(Point(i['x'], i['y'])):
                err('plant-in-way', f"{i['p']} at [{i['x'] / G:.1f}, {i['y'] / G:.1f}] ({i.get('src')}): a blocking plant in {what}",
                    (i['x'] / G, i['y'] / G), [i.get('src')], 'warning'); break
    # ---- a standing piece in a way (a path mouth, a flight's head or foot, a door), or closing a path to under a
    # wizard's width (PASS): warn, unless its type is meant to stand there (STANDS). Dress keeps out of the ways by rule
    # (ok_at); this catches what is set by hand or by another rule (why: code/2026-12-17-pieces-in-the-way)
    way_u = [(affinity_scale(m_, G), 'a path mouth') for m_ in mouths] + [z for z in zones if z[1] != 'a gateway']
    walk_fl = [(f['h'], Polygon(p_[0], p_[1:]).buffer(0)) for f in out_floors if f['mat'] != 'water' and T[f['t']].get('walk', True) for p_ in f['polys']]
    for i in inst:
        foot = standing_foot(i)
        if foot is None or i['p'] in STANDS: continue
        pt = Point(i['x'], i['y'])
        hit = next((what for z, what in way_u if z.contains(pt)), None)
        if hit:
            err('in-way', f"{i['p']} at [{i['x'] / G:.1f}, {i['y'] / G:.1f}] ({i.get('src')}): stands in {hit}", (i['x'] / G, i['y'] / G), [i.get('src')], 'warning')
            continue
        if narrows(foot, i.get('h', 0), walk_fl):
            err('narrows-path', f"{i['p']} at [{i['x'] / G:.1f}, {i['y'] / G:.1f}] ({i.get('src')}): leaves under {PASS} u to pass it",
                (i['x'] / G, i['y'] / G), [i.get('src')], 'warning')
    # ---- a piece standing in a building: hidden while the building is solid, it shows on the bare floor when the building
    # fades to its low walls (view3d/fade-stub.ts). An error: move it out. It may lean over the wall's foot by IN_WALL of
    # its width (leaves against a wall). (why: code/2026-12-23-nothing-in-a-house)
    for i in inst if inside else ():
        if KIT['pieces'].get(i['p'], {}).get('class') not in ('setpiece', 'vignette', 'dress') or i.get('up') or i['p'] in HUNG: continue
        if in_a_building(i, inside):
            err('in-building', f"{i['p']} at [{i['x'] / G:.1f}, {i['y'] / G:.1f}] ({i.get('src')}): stands in a building; it shows when the building fades",
                (i['x'] / G, i['y'] / G), [i.get('src')])
    # ---- a shrub or seat crowding a balustrade (a parapet's rail) on its own level: an error. A shrub there grows
    # through the balusters, a seat set against it leaves no room for legs (A-06, A-10 on the 2026-12-18 walk). Dress
    # keeps its inset by rule (along: view, its benches never on a bridge); this catches what is set by hand or by
    # another rule (why: code/2026-12-18-clear-of-the-rail)
    crossing = bridge_rails(inst)
    rails = [(LineString([(i['x'], i['y']), (i['x2'], i['y2'])]), i['h'], (round((i['x'] + i['x2']) / 2, 3), round((i['y'] + i['y2']) / 2, 3)) in crossing)
             for i in inst if str(i['p']).startswith(PARAPETS) and 'x2' in i]
    if rails:
        from shapely.strtree import STRtree
        rtree = STRtree([r[0] for r in rails])
        for i in inst:
            clear, what = rail_foot(i)
            if clear is None: continue
            near = clear.buffer(BRIDGE_SEAT_U - RAIL_U) if i['p'] in SEATS else clear
            for k in rtree.query(near):
                ln, h, bridge = rails[int(k)]
                if abs(i.get('h', 0) - h) > 0.35: continue
                if bridge and near is not clear and near.intersects(ln) and 0 < ln.project(Point(i['x'], i['y'])) < ln.length:   # (beside it on the deck, not off its end)
                    what = 'a seat on a bridge, by'
                elif not clear.intersects(ln): continue
                err('rail-crowded', f"{i['p']} at [{i['x'] / G:.1f}, {i['y'] / G:.1f}] ({i.get('src')}): {what} the balustrade at "
                    f"[{ln.centroid.x / G:.1f}, {ln.centroid.y / G:.1f}]", (i['x'] / G, i['y'] / G), [i.get('src')])
                break
    # ---- a street lamp or a tower off the paths: a lamp lights a way, so it stands on paving or its verge (within
    # LAMP_VERGE u); a tower or building piece that lays paving to its base (kit.json paving: edge) stands on or by
    # paving, not alone on the lawn (B-02, A-11 on the 2026-12-18 walk). A lamp is an error, a tower a warning (a
    # landmark may stand in a meadow on purpose, as the court's armillary does). (why: code/2026-12-18-clear-of-the-rail)
    paved = [Polygon(p_[0], p_[1:]).buffer(0) for f in out_floors if f['mat'] in LAID_STONE for p_ in f['polys']]
    if paved:
        from shapely.strtree import STRtree
        ptree = STRtree(paved)
        def by_paving(g):
            return any(paved[int(k)].intersects(g) for k in ptree.query(g))
        for i in inst:
            pc = KIT['pieces'].get(i['p'], {})
            if i['p'] in LAMPS and not i.get('up'):
                if not by_paving(Point(i['x'], i['y']).buffer(LAMP_VERGE)):
                    err('off-path', f"{i['p']} at [{i['x'] / G:.1f}, {i['y'] / G:.1f}] ({i.get('src')}): a street lamp on the lawn, "
                        f"over {LAMP_VERGE} u from any paving: stand it by the way it lights", (i['x'] / G, i['y'] / G), [i.get('src')])
            elif pc.get('class') == 'setpiece' and pc.get('paving') == 'edge' and pc.get('footprint'):
                if not by_paving(Point(i['x'], i['y']).buffer(max(pc['footprint']) / 2 + LAMP_VERGE)):
                    err('off-path', f"{i['p']} at [{i['x'] / G:.1f}, {i['y'] / G:.1f}] ({i.get('src')}): stands alone on the lawn, "
                        f"no paving at its foot: pave a forecourt to the nearest way", (i['x'] / G, i['y'] / G), [i.get('src')], 'warning')
    # ---- a gateway standing alone: a set piece kit.json marks `gateway` (a tower on open arches the way runs through) is
    # a gate in a wall, so two wall or fence runs end against its flanks; without them it reads as two lone piers on the
    # path (A-11, walk-2026-12-18b gap 8). A warning: the scene flanks it with runs (kind fence). (why: code/2026-12-18-inlay-bands)
    for i in inst:
        pc = KIT['pieces'].get(i['p'], {})
        if not (pc.get('gateway') and pc.get('footprint')): continue
        foot = Point(i['x'], i['y']).buffer(max(pc['footprint']) / 2 * 1.45, 4)
        butts = sum(1 for f in inst if f['p'] == 'fence.run' for k, e in ((0, f['pts'][0]), (1, f['pts'][-1]))
                    if f.get('ends', ['end', 'end'])[k] == 'butt' and foot.contains(Point(e)))
        if butts < 2:
            err('lone-gateway', f"{i['p']} at [{i['x'] / G:.1f}, {i['y'] / G:.1f}] ({i.get('src')}): a gateway with {butts} wall runs "
                f"ending at it: run a wall (kind fence) to each flank", (i['x'] / G, i['y'] / G), [i.get('src')], 'warning')
    return result(floors=out_floors, instances=inst, pieces=counts, **({'spans': spans} if spans else {}), **({'buildings': b_geo} if b_geo else {}), **({'portals': portals} if portals else {}), **({'friezes': friezes} if friezes else {}), **({'roundels': rounds} if rounds else {}), **({'ribbons': ribs} if ribs else {}),
                  **({'gateways': [[[round(x, 3), round(y, 3)] for x, y in g_.exterior.coords] for z in gates for g_ in getattr(z, 'geoms', [z]) if g_.geom_type == 'Polygon']} if gates else {}))


def compile_layout(name):
    return compile_scene(load_scene(name))


def main():
    want_room = '--room' in sys.argv     # also export the room the sim walks on (tools/kit/room.py)
    if want_room: sys.argv.remove('--room')
    name = sys.argv[1]
    out = sys.argv[2] if len(sys.argv) > 2 else os.path.join(HERE, '..', '..', 'game', 'packages', 'client', 'src', 'world', f'kit-{name}.json')
    r = compile_layout(name)
    if r['errors']:
        print(f'{name}: {len(r["errors"])} problem(s):'); [print('  -', e) for e in r['errors']]; sys.exit(1)
    import bake; r['bake'] = bake.bake(r)   # the floors' heights and the water's shore fields, so the game doesn't compute them at load
    json.dump(r, open(out, 'w', encoding='utf-8'), separators=(',', ':'))
    if len(sys.argv) <= 2:   # (the scene's own file: lay its road and paving stone by stone, when they changed)
        import whole_floors; whole_floors.lay_scene(name, r)
    print(f'{name}: {len(r["instances"])} instances of {len(r["pieces"])} pieces, 0 problems, {len(r["warnings"])} warning(s) -> {os.path.relpath(out)}')
    for w in r['warnings']: print('  ! ' + w)
    for p, n in sorted(r['pieces'].items()): print(f'  {n:4d} {p}')
    if want_room:
        import room; room.write(name, r)


if __name__ == '__main__':
    main()
