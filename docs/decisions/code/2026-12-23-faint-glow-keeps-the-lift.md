---
status: accepted
date: 2026-12-23
topic: 3D view
---
# A faint glow keeps the grade's lift under it

**Context.** The [golden grade](2026-12-17-golden-grade.md) lifts dark places and fades out wherever an effect drew, so that spell colours stay exact. Over the shield fight's dark gully the outermost part of a lamp's glow added less light than the lost lift took away: each lit lamp and the Shield rune's ring had a hard dark rim (#654).

**Decision.** Where the effect is faint (under about 0.4 in linear light) and gives light rather than covering, each colour channel takes the brighter of the graded and the ungraded picture (`stage.ts`, `faint`). Bright effects and dark ones that cover, such as smoke, are as before.

**Consequences.** It holds for every effect over a dark place in the golden mood: their faint edges are a little lighter than they were, never darker.

**Rejected.** A higher threshold for the mask: faint blue and violet effects over a lawn would be graded with it. A smaller halo on the lamps: the rune's ring and every spell would keep the rim.
