"""Styles of old paving, for floors with different vibes (2026-12-15, the user: "different versions of the stone path
shader, so we can lay out stones with different vibes for different locations"). Each style is a floor material of
its own (`mat` on a terrace) laid and painted as `weathered` is: tess_layout.py lays it stone by stone from `lay`
(tess_proof.LAY's keys), leaves stones out by `wear` (tess_layout.WEAR's keys) and writes `look` beside its palette,
and the shader's weathered half (kit-stones.ts) reads `look` as two vec4s:

  look = [moss, dust, stain, chip,  grass, mortar, drift, odd,  bury, weeds, crack, tilt]
    moss    moss creeping over the stones' rims in patches (weathered: 1)
    dust    earth carried onto the stones by feet, toward the lawn (1)
    stain   dark stains and soot, in patches (1)
    chip    how chipped and uneven the stones' rims are (1)
    grass   grass growing over the stones toward the lawn (1)
    mortar  0: the joints are earth and moss (weathered); 1: the joints are filled with the style's `jointc` (lime
            mortar, sand), still fading into the ground past the stone. Only for styles in kit-stones.ts OWN_JOINTS:
            the others' joints are pale mortar by rule, from their palette (why: code/2026-12-17-light-joints)
    drift   broad drifts of tone and warmth along the road, over a few metres (0)
    odd     the share of odd stones: a repair in darker or warmer stone (0)
    bury    worn stones half swallowed by the ground, the edge wandering across them (0)
    weeds   how many grass fans grow in the joints and missing stones' holes (0; grown as the lawn's margin grass)
    crack   how many stones are cracked across, one side sunk a little (0)
    tilt    how unevenly worn stones sit, each tipped its own way and so lit differently (0)

Every style keeps its bare holes few (`gone` in `wear`, tess_layout.WEAR) and its stones close in value with gentle hue
variation (why: code/2026-12-16-calmer-roads).

`inlay` (optional): a big field of the style (one laid piece of `min_area` u2 or more) is not left an even field of
stones: a band of a lighter stone `w` u wide frames it `border` u in from its edge, one more crosses it along its short
axis through its centrepiece (the biggest set piece standing in it, else its middle), and a round medallion (`ring` u
across the middle) sits where that axis meets the frame, unless something stands there. Low contrast, as the Astra
target lays it: a different tone of stone, not a painted line. tess_layout.py
inlays() lays them; the shader paints them by the stone's kind `k` (kit-stones.ts). (#281, the battery court's Astra
repaint; why: code/2026-12-18-inlay-bands)

`fray` (optional) lists the floors it frays into at its edge (else tess_layout.LAWNS: lawn and meadow); the client
must fray into the same ground (stone-styles.ts `fray`). `round` (optional) is how far a stone's corners are rounded, as a share of its shorter half-size (tess_proof.ROUND,
0.3, otherwise). `weathered` itself stays in tess_proof.py and tess_layout.py; the client's half of this table is
game/packages/client/src/world/stone-styles.ts (each style's sheet of painted stones and the tile under its gaps).
"""

STYLES = {
    # a formal court: big pale warm limestone flags (cream, to sit with the court's walls) in straight courses, lime mortar, kept swept; it frays only right at
    # the lawn's edge
    'flags': dict(
        lay=dict(a=0.78, b=0.5, vary=0.12, sizes=[0.8, 1.0, 1.0, 1.3], joint=0.035, bevel=0.035, relax=6,
                 pal=[(188, 168, 134), (180, 160, 128), (194, 176, 140), (172, 154, 124), (184, 162, 126), (190, 170, 134)],
                 jointc=(146, 126, 96), tone=0.07, sheet='weathered', grain=0.5, round=0.14),
        wear=dict(edge=0.8, patch=5.0, dirt=0.99, loose=0.004),
        look=[0.25, 0.35, 0.5, 0.5, 0.4, 0.85, 0.6, 0.04, 0.0, 0.12, 0.35, 0.2]),
    # the worn coast road: sun-bleached buff flags of mixed sizes (the walls' warm stone family, never grey-blue under
    # the grade: test_warm_palettes.py), sand in the joints, broken up in patches where the sea wind and carts have had
    # it; it frays into the shore's sand, not the lawn
    'coast': dict(
        lay=dict(a=0.46, b=0.34, vary=0.3, sizes=[0.6, 0.8, 1.0, 1.2, 1.5], joint=0.055, bevel=0.05, relax=5,
                 pal=[(178, 142, 102), (166, 132, 96), (184, 150, 110), (160, 128, 94), (174, 138, 100), (182, 148, 108)],
                 jointc=(184, 164, 124), tone=0.08, sheet='weathered', grain=0.95),
        wear=dict(edge=1.6, patch=3.0, dirt=0.78, loose=0.025, gone=0.6), fray=('sand',),
        look=[0.4, 1.6, 0.7, 1.4, 0.9, 0.7, 1.0, 0.06, 0.9, 0.25, 0.8, 0.8]),
    # the drill yard's setts: small dark setts in tight, regular courses, dark joints, a little soot; trodden flat. Each
    # sett its own tone, warm brown or cool grey, moss and small weeds in the joints (why: code/2026-12-17-battery-setts)
    'setts': dict(
        lay=dict(a=0.25, b=0.21, vary=0.05, sizes=[1.0], joint=0.03, bevel=0.03, relax=6,
                 pal=[(122, 106, 96), (104, 100, 106), (130, 114, 100), (98, 98, 102), (118, 102, 94), (112, 108, 110)],
                 jointc=(68, 66, 56), tone=0.12, sheet='sett', grain=0.8, round=0.22),
        wear=dict(edge=0.6, patch=6.0, dirt=0.99, loose=0.0),
        look=[0.6, 0.45, 1.1, 0.6, 0.15, 1.0, 0.8, 0.08, 0.2, 0.35, 0.2, 0.4]),
    # the battery court's sandstone setts: mauve-tan sandstone (the walls' stone family, as the B-11 repaint lights it under
    # the golden sun) in tight, regular courses of oblong setts, lime joints, a little soot; trodden flat. Each sett its own
    # tone, moss and small weeds in the joints (why: code/2026-12-17-academy-setts)
    'sandsetts': dict(
        lay=dict(a=0.4, b=0.28, vary=0.05, sizes=[1.0], joint=0.03, bevel=0.03, relax=6,
                 pal=[(157, 131, 140), (146, 123, 134), (167, 140, 146), (140, 119, 130), (155, 127, 138), (163, 137, 146)],
                 jointc=(110, 94, 96), tone=0.11, sheet='sett', grain=0.8, round=0.22),
        wear=dict(edge=0.6, patch=6.0, dirt=0.99, loose=0.0),
        look=[0.35, 0.4, 0.6, 0.5, 0.15, 1.0, 0.7, 0.06, 0.15, 0.25, 0.2, 0.3],
        # a big field of it is framed by a band of lighter stone, crossed once through its centrepiece (#281)
        inlay=dict(min_area=800, border=4.0, w=0.6, ring=1.4)),
    # an overgrown ruin: old warm stones of every size (the moss gives the green, not the stone: test_warm_palettes.py),
    # sunk in moss and grass, many gone
    'ruin': dict(
        lay=dict(a=0.42, b=0.32, vary=0.3, sizes=[0.5, 0.8, 1.0, 1.3, 1.7], joint=0.06, bevel=0.055, relax=4,
                 pal=[(152, 136, 110), (140, 126, 102), (162, 146, 116), (130, 118, 96), (156, 138, 110), (146, 132, 106)],
                 jointc=(90, 96, 70), tone=0.1, sheet='weathered', grain=1.0),
        wear=dict(edge=2.2, patch=2.6, dirt=0.8, loose=0.025, gone=0.7),
        look=[1.9, 0.6, 1.3, 1.7, 1.8, 0.0, 1.0, 0.05, 1.6, 1.4, 1.2, 1.4]),
    # the old wood's road: great slabs older than the trees, sunk and tipped by their roots, whole stretches gone back to earth
    'oldroad': dict(
        lay=dict(a=0.95, b=0.72, vary=0.4, sizes=[0.6, 0.9, 1.0, 1.25, 1.5], joint=0.09, bevel=0.07, relax=4,
                 pal=[(164, 148, 118), (152, 137, 110), (174, 157, 124), (140, 127, 102), (166, 148, 114), (155, 142, 114)],
                 jointc=(78, 84, 58), tone=0.1, sheet='weathered', grain=0.8, round=0.16),
        wear=dict(edge=2.4, patch=7.0, dirt=0.62, loose=0.04, gone=0.75, grown=1.5),
        look=[1.5, 0.4, 0.9, 1.5, 1.6, 0.0, 0.8, 0.04, 1.3, 1.2, 1.5, 1.6]),
    # village cobbles: small rounded river stones in warm mixed colours, packed in earth
    'cobbles': dict(
        lay=dict(a=0.19, b=0.16, vary=0.3, sizes=[0.75, 1.0, 1.0, 1.25], joint=0.04, bevel=0.06, relax=5,
                 pal=[(168, 140, 112), (156, 134, 116), (174, 150, 122), (154, 128, 108), (160, 142, 124), (170, 142, 112)],
                 jointc=(110, 92, 72), tone=0.1, sheet='weathered', grain=0.7, round=0.85),
        wear=dict(edge=1.2, patch=3.5, dirt=0.86, loose=0.01, gone=0.6),
        look=[0.5, 1.2, 0.8, 0.6, 0.7, 0.0, 1.0, 0.08, 0.6, 0.6, 0.3, 0.6]),
}

# every floor laid stone by stone (tess_layout.py lays these; compile.py LAID_STONE warns on the flat rest). Kept here,
# free of Pillow, so the compiler and the CI tests can read it without tess_layout's imports.
LAID = ('road', 'cobble', 'weathered', *STYLES)
