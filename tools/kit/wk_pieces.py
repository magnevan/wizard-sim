"""The kit pieces cut from the generated workshops (kit-full/workshops-hi.glb), read by cut_set.py.

Coordinates are read off straight-on pictures of the fitted model at 40 px a u (PX), one per side:
  front: x = px / 40 - 28          back: x = 28 - px / 40
  left (seen from -x): y = 14 - px / 40      right: y = px / 40 - 14
  height z = (1000 - py) / 40 - 1  (the ground is py 960)

PANELS are slabs of one wall, one storey high: (name, side, px0, px1, py top, py bottom, proud, deep). The cutter finds
the wall's own plane inside that rectangle and keeps what lies from `proud` u in front of it to `deep` u behind, so a
panel carries its mouldings, piers and reveals but none of the room behind. A negative `deep` keeps only what stands
clear of the wall (a lamp on its bracket).

PARTS are whole volumes: (name, x0, x1, y0, y1, z0, z1) in the model's u, None for open.
"""
PX = 40
PANELS = [
    # the range's front: one arch between pier centres, and the glazed gallery over it
    ('wk-arcade', 'front', 813, 1020, 690, 960, 1.4, 0.9),
    ('wk-gallery', 'front', 806, 1031, 532, 690, 0.5, 0.5),
    # the smithy's front: the workshop doors between two lamps
    ('wk-gate', 'front', 85, 440, 752, 960, 0.9, 0.7),
    # the smithy's side: a plank door, and two arched windows (the third has a lump over it)
    ('wk-door', 'left', 525, 710, 735, 960, 0.6, 0.7),
    ('wk-window', 'left', 848, 1000, 735, 960, 0.6, 0.7),
    ('wk-window-u', 'left', 848, 1000, 735, 905, 0.6, 0.7),      # the same windows without the plinth, for an upper storey
    # the loft: the hoist doors on their jetty beam (front); an arched door and an arched shutter (back)
    ('wk-loft', 'front', 1785, 1940, 440, 725, 0.75, 0.7),
    ('wk-door2', 'back', 285, 495, 680, 960, 0.6, 0.7),
    ('wk-shutter', 'back', 285, 495, 475, 680, 0.6, 0.7),
    # plain wall from the loft's side: a ground storey on its plinth, and an upper storey
    ('wk-plain-g', 'right', 640, 800, 690, 960, 0.6, 0.6),
    ('wk-plain', 'right', 660, 820, 525, 795, 0.6, 0.6),
    ('wk-plain-g2', 'right', 800, 880, 690, 960, 0.6, 0.6),
    ('wk-plain2', 'right', 800, 880, 525, 795, 0.6, 0.6),
    # one cell of the same wall, for the half cells at a building's corners
    ('wk-quoin-g', 'right', 800, 840, 690, 960, 0.6, 0.6),
    ('wk-quoin', 'right', 800, 840, 525, 795, 0.6, 0.6),
    # a gable end with its barge boards and finial: the smithy's timber truss
    ('wk-gable', 'front', 38, 472, 415, 692, 1.2, 2.4),
]
NO_SLATES = {'wk-gable'}      # panels that lose their upward faces away from the middle (the finial stays)
PARTS = [
    ('wk-chimney', -23.0, -19.3, -7.9, -4.0, 11.0, None),
    ('wk-bellcote', 8.5, 12.25, -5.25, -1.1, 16.5, None),
    ('wk-tank', 23.1, None, -2.9, 1.9, None, 10.8),
]
