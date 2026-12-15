---
status: accepted
date: 2026-12-15
topic: 3D view
---
# Cliffs, ramps and the sea are dressed by rule across the one world

**Context.** In the review walk's stills of the opening (2026-12-15), the slice's drops onto land were flat brown blocks: the cliff kit was only laid over water, rock or sand. The ramps were a brick-red strip with plain beige kerbs. A straight line of foam ran across the sea where the infirmary's sea, composed into the district, met the district's own. The lead asked for rules that fix every such place at once, not hand dressing.

**Decision.**
- Every `open` edge dropping `CLIFF_MIN` (2 m) or more is a `cliff.face` (`tools/kit/compile.py cliffs`), whatever lies at its foot. Over ground people walk on, it is marked `inset`, and the renderer (`kit-render.ts cliffFace`) stands it mostly behind the edge, under the floor above (`CLIFF.inset`, 1.2 u out past the edge). Its rock overlaps the walkable foot by that 1.2 u by design (a face needs some depth), and an inset stretch runs past its ends by no more than that, so its rock doesn't spill onto stairs and ramps beside it.
- A lawn cell over a drop of 1.5 m or more grows a fringe of long grass rooted a little out over the lip (`kit-ground.ts marginGrass`, `LIP_DROP`, `LIP_OUT`), so the cliff's top line is broken.
- A ramp is paved as the ground at its foot when that is paving (`RAMP_PAVED`), else as a road. The compiler writes that terrace's `mat` on the flight, and the slab wears that floor material. Laid stones are looked up by position over the ground (`kit-stones.ts`), so the foot's own stones carry up the slope with no new layout. Its kerbs wear the tread texture.
- Water floors at one height are one body (`compile.py`, when writing floors): the first such terrace takes the others' ground. So a place's sea composed into the district's has no shore, and no foam, along the seam.

**Why.** Rules keep the second half cheap: its cliffs, ramps and seas come out right when they are greyboxed. Setting the inland face back rather than out keeps the sim's wall line and the drawn rock in agreement, at the cost of less relief at the top. Reusing the ground's stones on the ramp avoids laying stones on a slope, which the layout can't do.

**Rejected.** A separate inland rock model: the cliff kit's run reads well once set back. Moving the sim's edge out to meet a forward face: that would change every walk's room and the walk check for a look. Suppressing foam along seams in the water shader: merging the bodies fixes the cause, and it also gives one shore field and one wave pattern.

**Consequences.** Every greybox drop of 2 m or more now gets rock, so a drop meant as a wall needs a `retain` or `parapet` edge. Merging water changes the composed opening room slightly, since the seam between seas no longer makes edges.
