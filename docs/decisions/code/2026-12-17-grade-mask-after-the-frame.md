---
status: accepted
date: 2026-12-17
topic: 3D view
---
# The colour grade's spell mask: the effects drawn again, after the frame

**Context.** The grade (view3d/fx/stage.ts, `?grade=`; on in the opening, whose golden mood takes grade 3: [golden grade](2026-12-17-golden-grade.md)) must leave spell colours exact. Its first mask copied the world's picture out of the multisampled frame target before the effects, then drew the effects on into the same target. A review found five faults:
- three resolves a multisampled target when it is left, then discards its colour, so drawing into it again after that copy is undefined on tiled GPUs;
- the mask weighed differences by luma, so faint blue and violet effects, and additive effects under about 2% of a bright background, were graded;
- the tone-mapped target ignored the pixelated setting;
- the grade's shaders compiled at the first switch, which hitched;
- its targets stayed allocated after the grade was switched off.

**Decision.**
- Once the frame's effects are drawn, the frame target is left for good. The effects are drawn a second time into a mask target, alone on black. Its depth is first filled from the frame's depth texture by a full-screen pass that writes `gl_FragDepth`, so the world hides them as it does on screen.
- The grade fades out by the mask's brightest channel against the frame's (any hue counts the same), from 0.4% up, and by its coverage (alpha).
- Pixels bent by heat haze are graded like the rest of the world. The mask holds only what the effects drew.
- The mask and the tone-mapped target take the picture's magnification filter (pixelated).
- warm() compiles the three grade passes by drawing each once with the scissor shut.
- Both targets are freed whenever a frame is drawn with the grade off.

**Rejected.** Blitting the multisampled depth into the mask's depth buffer. It's portable only when both depth formats match exactly, and three picks the renderbuffer format itself.

**Consequences.** With the grade on, the effects draw twice a frame, and there's one extra full-screen pass. With it off, nothing changes. It adds no scene nodes: the passes are full-screen quads outside the scene.
