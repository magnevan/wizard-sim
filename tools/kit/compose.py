"""A world scene made of places: the stand-in scene (the grey walk) with each built place's own scene set into it at its
district centre, written as one ordinary scene, so compile.py, room.py and the game draw and walk it like any other.

  python tools/kit/compose.py opening            # writes tools/kit/scenes/opening.scene.json
  python tools/kit/compose.py opening --check    # fails unless the written scene is what the world file makes now
  then: python tools/kit/compile.py opening --room, and in game/: npm run content:build

The world file is tools/kit/worlds/<name>.world.json:
  base     the stand-in scene: everything around and between the places
  origin   the base corner where district (0, 0) lies (docs/campaign/01-opening/district.md: x east, y south, u)
  places   each {id, scene, centre: [x, y] district u, dz: m, outside, under, heights, as}: its scene's corners are set
           in over the base (the nearest whole corner to `centre`), its heights raised by dz, except corners on an
           `outside` terrace (the place's own surroundings, where the base's ground shows instead). Optional: `under`
           {base terrace: base terrace} swaps the base's ground left showing inside the place's rectangle (a stand-in's
           own floor), `keep` [base terraces] keeps the base's corners on those terraces over the place's (a road
           running on into the place, so its flight still lands on it), `heights` {terrace: m} sets a terrace's height outright (its water at the base's sea level), and
           `as` {terrace: base terrace} draws a place's terrace as the base's (a road that runs on out of the place), and
           `spare` [base object ids, or `<start>*` for every id that starts so] keeps those base objects though the place's rectangle reaches them (its outside ground
           shows there), and `bare` [marker ids] keeps those markers' own ids (the world's start-0 to start-3, from the place you start in). The base's objects standing in
           a place's rectangle are dropped; the place's objects come in with it, their ids as `<place>.<id>` (a marker:
           `<place>--<id>`, as room.py allows), its terraces' ids as `<place>.<id>`.

  road     optional: the things on the way to cut (road_objects)
  leads    optional: {name: [[x, y], ...]} the routes people lead the way along, district u (markers <name>-<n>)
  lead-paths  optional: the earth paths worn along those routes (lead_paths)

The output is generated: change the world file or the scenes it names, never opening.scene.json.
why: code/2026-12-15-world-scene-composed
"""
import json, math, os, sys

HERE = os.path.dirname(os.path.abspath(__file__))
# glyphs handed to the places' terraces: any the base doesn't use
POOL = [chr(c) for c in range(0x3b1, 0x3ca)] + [chr(c) for c in range(0x430, 0x450)] + [chr(c) for c in range(0x5d0, 0x5eb)]
# object fields that are points or lists of points (in corners), and boxes
POINT = ('at', 'centre', 'a', 'b')
POINTS = ('pts', 'head', 'ends')
BOX = ('area',)


def load(name):
    return json.load(open(os.path.join(HERE, 'scenes', name + '.scene.json'), encoding='utf-8'))


def obj_points(o):
    """Every [x, y] an object stands on (corners)."""
    out = [o[k] for k in POINT if k in o]
    for k in POINTS:
        out += list(o.get(k, []))
    for k in BOX:
        if k in o: out += [o[k][:2], o[k][2:]]
    return out


def moved(o, dx, dy):
    o = json.loads(json.dumps(o))
    for k in POINT:
        if k in o: o[k] = [o[k][0] + dx, o[k][1] + dy] + list(o[k][2:])
    for k in POINTS:
        if k in o: o[k] = [[p[0] + dx, p[1] + dy] + list(p[2:]) for p in o[k]]
    for k in BOX:
        if k in o: a = o[k]; o[k] = [a[0] + dx, a[1] + dy, a[2] + dx, a[3] + dy]
    for g in o.get('gates', []):    # a wall's gates (fences.py)
        g['at'] = [g['at'][0] + dx, g['at'][1] + dy]
    return o


ROW_U = 0.55     # u between a thorn clump's rows, along the road
ROWS = {5: (3, 2), 7: (4, 3), 10: (3, 2, 3, 2)}


def road_objects(road, origin, G):
    """The things on the way to cut (the world file's `road`, district u; sim road.ts): the handcart tipped over, the straw
    goblins spilled from it (markers road-straw-<k>) and the clumps of thorns across the road (markers
    road-thorns-<c>-<k>), each clump's knots in staggered rows across a road that runs east and west. For the view only:
    where each clump grows in from (road-edge-<c>) and the loose runners along the way (road-runner-<i>-<end>)."""
    def at(x, y): return [round(origin[0] + x / G, 3), round(origin[1] + y / G, 3)]
    def mark(name, x, y): return {'kind': 'marker', 'id': name, 'at': at(x, y)}
    out = []
    if 'cart' in road:
        c = road['cart']
        out.append({'kind': 'vignette', 'id': 'road-cart', 'name': 'the handcart the straw goblins fell off', 'piece': 'dress.cart', 'at': at(*c['at']), 'front': c['front'], 'roll': c.get('roll', 0)})
    out += [mark(f'road-straw-{k}', x, y) for k, (x, y) in enumerate(road.get('straw', []))]
    for c, t in enumerate(road.get('thorns', [])):
        rows, k = ROWS[t['knots']], 0
        step = t['width'] / (rows[0] - 1)
        for r, n in enumerate(rows):
            x = t['at'][0] + (r - (len(rows) - 1) / 2) * ROW_U
            for i in range(n):
                out.append(mark(f'road-thorns-{c}-{k}', x, t['at'][1] + (i - (n - 1) / 2) * step))
                k += 1
        out.append(mark(f'road-edge-{c}', *t['edge']))
    for i, ends in enumerate(road.get('runners', [])):
        out += [mark(f'road-runner-{i}-{e}', x, y) for e, (x, y) in enumerate(ends)]
    return out


def rounded(pts, times=3):
    """An open line with its corners cut round (Chaikin), its ends where they were."""
    for _ in range(times):
        out = [pts[0]]
        for a, b in zip(pts, pts[1:]):
            out += [(a[0] * .75 + b[0] * .25, a[1] * .75 + b[1] * .25), (a[0] * .25 + b[0] * .75, a[1] * .25 + b[1] * .75)]
        pts = out + [pts[-1]]
    return pts


def lead_paths(paths, leads, origin, G):
    """The earth paths worn along the routes people lead the way on (the world file's `lead-paths`: {lead, from, to: the
    first and last of the route's points it runs through, counted from 0, w: u wide}): the ground says where they went to
    whoever loses sight of them. Taken from the route itself, so the two can't part. why: code/2026-12-22-walk-to-the-yard"""
    out = []
    for p in paths:
        pts = rounded([tuple(q) for q in leads[p['lead']][p['from']:p['to'] + 1]])
        out.append({'kind': 'wear', 'id': f"lead-path-{p['lead']}", 'name': p['name'], 'w': p['w'],
                    'pts': [[round(origin[0] + x / G, 3), round(origin[1] + y / G, 3)] for x, y in pts]})
    return out


def compose(world):
    base = load(world['base'])
    G = base['G']
    rows = [list(r) for r in base['corners']]
    terraces = list(base['terraces'])
    free = [g for g in POOL if g not in {t['glyph'] for t in terraces}]
    objects = []
    rects, notes = [], []
    placed = []
    for p in world['places']:
        sc = load(p['scene'])
        if sc['G'] != G: raise SystemExit(f"{p['id']}: its G {sc['G']} isn't the base's {G}")
        h, w = len(sc['corners']), len(sc['corners'][0])
        cx = world['origin'][0] + p['centre'][0] / G - (w - 1) / 2
        cy = world['origin'][1] + p['centre'][1] / G - (h - 1) / 2
        ox, oy = math.floor(cx + 0.5), math.floor(cy + 0.5)   # (a tie goes east and south)
        notes.append(f"{p['id']}: {p['scene']} at corner ({ox}, {oy}), {abs(ox - cx) * G:g} u by {abs(oy - cy) * G:g} u off its centre")
        glyph, renamed = {}, {}
        base_glyph = {t['id']: t['glyph'] for t in base['terraces']}
        for t in sc['terraces']:
            if t['id'] in p.get('outside', []): continue
            if t['id'] in p.get('as', {}): glyph[t['glyph']] = base_glyph[p['as'][t['id']]]; renamed[t['id']] = p['as'][t['id']]; continue
            g = free.pop(0)
            renamed[t['id']] = f"{p['id']}.{t['id']}"
            glyph[t['glyph']] = g
            hh = p.get('heights', {}).get(t['id'], t['h'] + p['dz'])
            terraces.append({**t, 'id': f"{p['id']}.{t['id']}", 'glyph': g, 'h': round(hh, 4),
                             'name': f"{t.get('name', t['id'])} ({p['id']})"})
        swap = {base_glyph[a]: base_glyph[b] for a, b in p.get('under', {}).items()}
        keep = {base_glyph[k] for k in p.get('keep', [])}
        for y, r in enumerate(sc['corners']):
            for x, ch in enumerate(r):
                if not (0 <= oy + y < len(rows) and 0 <= ox + x < len(rows[0])): continue
                if ch in glyph and rows[oy + y][ox + x] not in keep: rows[oy + y][ox + x] = glyph[ch]
                elif rows[oy + y][ox + x] in swap: rows[oy + y][ox + x] = swap[rows[oy + y][ox + x]]
        # a lone corner on the place's border (no neighbour on its terrace) (fine at a scene's edge, an island once the base goes on past it) takes
        # the terrace round it
        for y in range(oy, oy + h):
            for x in range(ox, ox + w):
                if not (y in (oy, oy + h - 1) or x in (ox, ox + w - 1)): continue
                nb = [rows[j][i] for i, j in ((x - 1, y), (x + 1, y), (x, y - 1), (x, y + 1)) if 0 <= j < len(rows) and 0 <= i < len(rows[0])]
                if rows[y][x] not in nb: rows[y][x] = max(sorted(set(nb)), key=nb.count)
        rects.append((ox, oy, ox + w - 1, oy + h - 1))
        placed.append((p, sc, ox, oy, renamed))
    # a cell with two opposite corners on one terrace and neither other one on it can't be built (compile.py's saddle):
    # where a place meets the base, one of the other two takes that terrace
    for r in rects:
        for _ in range(4):
            fixed = 0
            for y in range(max(0, r[1] - 1), min(len(rows) - 1, r[3] + 1)):
                for x in range(max(0, r[0] - 1), min(len(rows[0]) - 1, r[2] + 1)):
                    a, b, c, d = rows[y][x], rows[y][x + 1], rows[y + 1][x], rows[y + 1][x + 1]
                    if a == d and b != a and c != a: rows[y][x + 1] = a; fixed += 1
                    elif b == c and a != b and d != b: rows[y][x] = b; fixed += 1
            if not fixed: break
    inside = lambda pt: any(r[0] <= pt[0] <= r[2] and r[1] <= pt[1] <= r[3] for r in rects)
    # the base's objects in a place give way to it; a marker and its `-at` target (a lookout and what it looks at) stay
    # or go together, whichever of them stands in the place
    drop = {o['id'] for o in base['objects'] if any(inside(q) for q in obj_points(o))}
    drop -= {i for p in world['places'] for s in p.get('spare', []) for i in drop if i == s or s.endswith('*') and i.startswith(s[:-1])}   # base objects a place's rectangle reaches but its ground leaves standing
    for o in base['objects']:
        if o.get('kind') != 'marker': continue
        pair = o['id'][:-3] if o['id'].endswith('-at') else o['id'] + '-at'
        if o['id'] in drop and pair not in drop and any(q.get('id') == pair for q in base['objects']): drop.discard(o['id'])
    objects += [o for o in base['objects'] if o['id'] not in drop]
    for p, sc, ox, oy, renamed in placed:
        for o in sc['objects']:
            # an object on a terrace left out goes with it
            if 'terrace' in o and o['terrace'] not in renamed: continue
            m = moved(o, ox, oy)
            m['id'] = (o['id'] if o['id'] in p.get('bare', []) else f"{p['id']}--{o['id']}") if o.get('kind') == 'marker' else f"{p['id']}.{o['id']}"
            if 'terrace' in m: m['terrace'] = renamed[m['terrace']]
            # a dressing with neither area nor terrace dresses its whole scene: here, only the place
            if o.get('kind') == 'dress' and 'area' not in o and 'terrace' not in o: m['area'] = [ox, oy, ox + len(sc['corners'][0]) - 1, oy + len(sc['corners']) - 1]
            objects.append(m)
    objects += road_objects(world.get('road', {}), world['origin'], G)
    # the routes people lead the way along (the world file's `leads`, district u; sim guide.ts): markers <name>-<n>
    objects += [{'kind': 'marker', 'id': f'{name}-{n}', 'at': [round(world['origin'][0] + x / G, 3), round(world['origin'][1] + y / G, 3)]}
                for name, pts in world.get('leads', {}).items() for n, (x, y) in enumerate(pts)]
    objects += lead_paths(world.get('lead-paths', []), world.get('leads', {}), world['origin'], G)
    return {
        'schema': base['schema'], 'name': world['name'], 'G': G, 'terraces': terraces,
        'corners': [''.join(r) for r in rows], 'objects': objects,
        'notes': f"Generated by tools/kit/compose.py from tools/kit/worlds/{world['name']}.world.json: the {world['base']} "
                 f"scene with " + '; '.join(notes) + '. Do not edit: change the world file or the scenes it names.',
    }


def main():
    args = [a for a in sys.argv[1:] if not a.startswith('--')]
    if not args: raise SystemExit(__doc__)
    name = args[0]
    world = {'name': name, **json.load(open(os.path.join(HERE, 'worlds', name + '.world.json'), encoding='utf-8'))}
    from scene import dump   # the one layout of a scene file (scene.py)
    text = dump(compose(world))
    out = os.path.join(HERE, 'scenes', name + '.scene.json')
    if '--check' in sys.argv:
        ok = os.path.exists(out) and open(out, encoding='utf-8').read() == text
        print(f'{name}: ' + ('up to date' if ok else 'stale: run python tools/kit/compose.py ' + name))
        sys.exit(0 if ok else 1)
    open(out, 'w', encoding='utf-8', newline='\n').write(text)
    print(f'wrote {out}')


if __name__ == '__main__':
    main()
