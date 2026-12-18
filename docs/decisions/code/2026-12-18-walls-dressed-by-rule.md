---
status: accepted
date: 2026-12-18
topic: 3D view
---
# Retaining walls dressed by what lies in front of them: doorways, pilasters, string courses, climbers, quoins, toe kerbs

**Context.** The 2026-12-18 route walk (`walk-2026-12-18/gaps.md`, gaps 2 and 6) found the ramps' walls and the retaining walls beside them read as big flat ashlar planes (A-11 to A-13, B-05 to B-07): even courses, no shading bands, no plants, and blind arches with no door that read as unfinished. Two joins looked unbuilt: a ramp's toe stopped square on a strip of lawn short of the paving (B-05), and walls ended in a straight cut beside the rock or earth they hold up (B-06, A-12). The lead asked for fixes by rule in the kit, not per scene. An Astra preview (`astra/2026-12-18-walls/`) showed the direction: a timber door in the arch, pilaster panels with a band, a climber rooted at the foot, a kerb running on to the paving, the wall's end toothed into the rock.

**Decision.** Every masonry run (`kit-masonry.ts`) is dressed by `RunDress`, which `kit-render.ts runDresser` reads from the ground's fields and the floors in front of the run:
- *Doorways over walked ground.* A run whose foot is mostly its lower floor and not water turns its blind arches (every third bay) into round-headed doorways standing on the floor, the buildings' own painted arched door (`door-arched`) `MASON.leaf` behind the face. Each doorway gets a dressed-stone doorstep (`doorsteps`), so the lawn or paving stops at the step, not at the leaf. Climbers are placed by reading back where the building code actually put its openings (it counts bays from whichever end the wound outline starts), never recounting the arch bays. Elsewhere (over the sea) the arches stay sunk niches.
- *String course from 2 m.* Any wall `MASON.band` tall or more without arches gets the band course (it was walls over 3 m only).
- *Pilasters along ramps.* A run a ramp runs along gets flat pilasters (`MASON.pilaster` proud, spaced as the buttresses) instead of nothing, so its long face still reads in bays.
- *Climbers over soil.* On straight stretches of face at least `MASON.climbMin` long over lawn, a climber (`foliage.ts climb`) grows from a visible root at the foot (a stem, root flares, a leafy tuft beside it) in about every third free bay, never an arch bay or an end bay.
- *Quoins at free ends.* An open end that no other edge section meets and that is not cut on a ramp's head is toothed: its courses run on past the end by turns long and short, a little proud of the face, so the wall reads as bonded into the ground or cliff it stops against.
- *A ramp's open side wall* (`sideDress`) gets the same pilasters, a level band that ends before the falling top comes down to it, and a climber in its tallest middle bay.
- *Toe kerb.* Where paving lies within `TOE_REACH` u past a ramp's toe along its side wall's line, the toe's base course runs on level to it (`toeKerb`).

**Trade-off.** One more material (the door leaf) on the walls: one more draw call per cell that holds a doorway after batching. Each climber is a foliage group (cards, stem and limb meshes), merged by kit-batch like other plants.

**Rejected.**
- *Deeper niches (0.45 m) for "a real recess":* rock laid behind a wall shows through the back of a niche that deep. The niche stays at 0.28 m, and the leaf stands at 0.24 m.
- *Quoins only within 1.6 u of a cliff's line:* the cuts at A-12 and B-06 are against the upper floor's own rock side, 5 to 9 u from any cliff line, so the rule reads free ends instead.
- *Hanging more vines from the cornice:* the gap asked for a climber with a visible root, which a hanging vine can't show at its foot.

**Consequences.** `kit-wall-dress.test.ts` checks the doorway leaf on the floor and behind the face, pilasters (no buttresses) along ramps, the band from `MASON.band`, quoins past a free end, climber spots in free middle bays, the ramp side's pilasters and band under its falling top, and the toe kerb reaching paving only within `TOE_REACH`.
