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
WORLD = (-300, -340, 1080, 610)          # x, y, w, h of the whole sheet
IX, IY = 190, -20                        # the infirmary picture's top-left corner
BX, BY = 510, -30                        # the battery's top-left corner

def dist(a, b): return math.hypot(a[0] - b[0], a[1] - b[1])
def length(pts): return sum(dist(pts[i], pts[i + 1]) for i in range(len(pts) - 1))
def P(pts): return ' '.join(f'{x:.1f},{y:.1f}' for x, y in pts)
def rev(p): return list(reversed(p))
def esc(t): return html.escape(t, quote=False)

# ---------------------------------------------------------------- the walks
yard_ring, yard_gate = (-188, -56), (-128, -47)
cW, cMid, cE1, cE, cEdge = (-47, -47), (0, -30), (40, -47), (93, -47), (109, -47)
cN0, cN, cNedge, plaza = (0, -42), (0, -61), (0, -80), (0, 12)
gorge_gate = (57, -80)
iN, well, iE = (IX + 70, IY), (IX + 70, IY + 36), (IX + 173, IY + 75)
lookout = (480, 58)
bat_start = (BX + 42, BY + 64)
back_gate, ward_mid = (0, -150), (45, -258)
wheel, cistern, cistern_out = (268, -196), (400, -105), (432, -78)
quay_w, quay_mid = (425, 120), (500, 118)
roadA = [cEdge, (160, -62), (225, -58), (IX + 70, -38), iN]
roadB = [iE, (420, 62), lookout, (530, 52), (BX + 42, BY + 72), bat_start]
north_road = [cNedge, back_gate, ward_mid]
gorge_path = [(40, -47), (56, -62), gorge_gate, (80, -101), (150, -123), (212, -150), (250, -174), wheel]
aqueduct_walk = [wheel, (292, -182), (336, -146), (368, -128), cistern]
slope = [cistern, cistern_out, (462, -42), (474, 4), (470, 40), lookout]
stairs = [lookout, (492, 72), (478, 86), (490, 100), quay_mid]
shore = [quay_w, (396, 104), (366, 90), (322, 88), (290, 86), (284, 62), (276, 48), (260, 43), (244, 48), (238, 62), (228, 80), (196, 80)]
cliff = [(196, 80), (165, 78), (140, 58), (124, 28), (116, 2), (92, 2), (66, 8), (46, 6), (44, 26), (28, 33), (8, 38), plaza]

WALKS = [   # id, name, [(points, walked before?)], label spot
    ('A', 'The yard to the infirmary', [([yard_ring, yard_gate, cW], 1), ([cW, cMid, cE1, cE, cEdge], 0), (roadA + [well], 0)], (190, -72)),
    ('B', 'The infirmary to the battery', [([well, iE], 0), (roadB, 0)], (398, 50)),
    ('C', 'The battery to the ward line', [(rev(roadB), 1), ([iE, well], 1), (rev(roadA + [well]), 1), ([cEdge, cE, cE1], 1), ([cE1, cN0, cN, cNedge], 0), (north_road, 0)], (-14, -118)),
    ('D', 'The ward line to the waterworks', [(rev(north_road), 1), ([cNedge, cN, cN0, cE1], 1), (gorge_path, 0)], (118, -128)),
    ('E', 'The waterworks to the harbor', [(aqueduct_walk, 0), (slope, 0), (stairs, 0)], (478, -22)),
    ('F', 'The harbor to the cliff road', [([quay_mid, quay_w], 0), (shore, 0)], (350, 100)),
    ('G', 'The cliff road to the finale', [(cliff, 0)], (150, 82)),
]

# ---------------------------------------------------------------- the land
COAST = [(-300, -340), (780, -340), (780, 96), (700, 92), (425, 92), (392, 86), (366, 76), (366, 52), (190, 52), (190, 72),
         (160, 70), (135, 50), (118, 20), (112, -10), (109, -37), (-95, -37), (-120, -20), (-150, -8), (-230, -5), (-300, 5)]
HIGH = [(-300, -160), (-190, -150), (150, -150), (175, -120), (150, -80), (128, -62), (124, -30), (112, -12), (109, -37), (-95, -37), (-120, -22), (-150, -10), (-230, -7), (-300, 3)]
FRONTS = [(12, -146, 24, 28), (-36, -146, 24, 28), (-36, -112, 24, 26), (-120, -74, 22, 18), (-120, -40, 22, 12)]     # along the north road and the yard road
APART = [(120, -68, 18, 11), (182, -82, 36, 12), (96, -148, 36, 10)]                                              # the gate lodge, a hall on the infirmary road, a house on the gorge path
STREAM = [(400, -340), (330, -268), (300, -238), (240, -182), (212, -162), (150, -135), (75, -112), (49, -80)]
GORSE = [(428, -72), (470, -52), (506, -30), (506, 30), (480, 48), (452, 10), (440, -40)]
WOODS = [[(-300, -340), (780, -340), (780, -300), (400, -292), (300, -300), (170, -300), (-200, -300), (-300, -290)],
         [(600, -300), (780, -300), (780, -80), (640, -60), (598, -34), (596, -120), (560, -200)],
         [(-300, -280), (-215, -290), (-210, -170), (-300, -165)]]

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
    A(f'<g clip-path="url(#land-{uid})">' + ''.join(f'<polygon points="{P(wd)}" class="woods"/>' + trees(wd, 150 if i == 0 else 120 if i == 1 else 40, 7 + i) for i, wd in enumerate(WOODS)) + '</g>')
    A(f'<polygon points="{P(GORSE)}" class="gorse"/>' + trees(GORSE, 26, 3, 'ember'))
    for bx, by, bw, bh in FRONTS + APART: A(f'<rect x="{bx}" y="{by}" width="{bw}" height="{bh}" class="bfront"/>')
    A('<rect x="12" y="-112" width="26" height="26" class="bfront"/><rect x="18" y="-106" width="14" height="14" class="high"/><circle cx="-272" cy="-108" r="12" class="bfront"/>')
    # farmland on the shoulder between the main gate and the infirmary
    for k in range(5): A(f'<rect x="{126 + (k % 2) * 30}" y="{-34 + (k // 2) * 22}" width="26" height="16" class="field"/>')
    # the stream, its gorge, the falls and the pool
    A(cliff_ticks([(222, -178), (262, -214), (288, -244), (318, -274), (360, -318)], -1))
    A(cliff_ticks([(238, -160), (282, -196), (312, -228), (344, -262), (392, -312)], 1))
    A(f'<polyline points="{P(STREAM)}" class="stream"/><circle cx="296" cy="-232" r="11" class="pool"/>')
    A(f'<rect x="{x}" y="{y}" width="{w}" height="{h}" fill="url(#grid-{uid})" class="grid"/>')
    # sea cliffs
    A(cliff_ticks([(780, 96), (700, 92), (425, 92), (392, 86), (366, 76)], 1))
    A(cliff_ticks([(190, 72), (160, 70), (135, 50), (118, 20), (112, -10), (109, -37)], 1))
    A(cliff_ticks([(-95, -37), (-120, -20), (-150, -8), (-230, -5), (-300, 5)], -1))
    # the built places, as pictures
    A(f'<image href="court.jpg" x="-95" y="-80" width="204" height="162" preserveAspectRatio="none"/><rect x="-95" y="-80" width="204" height="162" class="built"/>')
    A(f'<image href="infirmary.jpg" x="{IX}" y="{IY}" width="176" height="102" preserveAspectRatio="none"/><rect x="{IX}" y="{IY}" width="176" height="102" class="built"/>')

    # ---- the drill yard (grey-box): the horseshoe
    yc = (-172, -62)
    A(f'<circle cx="{yc[0]}" cy="{yc[1]}" r="39" class="grey" fill="url(#hatch-{uid})"/>')
    A(f'<polygon points="{P(arc_band(yc, 32, 52, 195, 345))}" class="bldg"/>')
    A(f'<circle cx="{yc[0]}" cy="{yc[1] + 2}" r="27" class="pit"/>')
    A('<rect x="-228" y="-66" width="18" height="16" class="bldg"/>')
    for a in (20, 52, 84): A(f'<circle cx="{yc[0] + 41 * math.cos(math.radians(a)):.1f}" cy="{yc[1] + 41 * math.sin(math.radians(a)):.1f}" r="7" class="bay"/>')
    A('<polygon points="-204,-36 -196,-44 -186,-34 -194,-26" class="stair"/>')
    A(f'<circle cx="{yard_ring[0]}" cy="{yard_ring[1]}" r="4" class="mach"/>')
    # ---- the battery (grey-box)
    A(f'<rect x="{BX}" y="{BY}" width="84" height="72" class="grey" fill="url(#hatch-{uid})"/>')
    A(f'<rect x="{BX}" y="{BY}" width="84" height="33" class="fight"/>')
    A(f'<line x1="{BX}" y1="{BY + 35}" x2="{BX + 38}" y2="{BY + 35}" class="wall"/><line x1="{BX + 47}" y1="{BY + 35}" x2="{BX + 84}" y2="{BY + 35}" class="wall"/>')
    A(f'<line x1="{BX + 38}" y1="{BY + 35}" x2="{BX + 47}" y2="{BY + 35}" class="firewall"/>')
    for tx in (16, 29, 55, 68): A(f'<circle cx="{BX + tx}" cy="{BY + 38}" r="3.4" class="mach"/>')
    A(f'<circle cx="{BX + 42}" cy="{BY + 54}" r="4.5" class="mach well"/><rect x="{BX + 62}" y="{BY + 45}" width="16" height="11" class="bldg"/>')
    for px_ in (22, 42, 64): A(f'<path d="M{BX + px_ - 3} {BY + 1} l3 5 l3 -5" class="foe"/>')
    # ---- the ward line (not built)
    A('<rect x="-195" y="-306" width="350" height="162" class="open"/>')
    A('<rect x="-185" y="-268" width="330" height="112" class="ground"/><rect x="-25" y="-290" width="140" height="90" class="fight"/>')
    A('<line x1="-160" y1="-150" x2="-12" y2="-150" class="wall"/><line x1="12" y1="-150" x2="150" y2="-150" class="wall"/><rect x="14" y="-160" width="12" height="12" class="bldg"/>')
    pyl = [-170 + 43 * i for i in range(8)]
    for i in range(7):
        if i not in (4, 5): A(f'<line x1="{pyl[i]}" y1="-270" x2="{pyl[i + 1]}" y2="-270" class="barrier{" flick" if i in (3, 6) else ""}"/>')
    for i, px_ in enumerate(pyl): A(f'<rect x="{px_ - 3.5}" y="-273.5" width="7" height="7" class="mach{" dark" if i in (4, 5, 6) else ""}"/>')
    A('<line x1="-15" y1="-232" x2="105" y2="-232" class="guards"/>')
    for tx, ty in ((18, -292), (52, -296), (84, -291)): A(f'<path d="M{tx - 3} {ty - 3} l3 5 l3 -5" class="foe"/>')
    # ---- the waterworks (not built)
    A(f'<polygon points="{P([(214, -150), (238, -214), (300, -286), (346, -256), (330, -184), (372, -160), (446, -142), (452, -60), (376, -50), (338, -92), (300, -128), (246, -140)])}" class="open"/>')
    A(f'<line x1="232" y1="-206" x2="262" y2="-176" class="bridge"/>')
    A('<rect x="256" y="-212" width="24" height="16" class="bldg"/><circle cx="286" cy="-214" r="7" class="wheel"/><circle cx="262" cy="-200" r="3.4" class="mach dark"/>')
    A(f'<polyline points="{P([(282, -200), (300, -180), (336, -148), (362, -128)])}" class="aqueduct"/>')
    A(f'<circle cx="{cistern[0]}" cy="{cistern[1]}" r="46" class="ground"/><circle cx="{cistern[0]}" cy="{cistern[1]}" r="35" class="fight basin"/>')
    for sx, sy in ((436, -96), (432, -76), (420, -62)): A(f'<rect x="{sx - 6}" y="{sy - 4}" width="12" height="8" class="bldg burn"/>')
    A('<polygon points="372,-80 380,-72 386,-78 378,-86" class="stair"/><polygon points="364,-118 372,-126 378,-120 370,-112" class="stair"/>')
    # ---- the harbor (not built)
    A('<rect x="412" y="52" width="320" height="204" class="open"/>')
    A('<polygon points="425,100 700,100 700,140 425,140" class="ground quay"/><rect x="560" y="100" width="140" height="40" class="fight"/>')
    A('<polygon points="640,100 700,100 700,138 664,140 612,132 596,112" class="frost"/>')
    A('<path d="M662 92 q18 -16 36 0 v10 h-36 z" class="bldg cave"/><circle cx="680" cy="97" r="3.4" class="mach dark"/>')
    for wx in (505, 540, 575): A(f'<rect x="{wx}" y="88" width="28" height="12" class="bldg"/>')
    for jx in (450, 486): A(f'<rect x="{jx}" y="140" width="6" height="30" class="ground quay"/>')
    A('<path d="M425 141 q6 5 12 0 t12 0 t12 0 t12 0 t12 0 t12 0 t12 0 t12 0 t12 0 t12 0 t12 0 t12 0 t12 0 t12 0 t12 0 t12 0 t12 0 t12 0 t12 0 t12 0 t12 0 t12 0 t11 0" class="surf"/>')
    A('<polygon points="596,140 604,140 618,200 610,200" class="ground quay"/><circle cx="618" cy="222" r="24" class="ground"/><circle cx="618" cy="222" r="5" class="mach dark"/>')
    A(f'<polygon points="{P([(486, 66), (498, 70), (484, 84), (496, 96), (490, 101), (474, 86), (486, 74)])}" class="stair"/>')
    for cx_, cy_ in ((480, 108), (500, 108)): A(f'<path d="M{cx_ - 3} {cy_ + 3} l3 -5 l3 5" class="foe"/>')
    # ---- the cliff road (not built)
    A(f'<polygon points="{P([(202, 70), (204, 90), (160, 90), (128, 66), (108, 28), (100, 14), (62, 20), (52, 34), (30, 44), (2, 44), (2, 30), (36, 22), (38, -2), (66, -6), (94, -10), (108, -18), (126, -6), (134, 22), (150, 46), (170, 64)])}" class="open"/>')
    A('<polygon points="100,-14 132,-12 128,10 106,12" class="fight"/><circle cx="117" cy="1" r="9" class="slide"/>')
    for ax_, ay_ in ((165, 78), (140, 58), (124, 28), (92, 2)): A(f'<rect x="{ax_ - 2.6}" y="{ay_ - 2.6}" width="5.2" height="5.2" class="mach{" dark" if (ax_, ay_) == (124, 28) else ""}"/>')

    # ---- roads and walks
    for wid, _, parts, _ in WALKS:
        for pts, old in parts: A(f'<polyline points="{P(pts)}" class="road"/>')
    A(f'<polyline points="{P([(150, -150), (190, -168), (232, -206)])}" class="maybe"/>')      # the back wall to the gorge bridge
    for old in (1, 0):
        for wid, _, parts, _ in WALKS:
            for pts, o_ in parts:
                if o_ == old: A(f'<polyline points="{P(pts)}" class="walk {"old" if old else "new"}"/>')
    # views
    # camera zones: the frame at three times the pull-out (90 x 63.6 u), led towards what it shows; you stand at the dot
    for (vx, vy), (zx, zy) in (((240, -49), (195, -55)), ((486, 66), (441, 58)), ((2, -156), (-43, -222))):
        A(f'<rect x="{zx}" y="{zy}" width="90" height="63.6" class="zone"/>')
    for vx, vy in ((240, -49), (486, 66), (2, -156), (44, 26)):      # one screen: 15 u to each side, 13.6 up, 7.6 down
        A(f'<rect x="{vx - 15}" y="{vy - 13.6}" width="30" height="21.2" class="frame"/><circle cx="{vx}" cy="{vy}" r="1.6" class="eye"/>')
    # seams: where one map hands over to the next
    SEAMS = [(-95, -47), cEdge, cNedge, gorge_gate, (6, 38), iN, iE, (238, 62), (284, 62), (BX + 42, BY + 72), lookout]
    for sx, sy in SEAMS: A(f'<rect x="{sx - 2.4}" y="{sy - 2.4}" width="4.8" height="4.8" class="seam" transform="rotate(45 {sx} {sy})"/>')
    A('<circle cx="0" cy="0" r="10" class="landmark"/>')

    # ---- labels: big ones for the whole sheet (ov), small ones for the close-ups (dt)
    def ov(t, cx, cy, sub=None):
        A(f'<text x="{cx}" y="{cy}" class="ov place">{esc(t)}</text>')
        if sub: A(f'<text x="{cx}" y="{cy + 12}" class="ov sub">{esc(sub)}</text>')
    def stop(n, cx, cy):
        A(f'<g class="ov"><circle cx="{cx}" cy="{cy}" r="10" class="num"/><text x="{cx}" y="{cy + 4.4}" class="numt">{n}</text></g>')
        A(f'<g class="dt"><circle cx="{cx}" cy="{cy}" r="5" class="num"/><text x="{cx}" y="{cy + 2.2}" class="numt">{n}</text></g>')
    def dn(t, cx, cy, sub=None, anchor='middle'):
        A(f'<text x="{cx}" y="{cy}" class="dt place" text-anchor="{anchor}">{esc(t)}</text>')
        if sub: A(f'<text x="{cx}" y="{cy + 5}" class="dt sub" text-anchor="{anchor}">{esc(sub)}</text>')
    def lab(t, cx, cy, anchor='start', q=False):
        spans = ''.join(f'<tspan x="{cx}" dy="{0 if i == 0 else 1.1}em">{esc(line)}</tspan>' for i, line in enumerate(t.split('|')))
        A(f'<text x="{cx}" y="{cy}" class="dt note{" q" if q else ""}" text-anchor="{anchor}">{spans}</text>')

    ov('The courtyard', 62, -86, 'built'); stop(0, -84, -70); stop(7, -16, 16)
    ov('The drill yard', -172, -122, 'practice build · not fixed')
    stop(0, -215, -98)
    ov('The infirmary', IX + 88, IY + 116, 'built · 3.5 m over the sea'); stop(1, IX + 12, IY + 12)
    ov('The battery', BX + 42, BY - 22, 'grey-box'); stop(2, BX + 10, BY + 10)
    ov('The ward line', -110, -312, 'not built · 350 × 160 u'); stop(3, -182, -294)
    ov('The waterworks', 400, -168, 'not built · 240 × 230 u'); stop(4, 232, -226)
    ov('The harbor', 572, 182, 'not built · 320 × 200 u'); stop(5, 424, 64)
    ov('The cliff road', 86, 62, 'not built'); stop(6, 150, 18)
    for wid, _, _, (lx, ly) in WALKS:
        A(f'<g class="ov"><rect x="{lx - 9}" y="{ly - 9}" width="18" height="18" rx="3" class="wl"/><text x="{lx}" y="{ly + 4.6}" class="wlt">{wid}</text></g>')
        A(f'<g class="dt"><rect x="{lx - 4.5}" y="{ly - 4.5}" width="9" height="9" rx="1.5" class="wl"/><text x="{lx}" y="{ly + 2.3}" class="wlt">{wid}</text></g>')
    A('<text x="-290" y="150" class="ov seat">the sea</text><text x="310" y="-280" class="ov note" transform="rotate(-44 310 -280)">the gorge</text>')
    A('<text x="158" y="-10" class="ov note mid">farmland</text><text x="474" y="-30" class="ov note mid" transform="rotate(-68 474 -30)">burning gorse</text>')
    A('<text x="250" y="-322" class="ov note mid">the wilds</text>')

    # the courtyard
    dn('The courtyard', -46, -70.5, 'built · 204 × 162 u', 'middle')
    lab('the armillary:|briefing, and the finale', 13, -2); lab('the great hall', -8, -39, 'end'); lab('north gate', 4, -70)
    lab('west gate', -52, -51, 'end'); lab('main gate|and stream bridge', 70, -53); lab('the sea landing', 9, 60)
    lab('the gorge path', 61, -70); lab('the library', -40, -1, 'middle'); lab('the workshops', 34, -21, 'middle'); lab('bell tower', -20, -56, 'end')
    # the campus
    lab('fronts along the north road:|70 u of academy between the|courtyard and the back gate', -40, -124, 'end'); lab('a cloister', 42, -98)
    lab('fronts on the|yard road', -109, -79, 'middle'); lab('the gate lodge', 129, -71, 'middle'); lab('a hall standing apart|on the infirmary road', 200, -86, 'middle')
    lab('a house on|the gorge path', 114, -152, 'middle'); lab('an observatory|out on the rise', -272, -90, 'middle')
    lab('walking up the screen from the landing,|the armillary shows only 10 u out', -90, 64, 'start', True)
    # the yard
    dn('The drill yard', -172, -121, 'a practice build · shape and place not fixed')
    lab('the ranges', -172, -106, 'middle'); lab('the pit, 3 m down:|soldiers drill', -166, -76, 'middle'); lab('armoury:|the rack', -232, -70, 'end')
    lab('hands ring', -188, -48, 'middle'); lab('strike lanes', -124, -44); lab('heavy:|the sack', -138, -24); lab('retreat:|the mallet', -166, -10, 'middle'); lab('parry lane', -206, -28, 'end')
    # road A and the infirmary
    dn('The infirmary', IX + 132, IY - 9, 'built · 176 × 102 u')
    lab('the well: cut the vines,|Life', IX + 76, IY + 30); lab('tents and cots', IX + 106, IY + 14); lab('the great greenhouse', IX + 18, IY + 84, 'middle')
    lab('fields', IX + 17, IY + 24, 'middle'); lab('the cove and|the purifier', IX + 70, IY + 92, 'middle'); lab('the battery’s|boiler house', IX + 134, IY + 62, 'middle')
    lab('the road drops 8.5 m|from the gate to the tents', 238, -64); lab('camera zone at the last bend, 3×:|the gate, the tents and the well', 192, -42, 'end')
    lab('farmland', 156, 14, 'middle')
    # the battery and the lookout
    dn('The battery', BX + 42, BY - 12, 'grey-box · 84 × 72 u')
    lab('killing ground', BX + 42, BY + 18, 'middle'); lab('goblins come|from the woods', BX + 88, BY + 4); lab('the wall and its|four defences', BX + 88, BY + 36)
    lab('gate: a wall of fire', BX + 42, BY + 31, 'middle'); lab('the well', BX + 48, BY + 56); lab('you arrive here', BX + 42, BY + 70, 'middle')
    lab('the bend is 60 u above the quay:|too far for a pull-out. A cue only:|gulls, a bell, surf', 462, 30, 'end')
    lab('burning gorse:|the fire climbs|to the cistern', 446, -24, 'end')
    # the ward line
    dn('The ward line', -110, -296, 'not built · 350 × 160 u')
    lab('eight pylons, 43 u apart;|barrier panels between the lit ones', -168, -279); lab('the gap: three dark pylons.|Feed Life and Fire into|their sockets', 48, -262, 'middle')
    lab('thornspitters lob|over the line', 110, -294); lab('the guards’ line', 60, -226)
    lab('camera zone at the back gate, 3×:|it stops 50 u short of the pylons.|The field is too deep to read', -47, -196, 'end', True); lab('the field: a bigger fight than|the battery, with allies', -100, -212, 'middle')
    lab('panels flicker:|lanes open and close', -104, -262, 'middle'); lab('the academy’s back wall', -86, -154, 'middle'); lab('back gate and the bell', 30, -162)
    lab('a direct path to the gorge?|It skips a pass through|the courtyard', 172, -182, 'start', True)
    lab('the design puts the cistern beside|the academy; here it is 250 u from the wall', 400, -51, 'middle', True)
    # the waterworks
    dn('The waterworks', 398, -182, 'not built · 240 × 230 u')
    lab('the falls and the pool', 306, -246); lab('wheel house and boiler:|relight it with Fire', 252, -218, 'end'); lab('the gorge bridge:|wolves', 228, -200, 'end')
    lab('the aqueduct: the water|runs up beside you', 326, -166); lab('the cistern: the arena,|70 u across. It fills|during the fight', cistern[0], cistern[1] - 4, 'middle')
    lab('sheds on the rim,|alight', 446, -92); lab('steps down', 362, -72, 'end')
    lab('the fix is 150 u from the fight:|the stop is in two halves', 300, -120, 'end', True)
    # the harbor
    dn('The harbor', 572, 176, 'not built · 320 × 200 u')
    lab('camera zone at the stair top, 3×: the stair foot|and 90 u of quay. The frost heart is 180 u east|and the coil 160 u south: neither is in it', 534, 64, 'start', True); lab('crabs hold|the foot', 470, 116, 'end'); lab('warehouses', 554, 85, 'middle')
    lab('the quay: 275 × 40 u, cramped on purpose', 540, 126, 'middle'); lab('surf breaks along this edge: wet patches come and go', 530, 150, 'middle')
    lab('icehouse:|the frost heart', 704, 96); lab('frost fan:|waves freeze|into sheets', 660, 124, 'middle'); lab('the causeway:|waves soak you;|ward each other across', 624, 170)
    lab('the islet: the coil', 618, 252, 'middle'); lab('moorings', 472, 178, 'middle')
    # the cliff road
    dn('The cliff road', 108, 92, 'not built · a ledge 280 u long')
    lab('anchor stones|at each bend', 172, 62); lab('the dark anchor:|wash it clear|with Water', 130, 34); lab('the slide', 117, -18, 'middle')
    lab('archers on|the terrace above', 130, -20, 'start'); lab('rams charge|the straights', 150, 74, 'end'); lab('a step to raise|under the falls', 62, 20, 'middle')
    lab('the built courtyard has open water|here, and its landing is at sea level:|a ledge to add under the cliffs,|or a switchback up to the main gate?', 62, 52, 'middle', True)
    lab('the shore path crosses|the infirmary’s cove:|two new gates in a built map', IX + 70, IY + 108, 'middle', True)
    lab('the way home from the battery|is the road you just came down', 402, 46, 'start', True)
    return '\n'.join(o)

def svg(uid, view, cls):
    x, y, w, h = view
    return f'<svg class="{cls}" viewBox="{x} {y} {w} {h}" data-home="{x} {y} {w} {h}" role="img" aria-label="Map of the opening">{world(uid, view)}</svg>'

CLOSE = [   # id, title, crop, what must fit, size note, how sure
    ('hub', 'The academy: the courtyard, the campus and the drill yard', (-292, -168, 474, 262),
     'The briefing at the armillary, the yard’s stations, the finale’s battle round the plinth, and enough academy on the way out that the courtyard reads as the middle of a larger one.',
     'The courtyard is 204 × 162 u. The fronts line 70 u of the north road and 30 u of the yard road. Four buildings stand apart, each beside a walk.',
     'The courtyard is as built. The yard is a practice build, so its shape and place are free. The fronts and the buildings standing apart are placeholders for the idea, not designs.'),
    ('inf', 'The main gate, the road down and the infirmary', (96, -92, 292, 190),
     'The road out of the gate dropping 8.5 m, a first view of the tents, the well and its vines, 24 cots, the glasshouse, the fields, the cove.',
     'Built: 176 × 102 u. The road down is 176 u, about six screens, which makes a gentle slope.',
     'The infirmary is as built. I moved it 40 u east of the cliff so its farmland has room to run west, as its design asks. The view of the tents from the road does not work in the game’s camera as it stands.'),
    ('bat', 'The battery, the lookout and the harbor', (396, -52, 372, 318),
     'The battery as built. The harbor holds two machines (frost heart, coil), a top-of-stairs view of both, crabs at the stair foot, a quay with surf along its edge, the frost fan, a causeway the waves cross, the islet, and the last fight.',
     '320 × 200 u, against the battery’s 84 × 72 for one machine and an eight-minute fight. The quay alone is nine screens long and under two deep.',
     'The battery is its grey-box. The harbor’s parts come from its design; their sizes and the harbor standing under the lookout are mine. Seeing the harbor from the bend needs the camera to pull out.'),
    ('ward', 'The ward line', (-212, -326, 390, 196),
     'A line of pylons along the whole back of the academy, a gap of three dark ones, guards holding beside you, thornspitters past the line, and room for the biggest fight so far.',
     '350 × 160 u: eight pylons 43 u apart, a field 110 u deep. The courtyard is 204 u wide, so the line overlaps it on both sides.',
     'The parts come from its design. The spacing and the depth of the field are mine.'),
    ('water', 'The waterworks', (196, -304, 276, 268),
     'The gorge with its falls and pool, the wheel house and boiler at the bottom, a bridge over the gorge, the aqueduct climbing to the cistern, the cistern as an arena that fills, and the sheds on its rim.',
     '240 × 230 u, in two halves 150 u apart. The cistern is 70 u across; Survive’s arena is 48 × 34.',
     'The parts come from its design and the district picture. Putting the boiler at the wheel, not at the cistern, is mine and is open.'),
    ('cliff', 'The cliff road and the way home', (-14, -56, 232, 160),
     'Retaining walls with anchor stones at the bends, one dark anchor to wash clear, a slide to blast off the road, straights for rams to charge, a terrace above for archers, and falling rock.',
     'A ledge about 280 u long under the cliffs east of the courtyard, ending at the sea landing.',
     'Least sure of all. The design calls it a switchback climbing to the academy; the built landing is at sea level.'),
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
            'MIN': f'{t / SPEED / 60:.0f}', 'OLD': f'{100 * to / t:.0f}', 'C_LEN': f'{c[2]:.0f}', 'C_MIN': f'{c[2] / SPEED / 60:.1f}', 'C_OLD': f'{100 * c[3] / c[2]:.0f}',
            'W': f'{WORLD[2]}', 'H': f'{WORLD[3]}', 'SCREENS': f'{WORLD[2] / 30:.0f}'}
    page = open(os.path.join(here, 'page.html'), encoding='utf-8').read()
    for k, v in fill.items(): page = page.replace('{{' + k + '}}', v)
    open(os.path.join(here, 'index.html'), 'w', encoding='utf-8').write(page)
    for w, n, l, o in rows: print(w, round(l), f'{l / SCREEN:.0f} screens', f'{l / SPEED:.0f} s', f'{100 * o / l:.0f}% old')
    print('total', round(t), f'{t / SPEED / 60:.1f} min', f'{100 * to / t:.0f}% old', 'page', len(page) // 1024, 'KB')

main()
