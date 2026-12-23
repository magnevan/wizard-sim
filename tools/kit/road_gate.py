"""An open gate on a road running east to west, as scene objects: nothing spans the road. A lodge stands at the road's
north edge (gate-lodge or gate-lodge-main) and a low kiosk at its south edge (gate-kiosk), set a little back from the
paving: the camera looks north, so the kiosk is the one in front of a wizard in the gate, and it is low and never fades.
Between them is a fence run of style gateway, whose two iron leaves stand open, swung back along the road's edges toward
the west (fences.py, kit-fence.ts grandGate). A low wall (style gatewall) runs east from each, with planting at its foot (wall 0: none).
Each wears a banner hung on its south face, and a lamp stands east of each by the road. yard_buildings.py places the
lane's gate with it; the court's main gate is written into court.scene.json with it (python road_gate.py court).

All in scene corners: x is the gate's line across the road, y_n and y_s are the lodges' middles, and r a lodge's half
width across its flats.
"""
import io, json, os, sys

LODGE_R = {'gate-lodge': 1.9 / 2 / 1.2, 'gate-lodge-main': 2.3 / 2 / 1.2, 'gate-kiosk': 1.8 / 2 / 1.2}
BANNER_TOP = {'gate-lodge': 2.95, 'gate-lodge-main': 3.3, 'gate-kiosk': 1.42}   # m: where a banner's rod hangs on the face
BANNER_SCALE = {'gate-lodge': 0.62, 'gate-lodge-main': 0.7, 'gate-kiosk': 0.5}
GAP = 0.25       # corners between the paving's edge and the north lodge's face
KIOSK_GAP = 0.5  # corners (1 u) between the paving's edge and the kiosk's face
WALL = 6.0       # corners: how far each low wall runs east from its lodge


def gate(prefix, name, x, edge_n, edge_s, lodge='gate-lodge', leaf_h=2.9, wall_h=1.3, emblem='star', gap=GAP, wall=WALL, plants_s=True, road='EW', shut=False):
    """The objects of one gate across a road whose paving runs from edge_n to edge_s (corners: where the compiler draws
    its edge, half a corner outside its outermost paved corners). plants_s False leaves the south wall's foot bare.
    shut closes the leaves across the road. wall 0 builds no low walls (a gate set in a longer wall of the place's own).
    road names the road's run: only 'EW' is built. The camera looks north, so on an east-west road the kiosk stands south
    (in front of a wizard in the gate) and the leaves swing along the road's edges; a north-south road would show its
    gate edge on and have no camera side for the kiosk, so it fails here until that form is designed."""
    if road != 'EW':
        raise ValueError(f'{prefix}: road_gate.py lays gates on east-west roads only (road={road!r}): a north-south road '
                         'shows its gate edge on to the camera, and its form is not designed yet')
    rn, rs = LODGE_R[lodge], LODGE_R['gate-kiosk']
    yn, ys = round(edge_n - gap - rn, 3), round(edge_s + KIOSK_GAP + rs, 3)
    run = (ys - rs) - (yn + rn)                   # corners between the lodges' faces
    w = round(run * 2 - 0.2 - 2 * 0.3 - 0.05, 2)  # u: the opening, less the cut at each face and the solid run each side
    o = [{'id': f'{prefix}-lodge-n', 'kind': 'building', 'building': lodge, 'at': [x, yn], 'front': 'S', 'name': f'{name}: the lodge north of the road'},
         {'id': f'{prefix}-lodge-s', 'kind': 'building', 'building': 'gate-kiosk', 'at': [x, ys], 'front': 'S', 'name': f'{name}: the low kiosk south of the road'},
         {'id': f'{prefix}-leaves', 'kind': 'fence', 'name': f'{name}: its iron leaves, {"shut" if shut else "open"}', 'style': 'gateway', 'h': leaf_h,
          'pts': [[x, yn], [x, ys]], 'gates': [{'at': [x, round((yn + ys) / 2, 3)], 'w': w, **({'shut': True} if shut else {'swing': 90})}]},
         ]
    if wall:
        o += [{'id': f'{prefix}-wall-n', 'kind': 'fence', 'name': f'{name}: the low wall east from its north lodge', 'style': 'gatewall', 'h': wall_h,
               'pts': [[x, yn], [x + wall, yn]]},
              {'id': f'{prefix}-wall-s', 'kind': 'fence', 'name': f'{name}: the low wall east from its kiosk', 'style': 'gatewall', 'h': wall_h,
               'pts': [[x, ys], [x + wall, ys]]}]
    for k, y, r, b in (('n', yn, rn, lodge), ('s', ys, rs, 'gate-kiosk')):
        o.append({'kind': 'vignette', 'id': f'{prefix}-banner-{k}', 'piece': 'dress.banner', 'at': [x, round(y + r - 0.12, 3)], 'front': 'S',
                  'parts': {'cloth': 'banner-cloth', 'emblem': emblem, 'hang': 'wall', 'out': '0.26', 'top': str(BANNER_TOP[b]), 'scale': str(BANNER_SCALE[b])},
                  'name': f'{name}: a banner hung on its {"lodge" if k == "n" else "kiosk"}'})
    o.append({'kind': 'vignette', 'id': f'{prefix}-lamp-n', 'piece': 'dress.hook-lamp', 'at': [round(x + rn + 0.6, 3), round(edge_n - 0.55, 3)], 'front': 'S', 'name': f'{name}: a lamp by the road'})
    o.append({'kind': 'vignette', 'id': f'{prefix}-lamp-s', 'piece': 'dress.hook-lamp', 'at': [round(x + rs + 0.6, 3), round(edge_s + 0.55, 3)], 'front': 'S', 'name': f'{name}: a lamp by the road'})
    north = (('setpiece.lavender', 0.3, -1.1), ('setpiece.bush-lilac', 0.55, -1.0), ('setpiece.bush-white', 0.82, -1.1))
    south = (('setpiece.bush-white', 0.3, 1.0), ('setpiece.lavender', 0.55, 1.0), ('setpiece.lavender', 0.82, 1.0)) if plants_s else ()
    for k, (piece, f, dy) in enumerate(north + south):
        o.append({'kind': 'setpiece', 'id': f'{prefix}-plant-{k + 1}', 'piece': piece, 'at': [round(x + (wall or 3.0) * f, 3), round((yn if dy < 0 else ys) + dy, 3)], 'front': 'S',
                  'name': f'{name}: planting at its wall\'s foot'})
    return o


# the court's main gate: the east road's paved corners run from 15 to 18 (court.scene.json); its south lodge stands
# near the cliff's lip, and its north lodge keeps a smaller gap (still enough for the leaves' stubs to stay off the paving)
COURT = dict(prefix='gate-main', name='the main gate at the east road\'s end, on to the battery', x=90, edge_n=14.5, edge_s=18.5,
             lodge='gate-lodge-main', leaf_h=3.4, wall_h=1.4, gap=0.2, plants_s=True)

if __name__ == '__main__' and sys.argv[1:2] == ['court']:
    # court.scene.json is the map editor's source (trace_plan.py SOURCE_SCENES): rewrite its main gate only while what
    # stands there is what this makes, or with --force; --check writes nothing and fails while they differ
    sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
    import scene
    p = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'scenes', 'court.scene.json')
    sc = json.load(io.open(p, encoding='utf-8'))
    mine = lambda o: str(o.get('id', '')).startswith(('gatehouse-', 'gate-main-'))
    now, made = [o for o in sc['objects'] if mine(o)], gate(**COURT)
    norm = lambda v: {k: norm(x) for k, x in v.items()} if isinstance(v, dict) else [norm(x) for x in v] if isinstance(v, list) else (int(v) if isinstance(v, float) and v.is_integer() else v)
    same = json.dumps(norm(sorted(now, key=lambda o: o['id'])), sort_keys=True) == json.dumps(norm(sorted(made, key=lambda o: o['id'])), sort_keys=True)
    if '--check' in sys.argv:
        sys.exit(0 if same else 'court: its main gate is not what road_gate.py COURT makes (edited in the map editor, or the rule changed)')
    if same:
        print('court: the main gate is up to date')
    elif now and '--force' not in sys.argv:
        sys.exit('court: its main gate differs from what road_gate.py makes, and court.scene.json is the editor\'s source: '
                 'pass --force to overwrite it, or --check to only compare')
    else:
        sc['objects'] = [o for o in sc['objects'] if not mine(o)] + made
        io.open(p, 'w', encoding='utf-8', newline='\n').write(scene.dump(sc))
        print('court: the main gate written')
