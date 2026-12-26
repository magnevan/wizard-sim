"""Walls and fences drawn as runs (a scene's `fence` objects), laid out by rule so they follow any layout.

A run is a path of corners on the map: {kind: fence, id, name?, style, pts: [[x, y], ...], gates?: [{at: [x, y], w?, kind?,
shut?, swing?}], bent?: [[x, y], ...], h?}. The compiler (compile.py calls fences()) turns each into one `fence.run` instance; the renderer
(game/packages/client/src/world/kit-fence.ts) draws its parts to size from repeated pieces made in code (posts, piers,
panels, coping, caps, gate leaves), and room.py turns its solid stretches into walls. Nothing here is a model: a run
changes with the layout, so its parts are fitted to it, the way a pipe is.

The layout, along the run (all in u, heights in metres):
- stations: the route's corners, the edges of each gate's opening, every place the ground steps (a terrace edge
  crossed), and, between those, posts or piers every STYLES[style]['every'] u, spread evenly;
- posts: one per station, [x, y, ground before, ground after, kind, angle]: kind end (a run's free end), corner, step
  (the ground changes under it), gate (a gate's pier), line (a regular post), butt (an end run into a building or set
  piece: nothing drawn, the run stops at its face) or join (an end on another run: nothing drawn); angle (radians) is
  the bisector of the run's direction there, so a square post turns with a bend;
- spans: the solid stretches between stations, [x0, y0, g0, x1, y1, g1], g the ground at each end (they differ only on
  a ramp or stair, where the ground slopes: styles that rack follow it, the others step their top bay by bay);
- gates: [x0, y0, x1, y1, ground, kind, shut] and, when the gate gives `swing` (degrees, the way kit-fence.ts SWING
  turns), that swing: an opening with its leaves (open unless shut). A gate with a swing has its open leaves stand
  solid (room.py fence_walls): a road's gate swung back along the road's edges (style gateway, leaves `grand`).
- bent (style railing): the spans, by index, whose iron somebody has climbed over and bent down to the run's left, each
  the one nearest a point of the object's `bent`. The low wall under them stands, so nobody walks through; a pier
  between two of them has lost its cap (kit-fence.ts bentIron).

Ground is the topmost terrace under a point, or a flight's slope over it (a stair counts as a slope, so a fence beside
one racks or steps with it rather than stepping on every tread).

Checks: fence-style (no such style), fence-point (fewer than two points, off the map, over no floor), fence-gate (a gate
off its run, narrower than its style allows, wider than its straight stretch holds, overlapping another, or left out
because it would fall on a station; a gate is always either kept or reported, never walled in silence), fence-bent (a bend off its run, or on a run that isn't a railing), fence-building (a run through a building, away from an
end that stops at it) and the warning fence-setpiece (through a set piece).
"""
import math

from shapely.geometry import LineString, Point, Polygon
from shapely.prepared import prep

# Each style's height (m), thickness (u), post or pier spacing (u; None: only where the layout needs one), a post's
# half-width (u), a gate's default width (u), the gate's kind, and whether its top follows a slope (rack) or steps.
STYLES = {
    'field':   dict(h=1.15, thick=0.95, every=None, post=0.0,  gate=3.4, gate_kind='bars',    rack=True),    # dry stone field wall
    'garden':  dict(h=2.4,  thick=0.75, every=7.0,  post=0.5,  gate=2.6, gate_kind='iron',    rack=False),   # the academy's garden wall, coped
    'paling':  dict(h=1.25, thick=0.2,  every=2.6,  post=0.13, gate=2.2, gate_kind='paling',  rack=True),    # wooden paling
    'stakes':  dict(h=1.7,  thick=0.5,  every=2.4,  post=0.2,  gate=2.2, gate_kind='paling',  rack=True),    # what goblins put up: sharpened trunks, no two alike, tied to crooked poles
    'rail':    dict(h=1.05, thick=0.35, every=3.6,  post=0.2,  gate=3.2, gate_kind='bars',    rack=True),    # a village's rail fence: two whole logs let through thick round posts
    'railing': dict(h=1.7,  thick=0.55, every=6.0,  post=0.42, gate=3.0, gate_kind='iron2',   rack=False),   # iron railing on a stone plinth, stone piers
    'gatewall': dict(h=1.5, thick=0.6,  every=3.2,  post=0.45, gate=2.6, gate_kind='iron',    rack=False),   # a gate lodge's low wall: the garden wall, lower, a pier and a sunk panel each bay
    'ringwall': dict(h=0.9, thick=1.1,  every=None, post=0.7,  gate=2.6, gate_kind='iron',    rack=False),   # a yard's low coped wall: its bends mitred, piers only at its ends and gates
    'gateway': dict(h=2.6,  thick=0.3,  every=None, post=0.0,  gate=6.0, gate_kind='grand',   rack=False),   # a road's open gate between two lodges: only its leaves are drawn
}
STEP_MIN = 0.05      # m: the ground changing by more than this within SAMPLE is a step (a terrace edge)
SAMPLE = 0.1         # u between ground samples along a run
END_SNAP = 0.45      # u: an end this near a building, set piece or another run stops at it (butt, join)
GATE_CLEAR = 0.3     # u of solid run at least between a gate's opening and a corner, an end or another gate (more for a style with broad piers)


def fences(objs, floor_u, T, G, nx, ny, flights, placed, footprint, b_geo, err, label):
    """The scene's fence objects -> fence.run instances (see the module's docstring). `flights` are compile.py's
    resolved flights, `placed` its set pieces and vignettes (footprint(v, G) gives each one's polygon in corners) and
    `b_geo` its buildings' volumes (outlines in u)."""
    if not objs: return []
    fl = [(T[ch]['h'], prep(u.buffer(1e-6))) for ch, u in floor_u.items()]

    def flight_at(xu, yu):
        """a flight's ground at a point (u), or None: a ramp's slope, and a stair's taken as one slope too"""
        x, y = xu / G, yu / G
        for f in flights:
            (ax, ay), (bx, by) = f['a'], f['b']; W = math.hypot(bx - ax, by - ay) or 1e-9
            ux, uy = (bx - ax) / W, (by - ay) / W
            across = (x - ax) * ux + (y - ay) * uy
            out = (x - ax) * f['dx'] + (y - ay) * f['dy']
            if -1e-6 <= across <= W + 1e-6 and 1e-6 < out <= f['length'] + 1e-6:
                return f['top_h'] + (f['bot_h'] - f['top_h']) * min(1.0, out / f['length'])
        return None

    def ground(xu, yu):
        g = flight_at(xu, yu)
        if g is not None: return g
        p, best = Point(xu / G, yu / G), None
        for h, pu in fl:
            if (best is None or h > best) and pu.contains(p): best = h
        return best

    # what a run may stop at: buildings' ground volumes and set pieces' footprints, in u
    solids = []
    for b in b_geo:
        for v in b['volumes']:
            if v['role'] != 'above': solids.append(('building', b['src'], Polygon(v['poly'])))
    for v in placed:
        box, pc = footprint(v, G)
        if box is None: continue
        solids.append(('setpiece' if v.get('kind') == 'setpiece' else 'vignette', v['id'],
                       Polygon([(x * G, y * G) for x, y in box.exterior.coords])))

    runs = []
    for o in objs:
        st = STYLES.get(o.get('style', 'field'))
        if st is None:
            err('fence-style', f"{label(o)}: no fence style {o.get('style')!r} (one of {', '.join(STYLES)})", (o.get('pts') or [[0, 0]])[0][:2], [o['id']]); continue
        raw = o.get('pts') or []
        if len(raw) < 2:
            err('fence-point', f"{label(o)}: a fence needs two points or more", raw[0][:2] if raw else None, [o['id']]); continue
        P, bad = [], False
        for p in raw:
            x, y = float(p[0]), float(p[1])
            if not (0 <= x <= nx and 0 <= y <= ny):
                err('fence-point', f"{label(o)}: its point ({x},{y}) is off the map", (x, y), [o['id']]); bad = True; continue
            if ground(x * G, y * G) is None:
                err('fence-point', f"{label(o)}: no floor under its point ({x},{y})", (x, y), [o['id']]); bad = True; continue
            if not P or math.hypot(x * G - P[-1][0], y * G - P[-1][1]) > 1e-6: P.append((x * G, y * G))
        if bad or len(P) < 2: continue
        closed = len(P) > 2 and math.hypot(P[0][0] - P[-1][0], P[0][1] - P[-1][1]) < 1e-6
        runs.append(dict(o=o, st=st, P=P, closed=closed))

    # ends: into a building or set piece (cut to its face), onto another run (a join), or free
    for r in runs:
        r['ends'] = ['end', 'end']
        if r['closed']: r['ends'] = ['loop', 'loop']; continue
        for k, (i, j) in enumerate(((0, 1), (-1, -2))):
            e, nb = r['P'][i], r['P'][j]
            L = math.hypot(nb[0] - e[0], nb[1] - e[1])
            if L < 1e-6: continue
            dx, dy = (e[0] - nb[0]) / L, (e[1] - nb[1]) / L          # outward, past the end
            for what, sid, poly in solids:
                pe = Point(e)
                if poly.distance(pe) > END_SNAP: continue
                if poly.contains(pe):      # cut back to where the run leaves the footprint, a hair inside its face
                    hit = LineString([e, nb]).intersection(poly.exterior)
                else:                      # short of the face: carried on to it
                    hit = LineString([e, (e[0] + dx * END_SNAP * 2, e[1] + dy * END_SNAP * 2)]).intersection(poly.exterior)
                pts_ = [hit] if hit.geom_type == 'Point' else [q for q in getattr(hit, 'geoms', []) if q.geom_type == 'Point']
                if not pts_: continue
                q = min(pts_, key=lambda q: q.distance(pe)) if not poly.contains(pe) else min(pts_, key=lambda q: q.distance(Point(nb)))
                r['P'][i] = (q.x + dx * 0.05, q.y + dy * 0.05)
                r['ends'][k] = 'butt'; r.setdefault('butts', [None, None])[k] = sid
                break
    for r in runs:
        for k, i in enumerate((0, -1)):
            if r['ends'][k] != 'end': continue
            e = Point(r['P'][i])
            for r2 in runs:
                if r2 is r: continue
                if LineString(r2['P']).distance(e) <= END_SNAP:
                    line = LineString(r2['P']); q = line.interpolate(line.project(e))
                    r['P'][i] = (q.x, q.y); r['ends'][k] = 'join'; break

    out = []
    for r in runs:
        o, st, P = r['o'], r['st'], r['P']
        line = LineString(P); total = line.length
        if total < 0.5:
            err('fence-point', f"{label(o)}: too short to stand", (P[0][0] / G, P[0][1] / G), [o['id']]); continue
        at = lambda s: line.interpolate(max(0.0, min(total, s)))
        cum = [0.0]
        for a, b in zip(P, P[1:]): cum.append(cum[-1] + math.hypot(b[0] - a[0], b[1] - a[1]))
        seg_of = lambda s: max(0, min(len(P) - 2, next((n for n in range(len(P) - 1) if cum[n + 1] >= s - 1e-9), len(P) - 2)))
        corners = cum[1:-1]

        # gates: an opening on one straight stretch of the run, kept clear of the run's ends, its corners and other gates
        # by more than the distance at which stations fold into one (so a gate's edges always stay stations of their own)
        merge = max(0.15, st['post'] * 2)
        clear = max(GATE_CLEAR, merge + 0.05)
        gates, opens = [], []
        for g in o.get('gates') or []:
            gp = Point(g['at'][0] * G, g['at'][1] * G)
            if line.distance(gp) > 1.5:
                err('fence-gate', f"{label(o)}: its gate at ({g['at'][0]},{g['at'][1]}) is not on the run", tuple(g['at']), [o['id']]); continue
            s = line.project(gp); w = float(g.get('w', st['gate']))
            if w < merge + 0.05:
                err('fence-gate', f"{label(o)}: its gate at ({g['at'][0]},{g['at'][1]}) is {w:.2f} u wide; a {o.get('style', 'field')} gate needs {merge + 0.05:.2f} u at least",
                    tuple(g['at']), [o['id']]); continue
            a, b = s - w / 2, s + w / 2
            n = seg_of(s)
            lo, hi = cum[n] + clear, cum[n + 1] - clear
            if a < lo - 1e-6 or b > hi + 1e-6:
                if hi - lo < w:
                    err('fence-gate', f"{label(o)}: its gate at ({g['at'][0]},{g['at'][1]}) is {w:.1f} u wide, but that stretch of the run holds only {max(0, hi - lo):.1f}",
                        tuple(g['at']), [o['id']]); continue
                a, b = (lo, lo + w) if a < lo else (hi - w, hi)            # slid along to fit its stretch
            if any(a < b2 + clear and b > a2 - clear for a2, b2, _ in opens):
                err('fence-gate', f"{label(o)}: its gate at ({g['at'][0]},{g['at'][1]}) overlaps another gate", tuple(g['at']), [o['id']]); continue
            opens.append((a, b, g))
        opens.sort(key=lambda t: t[0])

        # steps: where the ground jumps between two samples (a terrace edge), found to a hair by halving
        steps = []
        n_s = max(2, int(total / SAMPLE) + 1)
        gs = [ground(at(total * k / (n_s - 1)).x, at(total * k / (n_s - 1)).y) for k in range(n_s)]
        for k in range(n_s - 1):
            g0, g1 = gs[k], gs[k + 1]
            if g0 is None or g1 is None or abs(g1 - g0) <= STEP_MIN: continue
            a, b = total * k / (n_s - 1), total * (k + 1) / (n_s - 1)
            for _ in range(14):
                m = (a + b) / 2; gm = ground(at(m).x, at(m).y)
                if gm is not None and abs(gm - g0) <= STEP_MIN: a = m
                else: b = m
            if not any(abs(a - x) < 1e-3 for x in steps): steps.append((a + b) / 2)
        steps = [s for s in steps if not any(a2 - 1e-6 < s < b2 + 1e-6 for a2, b2, _ in opens)]   # a gate's sill bridges a step

        # stations: hard ones (ends, corners, steps, gate edges), then regular posts between them
        hard = {0.0: 'end', total: 'end'}
        for c in corners: hard[c] = 'corner'
        for s in steps: hard.setdefault(s, 'step')
        for a, b, _ in opens: hard[a] = 'gate'; hard[b] = 'gate'
        keys = sorted(hard)
        merged = []
        for s in keys:   # stations closer than a post's width fold into one (a corner on a step)
            if merged and s - merged[-1][0] < merge:
                rank = ['line', 'step', 'corner', 'gate', 'end']
                if rank.index(hard[s]) > rank.index(merged[-1][1]): merged[-1] = (s if hard[s] in ('gate', 'end') else merged[-1][0], hard[s])
                continue
            merged.append((s, hard[s]))
        stations = list(merged)
        # every gate kept above has both edges as stations; one that lost an edge is reported, never walled in silence
        at_station = lambda x: any(abs(x - s_) < 1e-6 for s_, _ in merged)
        for a, b, g in list(opens):
            if at_station(a) and at_station(b): continue
            err('fence-gate', f"{label(o)}: its gate at ({g['at'][0]},{g['at'][1]}) falls on a corner, step or end and was left out", tuple(g['at']), [o['id']])
            opens.remove((a, b, g))
        if st['every']:
            for (s0, _), (s1, _) in zip(merged, merged[1:]):
                if any(abs(s0 - a) < 1e-6 and abs(s1 - b) < 1e-6 for a, b, _ in opens): continue
                m = int(round((s1 - s0) / st['every']))
                stations += [(s0 + (s1 - s0) * k / m, 'line') for k in range(1, m)]
        stations.sort(key=lambda t: t[0])

        def dir_at(s, side):
            n = seg_of(s + (1e-4 if side > 0 else -1e-4))
            (ax, ay), (bx, by) = P[n], P[n + 1]; L = math.hypot(bx - ax, by - ay) or 1e-9
            return (bx - ax) / L, (by - ay) / L

        def g_at(s, side):
            q = at(s + side * 0.02)
            g = ground(q.x, q.y)
            return g if g is not None else ground(at(s).x, at(s).y) or 0.0

        posts = []
        for k, (s, kind_) in enumerate(stations):
            q = at(s)
            d0, d1 = dir_at(s, -1), dir_at(s, 1)
            if s <= 1e-6: d0 = d1
            if s >= total - 1e-6: d1 = d0
            bx, by = d0[0] + d1[0], d0[1] + d1[1]
            ang = math.atan2(by, bx) if math.hypot(bx, by) > 1e-6 else math.atan2(d1[1], d1[0])
            gA, gB = g_at(s, -1) if s > 1e-6 else g_at(s, 1), g_at(s, 1) if s < total - 1e-6 else g_at(s, -1)
            if kind_ == 'end':
                e = 0 if s <= 1e-6 else 1
                kind_ = {'butt': 'butt', 'join': 'join', 'loop': 'corner', 'end': 'end'}[r['ends'][e]]
            if kind_ in ('line', 'corner') and abs(gA - gB) > STEP_MIN: kind_ = 'step'
            posts.append([round(q.x, 4), round(q.y, 4), round(gA, 3), round(gB, 3), kind_, round(ang, 4)])
        if r['closed'] and len(posts) > 1: posts.pop()      # the loop's last station is its first

        spans, gate_out = [], []
        for (s0, _), (s1, _) in zip(stations, stations[1:]):
            if s1 - s0 < 1e-6: continue
            op = next((g for a, b, g in opens if abs(s0 - a) < 1e-6 and abs(s1 - b) < 1e-6), None)
            a, b = at(s0), at(s1)
            g0, g1 = g_at(s0, 1), g_at(s1, -1)
            if op is not None:
                gate_out.append([round(a.x, 4), round(a.y, 4), round(b.x, 4), round(b.y, 4), round(min(g0, g1), 3),
                                 op.get('kind', st['gate_kind']), 1 if op.get('shut') else 0] + ([float(op['swing'])] if 'swing' in op else []))
            else:
                spans.append([round(a.x, 4), round(a.y, 4), round(g0, 3), round(b.x, 4), round(b.y, 4), round(g1, 3)])

        bent = set()
        for q in o.get('bent') or []:
            d, k = min((LineString([(a[0], a[1]), (a[3], a[4])]).distance(Point(q[0] * G, q[1] * G)), k) for k, a in enumerate(spans)) if spans else (9, 0)
            if o.get('style') != 'railing' or d > 1.5: err('fence-bent', f"{label(o)}: no railing to bend at ({q[0]},{q[1]})", tuple(q[:2]), [o['id']]); continue
            bent.add(k)

        # checks: through a building or set piece, away from the ends that stop at one
        flagged = set()
        for what, sid, poly in solids:
            if sid in (r.get('butts') or []) : continue
            hit = line.intersection(poly.buffer(-0.1))
            if hit.is_empty or hit.length < 0.2 or sid in flagged: continue
            flagged.add(sid)
            c = hit.representative_point() if hasattr(hit, 'representative_point') else hit.centroid
            if what == 'building':
                err('fence-building', f"{label(o)}: runs through a building ({sid}) at ({c.x / G:.1f},{c.y / G:.1f}); end it at the wall or go round",
                    (c.x / G, c.y / G), [o['id'], sid])
            else:
                err('fence-setpiece', f"{label(o)}: runs through {sid} at ({c.x / G:.1f},{c.y / G:.1f})", (c.x / G, c.y / G), [o['id'], sid], 'warning')

        hm = float(o.get('h', st['h']))
        out.append(dict(p='fence.run', x=round(P[0][0], 4), y=round(P[0][1], 4), h=min(min(p_[2], p_[3]) for p_ in posts), rot=0,
                        src=o['id'], name=label(o), style=o.get('style', 'field'), hm=hm, thick=st['thick'],
                        pts=[[round(x, 4), round(y, 4)] for x, y in P], closed=1 if r['closed'] else 0,
                        ends=r['ends'], posts=posts, spans=spans, gates=gate_out, **({'bent': sorted(bent)} if bent else {})))
    return out
