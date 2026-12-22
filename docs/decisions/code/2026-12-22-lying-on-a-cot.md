---
status: accepted
date: 2026-12-22
topic: 3D view
---
# A body on a cot lies on the blanket, its head end a little raised

**Context.** The sleepers lay at a guessed height (0.5 m) with their hips toward the head end, so their heads were inside the pillow and their backs under the blanket (#559). The lying clips are flat on a floor; the cot is not flat: its blanket is 1.2 u up and its pillow 1.5 u.

**Decision.** One lying place for the cot model, shared by the ward's sleepers and a mended patient (`view3d/townsfolk.ts` `COT_TOP`, `COT_HIPS`, `COT_TILT`, `tiltOnCot`): hips a little toward the foot, and the whole body tipped about 5 degrees so the head rests on the pillow while the feet stay on the blanket. Measured from `meshy/kit/cot.glb` and the posed bodies of the three lying clips.

**Rejected.** Lifting each cot's sleeper by hand: the next cot or look would need it again. Bending the neck in the clips: an edit to every body's export for the same picture.

**Consequences.** A new cot model needs these three numbers measured again.
