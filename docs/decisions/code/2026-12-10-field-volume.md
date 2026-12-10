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
- The plain field: one smooth sheet of glass at the slab's middle with nothing drawn on it: an amber body, a slow sheen and light welling up from the foot, the crest, foot and end posts as tubes of light measured from the ray. A second mesh draws a slow smooth bend into the stage's distortion pass; a blow's ring and an ally's spell through it bend it too.
- The Fire field: the same smooth slab as glass heated until it glows, with no flame (the user, 2026-12-10, on the first build: "Fire wall should not have real flame. Think glowing hot glass"). Heat moves slowly through it on a ramp from dark red through orange to yellow-white and drifts up from a hot foot, a blow leaves a hot spot that cools, more runes glow hotter, a weak hold cools it, and a break flashes it as it shatters. It bends what's behind it as the plain field does, and a heat shimmer through and over it goes to the distortion pass.
- Noise is a 64³ tiling texture of four fbm fields built once on the CPU, read with an explicit mip. A fetch that needs screen gradients inside the march loop made the D3D compiler unroll it and the first frame took minutes.

**Open.** The Fire field shows a light strip at every joint between segments (there with the refraction off; cause not found). The smooth plain field sits very close to the kept glass pane, so what it adds is unclear. At four runes the hot glass pales toward yellow and loses contrast on the stone. The shards of a broken Fire field are the pane's gold ones. A third coat and the lesser coat aren't drawn on a volume. The shards of a broken plain field are still the pane's.

**Rejected.** Facets: both fields were first drawn as two sheets of Voronoi cut-glass facets, my own invention. The user, 2026-12-10: "Looks like two layers. Why is there facets on the force field? This is just as bad as the ones before." The picked look was always a smooth glass pane. The first Fire field, the slab filled with Fire's burning gas and marched in 26 steps (tongues tearing off the crest): the user wants no real flame. The first build of the plain field, three sheets of bright cell lines: it read as a wire net. Drawing the new looks as more modes of the pane's shader: a pane has no depth, which is what the earlier rounds lacked.
