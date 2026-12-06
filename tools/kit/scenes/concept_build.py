"""Shared by the make-concept-*.py scripts: writes a concept rebuild's scene from a list of building parts.

build(name, W, H, parts, objects, notes): each part is a dict with g (its glyph), name, h (eaves, m), box (c0, c1, r0, r1,
painted in order, later parts over earlier) or cells (a list of such boxes), and any building fields (roof, ridge,
storeys, dormers, chimneys, corners, pitch)."""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(HERE))
import scene as S


def build(name, W, H, parts, objects, notes, skin=None):
    rows = [['P'] * W for _ in range(H)]
    terr = [dict(id='t-ground', glyph='P', name='the paving', h=0, mat='cobble', edge='parapet')]
    for n, p in enumerate(parts):
        p = dict(p); g = p.pop('g'); boxes = p.pop('cells', None) or [p.pop('box')]
        for c0, c1, r0, r1 in boxes:
            for r in range(r0, r1 + 1):
                for c in range(c0, c1 + 1): rows[r][c] = g
        terr.append(dict(id=f'b-{g}', glyph=g, kind='building', edge='wall', walk=False, mat='roof', **p))
    sc = dict(schema=1, name=f'concept-{name}', G=2, notes=notes, terraces=terr, corners=[''.join(r) for r in rows], objects=objects, **(dict(skin=skin) if skin else {}))
    open(os.path.join(HERE, f'concept-{name}.scene.json'), 'w', encoding='utf-8', newline='\n').write(S.dump(sc))
    print(f'wrote concept-{name}')


def edge(id_, x, y, v, name=None):
    return dict(id=id_, kind='edge', at=[x, y], v=v, **(dict(name=name) if name else {}))
