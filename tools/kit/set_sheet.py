"""Lays the pictures cut_set.py renders of each cut piece (<prefix>-<name>.png) out as one labelled sheet.

  python tools/kit/set_sheet.py <prefix> <out.jpg>
"""
import os, sys
from PIL import Image, ImageDraw, ImageFont
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from wk_pieces import PANELS, PARTS

USE = {'wk-arcade': 'arcade bay: an open ground storey', 'wk-gallery': 'gallery bay: a glazed upper storey', 'wk-gate': 'workshop doors, with lamps',
       'wk-door': 'plank door', 'wk-window': 'windows, ground storey', 'wk-window-u': 'windows, upper storey', 'wk-loft': 'hoist doors on a jetty beam',
       'wk-door2': 'arched door, the wide-door fallback', 'wk-shutter': 'arched shutter', 'wk-plain-g': 'plain wall on its plinth', 'wk-plain': 'plain wall, upper',
       'wk-plain-g2': 'narrow plain wall on its plinth', 'wk-plain2': 'narrow plain wall, upper', 'wk-quoin-g': 'corner strip on its plinth', 'wk-quoin': 'corner strip, upper', 'wk-gable': 'timber gable end with barge boards',
       'wk-chimney': 'chimney stack', 'wk-bellcote': 'bell cote', 'wk-tank': 'water tank on its stand'}
prefix, out = sys.argv[1:3]
names = [p[0] for p in PANELS + PARTS]
try: font, small = ImageFont.truetype('arialbd.ttf', 22), ImageFont.truetype('arial.ttf', 17)
except OSError: font = small = ImageFont.load_default()
cols, cw, ch = 6, 400, 440
rows = -(-len(names) // cols)
sheet = Image.new('RGB', (cols * cw, rows * ch + 70), (244, 236, 226))
d = ImageDraw.Draw(sheet)
d.text((24, 20), 'Workshop kit: pieces cut from one generated building, all sharing its texture', font=font, fill=(60, 44, 32))
for k, n in enumerate(names):
    im = Image.open(f'{prefix}-{n}.png').convert('RGBA')
    box = im.getbbox() or (0, 0, 1, 1); im = im.crop(box); im.thumbnail((cw - 40, ch - 90))
    x, y = (k % cols) * cw, 70 + (k // cols) * ch
    sheet.paste(im, (x + (cw - im.width) // 2, y + (ch - 80 - im.height) // 2 + 6), im)
    d.text((x + 20, y + ch - 70), n, font=font, fill=(60, 44, 32)); d.text((x + 20, y + ch - 42), USE.get(n, ''), font=small, fill=(110, 90, 72))
sheet.save(out, quality=88)
print(f'{len(names)} pieces -> {out}')
