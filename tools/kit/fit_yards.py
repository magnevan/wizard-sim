"""Fits what stands in the yards behind the villages' houses into the kit: python tools/kit/fit_yards.py <folder of source .glb>

Astra made the models itself, from its own drawings, in metres (2026-12-28: scripts, drawings and sources in the project's files,
astra/2026-12-28/back-yards/models). They go in as the finds do (fit_finds.py), on a sheet of their own, textures/yards.png, which only a land with such a yard
loads. Which household has what: tools/wilds/yards.mjs. why: docs/decisions/design/2026-12-28-yards-tell-who-lives-there.md
"""
import io
import os
import sys

from PIL import Image

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import fit_finds as ff  # noqa: E402

BY = '2026-12-28 Astra, fit_yards.py'
# as in fit_finds.py: name in the kit: (source, turn, measure, times its own size, cells across on the sheet, how it stands, note)
YARDS = {name: (name, 0, 'm', by, cells, stands, note) for name, by, cells, stands, note in (
    ('kiln', 1.15, 2, 'solid', "a potter's kiln of daubed clay"),
    ('pot-trestle', 1.1, 2, 'solid', 'pots drying on a trestle'),
    ('clay-pit', 1.1, 1, 'solid', 'a pit of wet clay with a spade in it'),
    ('kick-wheel', 1.1, 2, 'solid', "a potter's wheel under a little roof"),
    ('shard-heap', 1.1, 1, 'low', 'broken pots'),
    ('hen-house', 1.15, 2, 'solid', 'a hen house on legs, with its ladder'),
    ('dust-hollow', 1.4, 1, 'low', 'a hollow where hens bathe in dust'),
    ('log-shed', 1.1, 2, 'solid', 'split logs under a little roof'),
    ('trunks', 0.72, 1, 'solid', 'three trunks on beams'),
    ('axe-stump', 1.1, 1, 'solid', 'a stump with the axe in it'),
    ('chips', 1.1, 1, 'low', 'a heap of chips'),
    ('vat-blue', 1.1, 1, 'solid', 'a vat of blue dye'),
    ('vat-red', 1.1, 1, 'solid', 'a vat of red dye'),
    ('vat-yellow', 1.1, 1, 'solid', 'a vat of yellow dye with its paddle'),
    ('dyed-cloth', 1.15, 2, 'solid', 'dyed cloth hung to dry'),
    ('cart-on-block', 0.95, 2, 'solid', 'a cart on a block, one wheel off'),
    ('wheelwright-bench', 1.1, 1, 'solid', 'a bench with a vice'),
    ('wheels-on-post', 1.1, 2, 'solid', 'wheels leaning on a post'),
    ('tyre-stone', 1.1, 1, 'low', 'the stone a wheel is tyred on'),
    ('planks-under-hide', 0.8, 1, 'solid', 'planks kept dry under a hide'),
    ('fish-rack', 1.15, 2, 'solid', 'fish hung to dry'),
    ('gutting-table', 1.1, 1, 'solid', 'a table for gutting fish'),
    ('fish-barrels', 1.1, 1, 'solid', 'two barrels of salted fish'),
    ('hive-shelter', 1.1, 2, 'solid', 'four straw hives under a roof'),
    ('honey-press', 1.15, 2, 'solid', 'a honey press and its crock'),
    ('lavender-bed', 1.15, 2, 'solid', 'a bed of lavender'),
    ('sage-bed', 1.15, 2, 'solid', 'a bed of sage'),
    ('tansy-bed', 1.15, 2, 'solid', 'a bed of tansy'),
    ('goat-shelter', 1.1, 2, 'solid', "a goat's shelter with hay"),
    ('swing', 1.1, 1, 'solid', "a child's swing"),
    ('mud-pies', 1.1, 1, 'low', 'mud pies on a plank'),
    ('woven-bed', 1.1, 1, 'solid', 'carrots in a woven bed'),
    ('bean-poles', 1.1, 2, 'solid', 'beans on poles'),
    ('leaning-bench', 1.1, 1, 'solid', 'an old bench'),
    ('old-plough', 0.95, 2, 'solid', 'a plough the brambles have taken'),
    ('apple-tree', 1.0, 2, 'solid', 'a crooked old apple tree'),
    ('fallen-bed', 1.1, 2, 'solid', 'a bed gone to weeds and poppies'),
)}

TONE = 0.82   # how much of its colour the painted wood keeps: in the game's sun it came out oranger than the fences round it
# a wide top over thin legs, which prints no dark patch on the ground (kit.json `raised`)
RAISED = ('pot-trestle', 'kick-wheel', 'hen-house', 'dyed-cloth', 'wheelwright-bench', 'fish-rack', 'gutting-table', 'hive-shelter', 'goat-shelter', 'swing', 'bean-poles', 'leaning-bench', 'apple-tree')
# the animals, whose models move and are drawn by the client (view3d/animals.ts): how much larger than their own size, and what they are
ANIMALS = {'white-hen': (1.3, 'a white hen'), 'brown-hen': (1.3, 'a brown hen'), 'cock': (1.3, 'a cock'), 'goat': (1.3, 'a goat')}
MODELS = os.path.join(ff.HERE, '..', '..', 'game', 'content', 'assets', 'animals')
# trodden bare at the foot, so no grass stands up through a low or open one (kit-ground.ts, scuffs)
TRODDEN = ('kiln', 'clay-pit', 'kick-wheel', 'shard-heap', 'hen-house', 'dust-hollow', 'log-shed', 'axe-stump', 'vat-blue', 'vat-red', 'vat-yellow', 'goat-shelter', 'woven-bed', 'swing', 'tyre-stone')
# u of ground that stops feet, where that is far less than what is seen
FEET = {'apple-tree': [1.8, 1.6]}



def animals(src, kit, which=ANIMALS, made_by=BY, small=2, more=None):
    """Their models with a lighter picture (its size cut by `small`), metres made the kit's u, and their lines in kit.json. `more`: what else the client reads from a model."""
    os.makedirs(MODELS, exist_ok=True)
    for name, (by, note) in which.items():
        j, bn = ff.fw.read(os.path.join(src, name + '.glb'))
        bn, k = bytes(bn), j['images'][0]['bufferView']
        cut = [bn[v.get('byteOffset', 0):v.get('byteOffset', 0) + v['byteLength']] for v in j['bufferViews']]
        im, to = Image.open(io.BytesIO(cut[k])).convert('RGB'), io.BytesIO()
        im.resize((im.width // small, im.height // small), Image.LANCZOS).save(to, 'JPEG', quality=90)
        cut[k], j['images'][0]['mimeType'], out = to.getvalue(), 'image/jpeg', b''
        for v, q in zip(j['bufferViews'], cut): v.update(byteOffset=len(out), byteLength=len(q)); out += q + b'\0' * (-len(q) % 4)
        j['buffers'][0]['byteLength'] = len(out)
        j['materials'][0].update(name=name, doubleSided=False)
        j['asset']['extras'] = {'scale': round(by / 0.6, 4), **(more or {}).get(name, {})}
        ff.fw.write(os.path.join(MODELS, name + '.glb'), j, out)
        kit['pieces']['dress.' + name] = {'grime': False, 'class': 'dress', 'shape': 'round', 'footprint': [0.8, 0.8], 'height': 0.6, 'scuff': False, 'walked': True, 'animal': name, 'note': f'{note}, which walks about where it is set ({made_by})'}


if __name__ == '__main__':
    if len(sys.argv) != 2: sys.exit(__doc__)
    kit = ff.main(sys.argv[1], YARDS, 'yards', BY, TONE)
    for n in RAISED: kit['pieces']['dress.' + n] = {'raised': True, **kit['pieces']['dress.' + n]}
    for n in TRODDEN: kit['pieces']['dress.' + n]['scuff'] = True
    for n, feet in FEET.items(): kit['pieces']['dress.' + n]['footprint'] = feet
    animals(os.path.join(sys.argv[1], '..', 'animals'), kit)
    ff.tell(kit, [*YARDS, *ANIMALS], 'fit_yards.py')
