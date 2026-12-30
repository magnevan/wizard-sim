# Faces that move

Everybody who speaks in the game moves their mouth to the words and blinks. This folder says where on each head the eyes, lips and chin are, and makes what the game needs of it. Why it works this way: [the code record](../../docs/decisions/code/2026-12-30-faces-bend-their-paint.md); who has one: [the design record](../../docs/decisions/design/2026-12-30-speakers-faces-move.md).

| File | |
|---|---|
| `measures.json` | the measures, by hand, one line a person |
| `make.py [slug ...]` | writes `game/content/assets/faces/<look>.webp` and `faces.json` (every person without a slug; needs numpy, scipy and Pillow) |
| `close.py slug ...` | closes a mouth that was modelled open, in the shipped .glb; once per exported model |
| `glb.py` | reading and writing a .glb, and a head seen flat from the front |

## Adding somebody, or after a model has changed

A changed model fails `game/packages/client/test/face-look.test.ts`. If only the body changed, `make.py <slug>` is enough: look at the picture.

1. Draw the head flat with `Front(Glb(path), [x, y, half]).see(paint)`: `x, y` is the face's middle and `half` half the picture's size, in the model's units. The picture is 1024 px, and all measures are pixels in it, y down.
2. Write the line in `measures.json`:
   - `at`: `[x, y, half]`. `brow`, `chin`: their heights.
   - Eyes with a white: `eyes`, two of `{x: [left, right], up: [5 heights], low: [5 heights]}` at even steps, on the line between lid and eye, and `lid: [skin above that comes down, how much of it is lashes]`. Keep the first under the brow, or the brow comes along.
   - Plain dark eyes: `dots`, two boxes `[x0, y0, x1, y1]` round them. The outline is found.
   - `lips`: `{x: [left, right], y: [5 heights]}`, the line between them. It snaps to the darkest line within 14 px; `exact: true` where none is painted.
   - No mouth to be seen: `jaw`, the height where the chin starts to move, in place of `lips`.
   - `wide: [x, x]`: the eyes' middles, where there are no `eyes` or `dots`.
   - `drop` (1): how far the chin goes down. Lower it if the teeth's edge comes out crooked. `front`: how far forward (z) it is still eye, where a thick cheek covers the lower lid.
3. A mouth modelled open: also `open`, `{x, up, low}` round the hole, then `close.py <slug>` on the model as exported. Then `make.py <slug>`.
4. Look at them in the game at rest, blinking and talking, from its camera.
