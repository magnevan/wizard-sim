---
status: accepted
date: 2026-12-28
topic: 3D view
---
# The green country's cliffs are walls of mossy crags, with the turf rolled out over them

**Decision.** On generated land with no rock of its own, a cliff is a wall of whole crags (`cragWall`, as on the pass and the chalk hills) and no longer copies of the cliff kit's run. The four crags are the green country's own: grey-brown, moss on top, cut from one sheet Astra painted (`rocks-wood`, made by `tools/kit/fit_rocks.py`). The lawn's lip (`kit-lip.ts`) has a second set of sizes for them, `LIP_OVER`: along the whole edge, in hanging turf with no band of earth, and with long tufts rooted on the roll. The target is Astra's repaint of the game's own picture.

- **The cliff kit's run was made for the academy's sea cliffs.** Cut into short inland straights it read as stacked pink bricks, and its flat top showed as a bare strip behind the edge. The hand-made rooms keep it.
- **Stones a little lower than on the other lands** (`WOOD_CLIFF`), so the turf covers most of their tops and a few stand proud of it.
- **The hanging turf is lit almost as level ground.** By its own upright faces the low sun made a bright cord of the edge.
- **The turf goes dark towards the brink, and the rock stands out past it.** Rolled further out and as bright as the lawn, it hid the rock from above, and the land above and below ran together into one meadow: a look review could no longer see the drop.
- **The turf over the drop reads the ground map of the floor below it.** So the bare earth and shade at a cliff's foot (`cliffFoot`) start only where the turf ends, or they are painted on the turf as brown patches. Behind that line the crags hide the ground anyway.
- **The rock behind the crags is a dark grey** (`crackSide`), since the painted sandstone showed pink in every crack.
- **Ivy, boulders and ferns are placed from the cliff's line** (`cliff-dress.ts`), not by the map's maker, so kept lands have them too. Ivy takes the nearest gap between two stones, and lies on the rock's real shape: hung flat, it was buried in the crags or floated off them. It is only on faces turned to the camera, in the meadow's own greens (the garden vines' green came out mint). The boulders stop nobody, so they stay small and within a step of the brink.
- **The stones fallen at the foot are the shore's painted ones**, which match the crags.

**Instead of.** Recolouring the cliff kit's run: the colour was half the fault, but the brick shapes and the flat top would have stayed. Using the pass's crags with another tone: they are bare slate beds, all leaning one way, with no moss.

**Drawing only.** Nothing changes in where one can walk.

Where a face ends in a grass slope (hills, `endRubble` in cliff-dress.ts), the larger pieces past its end are the cliff's own crags laid flat and half sunk. The river stones that lie elsewhere are round, and beside an angular face they read as eggs; the crags at their full height stood in stacks like little figures.
