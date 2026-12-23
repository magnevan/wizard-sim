"""usage: python tools/opening-paper-map/make.py   -> tools/opening-paper-map/index.html
The opening's paper map: the whole segment on one sheet, to scale, for the user to mark up.
Units are game units (u); x runs east, y south, the armillary is (0, 0). The courtyard and the infirmary are pictures
of their kit scenes from straight above (court.jpg 204 x 162 u, infirmary.jpg 176 x 102 u, from the map editor's
/__map/view?cam=top). The yard and the battery are redrawn from their grey-boxes (plan yard-d, Battery.ldtkl). Every
other stop is sized from what its design says it holds (docs/explorations/2026-11-16-element-order.md, round 2, and
2026-11-16-opening-encounters.md) and drawn dashed. Walks are measured along the lines below at 4.2 u/s, 30 u a screen.
The map is written twice into the page: once whole (big labels), and once per close-up (small labels)."""
import math, os, random, html

SPEED, SCREEN = 4.2, 30.0
WORLD = (-310, -300, 745, 465)           # x, y, w, h of the whole sheet
IX, IY = 190, -20                        # the infirmary picture's top-left corner
BX, BY = 255, -250                       # the battery's top-left corner: its wall carries the ward line on to the east
LINE = -215                              # the ward line's y, and the battery wall's

def dist(a, b): return math.hypot(a[0] - b[0], a[1] - b[1])
def length(pts): return sum(dist(pts[i], pts[i + 1]) for i in range(len(pts) - 1))
def P(pts): return ' '.join(f'{x:.1f},{y:.1f}' for x, y in pts)
def rev(p): return list(reversed(p))
def esc(t): return html.escape(t, quote=False)

# ---------------------------------------------------------------- the walks
YC, YK = (-96, -112), 0.72                # the drill yard's centre and its scale against the practice build
hall, yard_ring, yard_gate, lane, west_end = (34, -132), (-107, -108), (-62, -116), (0, -116), (-128, -47)
cW, cMid, cE1, cE, cEdge = (-47, -47), (0, -30), (40, -47), (93, -47), (109, -47)
cN0, cN, cNedge, plaza, landing = (0, -42), (0, -61), (0, -80), (0, 12), (0, 56)
gorge_gate, back_gate, ward_mid = (57, -80), (0, -150), (116, -212)
iN, well, iE = (IX + 70, IY), (IX + 70, IY + 36), (IX + 173, IY + 75)
bat_start, wheel, cistern = (BX + 42, BY + 64), (213, -169), (165, -104)
stair_top, quay_e = (-152, -36), (-162, 22)    # the harbor stair and quay, 30 u west of the first draft (court massing)
roadA = [cEdge, (160, -62), (225, -58), (IX + 70, -38), iN]
roadB = [iE, (388, 22), (394, -50), (362, -120), (318, -160), (BX + 42, BY + 72), bat_start]
along_line = [bat_start, (262, -194), (242, -192), (201, -192), (182, -212), ward_mid]
log_road = [ward_mid, (108, -204), (108, -188), (108, -155), (110, -130), (118, -133), (170, -146), (200, -156), wheel]
gorge_path = [cE1, (56, -62), gorge_gate, (74, -110), (118, -133), (170, -146), (200, -156), wheel]
aqueduct_walk = [wheel, (202, -152), (184, -136), cistern]
to_gate = [cistern, (140, -78), (124, -58), cEdge]
stairs = [west_end, stair_top, (-152, -24), (-152, -10), (-152, 2), quay_e]
quay_w, road_top = (-276, 22), (-150, -58)
climb = [quay_w, (-294, 10), (-296, -8), (-282, -18), (-185, -18), (-173, -30), (-185, -42), (-262, -42), (-274, -54), (-262, -66), (-175, -66), road_top, west_end]

gy, gy_door, gy_turn = (116, -72), (116, -56), (108, -50)      # the guards' yard beside the main gate (greybox.py GY), its steps, the turn off the road
WALKS = [   # id, name, [(points, walked before?)], label spot
    ('S', "The lecture hall to the guards' yard", [([hall, (30, -114), (25, -98), (10, -98), (0, -102), cNedge, cN, (0, -47), cE1, cE, gy_turn, gy_door, gy], 0)], (-30, -128)),
    ('A', "The guards' yard to the infirmary", [([gy, gy_door, gy_turn, cEdge], 1), (roadA + [well], 0)], (276, -50)),
    ('B', 'The infirmary to the battery', [([well, iE], 0), (roadB, 0)], (406, -14)),
    ('C', 'The battery to the ward line', [(along_line, 0)], (150, -186)),
    ('D', 'The ward line to the waterworks', [(log_road, 0)], (138, -150)),
    ('E', 'The waterworks to the harbor', [(aqueduct_walk, 0), (to_gate, 0), ([cEdge, cE, cE1], 1), ([cE1, cMid, cW, west_end], 0), (stairs, 0)], (124, -80)),
    ('F', 'The harbor home by the cliff road', [([quay_e, (-200, 26), quay_w], 0), (climb, 0), ([west_end, (-95, -47), cW], 1), ([cW, (-24, -22), plaza], 0)], (-228, -8)),
]

# ---------------------------------------------------------------- the land
COAST = [(-310, -300), (435, -300), (435, 96), (392, 86), (366, 76), (366, 52), (190, 52), (190, 72),
         (160, 70), (135, 50), (118, 20), (112, -10), (109, -37), (-95, -37), (-120, -20), (-150, -8), (-230, -5), (-310, 6)]
HIGH = [(-310, -258), (198, -258), (200, -160), (175, -120), (150, -80), (128, -62), (124, -30), (112, -12), (109, -37), (-95, -37), (-120, -22), (-150, -10), (-230, -7), (-310, 4)]
FRONTS = [(-36, -146, 24, 24), (-36, -108, 24, 22), (-120, -74, 22, 18),      # along the north road and the harbor road
          (66, -146, 34, 12), (-196, -146, 54, 10), (-196, -136, 10, 46), (-186, -100, 40, 10),     # the band: east range, the west quad
          (-310, -150, 104, 10), (-244, -140, 10, 26), (-310, -96, 22, 14)]                         # and the ranges that run off the sheet
APART = [(296, -104, 34, 12)]                                                               # a hall on the infirmary road
RIVER = [(228, -300), (226, -262), (225, -216), (223, -196), (224, -176), (222, -150), (228, -120), (228, -90), (220, -62), (200, -40), (180, -20), (176, 10), (172, 40), (166, 68)]
STREAM = [(212, -176), (198, -164), (168, -154), (112, -140), (64, -116), (49, -80)]
GORGE_W = [(203, -214), (200, -190), (192, -168), (206, -150), (214, -120), (215, -90), (208, -66), (188, -48), (168, -26), (164, 10), (160, 40), (154, 64)]
GORGE_E = [(246, -214), (240, -190), (236, -166), (236, -150), (242, -120), (241, -90), (232, -58), (212, -34), (190, -22), (188, 0), (186, 30), (178, 64)]
WOODS = [[(-310, -300), (435, -300), (435, -262), (345, -258), (250, -268), (-310, -268)],
         [(352, -262), (435, -262), (435, -60), (410, -40), (402, -120), (364, -200)]]

def inside(pt, poly):
    x, y = pt; c = False
    for i in range(len(poly)):
        (x1, y1), (x2, y2) = poly[i], poly[(i + 1) % len(poly)]
        if (y1 > y) != (y2 > y) and x < (x2 - x1) * (y - y1) / (y2 - y1) + x1: c = not c
    return c

def trees(poly, n, seed, cls='tree'):
    rnd = random.Random(seed); xs = [p[0] for p in poly]; ys = [p[1] for p in poly]; out = []
    tries = 0
    while len(out) < n and tries < n * 30:
        tries += 1
        p = (rnd.uniform(min(xs), max(xs)), rnd.uniform(min(ys), max(ys)))
        if inside(p, poly): out.append(f'<circle cx="{p[0]:.0f}" cy="{p[1]:.0f}" r="{rnd.uniform(3.2, 5.6):.1f}" class="{cls}"/>')
    return ''.join(out)

def cliff_ticks(pts, side=1, step=7, ln=4):
    out = [f'<polyline points="{P(pts)}" class="cliff"/>']
    for i in range(len(pts) - 1):
        (x1, y1), (x2, y2) = pts[i], pts[i + 1]; d = dist(pts[i], pts[i + 1])
        if d < 1: continue
        ux, uy = (x2 - x1) / d, (y2 - y1) / d; nx, ny = -uy * side, ux * side
        k = step / 2
        while k < d:
            px, py = x1 + ux * k, y1 + uy * k
            out.append(f'<line x1="{px:.1f}" y1="{py:.1f}" x2="{px + nx * ln:.1f}" y2="{py + ny * ln:.1f}" class="tick"/>')
            k += step
    return ''.join(out)

def arc_band(c, r0, r1, a0, a1, n=24):
    pts = [(c[0] + r1 * math.cos(math.radians(a0 + (a1 - a0) * i / n)), c[1] + r1 * math.sin(math.radians(a0 + (a1 - a0) * i / n))) for i in range(n + 1)]
    pts += [(c[0] + r0 * math.cos(math.radians(a1 - (a1 - a0) * i / n)), c[1] + r0 * math.sin(math.radians(a1 - (a1 - a0) * i / n))) for i in range(n + 1)]
    return pts

# ---------------------------------------------------------------- the drawing
def world(uid, view):
    o = []
    A = o.append
    x, y, w, h = WORLD
    A(f'<defs><pattern id="hatch-{uid}" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="5" class="hatchl"/></pattern>'
      f'<pattern id="grid-{uid}" x="0" y="0" width="30" height="30" patternUnits="userSpaceOnUse"><path d="M30 0 H0 V30" class="gridl"/></pattern>'
      f'<clipPath id="land-{uid}"><polygon points="{P(COAST)}"/></clipPath></defs>')
    A(f'<rect x="{x}" y="{y}" width="{w}" height="{h}" class="sea"/>')
    A(f'<polygon points="{P(COAST)}" class="land"/>')
    A(f'<polygon points="{P(HIGH)}" class="high"/>')
    A(f'<g clip-path="url(#land-{uid})">' + ''.join(f'<polygon points="{P(wd)}" class="woods"/>' + trees(wd, 110 if i == 0 else 90, 7 + i) for i, wd in enumerate(WOODS)) + '</g>')
    for bx, by, bw, bh in FRONTS + APART: A(f'<rect x="{bx}" y="{by}" width="{bw}" height="{bh}" class="bfront"/>')
    A('<rect x="10" y="-148" width="48" height="32" class="bldg"/><rect x="12" y="-110" width="26" height="24" class="bfront"/><rect x="18" y="-104" width="14" height="12" class="high"/><circle cx="-272" cy="-108" r="12" class="bfront"/>')
    for k in range(3): A(f'<rect x="124" y="{-34 + k * 22}" width="26" height="16" class="field"/>')
    # the stream, the falls, the gorge and its pool
    A(cliff_ticks(GORGE_W, -1) + cliff_ticks(GORGE_E, 1))
    A(f'<polyline points="{P(RIVER)}" class="stream"/><polyline points="{P(STREAM)}" class="stream leat"/><circle cx="224" cy="-206" r="8" class="pool"/>')
    A(cliff_ticks([(250, -172), (290, -170)], 1) + cliff_ticks([(304, -170), (345, -172), (352, -200), (348, -252)], 1))      # the battery's bluff
    A('<line x1="210" y1="-60" x2="233" y2="-58" class="bridge"/>')                                                    # the infirmary road's bridge
    A(f'<rect x="{x}" y="{y}" width="{w}" height="{h}" fill="url(#grid-{uid})" class="grid"/>')
    # sea cliffs
    A(cliff_ticks([(435, 96), (392, 86), (366, 76)], 1))
    A(cliff_ticks([(190, 72), (160, 70), (135, 50), (118, 20), (112, -10), (109, -37)], 1))
    A(cliff_ticks([(-95, -37), (-120, -20), (-150, -8), (-230, -5), (-310, 6)], -1))
    # the built places, as pictures
    A(f'<image href="court.jpg" x="-95" y="-80" width="204" height="162" preserveAspectRatio="none"/><rect x="-95" y="-80" width="204" height="162" class="built"/>')
    A(f'<image href="infirmary.jpg" x="{IX}" y="{IY}" width="176" height="102" preserveAspectRatio="none"/><rect x="{IX}" y="{IY}" width="176" height="102" class="built"/>')

    # ---- the drill yard: the practice build's horseshoe, drawn smaller, in the north quad against the back wall
    def yp(dx, dy): return (YC[0] + dx * YK, YC[1] + dy * YK)
    A(f'<circle cx="{YC[0]}" cy="{YC[1]}" r="{39 * YK:.1f}" class="grey" fill="url(#hatch-{uid})"/>')
    A(f'<polygon points="{P(arc_band(YC, 32 * YK, 52 * YK, 195, 345))}" class="bldg"/>')
    A(f'<circle cx="{YC[0]}" cy="{YC[1] + 2 * YK:.1f}" r="{27 * YK:.1f}" class="pit"/>')
    A(f'<rect x="{yp(-56, -4)[0]:.1f}" y="{yp(-56, -4)[1]:.1f}" width="{18 * YK:.1f}" height="{16 * YK:.1f}" class="bldg"/>')
    for a_ in (52, 84, 116): A(f'<circle cx="{YC[0] + 41 * YK * math.cos(math.radians(a_)):.1f}" cy="{YC[1] + 41 * YK * math.sin(math.radians(a_)):.1f}" r="{7 * YK:.1f}" class="bay"/>')
    A(f'<circle cx="{yard_ring[0]}" cy="{yard_ring[1]}" r="3" class="mach"/>')
    # ---- the ward line (not built): the pylons run on to the falls, and the battery's wall carries the line east of the gorge
    A('<rect x="-195" y="-258" width="392" height="116" class="open"/>')
    A(f'<rect x="-185" y="{LINE + 2}" width="378" height="61" class="ground"/><rect x="-25" y="-246" width="140" height="86" class="fight"/>')
    A('<line x1="-160" y1="-150" x2="-12" y2="-150" class="wall"/><line x1="12" y1="-150" x2="100" y2="-150" class="wall"/><rect x="14" y="-160" width="12" height="12" class="bldg"/>')
    pyl = [-170 + 43 * i for i in range(9)]
    for i in range(8):
        if i not in (4, 5): A(f'<line x1="{pyl[i]}" y1="{LINE}" x2="{pyl[i + 1]}" y2="{LINE}" class="barrier{" flick" if i in (3, 6) else ""}"/>')
    A(f'<line x1="{pyl[8]}" y1="{LINE}" x2="203" y2="{LINE}" class="barrier"/>')
    for i, px_ in enumerate(pyl): A(f'<rect x="{px_ - 3.5}" y="{LINE - 3.5}" width="7" height="7" class="mach{" dark" if i in (4, 5, 6) else ""}"/>')
    A('<line x1="-15" y1="-186" x2="105" y2="-186" class="guards"/>')
    for tx, ty in ((18, -238), (52, -242), (84, -237)): A(f'<path d="M{tx - 3} {ty - 3} l3 5 l3 -5" class="foe"/>')
    # ---- the battery (grey-box)
    A(f'<rect x="{BX}" y="{BY}" width="84" height="72" class="grey" fill="url(#hatch-{uid})"/>')
    A(f'<rect x="{BX}" y="{BY}" width="84" height="33" class="fight"/>')
    A(f'<line x1="246" y1="{LINE}" x2="{BX + 38}" y2="{LINE}" class="wall"/><line x1="{BX + 47}" y1="{LINE}" x2="{BX + 84}" y2="{LINE}" class="wall"/>')
    A(f'<line x1="{BX + 38}" y1="{LINE}" x2="{BX + 47}" y2="{LINE}" class="firewall"/>')
    for tx in (16, 29, 55, 68): A(f'<circle cx="{BX + tx}" cy="{BY + 38}" r="3.4" class="mach"/>')
    A(f'<circle cx="{BX + 42}" cy="{BY + 54}" r="4.5" class="mach well"/><rect x="{BX + 62}" y="{BY + 45}" width="16" height="11" class="bldg"/>')
    for px_ in (22, 42, 64): A(f'<path d="M{BX + px_ - 3} {BY + 1} l3 5 l3 -5" class="foe"/>')
    # ---- the waterworks (not built): the wheel house in the gorge, the aqueduct, the cistern by the main gate
    A(f'<polygon points="{P([(178, -150), (198, -224), (250, -224), (250, -184), (232, -158), (214, -146), (208, -118), (208, -72), (172, -60), (130, -70), (122, -104), (130, -136)])}" class="open"/>')
    A('<line x1="201" y1="-192" x2="244" y2="-192" class="bridge"/>')
    A('<rect x="204" y="-183" width="18" height="12" class="bldg"/><circle cx="227" cy="-178" r="6" class="wheel"/><circle cx="210" cy="-177" r="3.4" class="mach dark"/>')
    A(f'<polyline points="{P([(216, -170), (206, -152), (190, -140), (178, -137)])}" class="aqueduct"/>')
    A(f'<circle cx="{cistern[0]}" cy="{cistern[1]}" r="36" class="ground"/><circle cx="{cistern[0]}" cy="{cistern[1]}" r="28" class="fight basin"/>')
    for sx, sy in ((198, -100), (194, -84), (182, -74)): A(f'<rect x="{sx - 6}" y="{sy - 4}" width="12" height="8" class="bldg"/>')
    A('<polygon points="141,-84 148,-77 153,-82 146,-89" class="stair"/><polygon points="174,-128 181,-135 186,-130 179,-123" class="stair"/>')
    for tx, ty in ((152, -112), (172, -98), (158, -90)): A(f'<path d="M{tx - 3} {ty + 3} l3 -5 l3 5" class="foe"/>')
    # ---- the harbor (not built): the bay under the academy's west cliff
    A('<rect x="-305" y="-2" width="207" height="152" class="open"/>')
    A('<polygon points="-288,6 -112,6 -112,40 -288,40" class="ground quay"/><rect x="-288" y="6" width="84" height="34" class="fight"/>')
    A('<polygon points="-288,6 -234,6 -214,22 -226,40 -288,40" class="frost"/>')
    A('<path d="M-280 6 q18 -16 36 0 v6 h-36 z" class="bldg cave"/><circle cx="-262" cy="6" r="3.4" class="mach dark"/>')
    for wx in (-204, -174): A(f'<rect x="{wx}" y="6" width="24" height="10" class="bldg"/>')
    for jx in (-172, -148): A(f'<rect x="{jx}" y="40" width="6" height="26" class="ground quay"/>')
    A('<path d="M-288 41 q6 5 12 0' + ' t12 0' * 13 + '" class="surf"/>')
    A('<polygon points="-236,40 -228,40 -220,84 -228,84" class="ground quay"/><circle cx="-224" cy="104" r="22" class="ground"/><circle cx="-224" cy="104" r="5" class="mach dark"/>')
    A(f'<polygon points="{P([(-126, -32), (-112, -27), (-126, -12), (-114, 0), (-120, 6), (-136, -10), (-124, -22)])}" class="stair"/>')
    for cx_, cy_ in ((-140, 16), (-126, 28)): A(f'<path d="M{cx_ - 3} {cy_ + 3} l3 -5 l3 5" class="foe"/>')
    # ---- the cliff road (not built): three tiers up the south-facing cliff behind the harbor
    A(f'<polygon points="{P([(-302, -2), (-302, -78), (-140, -78), (-140, -50), (-160, -34), (-160, -10), (-232, -8)])}" class="open"/>')
    A(cliff_ticks([(-268, -30), (-190, -30)], 1) + cliff_ticks([(-256, -54), (-180, -54)], 1))
    A('<rect x="-250" y="-50" width="50" height="16" class="fight"/><circle cx="-226" cy="-42" r="7" class="slide"/>')
    for ax_, ay_ in ((-296, -8), (-173, -30), (-274, -54), road_top): A(f'<rect x="{ax_ - 2.6}" y="{ay_ - 2.6}" width="5.2" height="5.2" class="mach{" dark" if (ax_, ay_) == (-274, -54) else ""}"/>')

    # ---- roads and walks
    for wid, _, parts, _ in WALKS:
        for pts, old in parts: A(f'<polyline points="{P(pts)}" class="road"/>')
    for old in (1, 0):
        for wid, _, parts, _ in WALKS:
            for pts, o_ in parts:
                if o_ == old: A(f'<polyline points="{P(pts)}" class="walk {"old" if old else "new"}"/>')
    # camera zones: the frame at three times the pull-out (90 x 63.6 u), led towards what it shows; you stand at the dot
    ZONES = (((240, -49), (195, -55)), (( 2, -156), (-43, -221.6)), ((222, -192), (177, -198)), (stair_top, (-196, -42)))
    for _, (zx, zy) in ZONES: A(f'<rect x="{zx}" y="{zy}" width="90" height="63.6" class="zone"/>')
    for vx, vy in [v for v, _ in ZONES]:      # one screen: 15 u to each side, 13.6 up, 7.6 down
        A(f'<rect x="{vx - 15}" y="{vy - 13.6}" width="30" height="21.2" class="frame"/><circle cx="{vx}" cy="{vy}" r="1.6" class="eye"/>')
    # seams: where one map hands over to the next
    SEAMS = [(-95, -47), yard_gate, (10, -98), cEdge, cNedge, gorge_gate, iN, iE, back_gate, (BX + 42, BY + 72), (BX, -196), stair_top, (-294, 10), road_top]
    # heights, in metres against the courtyard's gates (proposals for the grey walk to test)
    HEIGHTS = [('0 m', -14, -92), ('0 m', 22, -126), ('+4 m', -150, -172), ('+6 m', BX + 14, BY + 62), ('−10 m', 252, -132), ('0 m', 165, -146),
               ('−8.5 m', IX + 40, IY + 8), ('−12 m', -200, 34), ('0 m', -150, -66)]
    for sx, sy in SEAMS: A(f'<rect x="{sx - 2.4}" y="{sy - 2.4}" width="4.8" height="4.8" class="seam" transform="rotate(45 {sx} {sy})"/>')
    A('<circle cx="0" cy="0" r="10" class="landmark"/>')
    for t_, hx, hy in HEIGHTS: A(f'<g class="ht"><rect x="{hx - 11}" y="{hy - 5}" width="22" height="8" rx="2"/><text x="{hx}" y="{hy + 1.2}">{t_}</text></g>')

    # ---- labels: big ones for the whole sheet (ov), small ones for the close-ups (dt)
    def ov(t, cx, cy, sub=None):
        A(f'<text x="{cx}" y="{cy}" class="ov place">{esc(t)}</text>')
        if sub: A(f'<text x="{cx}" y="{cy + 11}" class="ov sub">{esc(sub)}</text>')
    def stop(n, cx, cy):
        A(f'<g class="ov"><circle cx="{cx}" cy="{cy}" r="9" class="num"/><text x="{cx}" y="{cy + 4}" class="numt">{n}</text></g>')
        A(f'<g class="dt"><circle cx="{cx}" cy="{cy}" r="5" class="num"/><text x="{cx}" y="{cy + 2.2}" class="numt">{n}</text></g>')
    def dn(t, cx, cy, sub=None, anchor='middle'):
        A(f'<text x="{cx}" y="{cy}" class="dt place" text-anchor="{anchor}">{esc(t)}</text>')
        if sub: A(f'<text x="{cx}" y="{cy + 5}" class="dt sub" text-anchor="{anchor}">{esc(sub)}</text>')
    def lab(t, cx, cy, anchor='start', q=False):
        spans = ''.join(f'<tspan x="{cx}" dy="{0 if i == 0 else 1.1}em">{esc(line)}</tspan>' for i, line in enumerate(t.split('|')))
        A(f'<text x="{cx}" y="{cy}" class="dt note{" q" if q else ""}" text-anchor="{anchor}">{spans}</text>')

    ov('The courtyard', 66, 98, 'built'); stop(0, -84, -70); stop(7, -16, 16)
    ov('The drill yard', -178, -116, 'moved beside the start'); stop(0, -134, -138)
    stop('S', 46, -138)
    ov('The infirmary', IX + 88, IY + 116, 'built'); stop(1, IX + 12, IY + 12)
    ov('The battery', 388, -224, 'grey-box'); stop(2, BX + 72, BY + 63)
    ov('The ward line', -110, -266, 'not built · 390 × 115 u'); stop(3, -180, -244)
    ov('The waterworks', 292, -112, 'not built'); stop(4, 236, -150)
    ov('The harbor', -150, 124, 'not built · 205 × 150 u'); stop(5, -292, 60)
    ov('The cliff road', -214, -86, 'not built · three tiers'); stop(6, -300, -64)
    for wid, _, _, (lx, ly) in WALKS:
        A(f'<g class="ov"><rect x="{lx - 8}" y="{ly - 8}" width="16" height="16" rx="3" class="wl"/><text x="{lx}" y="{ly + 4.4}" class="wlt">{wid}</text></g>')
        A(f'<g class="dt"><rect x="{lx - 4.5}" y="{ly - 4.5}" width="9" height="9" rx="1.5" class="wl"/><text x="{lx}" y="{ly + 2.3}" class="wlt">{wid}</text></g>')
    A('<text x="130" y="140" class="ov seat">the sea</text><text x="150" y="-284" class="ov note mid">the wilds</text><text x="-252" y="-158" class="ov note mid">the academy runs on west</text>')

    # the courtyard and the fronts
    dn('The courtyard', -46, -70.5, 'built · 204 × 162 u')
    lab('the armillary:|briefing, and the finale', 13, -2); lab('the great hall', -8, -39, 'end'); lab('north gate', 4, -70); lab('bell tower', -20, -56, 'end')
    lab('west gate', -52, -51, 'end'); lab('main gate|and stream bridge', 70, -53); lab('the sea landing|and its stair', 9, 66)
    lab('the gorge path', 61, -70); lab('the library', -40, -1, 'middle'); lab('the workshops', 34, -21, 'middle')
    lab('fronts on the|harbor road', -109, -51, 'middle'); lab('a hall standing apart|on the infirmary road', 296, -114); lab('an observatory|out on the rise', -272, -90, 'middle')
    # the start and the yard
    lab('the hall, an open court for now: you|start here. The postings are about to be|read when the bench machine dies', 62, -142); lab('out through|the cloister', 42, -100)
    lab('the lane to the yard', -24, -120, 'middle'); lab('down the north road to the armillary:|the beam ahead of you all the way', 6, -84)
    dn('The drill yard', -166, -112, 'a practice build, drawn smaller · place and shape free')
    lab('the ranges, against|the back wall', -138, -140, 'end'); lab('the pit:|soldiers drill', -92, -116, 'middle'); lab('armoury:|the rack', -140, -118, 'end')
    lab('hands ring', -110, -101, 'middle'); lab('the stations', -96, -80, 'middle')
    lab('the briefing, on the plinth’s|north steps', -4, -20, 'end')
    # road A and the infirmary
    dn('The infirmary', IX + 132, IY - 9, 'built · 176 × 102 u')
    lab('the well: cut the vines,|Life', IX + 76, IY + 30); lab('tents and cots', IX + 106, IY + 14); lab('the great greenhouse', IX + 18, IY + 84, 'middle')
    lab('fields', IX + 17, IY + 24, 'middle'); lab('the cove and|the purifier', IX + 70, IY + 92, 'middle'); lab('the battery’s|boiler house', IX + 134, IY + 62, 'middle')
    lab('the road drops 8.5 m|from the gate to the tents', 246, -64); lab('camera zone at the last bend, 3×:|the gate, the tents and the well', 193, -44, 'end')
    lab('fields', 137, -38, 'middle'); lab('the river’s gorge runs on|down to the sea', 156, 46, 'end')
    lab('a bridge over the gorge:|your first sight of the river,|long before you fix the wheel', 238, -86)
    lab('the west quad', -168, -83, 'middle'); lab('ranges running on west,|off the sheet', -262, -132, 'middle')
    lab('the battery on its own bluff', BX + 42, -164, 'middle')
    lab('the longest early walk, with one|element in hand: it wants one small|beat, or the battery brought closer', 356, -72, 'end', True)
    # the battery, the bridge and the ward line
    dn('The battery', BX + 42, BY - 8, 'grey-box · 84 × 72 u')
    lab('killing ground', BX + 42, BY + 18, 'middle'); lab('goblins come|from the woods', BX + 88, BY + 6); lab('the wall carries|the line east', BX + 88, BY + 36)
    lab('gate: a wall of fire', BX + 42, BY + 31, 'middle'); lab('the well', BX + 48, BY + 56); lab('you arrive here', BX + 42, BY + 78, 'middle')
    lab('the gorge bridge:|camera zone 3×, down|on the wheel house.|South and down: to test', 204, -252, 'start', True)
    dn('The ward line', -110, -262, 'not built · 390 × 115 u')
    lab('nine pylons, 43 u apart, from the west|woods to the falls; panels between the lit ones', -168, -224); lab('the gap: three dark pylons.|Feed Life and Fire into|their sockets', 45, -206, 'middle')
    lab('thornspitters lob|over the line', 112, -240); lab('the guards’ line', 60, -180); lab('the field, 65 u deep:|a bigger fight than the battery,|with allies', -110, -180, 'middle')
    lab('panels flicker:|lanes open and close', -62, -206, 'middle'); lab('the academy’s back wall', -150, -154, 'middle'); lab('back gate and the bell', 30, -162)
    lab('camera zone at the back gate, 3×:|the pylons are in it now', -47, -168, 'end')
    lab('you walk in along the lit line|from the battery: new ground,|stragglers to try Fire on', 122, -176, 'middle')
    # the waterworks
    dn('The waterworks', 292, -100, 'not built · 130 × 165 u')
    lab('the falls|and the pool', 199, -206, 'end'); lab('wheel house and boiler:|relight it with Fire', 232, -166); lab('the aqueduct, 80 u:|the water runs back|with you', 212, -134)
    lab('the cistern beside the main gate:|the arena, 56 u across. You pass it|dry on the way out and fight|in it as it fills', 124, -120, 'end')
    lab('fire imps: Water|puts them out', cistern[0] - 2, cistern[1] + 20, 'middle'); lab('sheds', 190, -108, 'end')
    # the harbor
    dn('The harbor', -150, 118, 'not built · 205 × 150 u')
    lab('camera zone at the stair top, 3×:|the stair foot and half the quay', -142, -1, 'end'); lab('crabs hold|the foot', -146, 30, 'end'); lab('warehouses', -178, 22, 'middle')
    lab('the quay: 175 × 34 u', -160, 52, 'start'); lab('surf along this edge:|wet patches come and go', -200, 76, 'start')
    lab('icehouse:|the frost heart', -292, -8); lab('frost fan:|waves freeze|into sheets', -262, 22, 'middle'); lab('the causeway:|waves soak you', -244, 62, 'end')
    lab('the islet: the coil', -224, 134, 'middle')
    lab('the two machines are 105 u apart:|still no one view of both', -298, 146, 'start', True)
    # the cliff road
    dn('The cliff road', -214, -84, 'not built · three tiers, 12 m up')
    lab('rams charge the straights', -228, -23, 'middle'); lab('the slide: blast it|off the road', -214, -47); lab('the dark anchor: wash|it clear with Water', -268, -58)
    lab('archers on the tier above', -218, -70, 'middle'); lab('anchor stones|at each bend', -166, -31); lab('out of the harbor|by its west end', -300, 0, 'start')
    lab('a real climb on the cliff face the camera sees best.|You come home by the west gate, not the sea landing', -300, -96, 'start', True)
    return '\n'.join(o)

def svg(uid, view, cls):
    x, y, w, h = view
    return f'<svg class="{cls}" viewBox="{x} {y} {w} {h}" data-home="{x} {y} {w} {h}" role="img" aria-label="Map of the opening">{world(uid, view)}</svg>'

CLOSE = [   # id, title, crop, what must fit, size note, how sure
    ('hub', 'The academy: the start, the yard, the courtyard and the main gate', (-204, -165, 434, 262),
     'A place to start with a little story, the yard’s stations, the briefing at the armillary, the finale’s battle round the plinth, and enough academy between them that the courtyard reads as the middle of a larger one.',
     'The hall is 48 × 32 u, the size the old lecture-hall map was marked about right at. The hall to the yard is a short first walk; the yard to the armillary runs down the north road with the beam ahead.',
     'The courtyard is as built. The hall, the yard’s move into the north quad and the cistern’s place are proposals. The game has no interiors yet, so the hall may have to be an open court.'),
    ('west', 'The west side: the harbor and the cliff road', (-308, -104, 322, 264),
     'The harbor’s two machines (frost heart, coil), the stair with crabs at its foot, a quay with surf along its edge, the frost fan, a causeway the waves cross, the islet. The cliff road’s anchors, slide, rams and archers.',
     'The harbor is 205 × 150 u. The cliff road is 160 × 75 u: three straights of about 80 u, joined by two bends, climbing 12 m from the quay’s west end to the west road.',
     'The harbor under the west cliff and the tiers are my placing. The yard’s old ground gives the road its room. Nothing has to be added to the built courtyard.'),
    ('inf', 'The main gate, the road down and the infirmary', (100, -96, 300, 196),
     'The road out of the gate dropping 8.5 m, the well and its vines, 24 cots, the great greenhouse, the fields, the cove.',
     'Built: 176 × 102 u. The road down is 176 u, about six screens.',
     'As built and as on the last drawing. The camera zone at the last bend is a proposal to test.'),
    ('ward', 'The ward line', (-200, -272, 412, 136),
     'A line of pylons along the whole back of the academy, a gap of three dark ones, guards holding beside you, thornspitters past the line, and room for the biggest fight so far.',
     '390 × 115 u. The field is 65 u deep, down from 110, so the pylons show from the back gate.',
     'The parts come from its design. The spacing, the depth, and the line running on to the falls and the battery are mine.'),
    ('gorge', 'The gorge: the battery, the bridge and the waterworks', (112, -268, 330, 232),
     'The battery as its grey-box. A bridge over the gorge between the battery and the line. The wheel house and boiler at the bottom of the gorge, the aqueduct, and the cistern as an arena that fills while fire imps come at you.',
     'The battery is 84 × 72 u. The boiler and the cistern are 80 u apart, down from 150.',
     'The battery’s place at the east end of the line is the main move of this drawing. Fire imps at the cistern are your note; the burning gorse is gone.'),
]

def stats():
    rows, tn, to = [], 0, 0
    for wid, nm, parts, _ in WALKS:
        n = sum(length(p) for p, old in parts if not old); o = sum(length(p) for p, old in parts if old)
        tn += n; to += o; rows.append((wid, nm, n + o, o))
    return rows, tn, to

def main():
    here = os.path.dirname(os.path.abspath(__file__))
    rows, tn, to = stats(); t = tn + to
    tr = ''.join(f'<tr><td class="k">{w}</td><td>{esc(n)}</td><td class="n">{l:.0f}</td><td class="n">{l / SCREEN:.0f}</td><td class="n">{l / SPEED:.0f} s</td><td class="n">{100 * o / l:.0f}%</td></tr>' for w, n, l, o in rows)
    tr += f'<tr class="tot"><td></td><td>All seven walks</td><td class="n">{t:.0f}</td><td class="n">{t / SCREEN:.0f}</td><td class="n">{t / SPEED / 60:.1f} min</td><td class="n">{100 * to / t:.0f}%</td></tr>'
    closes = ''.join(f'''<section class="close" id="{cid}"><h3>{esc(title)}</h3><div class="map still">{svg(cid, crop, 'detail')}</div>
<dl><div><dt>What has to fit</dt><dd>{esc(fit)}</dd></div><div><dt>Size</dt><dd>{esc(size)}</dd></div><div><dt>How sure</dt><dd>{esc(sure)}</dd></div></dl></section>''' for cid, title, crop, fit, size, sure in CLOSE)
    chips = ''.join(f'<button type="button" data-view="{c[2][0]} {c[2][1]} {c[2][2]} {c[2][3]}">{esc(c[1])}</button>' for c in CLOSE)
    c = next(r for r in rows if r[0] == 'C')
    fill = {'OVERVIEW': svg('ov', WORLD, 'sheet'), 'CLOSEUPS': closes, 'CHIPS': chips, 'WALKROWS': tr,
            'MIN': f'{t / SPEED / 60:.0f}', 'OLD': f'{100 * to / t:.0f}', 'C_SEC': f'{c[2] / SPEED:.0f}', 'B_SEC': f'{next(r for r in rows if r[0] == "B")[2] / SPEED:.0f}',
            'W': f'{WORLD[2]}', 'H': f'{WORLD[3]}', 'SCREENS': f'{WORLD[2] / 30:.0f}'}
    page = open(os.path.join(here, 'page.html'), encoding='utf-8').read()
    for k, v in fill.items(): page = page.replace('{{' + k + '}}', v)
    open(os.path.join(here, 'index.html'), 'w', encoding='utf-8').write(page)
    for w, n, l, o in rows: print(w, round(l), f'{l / SCREEN:.0f} screens', f'{l / SPEED:.0f} s', f'{100 * o / l:.0f}% old')
    print('total', round(t), f'{t / SPEED / 60:.1f} min', f'{100 * to / t:.0f}% old', 'page', len(page) // 1024, 'KB')

if __name__ == "__main__":
    main()
