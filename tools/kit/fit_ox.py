"""Fits the ox who follows a bell, his bell and his yoke into the game: python tools/kit/fit_ox.py <folder with ox/ and props/>

Meshy sculpted them from Astra's drawings, already thinned, and Astra gave him his bones and moves (scripts and sources in the project's
files, land-stories/overnight/models). The client draws them (view3d/ox-model.ts, furrow.ts), so they get no line in kit.json.
why: docs/decisions/code/2026-12-29-the-ox-gets-his-body.md
"""
import io
import json
import os
import sys

import numpy as np
from PIL import Image

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import fit_finds as ff  # noqa: E402

OUT = os.path.join(ff.HERE, '..', '..', 'game', 'content', 'assets', 'ox')
# source, px its picture is wide in the game, u one of its own units is. The ox is as wide as the circles he is in the sim (OX.r); the yoke is measured on him.
THINGS = {'ox': ('ox/ox-moves.glb', 1536, 1.15), 'bell': ('props/bell.glb', 512, 1 / 0.6), 'yoke': ('props/yoke.glb', 512, 1)}

# what his coat keeps of its red, green and blue, so that it is the drawing's chestnut in the game's golden sun and not orange; his pale parts keep theirs
COAT = (0.62, 0.65, 0.74)


def chestnut(im):
    a = np.asarray(im, np.float32); most = a.max(2); full = (most - a.min(2)) / np.maximum(most, 1)
    k = np.clip((full - 0.35) / 0.25, 0, 1)[..., None]
    return Image.fromarray((a * (1 - k + k * np.array(COAT, np.float32))).astype(np.uint8))


def floats(j, bn, a):
    """An accessor of floats as rows."""
    a = j['accessors'][a]; v = j['bufferViews'][a['bufferView']]; o = v.get('byteOffset', 0) + a.get('byteOffset', 0)
    n = {'SCALAR': 1, 'VEC3': 3, 'VEC4': 4}[a['type']]
    return np.frombuffer(bn[o:o + a['count'] * n * 4], '<f4').reshape(-1, n)


def still_ones_out(j, bn):
    """Leaves out the channels in which a bone only stays where it is at rest."""
    for a in j.get('animations', []):
        def moves(c):
            to = c['target']; rest = j['nodes'][to['node']].get(to['path'], [0, 0, 0, 1] if to['path'] == 'rotation' else [0, 0, 0])
            return np.abs(floats(j, bn, a['samplers'][c['sampler']]['output']) - rest).max() > 1e-4
        ch = [c for c in a['channels'] if moves(c)]
        a['samplers'], a['channels'] = [a['samplers'][c['sampler']] for c in ch], [{**c, 'sampler': k} for k, c in enumerate(ch)]
    used = sorted({x for a in j.get('animations', []) for s in a['samplers'] for x in (s['input'], s['output'])}
                  | {x for m in j['meshes'] for p in m['primitives'] for x in (*p['attributes'].values(), p['indices'])}
                  | {s['inverseBindMatrices'] for s in j.get('skins', [])})
    to = {x: k for k, x in enumerate(used)}
    j['accessors'] = [j['accessors'][x] for x in used]
    for a in j.get('animations', []):
        for s in a['samplers']: s.update(input=to[s['input']], output=to[s['output']])
    for m in j['meshes']:
        for p in m['primitives']: p.update(attributes={k: to[x] for k, x in p['attributes'].items()}, indices=to[p['indices']])
    for s in j.get('skins', []): s['inverseBindMatrices'] = to[s['inverseBindMatrices']]


def fit(src, name, wide, scale, strides):
    j, bn = ff.fw.read(src)
    bn = bytes(bn)
    still_ones_out(j, bn)
    kept = sorted({a['bufferView'] for a in j['accessors']} | {j['images'][0]['bufferView']})
    im, pic = Image.open(io.BytesIO((lambda v: bn[v.get('byteOffset', 0):v.get('byteOffset', 0) + v['byteLength']])(j['bufferViews'][j['images'][0]['bufferView']]))).convert('RGB'), io.BytesIO()
    if name == 'ox': im = chestnut(im)
    im.resize((wide, wide), Image.LANCZOS).save(pic, 'JPEG', quality=80)
    views, out = [], b''
    for k in kept:
        v = j['bufferViews'][k]
        q = pic.getvalue() if k == j['images'][0]['bufferView'] else bn[v.get('byteOffset', 0):v.get('byteOffset', 0) + v['byteLength']]
        views.append({**v, 'byteOffset': len(out), 'byteLength': len(q)}); out += q + b'\0' * (-len(q) % 4)
    to = {x: k for k, x in enumerate(kept)}
    for a in j['accessors']: a['bufferView'] = to[a['bufferView']]
    j['images'][0].update(bufferView=to[j['images'][0]['bufferView']], mimeType='image/jpeg')
    j['bufferViews'] = views; j['buffers'][0]['byteLength'] = len(out)
    j['materials'][0].update(name=name, doubleSided=False)
    j['asset']['extras'] = {'scale': round(scale, 4), **({'strides': strides} if strides else {})}
    ff.fw.write(os.path.join(OUT, name + '.glb'), j, out)


if __name__ == '__main__':
    if len(sys.argv) != 2: sys.exit(__doc__)
    os.makedirs(OUT, exist_ok=True)
    walks = json.load(open(os.path.join(sys.argv[1], 'ox', 'ox-moves.json'), encoding='utf-8'))['ox-moves.glb']
    for name, (src, wide, scale) in THINGS.items():
        fit(os.path.join(sys.argv[1], src), name, wide, scale, {m: v['stride'] for m, v in walks.items() if v['stride']} if name == 'ox' else None)
