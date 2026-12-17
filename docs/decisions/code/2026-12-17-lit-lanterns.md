---
status: accepted
date: 2026-12-17
topic: Client rendering
---
# Lit lanterns by day: a code-built iron lantern on every street lamp, and the battery well's crystal

**Context.** Every repaint of the route draws street lamps as iron lanterns with warm lit glass, and the battery well with a glowing blue crystal; ours were thin posts with a small unlit gilt lantern model and a grey spike.

**Decision.**
- `lab/kit-lights.ts` builds a street lamp's lantern in code (`dress.lamp`'s lantern slot, whatever part the scene names): a stepped iron collar sunk over the post's top, a gilt floor plate, four iron bars round emissive amber glass, a pyramid cap and a gilt knob. Its parts are merged into one geometry per material once, so a lamp is three meshes (the frame-cost lamp category stays under budget) and the batcher draws every lantern in a few calls.
- The battery well's set piece gets a faceted blue crystal over its model's spike, seated down into the cradle's claws, with an additive halo sprite (raycast off, so the cursor, ground height and fades see through it). `view3d/battery.ts` dims both with the well's level: lit while it flows, dark once it runs dry, back with the repair.

**Why.** The made lantern models paint their glass into one atlas with their gilt, so lighting only the glass would need a hand-made mask; a code lantern is small, matches the iron posts, and costs fewer triangles. Tying the crystal to the well makes it a cue a player reads, not decoration.

**Rejected.** A point light per lamp by day (cost per light in every lit material); emissive on the whole lantern model (the gilt would glow too).
