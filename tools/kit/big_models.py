"""Keeps single models from standing in for buildings, which are made with the building system.

  python tools/kit/big_models.py                    what's wrong, if anything
  python tools/kit/big_models.py --against <ref>    also: no building was added to the list since that commit
  python tools/kit/big_models.py --word <text> ...  a line each: the building in it that isn't an exception, or "-" (tools/meshy/guard.mjs)

A model in meshy/kit/ as big as a hut (AREA and HEIGHT below), or named like a building, must be in big_models.json,
as one of the buildings made before the rule, as an exception with its reason, or with what it is instead.
why: design/2026-12-26-buildings-from-the-building-system
"""
import glob
import json
import math
import os
import re
import struct
import subprocess
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
KIT = os.path.join(HERE, '..', '..', 'game', 'content', 'generated', 'meshy', 'kit')
LIST = os.path.join(HERE, 'big_models.json')
AREA, HEIGHT = 25.0, 3.0   # u2 of ground and u high (1 u is 0.6 m): 9 m2, a small hut
TALL = 9.0                 # u: a slim thing this high may be a tower
BUILDING = re.compile(r'(\w*(house|tower|mill|building)|hut|cottage|barn|inn|tavern|hall|guildhall|chapel|church|cathedral|temple|smithy|stable|granary'
                      r'|(work)?shop|cabin|shack|hovel|dwelling|home|mansion|manor|castle|keep|library|lodge|villa|shed|village|town|hamlet)(s|es)?', re.I)
FILLER = re.compile(r'(\d+|v\d+|[a-z]|model|picture|sheet|front|facade|ruins?|final|old|new|big|small|half|png|jpe?g|webp)', re.I)   # words that follow a file's real name
HOW = ('Buildings are made with the building system: tools/kit/buildings/<name>.building.json, made in the map editor and placed '
       'as {"kind": "building"} (tools/map-editor/README.md, "Buildings").')
EXCEPTION = ('If the building system really can\'t make this one, first write why under "exceptions" in tools/kit/big_models.json, by its name '
             '("sea-lighthouse": "<the reason, in a sentence>"); then call it exactly that. The reason is read in review.')
REASON = 8   # words: a sentence, not a tag


def plain(text):
    """A phrase as its bare words: no article, number or filler, so that "a sea lighthouse" and sea-lighthouse-2.png are one name."""
    words = re.sub(r'(?<=[a-z])\d+\b', '', re.sub(r'[-_./\\]', ' ', text)).lower().split()
    while words and FILLER.fullmatch(words[-1]): words.pop()
    return [w for w in words if w not in ('a', 'an', 'the', 'one', 'big', 'small', 'old', 'new')]


PARTS = re.compile(r'[,;:()]|\band\b')
AFTER = re.compile(r'\b(?:of|with|in|by|on|at|for|from|to|outside|beside|near|over|under|without|that|which)\b')   # what follows only says more about it


def exception_fault(name, reason):
    """What's wrong with a line under "exceptions", or None. A faulty line lets nothing through."""
    if '-'.join(plain(name)) != name or AFTER.search(name) or PARTS.search(name):
        return 'its name must say which one in plain words, such as sea-lighthouse: no number, article, "old", "big" or "of" in it'
    if len(reason.split()) < REASON: return "say in a sentence why the building system won't do"
    return None


def building_word(text, exceptions=()):
    """The word that says a name or a description is of a building, or None. What it is comes last in a phrase, so an inn's
    sign, a tower shield and a cart outside a barn are not buildings, and a farmhouse of stone is. A name in `exceptions` is let through."""
    allowed = [plain(n) for n in exceptions]
    text = re.sub(r'\b(model|picture|painting|sheet|set|row|pair|group|cluster|ruin|remain|kind|type)s? of\b', ' ', text, flags=re.I)
    for part in PARTS.split(re.sub(r'[-_./\\]', ' ', text)):
        part = AFTER.split(part)[0]
        words = re.sub(r'(?<=[a-z])\d+\b', '', part).split()
        while words and FILLER.fullmatch(words[-1]): words.pop()
        if words and BUILDING.fullmatch(words[-1]) and plain(part) not in allowed: return words[-1]
    return None


def matrix(node):
    if 'matrix' in node: return [[node['matrix'][c * 4 + r] for c in range(4)] for r in range(4)]
    x, y, z, w = node.get('rotation', [0, 0, 0, 1])
    s, t = node.get('scale', [1, 1, 1]), node.get('translation', [0, 0, 0])
    r = [[1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)], [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)],
         [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]]
    return [[r[i][k] * s[k] for k in range(3)] + [t[i]] for i in range(3)] + [[0, 0, 0, 1]]


def size(path):
    """A .glb's width, height and depth, from the box of each of its meshes."""
    with open(path, 'rb') as f:
        n = struct.unpack('<I', f.read(20)[12:16])[0]
        j = json.loads(f.read(n))
    lo, hi = [math.inf] * 3, [-math.inf] * 3

    def walk(i, above):
        node = j['nodes'][i]
        own = matrix(node)
        m = [[sum(above[r][k] * own[k][c] for k in range(4)) for c in range(4)] for r in range(4)]
        for p in j['meshes'][node['mesh']]['primitives'] if 'mesh' in node else []:
            a = j['accessors'][p['attributes']['POSITION']]
            for corner in range(8):
                at = [(a['max'] if corner >> k & 1 else a['min'])[k] for k in range(3)] + [1]
                for r in range(3):
                    v = sum(m[r][k] * at[k] for k in range(4))
                    lo[r], hi[r] = min(lo[r], v), max(hi[r], v)
        for c in node.get('children', []): walk(c, m)

    for i in j['scenes'][j.get('scene', 0)]['nodes']: walk(i, [[float(r == c) for c in range(4)] for r in range(4)])
    return [b - a for a, b in zip(lo, hi)]


def why(name, wdh):
    """Why a model must be in the list, or None."""
    w, h, d = wdh
    if building_word(name): return f'is named like a building ("{building_word(name)}")'
    if (w * d >= AREA and h >= HEIGHT) or h >= TALL: return f'is as big as a building ({w:.1f} x {d:.1f} u, {h:.1f} high)'
    return None


def problems(sizes, listed):
    """What's wrong, a line each. sizes: every model's name and size; listed: big_models.json."""
    built, other, rightly = listed['buildings'], listed['not buildings'], listed.get('exceptions', {})
    out = []
    for name, wdh in sorted(sizes.items()):
        reason = why(name, wdh)
        if reason and not any(name in group for group in (built, other, rightly)):
            out.append(f'{name}.glb {reason}. {HOW} {EXCEPTION} If it isn\'t a building, say what it is under "not buildings" in tools/kit/big_models.json.')
    for name, what in other.items():
        if building_word(what): out.append(f'{name} is under "not buildings" in big_models.json as "{what}", which is a building. {HOW}')
    for name, reason in rightly.items():
        if exception_fault(name, reason): out.append(f'The exception {name} in big_models.json doesn\'t count: {exception_fault(name, reason)}.')
    for name in [*built, *other]:
        if name not in sizes: out.append(f'{name}.glb is gone: take its line out of tools/kit/big_models.json too.')
    for name in built:
        if name in other or name in rightly: out.append(f'{name} is in two lists in big_models.json.')
    return out


def added(now, before):
    """Buildings put on the old list since `before`; a new one belongs under "exceptions"."""
    return [f'{name} was added to "buildings" in big_models.json, a list that only shrinks. {HOW} {EXCEPTION}'
            for name in now['buildings'] if name not in before['buildings']]


def refused(text):
    """The building in a text that may not go to Meshy, or None."""
    with open(LIST, encoding='utf-8') as f: listed = json.load(f).get('exceptions', {})
    return building_word(text, [n for n, reason in listed.items() if not exception_fault(n, reason)])


def load():
    with open(LIST, encoding='utf-8') as f: listed = json.load(f)
    return {os.path.basename(p)[:-4]: size(p) for p in glob.glob(os.path.join(KIT, '*.glb'))}, listed


def tell(names):
    """For the scripts that write kit models: say at once when one of these isn't allowed."""
    sizes, listed = load()
    for line in problems(sizes, listed):
        if line.split('.glb ', 1)[0] in names: print('STOP:', line)


if __name__ == '__main__':
    if sys.argv[1:2] == ['--word']:
        for text in sys.argv[2:]: print(refused(text) or '-')
        sys.exit()
    sizes, listed = load()
    found = problems(sizes, listed)
    if '--against' in sys.argv:
        ref = sys.argv[sys.argv.index('--against') + 1]
        subprocess.run(['git', 'rev-parse', '--verify', '--quiet', ref + '^{commit}'], cwd=HERE, check=True, stdout=subprocess.DEVNULL)
        old = subprocess.run(['git', 'show', f'{ref}:tools/kit/big_models.json'], cwd=HERE, capture_output=True, text=True, encoding='utf-8')
        if old.returncode == 0: found += added(listed, json.loads(old.stdout))
        else: print(f'{ref} has no list yet')
    print('\n'.join(found) or f'{len(sizes)} models, {len(listed["buildings"])} of them buildings from before the rule')
    sys.exit(1 if found else 0)
