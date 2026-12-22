"""The prepared top-down map pictures the M key shows: one clean image per room, from the compiled plan.

  python tools/kit/map_image.py [room ...] [--scale 2]

Default rooms: every one in game/content/generated/rooms/. Reads <room>.room.json (run tools/kit/room.py first) and
compiles the scene for its floors, as room_shot.py does, but draws only what a player would want on a map: floors in
their material's colour (darker the lower they lie), rock and cliffs, building footprints. No grid, no markers.
Writes game/packages/client/public/maps/<room>.webp.
The image covers the room exactly, centred on the sim origin, so the client needs only the room's w and h.
The stylised art (step 2 of #338) replaces these files; the client reads the same names.
"""
import json, os, sys
from PIL import Image, ImageDraw

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import compile as kit  # noqa: E402
import room as rm  # noqa: E402

MAT = {'water': (70, 112, 156), 'plinth': (128, 118, 108), 'cobble': (186, 170, 146), 'deck': (160, 122, 82), 'woods': (62, 98, 60),
       'plaza': (206, 192, 160), 'rock': (110, 104, 98), 'road': (176, 150, 128), 'lawn': (112, 152, 86), 'meadow': (120, 148, 92),
       'dirt': (150, 122, 92), 'earth': (125, 100, 80)}
VOID = (26, 24, 30)
OUT = os.path.join(rm.ROOT, 'game', 'packages', 'client', 'public', 'maps')


def draw_room(name, scale):
    doc = json.load(open(rm.out_path(name), encoding='utf-8'))
    room = doc['room']; ox, oy = doc['toScene']
    W, H = room['w'], room['h']
    S = lambda x, y: ((x + W / 2) * scale, (y + H / 2) * scale)       # sim units -> pixels
    img = Image.new('RGB', (int(W * scale), int(H * scale)), VOID)
    d = ImageDraw.Draw(img)
    r = kit.compile_scene(kit.load_scene(name))
    for f in sorted(r['floors'], key=lambda f: f['h']):
        c = MAT.get(f['mat'], (150, 150, 150)); k = max(0.55, min(1.1, 0.85 + f['h'] * 0.04))
        col = tuple(int(min(255, v * k)) for v in c)
        for poly in f['polys']:
            d.polygon([S(x - ox, y - oy) for x, y in poly[0]], fill=col)
            for hole in poly[1:]: d.polygon([S(x - ox, y - oy) for x, y in hole], fill=VOID)
    lw = max(1, int(scale * 0.8))
    first_cliff = len(room['rock']) - len(room['height']['cliffs'])
    for k, s in enumerate(room['rock']):
        d.line([S(s[0], s[1]), S(s[2], s[3])], fill=(70, 50, 44) if k >= first_cliff else (56, 52, 50), width=lw)
    for s in room['propRock']: d.line([S(s[0], s[1]), S(s[2], s[3])], fill=(96, 88, 84), width=lw)
    os.makedirs(OUT, exist_ok=True)
    img.save(os.path.join(OUT, f'{name}.webp'), quality=82)
    print(f'{name}: {img.size[0]} x {img.size[1]}')


def main():
    argv = sys.argv[1:]
    scale = 2.0
    if '--scale' in argv:
        i = argv.index('--scale'); scale = float(argv[i + 1]); del argv[i:i + 2]
    args = [a for a in argv if not a.startswith('--')]
    names = args or sorted(f[:-len('.room.json')] for f in os.listdir(os.path.join(rm.ROOT, 'game', 'content', 'generated', 'rooms')) if f.endswith('.room.json'))
    for n in names: draw_room(n, scale)


if __name__ == '__main__':
    main()
