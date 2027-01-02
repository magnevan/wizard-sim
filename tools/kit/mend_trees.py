#!/usr/bin/env python3
"""The walls of the trees on a land that was laid before they blocked by their stems (kit.json `stem`, `roots`), as room.py makes them today.
Reads {room, kit} on stdin and writes {propRock, low, trees} (how many trees it changed); a tree that blocks by its stem already stays.
game/scripts/mend-lands.mjs runs it. why: code/2027-01-02-kept-lands-are-mended"""
import json, math, os, sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import room as rooms  # noqa: E402


def mend(room, kit):
    pieces, (ox, oy) = rooms.kit.KIT['pieces'], (kit['size'][0] / 2, kit['size'][1] / 2)
    here = lambda s: [rooms.snap(s[0] - ox), rooms.snap(s[1] - oy), rooms.snap(s[2] - ox), rooms.snap(s[3] - oy)]
    props, first = room['propRock'], len(room['rock'])
    at = {}
    for i, s in enumerate(props): at.setdefault(tuple(s), []).append(i)
    gone, walls, rooted = set(), [], []
    for it in kit['instances']:
        pc = pieces.get(it['p'], {})
        if 'stem' not in pc or it.get('up', 0) > 0: continue
        # (as it was: as wide as its footprint, whatever its own scale)
        was = [tuple(here(s)) for s in rooms.footprint_walls(it['x'], it['y'], it['rot'], *pc['footprint'], True)]
        if not all(s in at for s in was): continue
        k = it.get('scale', 1)
        gone.update(i for s in was for i in at[s])
        n = len(rooted) if pc.get('roots') else -1
        if n >= 0: rooted.append([here(s) for s in rooms.root_walls(pc, it['x'], it['y'], it['rot'], k)])
        walls.append((n, [here(s) for s in rooms.footprint_walls(it['x'], it['y'], it['rot'], *(v * k for v in rooms.solid(pc)), True)]))
    stay, to, low = [], {}, []
    for i, s in enumerate(props):
        if i not in gone: to[i] = len(stay); stay.append(s)
    for k in room.get('low', []):
        if k < first: low.append(k)
        elif k - first in to: low.append(first + to[k - first])
    stems = [(n, s) for n, all_ in walls for s in all_]
    out = stay + [s for _, s in stems]
    out += rooms.root_parts(rooted, [(-1, s) for s in room['rock'] + stay] + stems)
    return dict(propRock=out, low=low, trees=len(walls))


if __name__ == '__main__':
    d = json.load(sys.stdin)
    json.dump(mend(d['room'], d['kit']), sys.stdout, separators=(',', ':'))
