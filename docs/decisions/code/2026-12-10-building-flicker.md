---
status: accepted
date: 2026-12-10
topic: 3D view
---
# Three flickers on the building in the game: leading drawn wide enough to hold, joints not stepped into when thin, doors on a threshold

**Context.** In the buildings yard the user saw the porch columns shimmer just above their base rings, the windows' grid flicker, and the ground under the right wing's doors flicker heavily. Each had its own cause, found from frames at the game camera's distances:

- **The glass's leading** was drawn 2 to 10 mm wide by a fixed `smoothstep`. From the game camera a pixel is about 17 mm of wall, so each line showed in some pixels and not in others, and crawled as the view moved.
- **The columns' joints**: the dressed stone's drawn joints are 32 mm wide with 6 mm of parallax depth. At a middle distance the parallax step shifted the read by about as much as the joint is wide, so a pixel in the joint read the stone beside it: the line broke into dots. Wide wall joints (84 mm) never met this.
- **The doors at ground level**: the floor of a door's reveal lay at the opening's foot, which for a door with sill 0 is the ground's own plane. Two level surfaces in one plane fight for every pixel.

None was two of the building's own surfaces lying in one plane on the columns: their stacked drums share end caps, but those face opposite ways and one of each pair is culled.

**Decision.**
- **Leading** (`surface.ts`, glazing): a came 14 mm to each side of the panes' edge, drawn with the pixel's own footprint as its soft edge. One thinner than a pixel is drawn a pixel wide and that much fainter, as the stone's joints already are. Its face is a round (the normal turns across it), it is lead grey and lit, and the pane beside it lies in its shade, so it reads as a bar with thickness. The user asked for a chunkier grid with thickness; the width is theirs to judge.
- **Joints** (`surface.ts`, the march): the parallax steps scale by how wide a drawn joint is on screen: none at 3 pixels to a side or less, the whole depth from 6. The joint's darkening and its normal stay, so it still reads as sunk.
- **Thresholds** (`openings.ts`): every door's reveal floor is a stone threshold 5 cm tall with a riser in the wall's plane. A test holds that no door face lies level in its foot's plane.

**Rejected.**
- Painted leading from a generated picture with a height map: a picture's lines still alias when they fall under a pixel, and the grid here is two sets of straight lines, which the shader can widen and fade by distance.
- `polygonOffset` on the reveal floor: it hides the fight from one distance and angle, and a door has a threshold anyway.
- Turning the dressed stone's parallax off: it would lose the sunk joints seen close.
- Leaving the reveal floor out: the ground under it is not always there (a door on a landing's edge, a building sunk a little).

**Consequences.** Doors show a 5 cm stone sill, on the landing too. The leading is plainly visible from the game camera, where before it was a hint. `main3d.ts` has two shot setups for close looks (`?shot=buildings-porch`, `?shot=buildings-doors`, with `&local=0` and a small `&cam=`).

**Record.** [Glazing](2026-12-07-building-glazing.md), [surfaces](2026-12-07-building-surfaces.md), [openings](2026-12-07-building-openings.md), [the thread](../../threads/building-kit.md).
