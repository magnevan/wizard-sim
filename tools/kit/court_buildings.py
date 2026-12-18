"""The court's real buildings from the building system, in place of the grey massing blocks (PR 291).

  python tools/kit/court_buildings.py     # rewrites tools/kit/buildings/court-*.building.json and the court scene's placements
  then: python tools/kit/compose.py opening, python tools/kit/compile.py court --room, python tools/kit/compile.py opening --room,
  and in game/: npm run content:build

Every footprint and height is the massing's (court-mass-*, Magne passed the scale and the deep gate hall on 2026-12-18);
this dresses them in the academy's stonework (start-cloister, range-academy: limestone, blue slate, traceried windows
under blunt points, pilasters, cornice and brackets) and gives the hall the showpiece's extras:
- court-hall: the deep gate hall (14 x 21 m, 26 m to its eaves), its gable end on the forecourt with the north road's
  pointed arch (9 m) moulded in three orders on jamb shafts, its ribbed vault lit by lamps, a great traceried window
  over it and a round emblem in the gable; clerestory windows down both sides above the wings; two octagonal towers (34 m walls, spires); side wings (18 m) of five storeys of windows;
- court-wing: a range piece one range deep, three storeys over an arcade on its front with a lean-to roof, end
  pavilions a storey taller under steep hipped roofs; stood with its own length (each wing's placement);
- court-gatehouse: the east gate, its gables along the road, the road's arch through it, two octagonal towers;
- court-boathouse: the quay's boathouse, a wide boat door on the water side.
"""
import json, math, os

from scene import dump   # the scenes' one layout

HERE = os.path.dirname(os.path.abspath(__file__))
BUILDINGS = os.path.join(HERE, 'buildings')
SCENE = os.path.join(HERE, 'scenes', 'court.scene.json')
ST = 3.4                     # m a storey


def rect(x0, x1, y0, y1):
    return [[x0, y0], [x1, y0], [x1, y1], [x0, y1]]


def octo(cx, cy, r):
    """An octagon round (cx, cy), r cells to its corners; its edge i faces (i + 1) * 45 degrees (0 east, 90 south)."""
    return [[round(cx + r * math.cos(math.pi / 8 + i * math.pi / 4), 4), round(cy + r * math.sin(math.pi / 8 + i * math.pi / 4), 4)] for i in range(8)]


def roof(kind, pitch, axis='x', **kw):
    r = {'kind': kind, 'pitch': pitch, 'axis': axis, 'edge': 0, 'eave': 0.35, 'verge': 0.3, 'thick': 0.22, 'cap': 0.12, 'finial': 1.0}
    r.update(kw)
    return r


def courses(*bands, plinth=1.2, brackets=True):
    """Plinth, a band at each height (m above the base), cornice and (unless told not) brackets under it."""
    c = [{'id': 'c1', 'name': 'plinth', 'profile': 'plinth', 'at': 0, 'from': 'base', 'scale': plinth, 'wrap': True},
         {'id': 'c2', 'name': 'cornice', 'profile': 'cornice', 'at': 0, 'from': 'top', 'scale': 1.25, 'wrap': True}]
    if brackets:
        c.append({'id': 'c3', 'name': 'brackets', 'profile': 'modillion', 'at': 0.26, 'from': 'top', 'scale': 1.2, 'wrap': True, 'dash': {'width': 0.2, 'every': 0.7}})
    for k, h in enumerate(bands):
        c.append({'id': f'b{k + 1}', 'name': 'stringcourse', 'profile': 'band', 'at': h, 'from': 'base', 'scale': 1.3, 'wrap': True})
    return c


def piers(spacing=3.0, width=0.5, depth=0.2, pinnacle=1.0, spaced=True):
    p = [{'id': 'p2', 'name': 'corners', 'kind': 'pilaster', 'place': 'corners', 'width': width + 0.1, 'depth': depth + 0.04, 'spacing': 3, 'from': 0, 'to': 0.5, 'pinnacle': pinnacle, 'strip': True}]
    if spaced:
        p.insert(0, {'id': 'p1', 'name': 'pilasters', 'kind': 'pilaster', 'place': 'spaced', 'width': width, 'depth': depth, 'spacing': spacing, 'from': 0, 'to': 0.5})
    return p


def windows(id, walls, rows, every, sill, width=1.15, height=2.3, place='bays', head='low', mullions=1, **kw):
    w = {'id': id, 'name': 'windows', 'kind': 'window', 'count': 1, 'width': width, 'height': height, 'sill': sill, 'head': head,
         'depth': 0.3, 'frame': 0.06, 'mullions': mullions, 'transom': round(sill + height * 0.55 - sill, 2) if mullions else 0,
         'hood': True, 'walls': walls, 'rows': rows, 'every': every, 'place': place, 'tracery': mullions > 0, 'room': True, 'keystone': True}
    w.update(kw)
    return w


GOLD = {'r:finial': 'gold', 'r:cap': 'gold'}


def vol(id, name, poly, top, rf, **kw):
    v = {'id': id, 'name': name, 'poly': poly, 'base': 0, 'top': top, 'roof': rf}
    v.update(kw)
    return v


def tower(id, name, cx, cy, r, top, bands, faces, sill, rows, every=4.5):
    """An octagonal tower under a spire, lancets on the faces named."""
    return vol(id, name, octo(cx, cy, r), top, roof('hip', 72, eave=0.25, cap=0.1, finial=2.0),
               courses=courses(*bands, plinth=1.3), piers=[],
               openings=[windows('o1', faces, rows, every, sill, width=0.8, height=2.6, place='wall', mullions=0)], paint=GOLD)


def hall():
    H, WING = 26.0, 18.0
    return {
        'schema': 1, 'name': 'court-hall', 'cell': 1.2,
        'notes': "The court's great hall (2026-12-18), its grand north entrance: a deep gate hall 12 x 17.5 cells (14 x 21 m, 26 m to its eaves), its gable end on the forecourt (plan +y) with the north road's pointed arch through it (9 m), moulded in three orders on jamb shafts, its ribbed vault lit by lamps; a great traceried window over the arch and a round emblem in the gable; clerestory windows down both sides above the wings; two octagonal towers at its front corners (34 m walls, spires); side wings 7 x 15 cells, 18 m, five storeys of windows. The massing's footprints and heights (court-mass-hall). Made by tools/kit/court_buildings.py.",
        'volumes': [
            vol('h', 'gate hall', rect(-6, 6, -10.5, 7), H,
                roof('gable', 50, 'y', eave=0.4, verge=0.35, thick=0.25, cap=0.15, finial=1.8, rake=0.3, emblem=3.4, emblemAt=0.3,
                     dormers=[{'id': 'd1', 'name': 'dormers', 'count': 4, 'width': 1.4, 'height': 1.4, 'back': 0.6, 'pitch': 55, 'walls': [1, 3]}]),
                courses=courses(10.6, plinth=1.5), piers=piers(3.6, 0.8, 0.4, 1.6, spaced=False),   # no pilaster down the arch's middle; no band at the wings' eaves, where their roofs meet the hall
                openings=[
                    windows('o1', [2, 0], 1, 0, 11.2, width=5.2, height=7.6, place='wall', head='pointed', mullions=3, transom=4.6, shafts=True),
                    windows('o2', [2], 1, 0, 20.6, width=1.0, height=3.4, place='wall', head='low', mullions=0, count=3),
                    windows('o3', [1, 3], 1, 0, WING + 1.2, width=1.5, height=5.0, place='wall', head='pointed', mullions=1, transom=2.8, count=5)],
                passages=[{'id': 'g1', 'name': 'the north road', 'wall': 2, 'width': 4.8, 'height': 9.0, 'head': 'pointed', 'impost': True, 'keystone': True, 'orders': 3, 'ribs': 2.6, 'lamps': True}],
                paint=GOLD),
            vol('w1', 'west wing', rect(-13, -6, -10, 5), WING,
                roof('gable', 50, 'x', rake=0.26, dormers=[{'id': 'd1', 'name': 'dormers', 'count': 3, 'width': 1.2, 'height': 1.1, 'back': 0.5, 'pitch': 52, 'walls': [0, 2]}]),
                courses=courses(ST + 0.2, 3 * ST + 0.2), piers=piers(3.0),
                openings=[windows('o1', [0, 2, 3], 5, ST, 1.0)],
                features=[{'id': 'f1', 'name': 'chimneys', 'kind': 'chimneys', 'place': 'gables', 'count': 1, 'width': 1.2, 'depth': 0.7, 'rise': 1.4}]),
            vol('w2', 'east wing', rect(6, 13, -10, 5), WING,
                roof('gable', 50, 'x', rake=0.26, dormers=[{'id': 'd1', 'name': 'dormers', 'count': 3, 'width': 1.2, 'height': 1.1, 'back': 0.5, 'pitch': 52, 'walls': [0, 2]}]),
                courses=courses(ST + 0.2, 3 * ST + 0.2), piers=piers(3.0),
                openings=[windows('o1', [0, 1, 2], 5, ST, 1.0)],
                features=[{'id': 'f1', 'name': 'chimneys', 'kind': 'chimneys', 'place': 'gables', 'count': 1, 'width': 1.2, 'depth': 0.7, 'rise': 1.4}]),
            # octagon faces: 0 SE, 1 S, 2 SW, 3 W, 4 NW, 5 N, 6 NE, 7 E; the towers' lancets look out, not into the hall
            tower('t1', 'west tower', -6.6, 6, 2.2, 34.0, (10.6, H), [1, 2, 3], 11.0, 5),
            tower('t2', 'east tower', 6.6, 6, 2.2, 34.0, (10.6, H), [7, 0, 1], 11.0, 5),
        ]}


def wing():
    TOP = 3 * ST
    # the end pavilions stand a storey taller than the range's ridge, so its roof dies into their plain walls under
    # their cornice; no pilaster strips on them for that roof to cut
    END = TOP + 4.0
    stone = dict(courses=courses(ST + 0.1, 2 * ST + 0.1), piers=piers(3.0))
    end = lambda id, name, x0, x1, faces: vol(id, name, rect(x0, x1, -3.5, 1.5), END, roof('hip', 58, finial=1.4, cap=0.12),
                                               courses=courses(ST + 0.1, 3 * ST + 0.1), piers=[],
                                               openings=[windows('o1', faces, 4, ST, 1.0, place='wall')], paint=GOLD)
    return {
        'schema': 1, 'name': 'court-wing', 'cell': 1.2,
        'notes': "A wing of the court (2026-12-18), one range deep: a 3-storey range (10.2 m) with an arcade along its front (plan +y, the square) under a lean-to roof, its end pavilions a storey taller than its ridge (14.2 m) under steep hipped roofs, the range's roof dying into their walls. Stood with its own length; the pavilions keep their size. The massing's footprint and heights (court-mass-arm). Made by tools/kit/court_buildings.py.",
        'range': {'stretch': [-7, 7], 'storey': ST, 'storeys': 3, 'main': ['m']},
        'volumes': [
            vol('m', 'range', rect(-7, 7, -3.5, 1.5), TOP,
                roof('hip', 50, rake=0.26, finial=0, dormers=[{'id': 'd1', 'name': 'dormers', 'count': 4, 'width': 1.2, 'height': 1.1, 'back': 0.5, 'pitch': 52, 'walls': [0, 2]}]),
                openings=[windows('o1', [0, 2], 3, ST, 1.0)],
                features=[{'id': 'f1', 'name': 'chimneys', 'kind': 'chimneys', 'place': 'ridge', 'count': 2, 'width': 1.2, 'depth': 0.7, 'rise': 1.4}],
                **stone),
            end('e0', 'west end pavilion', -10, -7, [0, 2, 3]),
            end('e1', 'east end pavilion', 7, 10, [0, 1, 2]),
            vol('a', 'arcade', rect(-10, 10, 1.5, 4), 4.5, roof('shed', 22, edge=2, eave=0.4, cap=0, finial=0),
                courses=courses(plinth=1.2, brackets=False), piers=[],
                arcade={'walls': [2], 'bay': 3.0, 'pier': 0.7, 'thick': 0.5, 'spring': 2.5, 'head': 'round', 'hood': True, 'impost': True, 'keystone': True}),
        ]}


def gatehouse():
    return {
        'schema': 1, 'name': 'court-gatehouse', 'cell': 1.2,
        'notes': "The court's east gatehouse (2026-12-18) at the east wing's south end: a block 8 x 5 cells (12 m) with its gables along the road (plan +y and -y) and the road's arch through it (two moulded orders, a ribbed and lamp-lit vault), a window and a round emblem over each arch, two octagonal towers (16 m, spires) either side of the road. Placed facing along its road. The massing's footprint and heights (court-mass-gate). Made by tools/kit/court_buildings.py.",
        'volumes': [
            vol('g', 'gatehouse', rect(-4, 4, -2.5, 2.5), 12.0, roof('gable', 52, 'y', rake=0.26, emblem=1.8, finial=1.4),
                courses=courses(6.8, plinth=1.3), piers=piers(3.0, spaced=False, pinnacle=1.2),
                openings=[windows('o1', [0, 2], 1, 0, 7.6, width=1.6, height=3.0, place='wall', mullions=1, transom=1.7)],
                passages=[{'id': 'g1', 'name': 'the east road', 'wall': 2, 'width': 4.8, 'height': 6.0, 'head': 'round', 'impost': True, 'keystone': True, 'orders': 2, 'ribs': 2.0, 'lamps': True}],
                paint=GOLD),
            # octagon faces: 0 SE, 1 S, 2 SW, 3 W, 4 NW, 5 N, 6 NE, 7 E (plan); t1 stands at -x, t2 at +x
            tower('t1', 'tower', -4.8, 0, 2, 16.0, (6.8,), [1, 2, 3, 4, 5], 7.4, 2, every=4.0),
            tower('t2', 'tower', 4.8, 0, 2, 16.0, (6.8,), [5, 6, 7, 0, 1], 7.4, 2, every=4.0),
        ]}


def boathouse():
    return {
        'schema': 1, 'name': 'court-boathouse', 'cell': 1.2,
        'notes': "The boathouse on the court's quay (2026-12-18): one storey and a steep gable, a wide boat door in its front (plan +y, the water), small windows down its sides. The massing's footprint and height (court-mass-block). Made by tools/kit/court_buildings.py.",
        'volumes': [
            vol('b', 'boathouse', rect(-3, 3, -2, 2), 4.5, roof('gable', 52, 'y', rake=0.2, finial=0.8),
                courses=courses(plinth=1.1, brackets=False), piers=piers(3.0, spaced=False, pinnacle=0),
                openings=[{'id': 'o1', 'name': 'boat door', 'kind': 'door', 'walls': [2], 'count': 1, 'width': 3.2, 'height': 3.4, 'sill': 0, 'head': 'round', 'depth': 0.3, 'frame': 0.1, 'mullions': 0, 'hood': True, 'keystone': True},
                          windows('o2', [1, 3], 1, 0, 1.4, width=0.8, height=1.3, place='wall', head='round', mullions=0, count=2, room=False)]),
        ]}


# the scene's placements: id -> (new id, building, name)
PLACED = {
    'cm-hall': ('hall', 'court-hall', 'the great hall, a deep gate hall with towers and wings, its front on the forecourt, the north road through it'),
    'cm-wing-w': ('wing-w', 'court-wing', "the west wing's short arm, SW from the forecourt corner to the elbow, its arcade on the square"),
    'cm-wing-w-long': ('wing-w-long', 'court-wing', "the west wing's long range (library), NW from the elbow to the lawn road, its arcade on the event plaza"),
    'cm-wing-e': ('wing-e', 'court-wing', 'the east wing (workshops), splaying from the forecourt at 45 degrees, its arcade on the square'),
    'cm-gate-e': ('gate-e', 'court-gatehouse', "the east gatehouse at the east wing's south end, its arch along the road"),
    'cm-boathouse': ('boathouse', 'court-boathouse', "the boathouse on the court's quay"),
}


def main():
    for b in (hall(), wing(), gatehouse(), boathouse()):
        with open(os.path.join(BUILDINGS, f"{b['name']}.building.json"), 'w', encoding='utf-8', newline='\n') as f:
            json.dump(b, f, indent=1)
            f.write('\n')
    with open(SCENE, encoding='utf-8') as f:
        s = json.load(f)
    for o in s['objects']:
        if o.get('id') in PLACED:
            o['id'], o['building'], o['name'] = PLACED[o['id']]
    with open(SCENE, 'w', encoding='utf-8', newline='\n') as f:
        f.write(dump(s))
    print('court buildings written')


if __name__ == '__main__':
    main()
