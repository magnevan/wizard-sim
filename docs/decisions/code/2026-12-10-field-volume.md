---
status: proposed
date: 2026-12-10
topic: 3D view
---
# Shield's field as a volume: a slab marched per segment, behind a knob

**Context.** The user, 2026-12-10: "I'm not happy with the shield effects we've been creating so far. Can you try to create a brand new version of the default one, and the fire one using something like shader skills?" The Fire walls of rounds `shield-7` and `shield-8` were patterns drawn on the flat pane and scored 1 to 5 out of 10. A draft: the user has seen first frames only.

**Decision.**
- `fx/field-volume.ts` draws the plain barrier and the Fire-led field when `3d.field.look` is 1 (default 0: the kept glass pane and the Fire coat modes are untouched). `force-field.ts` still owns the segments, hits, ends and the seam, and hands those segments to the volume instead of the pane; every other coat stays on the pane.
- Each segment is a prism with thickness, mitred to its neighbours. The fragment shader cuts each pixel's ray to the prism in the segment's own frame (along, up, across) and to the world's depth, so bodies in front hide it with no depth test. Slabs are drawn farthest first (the camera's place is read at the last draw), because a ray near a joint crosses two and blending them out of order left a bright strip there.
- The plain field: two sheets of Voronoi facets at different depths in the slab (they slide over each other), each facet tilted and a little domed so a highlight crosses it, amber tint that darkens the stone, light stepping up the wall a facet at a time, the crest, foot and end posts as tubes of light measured from the ray. Facets go out one by one as the hold fails. A second mesh draws each facet's tilt into the stage's distortion pass, so every facet bends what is behind it its own way; a blow's ring and an ally's spell through it bend it too.
- The Fire field: the slab filled with Fire's gas (the ramp and build-up of `fire-spray-gas.ts`), 26 steps: whole at the foot, torn into tongues toward the crest, thin gas reddening. A weak hold burns lower and redder; a break lets it leap and burn out instead of shattering. Heat shimmer goes to the distortion pass.
- Noise is a 64³ tiling texture of four fbm fields built once on the CPU, read with an explicit mip. A fetch that needs screen gradients inside the march loop made the D3D compiler unroll it and the first frame took minutes.
- Building blocks came from the `shader-art-coding` skill's library (the Voronoi border distance, PCG hashes), adapted to wandering points.

**Open.** Allies' spells through the Fire volume draw nothing yet. A third coat and the lesser coat aren't drawn on a volume. The shards of a broken plain field are still the pane's.

**Rejected.** The first build of the plain field, three sheets of bright cell lines: it read as a wire net. Drawing the new looks as more modes of the pane's shader: a pane has no depth, which is what the earlier rounds lacked.
