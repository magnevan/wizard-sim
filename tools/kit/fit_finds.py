"""Fits the finds (small things people, goblins and the woods left lying) into the kit: python tools/kit/fit_finds.py <folder of source .glb>

The sources are small models cut from Meshy sheets that Astra painted (2026-12-27), 550 to 3,500 triangles each with a picture of its own.
Every one is scaled to its size in the game (u; 1 u is 0.6 m) as fit_wilds.py does, and all their pictures go on one sheet, textures/finds.png, so
that the whole lot is drawn with one material, whichever of them a land has. Also writes their lines in kit.json (class, size, whether one
walks through it). why: docs/decisions/code/2026-12-27-finds-on-one-sheet.md
"""
import io
import json
import os
import sys

import numpy as np
from PIL import Image, ImageEnhance

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import fit_wilds as fw  # noqa: E402

HERE = os.path.dirname(os.path.abspath(__file__))
SHEET = os.path.join(fw.OUT, '..', '..', 'textures', 'finds.png')
KIT = os.path.join(HERE, 'kit.json')
CELL, ACROSS = 256, 8   # px of a small thing's square on the sheet, and how many of them lie side by side
# name in the kit: (source, turn in degrees, the measure given ('m': the model is in metres, and the next is how much larger to make it), u, cells across on the sheet, how it stands: 'solid', 'low': walked through, 'sunk': so too, and a third of it in the ground, or 'set': so too, and a sixth, note)
FINDS = {
    # by a road
    'milestone': ('milestone', 0, 'y', 2.3, 1, 'solid', 'a leaning milestone with a gilt sun'),
    'broken-wheel': ('broken-wheel', 0, 'x', 2.8, 1, 'solid', 'half a cartwheel sunk in mud'),
    'mender-stones': ('mender-stones', 0, 'x', 2.0, 1, 'solid', "a road mender's stones and shovel"),
    'bedroll': ('bedroll', 0, 'x', 1.9, 1, 'low', 'a rolled blanket, strapped'),
    'cooking-pot': ('cooking-pot', 0, 'x', 0.95, 1, 'low', 'an iron pot with its lid on'),
    'campfire-ring': ('campfire-ring', 0, 'x', 2.1, 1, 'low', 'a ring of stones with burnt wood in it'),
    'ribbon-pole': ('ribbon-pole', 0, 'y', 3.2, 1, 'solid', 'a post travellers tie ribbons to'),
    'old-gatepost': ('old-gatepost', 0, 'y', 2.4, 1, 'solid', 'a gatepost with no gate'),
    'stone-heap': ('stone-heap', 0, 'x', 2.8, 1, 'solid', 'stones picked off a field'),
    # in fields and at the wood's edge
    'field-stones': ('field-stones', 0, 'x', 2.2, 1, 'low', 'a few stones in the grass'),
    'molehills': ('molehills', 0, 'x', 2.4, 1, 'low', 'molehills'),
    'hay-rick': ('hay-rick', 0, 'y', 3.8, 2, 'solid', 'a small rick of hay'),
    'scarecrow': ('scarecrow', 0, 'y', 3.6, 1, 'solid', 'a scarecrow'),
    'handcart': ('handcart', 0, 'x', 3.4, 2, 'solid', 'a handcart'),
    'stone-trough': ('stone-trough', 0, 'x', 2.8, 1, 'solid', 'a stone trough'),
    'dead-branch': ('dead-branch', 90, 'x', 3.6, 1, 'low', 'a fallen branch'),
    'dead-snag': ('dead-snag', 0, 'y', 5.6, 1, 'solid', 'a dead, broken trunk'),
    'mossy-stump': ('mossy-stump', 0, 'x', 2.8, 2, 'solid', 'a mossy stump with mushrooms'),
    'root-plate': ('root-plate', 0, 'y', 3.8, 2, 'solid', 'the roots of a tree the wind threw'),
    'shelf-log': ('shelf-log', 90, 'x', 4.2, 1, 'solid', 'a log with shelf mushrooms'),
    'firewood': ('firewood', 0, 'x', 2.8, 1, 'solid', 'stacked firewood'),
    'sawhorse': ('sawhorse', 0, 'x', 2.4, 1, 'solid', 'a sawhorse with a log on it'),
    # by water
    'stream-boulders': ('stream-boulders', 90, 'x', 3.4, 1, 'solid', 'boulders worn round'),
    'fish-trap': ('fish-trap', 0, 'z', 2.2, 1, 'solid', 'a wicker fish trap'),
    # at a door
    'chopping-block': ('chopping-block', 0, 'x', 1.9, 1, 'solid', 'a chopping block with its axe'),
    'boots-and-broom': ('boots-and-broom', 0, 'x', 1.4, 1, 'solid', 'muddy boots and a broom'),
    'wash-tub': ('wash-tub', 0, 'x', 2.1, 1, 'solid', 'a wash tub'),
    'herb-pots': ('herb-pots', 0, 'x', 2.0, 1, 'solid', 'three pots of herbs'),
    'baskets': ('baskets', 0, 'x', 2.0, 1, 'solid', 'baskets'),
    'cracked-pot': ('cracked-pot', 0, 'y', 1.0, 1, 'low', 'a cracked pot'),
    'straw-hives': ('straw-hives', 0, 'x', 2.9, 1, 'solid', 'two straw beehives on a bench'),
    'washing-line': ('washing-line', 0, 'x', 4.4, 1, 'solid', 'washing on a line'),
    'turf-stack': ('turf-stack', 0, 'x', 3.0, 1, 'solid', 'cut turf, stacked to dry under boards'),
    'toy-cart': ('toy-cart', 0, 'x', 1.7, 1, 'low', "a child's cart with a doll in it"),
    'grindstone': ('grindstone', 0, 'y', 2.5, 1, 'solid', 'a grindstone and a scythe'),
    # left lying in a town in a hurry
    'spilled-barrow': ('tipped-barrow', 0, 'x', 2.4, 1, 'solid', 'a wheelbarrow tipped with its load of bedding'),
    'rocking-horse': ('rocking-horse', 0, 'x', 1.7, 1, 'low', 'a rocking horse'),
    'toppled-chair': ('toppled-chair', 0, 'x', 1.7, 1, 'low', 'a chair on its side with a red scarf over it'),
    'spilled-apples': ('spilled-apples', 0, 'x', 1.3, 1, 'low', 'a basket of apples, spilled'),
    # goblins'
    'cold-fire-ring': ('cold-fire-ring', 0, 'x', 2.6, 1, 'low', 'a fire long out'),
    'drying-hide': ('drying-hide', 0, 'y', 2.7, 1, 'solid', 'a hide stretched to dry'),
    'stolen-sacks': ('stolen-sacks', 0, 'x', 2.6, 1, 'solid', "sacks that were somebody else's"),
    'tent-pegs': ('tent-pegs', 0, 'x', 1.7, 1, 'low', 'pegs, a mallet and rope'),
    'gnawed-bones': ('gnawed-bones', 0, 'x', 1.5, 1, 'low', 'gnawed bones'),
    'goblin-tent-hides': ('goblin-tent-hides', 0, 'x', 5.4, 2, 'solid', "a goblins' round tent of patched hides"),
    'goblin-tent-branch': ('goblin-tent-branch', 0, 'y', 6.0, 2, 'solid', "a goblins' tent of green boughs round a branch"),
    'goblin-tent-boat': ('goblin-tent-boat', 0, 'y', 3.9, 2, 'solid', "a goblins' tent under half a boat"),
    'goblin-tent-boot': ('goblin-tent-boot', 0, 'y', 5.0, 2, 'solid', "a goblins' tent with a boot for a chimney"),
    'goblin-awning': ('goblin-awning', 0, 'y', 4.2, 2, 'solid', 'a stolen awning on four spears'),
    # shepherds', on the chalk
    'wool-hurdle': ('wool-hurdle', 35, 'y', 2.4, 1, 'solid', 'a hurdle with wool caught in it'),
    'shepherds-stool': ('shepherds-stool', 0, 'x', 2.0, 1, 'solid', "a shepherd's stool, crook, cloak and lantern"),
    'fleece': ('fleece', 0, 'x', 1.5, 1, 'low', 'a rolled fleece and the shears'),
    'yoke-buckets': ('yoke-buckets', 0, 'x', 2.6, 1, 'solid', 'two buckets on a yoke, set down'),
    'chalk-sheep': ('chalk-sheep', 0, 'y', 2.8, 1, 'solid', 'a sheep carved in chalk on a heap of blocks'),
    # in the snow
    'snowman': ('snowman', 0, 'y', 2.9, 1, 'solid', "a snowman in a goblin's helmet"),
    'snow-shovel': ('snow-shovel', 0, 'y', 2.4, 1, 'solid', 'a shovel in cleared snow'),
    'small-sled': ('small-sled', 0, 'z', 2.8, 1, 'solid', 'a small sled with a bundle on it'),
    'flag-cairn': ('flag-cairn', 0, 'y', 3.4, 1, 'solid', 'a cairn with a red flag that shows the way in snow'),
    'ice-barrel': ('ice-barrel', 0, 'y', 2.2, 1, 'solid', 'a barrel its ice has burst'),
    # rock that breaks through the ground of the lands without woods
    'slate-rib': ('slate-rib', 0, 'z', 7.0, 2, 'sunk', 'a rib of slate'),
    'slate-split': ('slate-split', 0, 'z', 6.0, 2, 'sunk', 'a rib of slate with a mossy crack'),
    'slate-hump': ('slate-hump', 0, 'z', 6.4, 2, 'sunk', 'a hump of slate the ice scraped'),
    'slate-fan': ('slate-fan', 0, 'z', 5.0, 2, 'sunk', 'slabs of slate lying like fallen books'),
    'slate-turf': ('slate-turf', 0, 'z', 5.6, 2, 'sunk', 'a rib of slate with turf grown over one end'),
    'sarsen': ('sarsen', 0, 'z', 3.4, 1, 'sunk', 'a worn grey stone in the turf'),
    # low slabs between the stones of an old ring; all eight were one model, so they share one picture (PICTURE)
    'kerb-notched': ('kerb-notched', 0, 'x', 5.0, 3, 'set', 'a kerb slab of an old ring, notched'),
    'kerb-spiral': ('kerb-spiral', 0, 'x', 4.2, 3, 'set', 'a kerb slab with a spiral cut in it'),
    'kerb-split': ('kerb-split', 0, 'x', 5.0, 3, 'set', 'a kerb slab cracked in two'),
    'kerb-stub': ('kerb-stub', 0, 'x', 2.7, 3, 'set', 'what is left of a kerb slab'),
    'kerb-swept': ('kerb-swept', 0, 'x', 4.6, 3, 'set', 'a kerb slab with one end reared up'),
    'kerb-circle': ('kerb-circle', 0, 'x', 4.1, 3, 'set', 'a kerb slab with a circle cut in it'),
    'kerb-chipped': ('kerb-chipped', 0, 'x', 4.9, 3, 'set', 'a kerb slab with a corner gone'),
    'kerb-wedge': ('kerb-wedge', 0, 'x', 4.0, 3, 'set', 'a kerb slab sunk at one end'),
    # woodfolk's
    'mushroom-basket': ('mushroom-basket', 0, 'x', 1.5, 1, 'low', 'a basket of mushrooms and a knife'),
    'charcoal-mound': ('charcoal-mound', 0, 'x', 4.4, 2, 'solid', "a charcoal burner's mound"),
    'charm-line': ('charm-line', 0, 'x', 3.4, 1, 'solid', 'charms and bells on a string'),
    'split-log': ('split-log', 0, 'y', 2.0, 1, 'solid', 'a log being split, with wedge and mallet'),
    # in a town that fears the dark
    'candle-crate': ('candle-crate', 0, 'y', 1.6, 1, 'solid', 'a crate of candles'),
    'street-brazier': ('street-brazier', 0, 'y', 2.2, 1, 'solid', 'an iron brazier gone cold'),
    'door-barrier': ('door-barrier', 0, 'y', 3.0, 1, 'solid', 'a door off its hinges, propped up and nailed over'),
    'hand-lanterns': ('hand-lanterns', 0, 'x', 1.8, 1, 'low', 'shuttered hand lanterns'),
    'alarm-bell': ('alarm-bell', 0, 'y', 3.4, 1, 'solid', 'a bell to ring when something comes'),
}
BY = '2026-12-27 Meshy, fit_finds.py'
PICTURE = {n: 'kerb-notched' for n in FINDS if n.startswith('kerb-')}   # finds that share another's picture, and so its square


def places(finds):
    """Where each find's square lies on the sheet, in cells from its top left: the big ones first, row by row."""
    out, taken, rows = {}, set(), 0
    for name, (*_, size, _s, _n) in sorted(finds.items(), key=lambda kv: (-kv[1][4], kv[0])):
        if PICTURE.get(name, name) != name: continue
        y = 0
        while name not in out:
            for x in range(0, ACROSS - size + 1):
                want = {(x + i, y + k) for i in range(size) for k in range(size)}
                if not want & taken: out[name] = (x, y, size); taken |= want; rows = max(rows, y + size); break
            y += 1
    return {n: out[PICTURE.get(n, n)] for n in finds}, rows


def main(src, finds=FINDS, sheet_name='finds', by=BY, tone=1.0, bend=None):
    """`bend`: by name, what moves a piece's corners (n x 3, u, its middle on the origin and its foot on the ground) before it is written."""
    at, rows = places(finds)
    sheet = Image.new('RGB', (ACROSS * CELL, rows * CELL), (110, 90, 70))
    kit = json.load(open(KIT, encoding='utf-8'))
    for name, (source, deg, measure, size, _c, stands, note) in finds.items():
        j, bn = fw.read(os.path.join(src, source + '.glb'))
        node = next(n for n in j['nodes'] if 'mesh' in n)
        prim = j['meshes'][node['mesh']]['primitives'][0]
        a = prim['attributes']
        pos, nor = fw.column(j, bn, a['POSITION']), fw.column(j, bn, a['NORMAL'])
        uva, uvv = j['accessors'][a['TEXCOORD_0']], j['bufferViews'][j['accessors'][a['TEXCOORD_0']]['bufferView']]
        uv = np.ndarray((uva['count'], 2), '<f4', bn, uvv.get('byteOffset', 0) + uva.get('byteOffset', 0), (uvv.get('byteStride', 8), 4)).astype(float)
        ia, iv = j['accessors'][prim['indices']], j['bufferViews'][j['accessors'][prim['indices']]['bufferView']]
        idx = np.frombuffer(bn, {5123: '<u2', 5125: '<u4'}[ia['componentType']], ia['count'], iv.get('byteOffset', 0) + ia.get('byteOffset', 0))
        r, s, t = fw.turn(node)
        c, d = np.cos(np.radians(deg)), np.sin(np.radians(deg))
        r = np.array([[c, 0, d], [0, 1, 0], [-d, 0, c]]) @ r
        p, n = (pos * s) @ r.T, (nor / s) @ r.T
        p = p * size / (0.6 if measure == 'm' else np.ptp(p[:, 'xyz'.index(measure)]))
        lo, hi = p.min(0), p.max(0)
        p -= [(lo[0] + hi[0]) / 2, lo[1] + {'sunk': 0.36, 'set': 0.16}.get(stands, 0.03) * (hi[1] - lo[1]), (lo[2] + hi[2]) / 2]   # (its foot a little in the ground)
        if bend and name in bend: p = bend[name](p)
        n /= np.linalg.norm(n, axis=1, keepdims=True)
        # its picture into its square, and where it is read from there
        tex = j['materials'][0]['pbrMetallicRoughness']['baseColorTexture']['index']
        v = j['bufferViews'][j['images'][j['textures'][tex]['source']]['bufferView']]
        im = Image.open(io.BytesIO(bytes(bn[v.get('byteOffset', 0):v.get('byteOffset', 0) + v['byteLength']]))).convert('RGB')
        if tone != 1: im = ImageEnhance.Color(im).enhance(tone)
        x, y, cells = at[name]
        px = cells * CELL
        sheet.paste(im.resize((px, px), Image.LANCZOS), (x * CELL, y * CELL))
        if uv.min() < -0.01 or uv.max() > 1.01: sys.exit(f'{source}: its picture repeats')
        uv = np.clip(uv, 1 / px, 1 - 1 / px)
        uv = np.stack([(x + uv[:, 0] * cells) / ACROSS, 1 - (y + uv[:, 1] * cells) / rows], 1)   # (read like any painted texture, from the bottom up)
        parts = [p.astype('<f4').tobytes(), n.astype('<f4').tobytes(), uv.astype('<f4').tobytes(), idx.astype('<u2' if len(p) < 65536 else '<u4').tobytes()]
        views, out = [], b''
        for q in parts: views.append({'buffer': 0, 'byteOffset': len(out), 'byteLength': len(q)}); out += q + b'\0' * (-len(q) % 4)
        fw.write(os.path.join(fw.OUT, name + '.glb'), {
            'asset': {'version': '2.0'}, 'scene': 0, 'scenes': [{'nodes': [0]}], 'nodes': [{'name': name, 'mesh': 0}],
            'meshes': [{'primitives': [{'attributes': {'POSITION': 0, 'NORMAL': 1, 'TEXCOORD_0': 2}, 'indices': 3, 'material': 0}]}],
            'materials': [{'name': sheet_name, 'pbrMetallicRoughness': {'metallicFactor': 0, 'roughnessFactor': 0.9}}],
            'accessors': [{'bufferView': 0, 'componentType': 5126, 'count': len(p), 'type': 'VEC3', 'min': p.astype('<f4').min(0).tolist(), 'max': p.astype('<f4').max(0).tolist()},
                          {'bufferView': 1, 'componentType': 5126, 'count': len(p), 'type': 'VEC3'}, {'bufferView': 2, 'componentType': 5126, 'count': len(p), 'type': 'VEC2'},
                          {'bufferView': 3, 'componentType': 5123 if len(p) < 65536 else 5125, 'count': len(idx), 'type': 'SCALAR'}],
            'bufferViews': views, 'buffers': [{'byteLength': len(out)}]}, out)
        w, h, dep = (hi - lo)
        # what stops feet is a little smaller than what is seen
        raised = {'raised': True} if kit['pieces'].get('dress.' + name, {}).get('raised') else {}   # (set by hand: a wide top over a thin foot)
        kit['pieces']['dress.' + name] = {**raised, 'grime': False, 'class': 'dress', 'shape': 'round' if abs(w - dep) < 0.25 * max(w, dep) else 'box', 'footprint': [round(float(w) * 0.9, 1), round(float(dep) * 0.9, 1)],
                                          'height': round(float(h) * 0.6, 2), 'scuff': False, 'atlas': sheet_name, **({'walked': True} if stands != 'solid' else {}), 'note': f'{note} ({by})'}
        print(f'{name}: {w:.1f} x {dep:.1f} x {h:.1f} u, {len(idx) // 3} triangles')
    sheet.save(os.path.join(os.path.dirname(SHEET), sheet_name + '.png'))
    print('sheet', sheet.size)
    return kit


def tell(kit, finds=FINDS, script='fit_finds.py'):
    """Their lines in kit.json, one a piece as it is laid out there, after the wilds' signpost."""
    lines = [q for q in open(KIT, encoding='utf-8').read().split('\n') if not (script in q and q.strip().startswith('"dress.'))]
    after = next(i for i, q in enumerate(lines) if q.strip().startswith('"dress.signpost"'))
    lines[after + 1:after + 1] = [f'    "dress.{n}": {json.dumps(kit["pieces"]["dress." + n], ensure_ascii=False)},' for n in finds]
    with open(KIT, 'w', encoding='utf-8', newline='\n') as f: f.write('\n'.join(lines))


if __name__ == '__main__':
    if len(sys.argv) != 2: sys.exit(__doc__)
    tell(main(sys.argv[1]))
