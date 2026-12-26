"""Slims the fitted kit models for the game: reads the full-size fitted model from kit-full/ (the shared sources folder
first, then the repo's: tools/kit/sources.py) and writes a copy
with smaller textures to meshy/kit/ (what the renderer loads). Run after fit.py, which writes to kit-full/.

  python tools/kit/slim.py [name ...]      (default: every kit-full/*.glb in either folder)

kit-full/ keeps the largest sizes (2K PBR as Meshy gave them) for later uses such as LoD; never slim it in place.

Meshy gives 2K PBR maps, mostly PNG: about 8 to 18 MB a model, nearly all texture. At the game camera that detail
is never seen. Base colour becomes JPEG at 2048 px for the landmark buildings (BIG) and 1024 px for the rest; the
normal and metal-roughness maps half that. A base colour whose material uses alpha (MASK/BLEND) stays PNG.
Meshes are untouched.
"""
import glob, io, json, os, struct, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import big_models
import sources
from PIL import Image

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..')
KIT = os.path.join(ROOT, 'game', 'content', 'generated', 'meshy', 'kit')
BIG = {'great-hall', 'library', 'workshops', 'hall-half', 'bell-tower', 'armillary', 'gate-tower', 'cliff-run', 'bridge-tower', 'quarry-face', 'icehouse'}


def roles(j):
    """image index -> (role, uses alpha)"""
    out = {}
    def img(t): return j['textures'][t['index']]['source']
    for m in j.get('materials', []):
        a = m.get('alphaMode', 'OPAQUE') != 'OPAQUE'
        pbr = m.get('pbrMetallicRoughness', {})
        if 'baseColorTexture' in pbr: out[img(pbr['baseColorTexture'])] = ('base', a)
        if 'metallicRoughnessTexture' in pbr: out.setdefault(img(pbr['metallicRoughnessTexture']), ('mr', False))
        if 'normalTexture' in m: out.setdefault(img(m['normalTexture']), ('normal', False))
        if 'emissiveTexture' in m: out.setdefault(img(m['emissiveTexture']), ('base', False))
        if 'occlusionTexture' in m: out.setdefault(img(m['occlusionTexture']), ('mr', False))
    return out


def encode(data, mime, role, alpha, size):
    im = Image.open(io.BytesIO(data))
    side = size if role == 'base' else size // 2
    want_png = role == 'base' and alpha
    if max(im.size) <= side and (mime == 'image/jpeg') != want_png:
        return data, mime
    if max(im.size) > side:
        im = im.resize((side, side * im.size[1] // im.size[0]), Image.LANCZOS)
    buf = io.BytesIO()
    if want_png:
        im.save(buf, 'PNG', optimize=True); return buf.getvalue(), 'image/png'
    im.convert('RGB').save(buf, 'JPEG', quality=90 if role == 'normal' else 85, optimize=True)
    return buf.getvalue(), 'image/jpeg'


def slim(path, dest):
    b = open(path, 'rb').read()
    n = struct.unpack('<I', b[12:16])[0]; j = json.loads(b[20:20 + n])
    bin_ = b[20 + n + 8:]
    views = [bin_[v.get('byteOffset', 0):v.get('byteOffset', 0) + v['byteLength']] for v in j['bufferViews']]
    size = 2048 if os.path.splitext(os.path.basename(path))[0] in BIG else 1024
    for i, (role, alpha) in roles(j).items():
        im = j['images'][i]
        if 'bufferView' not in im: continue
        views[im['bufferView']], im['mimeType'] = encode(views[im['bufferView']], im.get('mimeType'), role, alpha, size)
    out = bytearray()
    for v, data in zip(j['bufferViews'], views):
        out += b'\0' * (-len(out) % 4)
        v['byteOffset'] = len(out); v['byteLength'] = len(data); out += data
    out += b'\0' * (-len(out) % 4)
    j['buffers'][0]['byteLength'] = len(out)
    js = json.dumps(j, separators=(',', ':')).encode(); js += b' ' * (-len(js) % 4)
    glb = struct.pack('<III', 0x46546C67, 2, 12 + 8 + len(js) + 8 + len(out))
    glb += struct.pack('<II', len(js), 0x4E4F534A) + js + struct.pack('<II', len(out), 0x004E4942) + bytes(out)
    open(dest, 'wb').write(glb)
    return len(b), len(glb)


if __name__ == '__main__':
    names = [os.path.splitext(os.path.basename(n))[0] for n in sys.argv[1:]] or         sorted({os.path.splitext(os.path.basename(f))[0] for d in sources.dirs('kit-full') for f in glob.glob(os.path.join(d, '*.glb'))})
    tot = [0, 0]
    for n in names:
        f = sources.find('kit-full', n + '.glb')
        both = [d for d in sources.dirs('kit-full') if os.path.exists(os.path.join(d, n + '.glb'))]
        if len(both) > 1: print(f'note: {n}.glb is in both kit-full folders; using the shared one ({both[0]})')
        if not f: sys.exit(f'{n}.glb is in neither kit-full folder ({" or ".join(sources.dirs("kit-full"))})')
        a, z = slim(f, os.path.join(KIT, n + '.glb')); tot[0] += a; tot[1] += z
        print(f'{os.path.basename(f):24} {a / 1e6:5.1f} -> {z / 1e6:5.1f} MB')
    print(f'{"total":24} {tot[0] / 1e6:5.1f} -> {tot[1] / 1e6:5.1f} MB')
    big_models.tell(names)
