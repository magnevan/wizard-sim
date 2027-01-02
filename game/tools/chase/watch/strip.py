"""A played fight as a film strip, one picture a second from above, each body with its way since the last one.
python strip.py <film.json> <fight> <from s> <out.png> [pictures]   (watch.mjs runs it)"""
import json
import sys

from PIL import Image, ImageDraw, ImageFont

fight, start, out = json.load(open(sys.argv[1]))[int(sys.argv[2])], float(sys.argv[3]), sys.argv[4]
many = int(sys.argv[5]) if len(sys.argv) > 5 else 15
COLOR = {'crossbow': '#c2461f', 'roper': '#2f7d4f', 'door': '#7a3fa0', 'fencer': '#1f6f8f', 'captain': '#b8860b'}
ROPE, TAUT = 1, 2  # GANG_DOES: the rope lies slack, or is held tight
SIZE, REACH, ACROSS = 330, 13, 5
film, font = fight['film'], ImageFont.load_default(15)
sheet = Image.new('RGB', (ACROSS * SIZE, -(-many // ACROSS) * SIZE), '#fff')
for q in range(many):
    at = min(range(len(film)), key=lambda k: abs(film[k]['t'] - start - q))
    now = film[at]
    pic = Image.new('RGB', (SIZE, SIZE), '#dfe8c8')
    d = ImageDraw.Draw(pic)

    def spot(x, y):
        return SIZE / 2 + (x - now['x']) * SIZE / 2 / REACH, SIZE / 2 + (y - now['y']) * SIZE / 2 / REACH

    def dot(x, y, r, **look):
        d.ellipse([x - r, y - r, x + r, y + r], **look)

    for x1, y1, x2, y2 in fight['ground']:
        d.line([*spot(x1, y1), *spot(x2, y2)], fill='#555', width=4)
    who, ways = {k['i']: k for k in now['who']}, {}
    for f in film[max(0, at - 10):at + 1]:
        ways.setdefault('wizard', []).append(spot(f['x'], f['y']))
        for k in f['who']:
            if k['i'] in who:
                ways.setdefault(k['i'], []).append(spot(k['x'], k['y']))
    for i, way in ways.items():
        if len(way) > 1:
            d.line(way, fill='#2b6cff' if i == 'wizard' else COLOR[who[i]['role']], width=2)
    for k in now['who']:
        if k['role'] == 'roper' and k['with'] in who and k['does'] in (ROPE, TAUT):
            other = who[k['with']]
            d.line([*spot(k['x'], k['y']), *spot(other['x'], other['y'])], fill='#8a4b12', width=6 if k['does'] == TAUT else 3)
    for x1, y1, x2, y2 in now['doors']:
        d.line([*spot(x1, y1), *spot(x2, y2)], fill='#4b2366', width=6)
    for x, y in now['shots']:
        dot(*spot(x, y), 3, fill='#5a1a08')
    for k in now['who']:
        dot(*spot(k['x'], k['y']), 7, fill='#999' if k['down'] else COLOR[k['role']])
    dot(SIZE / 2, SIZE / 2, 8, fill='#fff' if now['held'] else '#2b6cff', outline='#1b3f99', width=2)
    d.text((6, 4), f"{now['t']:.1f}s", fill='#000', font=font)
    d.rectangle([0, 0, SIZE - 1, SIZE - 1], outline='#888')
    sheet.paste(pic, (q % ACROSS * SIZE, q // ACROSS * SIZE))
sheet.save(out)
