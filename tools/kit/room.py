"""The room the sim walks on, from a kit scene: the scene is the court's one map (docs/explorations/2026-11-25-port-3d-plan.md,
decision 1).

  python tools/kit/room.py court            # writes game/content/generated/rooms/court.room.json
  python tools/kit/room.py court --check    # exports twice in memory and fails unless the two are byte-identical
  python tools/kit/room.py court --stdout   # the file's text on stdout, nothing written
  (python tools/kit/compile.py court --room does the same after its own compile)

Then, in game/: `npm run content:build` folds the file into packages/sim/src/rooms.gen.ts and `npm run content:check`
checks it (and fails once the scene no longer matches the file's sceneHash). The build never runs Python (CI runs it only for tests), so the file is committed.

**Units.** 1 sim unit = 1 kit u (= 0.6 m). Checked, not assumed: the scene was traced from plan D on the corner lattice
(U, V) = (-95 + 2x, -62 + 2y) in plan units (tools/kit/trace_plan.py), and the LDtk court was written from the same plan by
a 45-degree turn ((u + v) / sqrt 2, tools/place-plans/to_ldtk.py), which keeps lengths: so a plan unit is a kit u and a sim
unit both. The LDtk court's 261 x 260 u is that turned plan's bounding box; the scene is a 204 x 162 u crop of it, unturned.

**The mapping.** The room is the scene's whole rectangle (size from compile.py), centred on the origin as every room is,
y down in both: sim point (x, y) is scene point (x + ox, y + oy) in u, with toScene = [ox, oy] = [W / 2, H / 2].
A scene corner (cx, cy) is scene point (cx * G, cy * G).

**What the room says.** Cells are the sim's CELL (0.5 u), taken at their centres:
- each cell's surface is the terrace whose compiled floor covers it (the highest where two do), or a flight;
- walkable: a terrace without walk: false (and not a building's 'wall' level), or a flight. The rest is '#' rock,
  or '~' for a water terrace with "shots": "over" (one that is walked keeps its floor, and its banks are low cliffs shots fly over),
  or '=' for one with "shut": true: rock to everybody, and the river runs on through it (sim flow.ts);
  or 'o' for any other terrace nobody walks with "shots": "over" (a pit);
- a terrace's "region" names it for the sim: the box round its cells;
- an edge between two walkable cells stops everyone unless the scene walks over it: a kerb (0.3 m or less), steps, a
  seam between two levels at one height, or a flight's head and foot. A flight's sides are walls (its cheek walls).
  Everything else (wall, parapet, retaining wall, a bare drop) is a cliff: during the port every height edge is a wall
  both ways (the plan's "height in a 2D sim");
- heights: each cell's terrace metres as a tier; flight cells and the treads of 'steps' edges are '/' (stair);
- a flight's side walls (cheeks, a ramp's own wall) are drawn CHEEK thick outside its paving: where the ground beside it
  is lower and walked, they block from their outer face too, so nobody beside a flight stands inside its wall (cheek_walls);
- set pieces, vignettes and dressing block with their kit.json footprint (box or round, turned with the piece), or as wide
  as their `stem` where they have one (solid), unless lower than MIN_BLOCK_M, standing on a pier's cap or marked `walked`
  in kit.json (a crop field, waded through); PASSAGES leaves a building's archway open;
- a wall or fence run (a scene's `fence` object, compile.py's fence.run) blocks along its solid spans and shut gates
  (fence_walls); an open gate is a way through;
- a building made in building mode (compile.py's `buildings`) blocks with the outline of its volumes standing on the
  ground (an arcade or a gate passage's volume only with its `solid` pieces, so its arches are walked through); a
  landing (a low flat volume) is walked on, open on its stepped walls and walled on the rest (building_walls). The sim has no heights: the client lifts a wizard onto the landing (view3d/kit-scene.ts);
- starts and markers come from the scene's `marker` objects ({"kind": "marker", "id", "at": [x, y] in corners, "tag"?});
  ids start-0 to start-3 are the four seats' starts, and dummy-0, dummy-1 ... the room's practice dummies (in that
  order; a mode that wants dummies, the sandbox, spawns one on each); portal-0, portal-1 ... are where enemy portals can open,
  and altar-0, altar-1 ... Survive's altar spots, three (left, right, back) for each place to hold.
The height-ready data the sim doesn't read yet is under `height3d` (not in the room, so not in its hash): each cell's
surface, and every height edge's kind, top and the heights either side.

**Determinism.** Every coordinate is snapped to 0.05 u, every list is in a fixed order (cells by row then column, runs
merged in scan order, footprints sorted by place), curves are cut by compile.py's own fixed rule and then rasterised at
cell centres, and the JSON is written by hand in a fixed key order. The compile's last digits differ between machines, so
the export must not read them: a cell centre within SEAM of a floor's edge is on the edge, and cos and sin are rounded.
"""
import hashlib, json, math, os, sys, time

import numpy as np
import shapely
from shapely.geometry import Polygon

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import compile as kit  # noqa: E402
from slopes import Slopes  # noqa: E402

ROOT = os.path.normpath(os.path.join(HERE, '..', '..'))
OUT_DIR = os.path.join(ROOT, 'game', 'content', 'generated', 'rooms')
TAGS = os.path.join(ROOT, 'game', 'content', 'tags.json')

CELL = 0.5               # u: the sim's CELL
SNAP = 0.05              # u: every coordinate in the file is a multiple of this
WALL_HALF = 0.25         # u: a rock wall's half-thickness (the sim's STRUCT.wallThickness)
SEAM = 1e-6              # u: a cell centre this close to a floor's edge is on the edge
FILL_STEP = 1.3          # u: rows across a deep footprint, so nothing can land in its hollow (content's footprintWalls)
ROUND_SIDES = 12         # a round footprint's outline
MIN_BLOCK_M = 0.3        # m: a piece lower than this is stepped over (a rope coil)
LOW_WATER_M = 2.0        # m: shots fly over a bank up to this high over low water (as kit-bank.ts BANK_MAX)
PARAPET_M = 1.0          # m: a parapet's rail over its terrace (the joint.pier cap sits at 1.3)
KERB_M, STEPS_M = 0.3, 1.0   # m: compile.py's kerb and steps limits
RISE, GOING = kit.RISE, kit.GOING
TIER_CHARS = '0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ'
# height3d's surfaces: TIER_CHARS, then Latin-1 letters, for a composed world's many terraces (tools/kit/compose.py)
SURF_CHARS = TIER_CHARS + ''.join(chr(c) for c in range(0xc0, 0x250) if chr(c).isalpha())
BLOCKING_CLASSES = ('setpiece', 'vignette', 'dress')
# A building's open archways: ranges of its width (u, from its centre, +x to the right when it faces south) left out of
# its footprint. The great hall's gatehouse carries the north road (cells 46 to 49 of the court, 6 u wide) through it
# (kit.json: "whose archway carries the north road through it", pin p5). Belongs in kit.json once the editor reads it.
# The icehouse's arch is 5.5 u wide, and the ground its source hangs over, 3.8 u across, isn't walked on: open only as wide as that, so nobody squeezes past.
# The bridge tower's arch is 3.4 u clear at the ground in its model (bridge-tower.glb, issue #326).
PASSAGES = {'setpiece.great-hall': [(-3.5, 2.5)], 'setpiece.bridge-tower': [(-1.7, 1.7)], 'setpiece.icehouse': [(-2.1, 2.1)]}


def cos_sin(a):
    """cos a and sin a to 12 places: the last digit of libm's answer differs between machines, and a footprint's corner
    may land half-way between two multiples of SNAP, where that digit picks the side."""
    return round(math.cos(a), 12), round(math.sin(a), 12)


def snap(v):
    v = round(v / SNAP) * SNAP
    v = round(v, 2)
    return 0 if v == 0 else (int(v) if v == int(v) else v)


def scene_path(name):
    return os.path.join(HERE, 'scenes', name + '.scene.json')


def scene_hash(name):
    """sha256 of the scene file's bytes with CRLF read as LF (a Windows checkout), first 16 hex digits. The content check
    (game/packages/content/src/scene-room.mjs) takes the same hash."""
    data = open(scene_path(name), 'rb').read().replace(b'\r\n', b'\n')
    return hashlib.sha256(data).hexdigest()[:16]


def treat(up, lo):
    """compile.py's edge treatment for the edge between two terraces, up the higher (by height, then glyph)."""
    drop = round(up['h'] - lo['h'], 6)   # (as compile.py's)
    if 0.3 < drop <= 1.0 and 'steps' in (up.get('edge'), lo.get('edge')) and up.get('walk', True) and lo.get('walk', True) \
            and up.get('edge') != 'wall':
        return 'steps'
    if up.get('mat') == 'water' and lo.get('mat') == 'water': return 'drop'
    if up.get('edge') == 'steps' and drop > 1.0: return 'parapet'
    if up.get('edge') == 'wall': return 'wall'
    if drop < 0.01: return 'seam'
    if drop <= KERB_M: return 'kerb'
    if up.get('edge') == 'open': return 'drop'
    return up.get('edge', 'retain')


PASSABLE = ('kerb', 'steps', 'seam', 'flight')
EDGE_KINDS = ['wall', 'parapet', 'retain', 'drop', 'steps', 'kerb', 'flight', 'flight-side']


ROOT_GAP = 3.6      # u left open between a root's wall and anything else solid: two of the widest walkers abreast
ROOT_LEAST = 1.0    # u: a root with less of it left blocks nobody


def solid(piece):
    """How wide and deep a kit piece blocks (u): its `stem` where it has one, since a tree's crown hangs over ground one
    walks on, else its footprint.
    why: code/2027-01-02-trees-block-by-their-stems"""
    return piece.get('stem', piece['footprint'])


def root_walls(piece, cx, cy, rot, k=1):
    """The walls along a tree's thick roots (kit.json `roots`: from and to, each u across its front and toward it)."""
    fx, fy = cos_sin(rot)
    at = lambda u, v: (cx + (u * fy + v * fx) * k, cy + (-u * fx + v * fy) * k)
    return [at(a, b) + at(c, d) for a, b, c, d in piece.get('roots', ())]


def clear_part(s, others):
    """How much of the wall s, from its start, stays ROOT_GAP from every wall of `others` (an array of them), or None
    where less than ROOT_LEAST does."""
    n = max(2, int(math.hypot(s[2] - s[0], s[3] - s[1]) / 0.25) + 1)
    t = np.linspace(0, 1, n)
    if len(others):
        px, py = s[0] + (s[2] - s[0]) * t[:, None], s[1] + (s[3] - s[1]) * t[:, None]
        ax, ay, dx, dy = others[:, 0], others[:, 1], others[:, 2] - others[:, 0], others[:, 3] - others[:, 1]
        u = np.clip(((px - ax) * dx + (py - ay) * dy) / np.maximum(dx * dx + dy * dy, 1e-9), 0, 1)
        near = (np.hypot(ax + u * dx - px, ay + u * dy - py) < ROOT_GAP + 2 * WALL_HALF).any(axis=1)
        if near.any(): n = int(np.argmax(near))
    end = t[n - 1] if n else 0
    if end * math.hypot(s[2] - s[0], s[3] - s[1]) < ROOT_LEAST: return None
    return (s[0], s[1], s[0] + (s[2] - s[0]) * end, s[1] + (s[3] - s[1]) * end)


def root_parts(trees, every):
    """What blocks of the roots of old trees: `trees` has the root_walls of each, `every` all that is solid besides, as
    (which of the trees it belongs to or -1, its wall)."""
    out, every = [], list(every)
    for n, roots in enumerate(trees):
        others, cut = np.array([s for m, s in every if m != n], dtype=float).reshape(-1, 4), None
        for whole in roots:
            part = None if cut and math.dist(cut, whole[:2]) < 1e-6 else clear_part(whole, others)
            if part is None or math.dist(part[2:], whole[2:]) > 1e-6: cut = whole[2:]    # (what grows on from its end goes with it)
            if part is None: continue
            out.append([snap(v) for v in part])
            every.append((n, out[-1]))
    return out


def footprint_walls(cx, cy, rot, fw, fd, round_, gaps=()):
    """A footprint (fw across its front, fd deep, centred on cx, cy, its front toward rot) -> wall segments in scene u, as
    content's footprintWalls does it: one segment if up to 0.6 deep, two side by side up to 1, else a closed outline
    (a 12-sided ring if round) with rows across the inside. gaps: ranges across its width left open (an archway)."""
    fx, fy = cos_sin(rot)                            # the front
    sx, sy = fy, -fx                                 # across: (sin r, -cos r), +x when the front is south
    world = lambda u, v: (cx + u * sx + v * fx, cy + u * sy + v * fy)
    parts = [(-fw / 2, fw / 2)]
    for g0, g1 in gaps:
        parts = [q for p in parts for q in ((p[0], min(p[1], g0)), (max(p[0], g1), p[1])) if q[1] - q[0] > 1e-6]
    out = []
    for u0, u1 in parts:
        w, h, uc = u1 - u0, fd, (u0 + u1) / 2
        wide = w >= h; short = min(w, h)
        h_long = max(0.0, max(w, h) / 2 - WALL_HALF); h_short = short / 2 - WALL_HALF

        def row(o, half):
            return [(uc - half, o), (uc + half, o)] if wide else [(uc + o, -half), (uc + o, half)]
        segs = []
        if short <= 0.6: segs = [row(0, h_long)]
        elif short <= 1.0: segs = [row(-h_short, h_long), row(h_short, h_long)]
        else:
            hw, hh = w / 2 - WALL_HALF, h / 2 - WALL_HALF
            rnd = round_ and not gaps
            if rnd: corners = [(uc + hw * c, hh * s) for c, s in (cos_sin((i + 0.5) / ROUND_SIDES * 2 * math.pi) for i in range(ROUND_SIDES))]
            else: corners = [(uc - hw, -hh), (uc + hw, -hh), (uc + hw, hh), (uc - hw, hh)]
            segs = [[corners[i], corners[(i + 1) % len(corners)]] for i in range(len(corners))]
            rows = math.ceil((2 * h_short) / FILL_STEP)
            for k in range(1, rows):
                o = -h_short + (k * 2 * h_short) / rows
                segs.append(row(o, h_long * math.sqrt(max(0.0, 1 - (o / h_short) ** 2)) if rnd else h_long))
        for a, b in segs: out.append(world(*a) + world(*b))
    return out


LEAF_GAP = 0.05     # u: a grand gate leaf stops this short of the opening's middle (kit-fence.ts grandGate)


def fence_walls(it):
    """A wall or fence run (compile.py's fence.run, tools/kit/fences.py) -> wall segments in scene u along its centre line:
    each solid span, and each gate that is shut; an open gate leaves its opening clear. Every style blocks, the low
    ones too (a wizard does not climb a 1 m wall; nothing in the sim jumps). A gateway run (a road's open gate
    between two lodges) draws only its leaves (kit-fence.ts), so it walls only them: its short spans beside each lodge
    are undrawn, and the lodge there blocks already."""
    gateway = it.get('style') == 'gateway'
    out = [] if gateway else [(s[0], s[1], s[3], s[4]) for s in it.get('spans', [])]
    out += [(g[0], g[1], g[2], g[3]) for g in it.get('gates', []) if g[6]]
    # an open gate given a swing (a road's gate swung back along its edges) has its two leaves stand solid where they
    # stand: each half the opening, hinged at its edge and turned by the swing (kit-fence.ts grandGate draws the same)
    for g in it.get('gates', []):
        if g[6] or len(g) < 8 or not gateway: continue
        dx, dy = g[2] - g[0], g[3] - g[1]; L = math.hypot(dx, dy)
        if L < 1e-6: continue
        w, sw = L / 2 - LEAF_GAP, math.radians(g[7])
        for (hx, hy), a in (((g[0], g[1]), math.atan2(dy, dx) + sw), ((g[2], g[3]), math.atan2(-dy, -dx) - sw)):
            out.append((hx, hy, hx + w * math.cos(a), hy + w * math.sin(a)))
    return out


def building_walls(b):
    """A placed building (compile.py's buildings(): volumes with outlines in u) -> wall segments in scene u. The volumes
    that block are one outline (their union, set in by a wall's half-thickness so the wall's face is the building's)
    with rows across its inside every FILL_STEP, as a deep footprint. A landing is walked on: its stepped walls are
    open, its other walls are walls, except where they lie against the building. One with no steps is closed on every side,
    so it blocks right across: a Blink into the middle of it would have no way out."""
    walked = lambda v: v['role'] == 'landing' and v.get('steps')
    blocks = [Polygon(v['poly']) for v in b['volumes'] if v['role'] in ('block', 'landing') and not walked(v)] + [Polygon(s['poly']) for s in b.get('solid', [])]
    body = shapely.unary_union(blocks) if blocks else Polygon()
    out = []
    # a piece too thin to survive being set in (a slender pier) closes on a cross, as a column does
    for s in b.get('solid', []):
        if Polygon(s['poly']).buffer(-WALL_HALF, join_style='mitre').is_empty:
            q = s['poly']; out += [tuple(q[0]) + tuple(q[len(q) // 2]), tuple(q[1 % len(q)]) + tuple(q[(len(q) // 2 + 1) % len(q)])]
    inner = body.buffer(-WALL_HALF, join_style='mitre')
    for g in getattr(inner, 'geoms', [inner]):
        if g.is_empty: continue
        ring = list(g.exterior.coords)
        out += [ring[i] + ring[i + 1] for i in range(len(ring) - 1)]
        y0, y1 = g.bounds[1], g.bounds[3]
        rows = math.ceil((y1 - y0) / FILL_STEP)
        for k in range(1, rows):
            y = y0 + k * (y1 - y0) / rows
            cut = g.intersection(shapely.LineString([(g.bounds[0] - 1, y), (g.bounds[2] + 1, y)]))
            for ln in getattr(cut, 'geoms', [cut]):
                if ln.geom_type == 'LineString' and ln.length > 1e-6: out.append(tuple(ln.coords[0]) + tuple(ln.coords[-1]))
    for c in b.get('columns', []):
        # a column's square, set in like the body's outline; a small one closes on a cross
        sq = Polygon(c['poly']).buffer(-WALL_HALF, join_style='mitre')
        if sq.is_empty or sq.area < 1e-4:
            q = c['poly']; out += [tuple(q[0]) + tuple(q[2]), tuple(q[1]) + tuple(q[3])]; continue
        ring = list(sq.exterior.coords)
        out += [ring[i] + ring[i + 1] for i in range(len(ring) - 1)]
    for v in b['volumes']:
        if not walked(v): continue
        p, open_ = v['poly'], set(v['steps'])
        land = Polygon(p).buffer(-WALL_HALF + 1e-6, join_style='mitre')
        if land.is_empty: continue
        # wall i (the poly wound counter-clockwise, as compile.py gives it) set in toward the inside, which is its left
        for i in range(len(p)):
            if i in open_: continue
            (ax, ay), (bx, by) = p[i], p[(i + 1) % len(p)]
            L = math.hypot(bx - ax, by - ay)
            if L < 1e-6: continue
            ux, uy = (bx - ax) / L, (by - ay) / L; nx_, ny_ = -uy * WALL_HALF, ux * WALL_HALF
            line = shapely.LineString([(ax + nx_ - ux * L, ay + ny_ - uy * L), (bx + nx_ + ux * L, by + ny_ + uy * L)]).intersection(land)
            seg = line.difference(body)
            for ln in getattr(seg, 'geoms', [seg]):
                if ln.geom_type == 'LineString' and ln.length > 1e-6: out.append(tuple(ln.coords[0]) + tuple(ln.coords[-1]))
    return out


CHEEK = 0.6    # u a flight's side walls stand out from its paving, as drawn (kit-render.ts: a flight's cheeks, OPEN_SIDE)


def cheek_walls(f, drop):
    """
    The outer faces of flight f's side walls, as segments in scene u. drop(x, y, h) is how far (m) the ground at (x, y)
    lies under the flight's height h there, None where nobody walks. Along each side a wall starts where the drop is over a
    kerb's and runs on, down to the flight's foot, while there is any; each has an end cap at both ends back to the paving's
    edge. why: code/2026-12-22-beside-a-ramp-is-not-on-it
    """
    ax, ay, bx, by, dx, dy, L = f['x'], f['y'], f['x2'], f['y2'], f['dx'], f['dy'], f['len']
    wd = math.hypot(bx - ax, by - ay); ux, uy = (bx - ax) / wd, (by - ay) / wd
    out, n = [], int(math.ceil(L / CELL - 1e-9))
    for edge, sg in ((0.0, -1), (wd, 1)):
        def at(along, off): return (ax + dx * along + ux * (edge + sg * off), ay + dy * along + uy * (edge + sg * off))
        def fall(k):
            t = min((k + 0.5) * CELL, L)
            d = drop(*at(t, CHEEK + CELL / 2), f['h'] - (t / L) * (f['h'] - f['low']))
            return -1.0 if d is None else d
        k = 0
        while k < n:
            if fall(k) <= KERB_M: k += 1; continue
            k0 = k
            while k < n and fall(k) > 0: k += 1
            a, b = k0 * CELL, min(k * CELL, L)
            for p, q in ((at(a, CHEEK), at(b, CHEEK)), (at(a, 0), at(a, CHEEK)), (at(b, 0), at(b, CHEEK))): out.append([*p, *q])
    return out


def merge_runs(cells, n_lines, n_along, make):
    """cells: {(line, i): key}; consecutive i on one line with the same key merge into one run -> make(line, i0, i1, key)."""
    out = []
    for line in range(n_lines):
        start, cur = -1, None
        for i in range(n_along + 1):
            k = cells.get((line, i)) if i < n_along else None
            if start >= 0 and k != cur:
                out.append(make(line, start, i, cur)); start = -1
            if k is not None and start < 0: start, cur = i, k
    return out


def export(name, r=None):
    """The scene called name -> (the file's text, a summary). r: compile.py's result, if already compiled."""
    sc = kit.load_scene(name)
    if r is None: r = kit.compile_scene(sc)
    if r['errors']: raise SystemExit(f'{name}: the scene has {len(r["errors"])} error(s); fix them first:\n  - ' + '\n  - '.join(r['errors']))
    G = sc['G']; W, H = r['size']
    gw, gh = int(round(W / CELL)), int(round(H / CELL))
    if abs(gw * CELL - W) > 1e-9 or abs(gh * CELL - H) > 1e-9: raise SystemExit(f'{name}: {W} x {H} u is not whole cells')
    ox, oy = W / 2, H / 2
    terr = sc['terraces']; tid = [t['id'] for t in terr]; by_glyph = {t['glyph']: k for k, t in enumerate(terr)}
    walk_t = [t.get('walk', True) and t.get('edge') != 'wall' for t in terr]
    problems = []

    # ---- each cell's terrace: the compiled floors at the cell centres, lowest first so the highest wins ----
    xs = (np.arange(gw) + 0.5) * CELL; ys = (np.arange(gh) + 0.5) * CELL
    PX, PY = np.meshgrid(xs, ys)
    # A centre within SEAM of a floor's edge is on the edge, and on the edge is outside; a crack in a floor thinner than
    # 2 SEAM is closed first. compile.py's unions leave hairline cracks and last-digit noise along the edges they cut,
    # which differ between machines, and many centres lie exactly on an edge.  why: code/2026-12-12-room-export-seams
    surf = np.full((gh, gw), -1, dtype=np.int32)
    for f in sorted(r['floors'], key=lambda f: (f['h'], f['t'])):
        geom = shapely.union_all([Polygon(p[0], p[1:]) for p in f['polys']])
        geom = geom.buffer(SEAM, join_style='mitre').buffer(-2 * SEAM, join_style='mitre')
        surf[shapely.contains_xy(geom, PX, PY)] = by_glyph[f['t']]
    # a centre on a seam between two floors belongs to neither: give it a neighbour's (the first in N, W, E, S)
    gaps = np.argwhere(surf < 0)
    for cy, cx in gaps:
        for dx, dy in ((0, -1), (-1, 0), (1, 0), (0, 1)):
            x, y = cx + dx, cy + dy
            if 0 <= x < gw and 0 <= y < gh and surf[y, x] >= 0: surf[cy, cx] = surf[y, x]; break
    holes = int((surf < 0).sum())
    if holes: problems.append(f'{holes} cell(s) no floor covers')
    surf[surf < 0] = by_glyph[min(by_glyph, key=lambda g: (terr[by_glyph[g]]['h'], g))]
    h_t = np.array([t['h'] for t in terr])
    # compile.py draws water at one height as one body, the first such terrace's: each cell goes back to the terrace of its nearest corner of that water
    grid = np.array([[by_glyph[ch] for ch in row] for row in sc['corners']])
    alike = lambda k: [j for j, t in enumerate(terr) if t.get('mat') == 'water' and (t['h'], t.get('edge')) == (terr[k]['h'], terr[k].get('edge'))]
    for k in range(len(terr)):
        if terr[k].get('mat') != 'water' or len(alike(k)) < 2: continue
        cells = np.argwhere(surf == k)
        near = np.full(len(cells), np.inf); own = np.full(len(cells), k)
        cx, cy = (cells[:, 1] + 0.5) * CELL / G, (cells[:, 0] + 0.5) * CELL / G
        for i, j in ((0, 0), (1, 0), (0, 1), (1, 1)):
            x, y = np.minimum(np.floor(cx).astype(int) + i, grid.shape[1] - 1), np.minimum(np.floor(cy).astype(int) + j, grid.shape[0] - 1)
            d = np.where(np.isin(grid[y, x], alike(k)), (cx - x) ** 2 + (cy - y) ** 2, np.inf); m = d < near
            near[m] = d[m]; own[m] = grid[y, x][m]
        surf[cells[:, 0], cells[:, 1]] = own

    # ---- flights: their footprint's cells, the stair between the head (top) and the foot ----
    flights = sorted((i for i in r['instances'] if i['p'] == 'connector.flight'), key=lambda i: i['src'])
    fl = np.full((gh, gw), -1, dtype=np.int32)
    fl_h = np.zeros((gh, gw))
    for k, f in enumerate(flights):
        ax, ay, bx, by, dx, dy, L = f['x'], f['y'], f['x2'], f['y2'], f['dx'], f['dy'], f['len']
        wd = math.hypot(bx - ax, by - ay); ux, uy = (bx - ax) / wd, (by - ay) / wd
        along = (PX - ax) * dx + (PY - ay) * dy; across = (PX - ax) * ux + (PY - ay) * uy
        m = (along > 0) & (along < L) & (across > 0) & (across < wd)
        fl[m] = k
        fl_h[m] = (f['h'] - (along / L) * (f['h'] - f['low']))[m]
    is_fl = fl >= 0
    walk = np.where(is_fl, True, np.array(walk_t)[surf])
    cell_h = np.where(is_fl, fl_h, h_t[surf])

    # ---- edges between neighbouring cells ----
    lie = Slopes(sc['slopes'], len(sc['corners'][0]), len(sc['corners'])) if sc.get('slopes') else None   # (slopes.py)
    def edge(a, b, off):
        """The edge from cell a to cell b (off = b - a): (kind, passable) or None where nothing parts them."""
        fa, fb = fl[a], fl[b]
        if fa >= 0 or fb >= 0:
            if fa == fb: return None
            if fa >= 0 and fb >= 0: return 'flight-side', False
            f = flights[fa if fa >= 0 else fb]; o = off if fa >= 0 else (-off[0], -off[1])
            if (o[0], o[1]) in ((f['dx'], f['dy']), (-f['dx'], -f['dy'])): return 'flight', bool(walk[a] and walk[b])
            return 'flight-side', False
        ta, tb = surf[a], surf[b]
        if ta == tb: return None
        A, B = terr[ta], terr[tb]
        up, lo = (A, B) if (A['h'], A['glyph']) > (B['h'], B['glyph']) else (B, A)
        k = treat(up, lo)
        if lie and k == 'drop' and walk[a] and walk[b] and lie.joined((a[1] + b[1] + 1) / 2 * CELL / G, (a[0] + b[0] + 1) / 2 * CELL / G, A['h'], B['h']): return 'seam', True
        return k, bool(k in PASSABLE and walk[a] and walk[b])

    def low_cliff(a, b, kind):
        """Is the blocked edge between walked cells a and b one that shots fly over: a low bank of water that asks for it (a bay that freezes), or the edge of a low bench that does (a mine's); or a cliff of any height whose top is `shots: down` (archers stand up there)?"""
        up, lo = (a, b) if cell_h[a] > cell_h[b] else (b, a); t = terr[surf[lo]]
        if kind == 'drop' and terr[surf[up]].get('shots') == 'down': return True
        if kind != 'drop' or fl[a] >= 0 or fl[b] >= 0 or abs(cell_h[a] - cell_h[b]) >= LOW_WATER_M: return False
        return (t.get('mat') == 'water' and t.get('shots') == 'over') or (terr[surf[up]].get('mat') != 'water' and terr[surf[up]].get('shots') == 'over')

    stair = is_fl.copy()
    h_edges, v_edges, h_cliff, v_cliff = {}, {}, {}, {}
    steps_at = []
    for y in range(gh):
        for x in range(gw):
            for (dx, dy), store, cliff in (((1, 0), v_edges, v_cliff), ((0, 1), h_edges, h_cliff)):
                x2, y2 = x + dx, y + dy
                if x2 >= gw or y2 >= gh: continue
                e = edge((y, x), (y2, x2), (dx, dy))
                if e is None: continue
                kind, ok = e
                if kind == 'seam': continue
                ha, hb = round(float(cell_h[y, x]), 2), round(float(cell_h[y2, x2]), 2)
                top = max(ha, hb) + (PARAPET_M if kind == 'parapet' else 0)
                key = (EDGE_KINDS.index(kind), round(top, 2), ha, hb)
                # horizontal edges lie on row line y + 1, running along x; vertical ones on column line x + 1, along y
                if dy: store[(y + 1, x)] = key
                else: store[(x + 1, y)] = key
                if not ok and walk[y, x] and walk[y2, x2]: cliff[(y + 1, x) if dy else (x + 1, y)] = (float(cell_h[y, x]), float(cell_h[y2, x2]), low_cliff((y, x), (y2, x2), kind))
                if kind == 'steps' and not is_fl[y, x] and not is_fl[y2, x2]:
                    lower, d = ((y2, x2), (dx, dy)) if cell_h[y, x] > cell_h[y2, x2] else ((y, x), (-dx, -dy))
                    steps_at.append((lower, d, abs(float(cell_h[y, x] - cell_h[y2, x2]))))
    # steps: their treads lie on the lower side, 0.5 u of going for every 0.15 m of drop (compile.py's steps-runout)
    for (cy, cx), (dx, dy), drop in steps_at:
        n = math.ceil(drop / RISE * GOING / CELL - 1e-9); t = surf[cy, cx]
        for s in range(n):
            y, x = cy + dy * s, cx + dx * s
            if not (0 <= x < gw and 0 <= y < gh) or surf[y, x] != t or is_fl[y, x]: break
            stair[y, x] = True

    # ---- tiers and the height rows ----
    used = sorted({float(h_t[t]) for t in np.unique(surf)})
    tier_of_h = {h: k for k, h in enumerate(used)}
    if len(used) > len(TIER_CHARS): problems.append(f'{len(used)} heights; a room holds {len(TIER_CHARS)}')
    tier = np.vectorize(lambda t: tier_of_h[float(h_t[t])])(surf)
    # low water: a water terrace that asks for it ("shots": "over"); its banks stop feet and not shots
    low_t = np.array([t.get('mat') == 'water' and t.get('shots') == 'over' for t in terr])
    # a pit: any other terrace nobody walks that asks for the same. It is no water ('o'): nothing wades, freezes or splashes there
    pit = np.array([t.get('mat') != 'water' and t.get('shots') == 'over' for t in terr])[surf] & ~walk
    low = (low_t[surf] & ~walk) | pit
    # water nobody gets to: rock to everybody, but the current is reckoned over the whole river (sim flow.ts)
    past = np.array([bool(t.get('mat') == 'water' and t.get('shut')) for t in terr])[surf] & ~walk
    rows = [''.join('/' if stair[y, x] else TIER_CHARS[tier[y, x]] for x in range(gw)) for y in range(gh)]
    terrain = [''.join('.' if walk[y, x] else 'o' if pit[y, x] else '~' if low[y, x] else '=' if past[y, x] else '#' for x in range(gw)) for y in range(gh)]

    X = lambda cx: snap(cx * CELL - ox)
    Y = lambda cy: snap(cy * CELL - oy)
    # ---- rock: the outline of every blocked cell (none along the room's edge), as content's traceRock ----
    # (2: a low bank, which shots fly over; not under a parapet, whose rail is cover. The far side of low water, where it
    # meets other blocked ground, is walled too, or a shot over it would fly on through.)
    blk = ~walk
    def wall_of(a, b):
        if low[a] or low[b]:
            if blk[a] and blk[b]: return 1 if low[a] != low[b] else None
            up, lo = (a, b) if low[b] else (b, a)
            return 1 if cell_h[up] - cell_h[lo] >= LOW_WATER_M or treat(terr[surf[up]], terr[surf[lo]]) in ('parapet', 'wall') else 2
        return 1 if blk[a] != blk[b] else None
    hr = {(y, x): k for y in range(1, gh) for x in range(gw) if (k := wall_of((y - 1, x), (y, x)))}
    vr = {(x, y): k for x in range(1, gw) for y in range(gh) if (k := wall_of((y, x - 1), (y, x)))}
    runs = merge_runs(hr, gh + 1, gw, lambda y, a, b, k: ([X(a), Y(y), X(b), Y(y)], k)) + \
        merge_runs(vr, gw + 1, gh, lambda x, a, b, k: ([X(x), Y(a), X(x), Y(b)], k))
    rock, low_rock = [s for s, k in runs], [i for i, (s, k) in enumerate(runs) if k == 2]

    # ---- cliffs: blocked edges between walkable cells, merged by the tiers either side ([upper, lower]) ----
    def tier_pair(h):
        tt = [tier_of_h.get(v, min(range(len(used)), key=lambda k: abs(used[k] - v))) for v in h[:2]]
        return (*sorted(tt, key=lambda k: -used[k]), h[2])
    hc = {k: tier_pair(v) for k, v in h_cliff.items()}; vc = {k: tier_pair(v) for k, v in v_cliff.items()}
    cliff_h = merge_runs(hc, gh + 1, gw, lambda y, a, b, k: ([X(a), Y(y), X(b), Y(y)], list(k)))
    cliff_v = merge_runs(vc, gw + 1, gh, lambda x, a, b, k: ([X(x), Y(a), X(x), Y(b)], list(k)))
    cliffs = [(s, k[:2]) for s, k in cliff_h + cliff_v]
    low_rock += [len(rock) + i for i, (s, k) in enumerate(cliff_h + cliff_v) if k[2]]   # (shots fly over these too)
    regions = []
    for name_ in sorted({t['region'] for t in terr if t.get('region')}):
        cy_, cx_ = np.nonzero(np.isin(surf, [k for k, t in enumerate(terr) if t.get('region') == name_]))
        if len(cx_): regions.append(dict(id=name_, x=X(int(cx_.min())), y=Y(int(cy_.min())), w=snap((int(cx_.max() - cx_.min()) + 1) * CELL), h=snap((int(cy_.max() - cy_.min()) + 1) * CELL)))

    # ---- footprints: set pieces, vignettes and dressing ----
    foot = []
    for it in r['instances']:
        pc = kit.KIT['pieces'].get(it['p'], {})
        if pc.get('class') not in BLOCKING_CLASSES or 'footprint' not in pc: continue
        if it.get('up', 0) > 0 or pc.get('height', 99) < MIN_BLOCK_M or pc.get('walked'): continue
        cx_, cy_ = int(it['x'] // CELL), int(it['y'] // CELL)
        near = (walk | low)[cy_:cy_ + 1, cx_:cx_ + 1] if 0 <= cx_ < gw and 0 <= cy_ < gh else walk[:0]
        if it['p'] in PASSAGES:   # (its middle may be shut by what stands in its archway: any ground under it counts)
            rx, ry = (math.hypot(*pc['footprint']) / 2,) * 2
            near = (walk | low)[max(0, int((it['y'] - ry) // CELL)):int((it['y'] + ry) // CELL) + 1, max(0, int((it['x'] - rx) // CELL)):int((it['x'] + rx) // CELL) + 1]
        if not near.any(): continue    # in the woods or the sea: nobody comes near
        foot.append(it)
    foot.sort(key=lambda it: (snap(it['y']), snap(it['x']), it['p']))
    prop_rock, prop_low, rooted = [], [], []
    for it in foot:
        pc = kit.KIT['pieces'][it['p']]
        k = 1 if 'vary' in pc and 'stem' not in pc else it.get('scale', 1)    # a placed piece's own scale; a varied piece blocks at its kit size, but for a stem, which is as thick as it's drawn
        fw, fd = (v * k for v in solid(pc))
        first = len(prop_rock)
        for s in footprint_walls(it['x'], it['y'], it['rot'], fw, fd, pc.get('shape') == 'round', PASSAGES.get(it['p'], ())):
            if it.get('low'): prop_low.append(len(prop_rock))
            prop_rock.append([snap(s[0] - ox), snap(s[1] - oy), snap(s[2] - ox), snap(s[3] - oy)])
        if pc.get('roots'): rooted.append((root_walls(pc, it['x'], it['y'], it['rot'], k), first, len(prop_rock)))
    for b in r.get('buildings', []):
        for s in building_walls(b):
            prop_rock.append([snap(s[0] - ox), snap(s[1] - oy), snap(s[2] - ox), snap(s[3] - oy)])
    for it in r['instances']:
        if it['p'] != 'fence.run': continue
        for s in fence_walls(it):
            prop_rock.append([snap(s[0] - ox), snap(s[1] - oy), snap(s[2] - ox), snap(s[3] - oy)])

    def drop(x, y, h):
        cx, cy = int(x // CELL), int(y // CELL)
        inside = 0 <= cx < gw and 0 <= cy < gh and walk[cy, cx] and not is_fl[cy, cx]
        return h - float(cell_h[cy, cx]) if inside else None
    for f in flights:
        for s in cheek_walls(f, drop):
            prop_rock.append([snap(s[0] - ox), snap(s[1] - oy), snap(s[2] - ox), snap(s[3] - oy)])

    # ---- old trees' roots: each only as far as it leaves a way past everything else solid ----
    of = lambda i: next((n for n, (_, a, b) in enumerate(rooted) if a <= i < b), -1)
    prop_rock += root_parts([[(s[0] - ox, s[1] - oy, s[2] - ox, s[3] - oy) for s in roots] for roots, _, _ in rooted],
                            [(-1, s) for s in rock + [c[0] for c in cliffs]] + [(of(i), s) for i, s in enumerate(prop_rock)])

    # ---- markers and starts ----
    tags = json.load(open(TAGS, encoding='utf-8')).get('markers', {})
    starts, markers, seen, lists = [None] * 4, [], set(), {'dummy': {}, 'portal': {}, 'altar': {}}
    import re
    for o in sorted((o for o in sc.get('objects', []) if o.get('kind') == 'marker'), key=lambda o: o.get('id', '')):
        mid, at = o.get('id'), o.get('at')
        if not isinstance(mid, str) or not re.match(r'^[a-z][a-z0-9-]*$', mid): problems.append(f'marker {mid!r}: id must be lower-case letters, digits and dashes'); continue
        if mid in seen: problems.append(f'two markers are called {mid}'); continue
        seen.add(mid)
        x, y = snap(at[0] * G - ox), snap(at[1] * G - oy)
        m = re.match(r'^start-([0-3])$', mid)
        if m: starts[int(m.group(1))] = [x, y]; continue
        m = re.match(r'^(dummy|portal|altar)-(\d+)$', mid)
        if m: lists[m.group(1)][int(m.group(2))] = [x, y]; continue
        tag = o.get('tag')
        if tag and tag not in tags: problems.append(f'marker {mid}: no marker tag {tag!r} in game/content/tags.json')
        markers.append(dict(id=mid, x=x, y=y, **({'tag': tag} if tag else {})))
    for s in range(4):
        if starts[s] is None: problems.append(f'no marker start-{s} (seat {s}\'s start)')

    low_rock += [len(rock) + len(cliffs) + i for i in prop_low]     # (a low placed piece: counted on after the walls)
    dummies, portals, altars = ([lists[k][n] for n in sorted(lists[k])] for k in ('dummy', 'portal', 'altar'))
    room = dict(id=name, w=snap(W), h=snap(H), terrain=terrain, rock=rock + [c[0] for c in cliffs], starts=[s for s in starts if s],
                dummies=dummies, portals=portals, altars=altars, props=[], propRock=prop_rock, markers=markers, regions=regions,
                **(dict(low=low_rock) if low_rock else {}),
                **(dict(spans=[[snap(x - ox), snap(y - oy), ux, uy, hl, hw] for x, y, ux, uy, hl, hw in r['spans']]) if r.get('spans') else {}),
                height=dict(metres=[snap(h) if abs(h * 100 - round(h * 100)) < 1e-6 else h for h in used], rows=rows, cliffs=[c[1] for c in cliffs], **(dict(slopes=True) if lie else {})))

    # ---- the height-ready data (height3d): surfaces per cell, and every height edge ----
    surfaces = [dict(id=t['id'], kind='terrace', h=t['h']) for t in terr] + \
               [dict(id=f['src'], kind='flight', top=f['h'], bottom=f['low'], dir=[f['dx'], f['dy']]) for f in flights]
    sid = np.where(is_fl, len(terr) + fl, surf)
    srows = [''.join(SURF_CHARS[sid[y, x]] for x in range(gw)) for y in range(gh)]
    he = merge_runs(h_edges, gh + 1, gw, lambda y, a, b, k: [X(a), Y(y), X(b), Y(y), *k])
    ve = merge_runs(v_edges, gw + 1, gh, lambda x, a, b, k: [X(x), Y(a), X(x), Y(b), *k])
    height3d = dict(
        about='Not read by the sim yet. surfaces: each cell\'s surface (rows: a character per cell, its index in surfaces as in '
              'TIER_CHARS). edges: every edge where two surfaces meet at different heights, as runs [x1, y1, x2, y2, kind, top, '
              'hA, hB] in sim units: kind indexes kinds, top is the edge\'s top in metres (a parapet\'s rail), hA the height on '
              'the run\'s upper (smaller y) or left side and hB on the other. A flight cell\'s height is its tread\'s.',
        surfaces=surfaces, rows=srows, kinds=EDGE_KINDS, edges=he + ve)

    doc = dict(
        about='Generated by tools/kit/room.py from tools/kit/scenes/' + name + '.scene.json. Do not edit: change the scene and '
              're-run it. 1 sim u = 1 kit u (0.6 m). A sim point (x, y) is the scene point (x + toScene[0], y + toScene[1]) in u; '
              'a scene corner (cx, cy) is the scene point (cx * G, cy * G).',
        scene=name, sceneHash=scene_hash(name), toScene=[snap(ox), snap(oy)], G=G, room=room, height3d=height3d)
    if problems: raise SystemExit(f'{name}: the room has {len(problems)} problem(s):\n  - ' + '\n  - '.join(problems))
    summary = dict(cells=f'{gw} x {gh}', walkable=int(walk.sum()), stair=int(stair.sum()), rock=len(rock), cliffs=len(cliffs),
                   propRock=len(prop_rock), footprints=len(foot), edges=len(he) + len(ve), markers=len(markers))
    return write_json(doc), summary


def _num(v):
    if isinstance(v, bool): return 'true' if v else 'false'
    if isinstance(v, (int, np.integer)): return str(int(v))
    if isinstance(v, float):
        if v == int(v) and abs(v) < 1e15: return str(int(v))
        return repr(v)
    return json.dumps(v, ensure_ascii=False)


def write_json(doc):
    """JSON in a fixed layout: objects in insertion order, a list of scalars on one line, a list of lists or strings one
    item per line."""
    out = []

    def w(v, ind):
        pad, end = '  ' * (ind + 1), '  ' * ind
        if isinstance(v, dict):
            if not v: out.append('{}'); return
            out.append('{\n')
            for i, (k, x) in enumerate(v.items()):
                out.append(pad + json.dumps(k) + ': '); w(x, ind + 1); out.append(',\n' if i < len(v) - 1 else '\n')
            out.append(end + '}')
        elif isinstance(v, list):
            if not v: out.append('[]'); return
            if all(not isinstance(x, (list, dict, str)) for x in v):
                out.append('[' + ', '.join(_num(x) for x in v) + ']'); return
            if all(isinstance(x, list) and all(not isinstance(y, (list, dict)) for y in x) for x in v) or all(isinstance(x, (str, dict)) for x in v):
                out.append('[\n')
                for i, x in enumerate(v):
                    out.append(pad)
                    if isinstance(x, list): out.append('[' + ', '.join(_num(y) for y in x) + ']')
                    elif isinstance(x, dict): out.append(json.dumps(x, ensure_ascii=False, separators=(', ', ': ')))
                    else: out.append(json.dumps(x, ensure_ascii=False))
                    out.append(',\n' if i < len(v) - 1 else '\n')
                out.append(end + ']'); return
            out.append('[\n')
            for i, x in enumerate(v):
                out.append(pad); w(x, ind + 1); out.append(',\n' if i < len(v) - 1 else '\n')
            out.append(end + ']')
        else:
            out.append(_num(v))
    w(doc, 0)
    return ''.join(out) + '\n'


def out_path(name):
    return os.path.join(OUT_DIR, name + '.room.json')


def write(name, r=None):
    t = time.time()
    text, summary = export(name, r)
    os.makedirs(OUT_DIR, exist_ok=True)
    with open(out_path(name), 'w', encoding='utf-8', newline='\n') as f: f.write(text)
    print(f'{name}: room -> {os.path.relpath(out_path(name))} in {time.time() - t:.1f} s: ' + ', '.join(f'{k} {v}' for k, v in summary.items()))
    return text


def main():
    args = [a for a in sys.argv[1:] if not a.startswith('--')]
    if not args: raise SystemExit('usage: python tools/kit/room.py <scene> [--check | --stdout]')
    name = args[0]
    if '--stdout' in sys.argv: sys.stdout.write(export(name)[0]); return
    if '--check' in sys.argv:
        a, b = export(name)[0], export(name)[0]
        committed = open(out_path(name), encoding='utf-8').read().replace('\r\n', '\n') if os.path.exists(out_path(name)) else None
        if a != b: raise SystemExit(f'{name}: two exports differ')
        if committed != a: raise SystemExit(f'{name}: {os.path.relpath(out_path(name))} is not what the scene exports: run python tools/kit/room.py {name}')
        print(f'{name}: two exports are byte-identical and match the committed file'); return
    write(name)


if __name__ == '__main__':
    main()
