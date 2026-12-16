"""An open gate on a road running east to west, as scene objects: nothing spans the road. A lodge stands at each edge
of the road (gate-lodge or gate-lodge-main). Between the lodges is a fence run of style gateway, whose two iron leaves
stand open, swung back along the road's edges toward the west (fences.py, kit-fence.ts grandGate). A low garden wall
runs east from each lodge, with planting at its foot. Each lodge has a banner on its west side and a lamp on its east
side by the road. yard_buildings.py places the lane's gate with it; the court's main gate was written into
court.scene.json with it (python road_gate.py court).

All in scene corners: x is the gate's line across the road, y_n and y_s are the lodges' middles, and r is a lodge's
half width across its flats.
"""
import io, json, os, sys

LODGE_R = {'gate-lodge': 2.6 / 2 / 1.2, 'gate-lodge-main': 3.2 / 2 / 1.2}
GAP = 0.25       # corners between the paving's edge and a lodge's face
WALL = 6.0       # corners: how far each low wall runs east from its lodge


def gate(prefix, name, x, edge_n, edge_s, lodge='gate-lodge', leaf_h=2.4, wall_h=1.4, emblem='arcane', gap=GAP, wall=WALL, plants_s=True):
    """The objects of one gate across a road whose paving runs from edge_n to edge_s (corners: where the compiler draws
    its edge, half a corner outside its outermost paved corners). plants_s False leaves the south wall's foot bare."""
    r = LODGE_R[lodge]
    yn, ys = round(edge_n - gap - r, 3), round(edge_s + gap + r, 3)
    run = (ys - r) - (yn + r)                     # corners between the lodges' faces
    w = round(run * 2 - 0.2 - 2 * 0.3 - 0.05, 2)  # u: the opening, less the cut at each face and the solid run each side
    o = [{'id': f'{prefix}-lodge-n', 'kind': 'building', 'building': lodge, 'at': [x, yn], 'front': 'S', 'name': f'{name}: the lodge north of the road'},
         {'id': f'{prefix}-lodge-s', 'kind': 'building', 'building': lodge, 'at': [x, ys], 'front': 'S', 'name': f'{name}: the lodge south of the road'},
         {'id': f'{prefix}-leaves', 'kind': 'fence', 'name': f'{name}: its iron leaves, open', 'style': 'gateway', 'h': leaf_h,
          'pts': [[x, yn], [x, ys]], 'gates': [{'at': [x, round((yn + ys) / 2, 3)], 'w': w, 'swing': 90}]},
         {'id': f'{prefix}-wall-n', 'kind': 'fence', 'name': f'{name}: the low wall east from its north lodge', 'style': 'garden', 'h': wall_h,
          'pts': [[x, yn], [x + wall, yn]]},
         {'id': f'{prefix}-wall-s', 'kind': 'fence', 'name': f'{name}: the low wall east from its south lodge', 'style': 'garden', 'h': wall_h,
          'pts': [[x, ys], [x + wall, ys]]}]
    for k, y in (('n', yn), ('s', ys)):
        o.append({'kind': 'vignette', 'id': f'{prefix}-banner-{k}', 'piece': 'dress.banner', 'at': [round(x - r - 0.75, 3), y], 'front': 'S',
                  'parts': {'cloth': 'banner-cloth', 'emblem': emblem}, 'name': f'{name}: a banner by its lodge'})
    o.append({'kind': 'vignette', 'id': f'{prefix}-lamp-n', 'piece': 'dress.hook-lamp', 'at': [round(x + r + 0.6, 3), round(edge_n - 0.55, 3)], 'front': 'S', 'name': f'{name}: a lamp by the road'})
    o.append({'kind': 'vignette', 'id': f'{prefix}-lamp-s', 'piece': 'dress.hook-lamp', 'at': [round(x + r + 0.6, 3), round(edge_s + 0.55, 3)], 'front': 'S', 'name': f'{name}: a lamp by the road'})
    for k, (piece, dx, dy) in enumerate((('setpiece.lavender', wall * 0.5, -1.3), ('setpiece.bush-lilac', wall * 0.85, -1.1)) + ((('setpiece.bush-white', wall * 0.5, 1.0), ('setpiece.lavender', wall * 0.85, 1.2)) if plants_s else ())):
        o.append({'kind': 'setpiece', 'id': f'{prefix}-plant-{k + 1}', 'piece': piece, 'at': [round(x + dx, 3), round((yn if dy < 0 else ys) + dy, 3)], 'front': 'S',
                  'name': f'{name}: planting at its wall\'s foot'})
    return o


# the court's main gate: the east road's paved corners run from 15 to 18 (court.scene.json); its south lodge stands
# on the cliff's lip, so it keeps a smaller gap (still enough for the leaves' stubs to stay off the paving) and no planting south of its wall
COURT = dict(prefix='gate-main', name='the main gate at the east road\'s end, on to the battery', x=93, edge_n=14.5, edge_s=18.5,
             lodge='gate-lodge-main', leaf_h=3.0, wall_h=1.5, gap=0.2, plants_s=False)

if __name__ == '__main__' and sys.argv[1:] == ['court']:
    sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
    import scene
    p = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'scenes', 'court.scene.json')
    sc = json.load(io.open(p, encoding='utf-8'))
    sc['objects'] = [o for o in sc['objects'] if not str(o.get('id', '')).startswith(('gatehouse-', 'gate-main-'))] + gate(**COURT)
    io.open(p, 'w', encoding='utf-8', newline='\n').write(scene.dump(sc))
    print('court: the main gate written')
