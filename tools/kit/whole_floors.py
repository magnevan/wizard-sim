"""Lays a scene's stones (tess_layout.lay_scene), for a scene marked `"wholeFloors": true` with none missing: a floor
indoors that is looked after, where the earth in a hole reads as a stain.

It stands apart from tess_layout.py because that file's text is in every scene's fingerprint (its CODE): a word there
lays every scene again.
"""
import tess_layout as L


def lay_scene(name, data, **kw):
    if not data.get('wholeFloors'): return L.lay_scene(name, data, **kw)
    wear, code = L.WEAR, L.CODE
    L.WEAR = {m: {**w, 'loose': 0.0, 'gone': 0.0, 'dirt': 2.0} for m, w in wear.items()}; L.CODE = code + '|whole'   # (its pieces' keys are its own)
    try: return L.lay_scene(name, data, **kw)
    finally: L.WEAR, L.CODE = wear, code
