"""usage: python tools/opening-paper-map/make.py   -> tools/opening-paper-map/index.html
The opening's paper map: three rough layouts of the whole segment, to scale, for the user to pick from and mark up.
Units are game units (u); x runs east, y south, the armillary is (0, 0). The courtyard and the infirmary are drawn at
their built sizes (game/content/generated/rooms/*.room.json: 204 x 162 u and 176 x 102 u), the yard and the battery at
their grey-box sizes (148 x 148, 84 x 72). Everything else is a guess, drawn dashed. Walk lengths are measured along
the lines below at 4.2 u/s, 30 u to a screen."""
import math, os, html

SPEED, SCREEN = 4.2, 30.0
VB = (-380, -340, 1080, 545)   # x, y, w, h

def dist(a, b): return math.hypot(a[0] - b[0], a[1] - b[1])
def length(pts): return sum(dist(pts[i], pts[i + 1]) for i in range(len(pts) - 1))
def pstr(pts): return ' '.join(f'{x:.0f},{y:.0f}' for x, y in pts)

COURT = [(-95, -80), (109, -80), (109, -25), (52, -25), (47, -20), (46, 20), (30, 42), (8, 47), (8, 66), (-8, 66),
         (-8, 47), (-30, 43), (-60, 28), (-80, 5), (-88, -22), (-95, -25)]
PLATEAU = [(-290, -165), (150, -165), (160, -80), (125, -22), (60, 60), (-60, 80), (-140, 60), (-290, 70)]
STREAM = [(150, -340), (165, -262), (118, -205), (72, -140), (56, -70), (50, -25)]

# points shared by the walks
yardC, yardG, cW, cMid, cE1, cE = (-176, -46), (-102, -47), (-47, -47), (0, -30), (40, -47), (93, -47)
cN0, cN, plaza, landing, gorgeG = (0, -42), (0, -61), (0, 20), (4, 62), (55, -62)
ward, works = (0, -250), (160, -238)
north_road = [cN, (0, -150), ward]
gorge = [gorgeG, (62, -130), (104, -192), works]

def rev(p): return list(reversed(p))

def layout(key):
    dx = 70 if key == 'b' else 0     # layout B moves the infirmary and the battery east to make room for the harbor
    iN, well, iE = (220 + dx, -17), (220 + dx, 16), (323 + dx, 55)
    bat = (472 + dx, 36)
    inf_box = (150 + dx, -20, 176, 102)
    bat_box = (430 + dx, 0, 84, 72)
    if key == 'b':
        roadA = [cE, (165, -56), (250, -50), iN]
    else:
        roadA = [cE, (160, -52), (205, -45), iN]
    roadB = [well, iE, (378 + dx, 52), (430 + dx, 36), bat]
    cove = [(200 + dx, 66), (214 + dx, 50), (232 + dx, 44), (248 + dx, 50), (262 + dx, 66)]
    west = [(-88, -22), (-100, -20), (-112, 20), (-130, 38), (-250, 44), (-300, 60), (-380, 70)]
    fan = [(52, -25), (47, -20), (46, 20), (30, 42), (8, 47), (8, 66), (-8, 66), (-8, 47), (-30, 43), (-60, 28), (-80, 5)]
    L = dict(key=key, inf_box=inf_box, bat_box=bat_box, well=well, bat=bat, places=[], sights=[], extra_water=[])
    if key == 'a':
        east = [(700, 120), (665, 150), (600, 168), (540, 150), (512, 104), (470, 88), (430, 80), (326, 68)] + rev(cove) + [(180, 70), (165, 40), (140, 0), (109, -25)]
        harbor = (590, 118)
        cliff = (150, 58)
        E = [works, (262, -182), (392, -112), (522, -30), (572, 56), harbor]
        F = [harbor, (505, 108), (430, 90), (340, 78), (270 , 72), (232, 58), (190, 74), cliff]
        G = [cliff, (112, 28), (56, 24), (34, 47), landing, plaza]
        L['places'] += [('harbor', harbor, 62, 40, 5, 'The harbor', (0, 62)), ('cliff', cliff, 26, 22, 6, 'The cliff road', (-52, 46))]
        L['walks'] = [
            ('A', 'The yard to the infirmary', [(rev([cW, yardG, yardC]), 1), ([cW, cMid, cE1, cE], 0), (roadA + [well], 0)], (150, -70)),
            ('B', 'The infirmary to the battery', [(roadB, 0)], (380, 30)),
            ('C', 'The battery to the ward line', [(rev(roadB), 1), (rev(roadA + [well]), 1), ([cE, cE1], 1), ([cE1, cN0, cN], 0), (north_road, 0)], (-18, -150)),
            ('D', 'The ward line to the waterworks', [(rev(north_road), 1), ([cN, cN0, cE1], 1), ([cE1, gorgeG], 0), (gorge, 0)], (58, -150)),
            ('E', 'The waterworks to the harbor', [(E, 0)], (400, -130)),
            ('F', 'The harbor to the cliff road', [(F, 0)], (400, 104)),
            ('G', 'The cliff road to the finale', [(G, 0)], (95, 48)),
        ]
    elif key == 'b':
        hb = (165, 28)
        east = [(700, 95), (600, 90), (540, 80), (396 + 0, 68), (332, 66), (318, 50), (302, 44), (284, 50), (270, 66), (240, 70), (216, 62), (204, 40), (172, 50), (140, 42), (120, 10), (109, -25)]
        cliff = (86, 22)
        race = [works, (192, -160), (184, -56), (174, -14), hb]
        F = [hb, (128, 34), cliff]
        G = [cliff, (56, 24), (34, 47), landing, plaza]
        L['places'] += [('harbor', hb, 50, 32, 5, 'The harbor', (12, 54)), ('cliff', cliff, 22, 24, 6, 'The cliff road', (-12, 64))]
        L['extra_water'].append([(160, -238), (196, -160), (188, -60), (178, -10), (170, 40)])
        L['sights'].append(((165, -56), (165, -6), 'seen from the road'))
        L['walks'] = [
            ('A', 'The yard to the infirmary', [(rev([cW, yardG, yardC]), 1), ([cW, cMid, cE1, cE], 0), (roadA + [well], 0)], (230, -70)),
            ('B', 'The infirmary to the battery', [(roadB, 0)], (450, 30)),
            ('C', 'The battery to the ward line', [(rev(roadB), 1), (rev(roadA + [well]), 1), ([cE, cE1], 1), ([cE1, cN0, cN], 0), (north_road, 0)], (-18, -150)),
            ('D', 'The ward line to the waterworks', [(rev(north_road), 1), ([cN, cN0, cE1], 1), ([cE1, gorgeG], 0), (gorge, 0)], (58, -150)),
            ('E', 'The waterworks to the harbor', [(race, 0)], (210, -130)),
            ('F', 'The harbor to the cliff road', [(F, 0)], (128, 52)),
            ('G', 'The cliff road to the finale', [(G, 0)], (44, 66)),
        ]
    else:
        east = [(700, 95), (600, 90), (514, 82), (430, 80), (326, 68)] + rev(cove) + [(180, 70), (165, 40), (140, 0), (109, -25)]
        hb = (-196, 84)
        cliff = (-92, 72)
        yardS = (-176, 28)
        west = [(-88, -22), (-100, -20), (-112, 20), (-126, 44), (-150, 56), (-250, 52), (-300, 62), (-380, 70)]
        E = [(rev(gorge), 1), ([gorgeG, cE1, cMid, cW], 1), ([cW, yardG, yardC], 1), ([yardC, yardS, hb], 0)]
        F = [hb, (-140, 84), cliff]
        G = [cliff, (-62, 44), (-34, 52), (-6, 62), plaza]
        L['places'] += [('harbor', hb, 58, 34, 5, 'The harbor', (-10, 56)), ('cliff', cliff, 24, 16, 6, 'The cliff road', (14, 36))]
        L['sights'].append(((-150, 20), (-180, 60), "from the yard's rim"))
        L['walks'] = [
            ('A', 'The yard to the infirmary', [(rev([cW, yardG, yardC]), 1), ([cW, cMid, cE1, cE], 0), (roadA + [well], 0)], (150, -70)),
            ('B', 'The infirmary to the battery', [(roadB, 0)], (380, 30)),
            ('C', 'The battery to the ward line', [(rev(roadB), 1), (rev(roadA + [well]), 1), ([cE, cE1], 1), ([cE1, cN0, cN], 0), (north_road, 0)], (-18, -150)),
            ('D', 'The ward line to the waterworks', [(rev(north_road), 1), ([cN, cN0, cE1], 1), ([cE1, gorgeG], 0), (gorge, 0)], (58, -150)),
            ('E', 'The waterworks to the harbor', E, (-150, -14)),
            ('F', 'The harbor to the cliff road', [(F, 0)], (-140, 100)),
            ('G', 'The cliff road to the finale', [(G, 0)], (-50, 66)),
        ]
    L['land'] = [(-380, -340), (700, -340)] + east + fan + west
    L['places'] += [('ward', ward, 72, 36, 3, 'The ward line', (0, -50)), ('works', works, 54, 38, 4, 'The waterworks', (40, -50))]
    return L

def walk_stats(parts):
    new = sum(length(p) for p, old in parts if not old)
    old = sum(length(p) for p, old in parts if old)
    return new, old

def svg(L):
    o = []
    x, y, w, h = VB
    o.append(f'<svg viewBox="{x} {y} {w} {h}" role="img" aria-label="Layout {L["key"].upper()} of the opening, to scale">')
    o.append('<defs><pattern id="hatch-%s" width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="7" class="hatch"/></pattern>' % L['key'])
    o.append(f'<clipPath id="land-{L["key"]}"><polygon points="{pstr(L["land"])}"/></clipPath></defs>')
    o.append(f'<rect x="{x}" y="{y}" width="{w}" height="{h}" class="sea"/>')
    o.append(f'<polygon points="{pstr(L["land"])}" class="land"/>')
    o.append(f'<polygon points="{pstr(PLATEAU)}" class="plateau" clip-path="url(#land-{L["key"]})"/>')
    o.append(f'<polyline points="{pstr(STREAM)}" class="stream"/>')
    for wtr in L['extra_water']: o.append(f'<polyline points="{pstr(wtr)}" class="stream thin"/>')
    # places
    o.append(f'<rect x="-250" y="-120" width="148" height="148" class="grey" fill="url(#hatch-{L["key"]})"/>')
    bx, by, bw, bh = L['bat_box']
    o.append(f'<rect x="{bx}" y="{by}" width="{bw}" height="{bh}" class="grey" fill="url(#hatch-{L["key"]})"/>')
    o.append(f'<polygon points="{pstr(COURT)}" class="built"/>')
    ix, iy, iw, ih = L['inf_box']
    o.append(f'<rect x="{ix}" y="{iy}" width="{iw}" height="{ih}" class="built"/>')
    for _, c, rx, ry, *_ in L['places']:
        o.append(f'<ellipse cx="{c[0]}" cy="{c[1]}" rx="{rx}" ry="{ry}" class="open"/>')
    # walks: retraced ground first (dashed), then new ground
    for old in (1, 0):
        for wid, _, parts, _ in L['walks']:
            for pts, o_ in parts:
                if o_ == old: o.append(f'<polyline points="{pstr(pts)}" class="walk {"old" if old else "new"}"/>')
    for a, b, txt in L['sights']:
        o.append(f'<line x1="{a[0]}" y1="{a[1]}" x2="{b[0]}" y2="{b[1]}" class="sight"/>')
        o.append(f'<text x="{a[0] - 6}" y="{b[1] - 6:.0f}" class="note end">{html.escape(txt)}</text>')
    o.append('<circle cx="0" cy="0" r="9" class="landmark"/><circle cx="0" cy="0" r="3" class="landmark dot"/>')
    # labels
    def stop(n, cx, cy): o.append(f'<circle cx="{cx}" cy="{cy}" r="11" class="num"/><text x="{cx}" y="{cy + 4.5}" class="numt">{n}</text>')
    def name(t, cx, cy, sub=None):
        o.append(f'<text x="{cx}" y="{cy}" class="place">{html.escape(t)}</text>')
        if sub: o.append(f'<text x="{cx}" y="{cy + 14}" class="sub">{html.escape(sub)}</text>')
    name('The courtyard', -52, -102, 'built · roads 12 m over the sea'); stop(0, -84, -68); stop(7, -18, 22)
    name('The drill yard', -176, -142, 'grey-box, no 3D yet'); stop(0, -236, -106)
    name('The infirmary', ix + iw / 2, iy + ih + 16, 'built · 3.5 m over the sea'); stop(1, ix + 14, iy + 14)
    name('The battery', bx + bw / 2, by + bh + 16, 'grey-box, no 3D yet'); stop(2, bx + 14, by + 14)
    for _, c, rx, ry, n, t, (ox, oy) in L['places']:
        name(t, c[0] + ox, c[1] + oy, 'not built'); stop(n, c[0], c[1])
    for wid, _, _, (lx, ly) in L['walks']:
        o.append(f'<rect x="{lx - 9}" y="{ly - 10}" width="18" height="18" rx="3" class="wl"/><text x="{lx}" y="{ly + 4}" class="wlt">{wid}</text>')
    o.append('<text x="120" y="-190" class="note" transform="rotate(-55 120 -190)">the gorge</text>')
    o.append('<text x="-360" y="142" class="seat">the sea</text>')
    # scale and north
    sx, sy = -360, 180
    o.append(f'<line x1="{sx}" y1="{sy}" x2="{sx + 300}" y2="{sy}" class="scale"/>')
    for i in range(11): o.append(f'<line x1="{sx + 30 * i}" y1="{sy - (6 if i in (0, 1, 10) else 3)}" x2="{sx + 30 * i}" y2="{sy}" class="scale"/>')
    o.append(f'<text x="{sx}" y="{sy + 15}" class="note">one screen = 30 u, about 7 s</text><text x="{sx + 300}" y="{sy + 15}" class="note end">ten screens, about 70 s</text>')
    o.append('<g transform="translate(672 -300)"><path d="M0 22 L0 -18 M-7 -8 L0 -20 L7 -8" class="scale"/><text x="0" y="38" class="note mid">N</text></g>')
    o.append('</svg>')
    return '\n'.join(o)

TEXT = {
    'a': ('Today’s plan, drawn to scale', 'One coast, the long way round',
          'This is the district as it stands, with the built places at their real size. Everything after the ward line lies east: the river path runs inland past the battery to a harbor beyond it, and the cliff road comes home along the shore, under the battery and across the infirmary’s beach.',
          ['The return along the shore passes under two places you’ve fixed, so you see them from below.', 'Nearly all the late ground is new.'],
          ['The two longest walks come last, when the player has the most to do and the pace should be picking up.', 'Nothing lies west of the academy, and the yard is never used again.', 'The harbor is out of sight until you reach it.']),
    'b': ('The harbor under the bridge', 'A tight triangle east of the academy',
          'The harbor sits in the bay below the main gate, at the foot of the stream’s falls. You look down on it from the road on your first walk out, an hour before you can reach it. The waterworks’ race runs straight down to it, and the cliff road is the short climb round the headland to the sea landing. The infirmary and the battery move 70 u east to make room.',
          ['You see the harbor long before you reach it, and again on each pass.', 'The late walks are short, so the last three stops run together as one climb home.', 'The race crosses the infirmary road at a junction: a natural shortcut for returning players.'],
          ['The east side is crowded: the harbor, the infirmary and the road share 300 u.', 'The harbor needs a reason to be shut early (its stairs frozen).', 'The infirmary scene’s gates stay, but its place on the coast moves.']),
    'c': ('Four quarters', 'A gate for each quarter of the world',
          'Each courtyard gate leads to its own country: farms and the battery east, the ward line north, the gorge north-east, the yard and the harbor west, the sea south. From the waterworks you come home through the courtyard, cross the yard (open again, with a new weapon to try) and go down its sea stair to a harbor in the western bay. The cliff road comes in at the rocks by the sea landing.',
          ['The academy is the middle of everything and visible from every road.', 'The yard is used a second time, as agreed on 2026-11-22.', 'No two roads cross.'],
          ['One more pass through the courtyard, and walk E is mostly ground you know.', 'The river path and its small fight are gone; the fight needs a new home.', 'The west coast is all new ground to make.']),
}

def section(key):
    L = layout(key)
    title, tag, body, good, cost = TEXT[key]
    rows, tn, to = [], 0, 0
    for wid, nm, parts, _ in L['walks']:
        n, o = walk_stats(parts); tn += n; to += o; t = n + o
        rows.append(f'<tr><td class="k">{wid}</td><td>{html.escape(nm)}</td><td class="n">{t:.0f}</td><td class="n">{t / SCREEN:.0f}</td><td class="n">{t / SPEED:.0f} s</td><td class="n">{100 * o / t:.0f}%</td></tr>')
    t = tn + to
    rows.append(f'<tr class="tot"><td></td><td>All seven walks</td><td class="n">{t:.0f}</td><td class="n">{t / SCREEN:.0f}</td><td class="n">{t / SPEED / 60:.1f} min</td><td class="n">{100 * to / t:.0f}%</td></tr>')
    stats = dict(total=t, minutes=t / SPEED / 60, old=100 * to / t, c=sum(walk_stats(L['walks'][2][2])), cold=walk_stats(L['walks'][2][2]))
    li = lambda xs: ''.join(f'<li>{html.escape(x)}</li>' for x in xs)
    return stats, f'''<section id="layout-{key}">
<header><p class="eyebrow">Layout {key.upper()}</p><h2>{html.escape(title)}</h2><p class="tag">{html.escape(tag)}</p></header>
<div class="map">{svg(L)}</div>
<div class="cols">
<div><p>{html.escape(body)}</p>
<div class="pc"><div><h3>What it gives</h3><ul>{li(good)}</ul></div><div><h3>What it costs</h3><ul>{li(cost)}</ul></div></div></div>
<div class="tbl"><table><thead><tr><th></th><th>Walk</th><th class="n">Length (u)</th><th class="n">Screens</th><th class="n">Time</th><th class="n">Walked before</th></tr></thead><tbody>{''.join(rows)}</tbody></table></div>
</div></section>'''

def main():
    secs, st = [], {}
    for k in 'abc':
        st[k], s = section(k); secs.append(s)
    here = os.path.dirname(os.path.abspath(__file__))
    page = open(os.path.join(here, 'page.html'), encoding='utf-8').read()
    fill = {'SECTIONS': '\n'.join(secs)}
    for k in 'abc':
        fill[f'MIN_{k.upper()}'] = f'{st[k]["minutes"]:.1f}'
        fill[f'OLD_{k.upper()}'] = f'{st[k]["old"]:.0f}'
        fill[f'U_{k.upper()}'] = f'{st[k]["total"]:.0f}'
    cn, co = st['a']['cold']
    fill['C_LEN'] = f'{cn + co:.0f}'; fill['C_MIN'] = f'{(cn + co) / SPEED / 60:.1f}'; fill['C_OLD'] = f'{100 * co / (cn + co):.0f}'
    for k, v in fill.items(): page = page.replace('{{' + k + '}}', v)
    open(os.path.join(here, 'index.html'), 'w', encoding='utf-8').write(page)
    for k in 'abc': print(k, {a: (round(b, 1) if isinstance(b, float) else b) for a, b in st[k].items()})

main()
