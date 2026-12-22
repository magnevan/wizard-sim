---
status: accepted
date: 2026-12-22
topic: 3D view
---
# Several people from one body: a texture each, and shape keys on the shared mesh

**Context.** Up to twelve hurt sit at the well on three bodies, and the bunch read as twins. They must look like different people without new sculpts or more draws, and the shield-bearer, the archer and Edda must be known again at the battery.

**Decision.** `tools/sprites-3d/looks.py` names each person: colours, bandages, hair shape, build. The export paints each a 512-texel copy of the body's texture, and puts the hair's shapes (cropped, fuller, a bun, a beard, the braid tucked away) on the one mesh as morph targets. The client draws a person as the model `<body>~<look>` (`art/model-pose.ts`), which shares the body's geometry and clips, so whatever takes a model's name takes a look's. A patient's look is found by their id (`view3d/bodies-track.ts` `patientModel`); somebody without one is drawn as the body is. The ward's sleepers have four looks of their own (`cot-a` to `cot-d`), and three wait for the hurt on the road up (`bench`, `pair-0`, `pair-1`).

A look costs about 80 KB to download and one texture. A person stays one draw.

**Her braid is cut from the body it was one surface with**, and the body closed under it. Moving it inside the head left strips of it stretched to the shirt.

**Rejected.** A model for each person: about 1 MB each, mostly the same clips. Recolouring in the shader: bandages would need a mask, and every body would carry the code. Hair as separate props: a draw each in every pass, which took [the start court](../design/2026-12-22-court-people-cream-navy.md) over its budget.

**Consequences.** A new look is a line in `LOOKS` and an export of its body. The colours in `REGIONS` are measured from each body's own texture, so a re-textured body needs them measured again.
