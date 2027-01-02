"""Makes the small wild animals: python tools/wildlife/build.py <folder with furred.png and feathered.png> [name ...]

The models go to game/content/assets/wildlife. The drawings lie in the project's files (wildlife/source); needs numpy, scipy, scikit-image,
opencv, xatlas, fast-simplification and Pillow. why: docs/decisions/design/2027-01-02-wild-animals-you-cannot-hurt.md
"""
import os
import sys

from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import animals  # noqa: E402

OUT = os.path.join(HERE, '..', '..', 'game', 'content', 'assets', 'wildlife')


def main(src, *names):
    os.makedirs(OUT, exist_ok=True)
    for n in names or animals.ALL:
        make, sheet, paint = animals.ALL[n]; file = os.path.join(OUT, n + '.glb')
        b, clips = make(Image.open(os.path.join(src, sheet + '.png')).convert('RGB')); b.paint = paint
        print(n, b.build(clips, file), 'triangles', os.path.getsize(file) // 1024, 'kB')


if __name__ == '__main__':
    main(*sys.argv[1:])
