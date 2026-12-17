---
status: accepted
date: 2026-12-17
topic: 3D view
---
# Lit lanterns by day: a code-built iron lantern on every street lamp, and the battery well's crystal

**Context.** Every repaint of the route draws street lamps as iron lanterns with warm lit glass, and the battery well with a glowing blue crystal; ours were thin posts with a small unlit gilt lantern model and a grey spike.

**Decision.**
- `lab/kit-lights.ts` builds a street lamp's lantern in code (`dress.lamp`'s lantern slot, whatever part the scene names): a stepped iron collar sunk over the post's top, a gilt floor plate, thin iron corner bars seated in it round glass lit by a painted gradient (a bright core, amber toward the frame: an emissive map), a head band, a flared brim under a tall tapered roof, and a gilt knob and finial. Its parts are merged into one geometry per material once, so a lamp is three meshes (the frame-cost lamp category stays under budget) and the batcher draws every lantern in a few calls.
- The battery well's set piece gets a six-sided blue crystal column over its model's spike (a lathe profile whose flat faces clear the spike's widest rings), seated down into the cradle's claws, with a pale core painted down its length, a glint on one facet and a round additive halo (raycast off, so the cursor, ground height and fades see through it). `view3d/battery.ts` dims them with the well's level (`setWellLight`): lit while it flows, dark once it runs dry, back with the repair, and lit again once no battery is in play. The lantern's merged geometry is shared between scenes, so `disposeKit` leaves it. The canvas textures are skipped where there is no DOM.

**Why.** The made lantern models paint their glass into one atlas with their gilt, so lighting only the glass would need a hand-made mask; a code lantern is small, matches the iron posts, and costs fewer triangles. Tying the crystal to the well makes it a cue a player reads, not decoration.

**Rejected.** A glow sprite round each lantern (tried in round 2): a node and a draw call per lamp, 167 in the opening, put the lamps' frame-cost category over budget; the gradient panes read lit without it. A point light per lamp by day (cost per light in every lit material); emissive on the whole lantern model (the gilt would glow too).
