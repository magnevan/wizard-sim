---
status: accepted
date: 2026-12-23
topic: 3D view
---
# The leaf shade draws the same pattern on every graphics card, with soft edges

**Context.** Magne pinned "some sort of z-fighting on the ground" on the lawn by the chain house (#718). Drawing that spot with slightly different near planes showed no surfaces tied in depth. The picture showed the leaf shade ([the drift shade](2026-12-17-raking-drift-shade.md)): small patches of two greens with edges a few centimetres wide, swaying, which look like two surfaces fighting. Our own stills of the same spot in the same mood showed a lawn with no shade on it at all.

**Decision.**
- The noise under the clouds, the leaf clusters, the drift shade and the snow (`NOISE_GLSL`, `world/drift-shade.ts`) is hashed with whole-number arithmetic. It was `fract(sin(x) * 15731.7)`, and the sine of a large number differs from card to card, so each card had its own pattern.
- The leaf shade's edges are wider (`leafShade`, `world/kit-ground.ts`): about twice on lawns, half again on paving, a fifth at the thin rim of a tree's pool. Its small sun flecks are a little weaker.

**Why.** A still can only be judged if the player's screen shows the same thing. Real leaf shade from a crown high above has wide, soft edges, and soft patches can sway without reading as flicker.

**Rejected.** Stopping the sway: the hard patches still read as a fault in a still picture. Moving the shade off this lawn: every lawn has it.

**Consequences.** The shade and the clouds lie in new places on every map. `clH` reads its argument in tenths, so offsets passed to it need no more than one decimal. Other shaders keep a sine hash of their own; their patterns may still differ between cards. The hash takes a few whole-number multiplies where it took one sine; it has not been timed on a graphics card. About a third of the cells repeat mirrored through the map's middle, which nobody can see from the game's camera.
