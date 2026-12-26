---
status: accepted
date: 2026-12-03
topic: 3D view
---
# The aim preview gets its own batch, with a faint pass through what covers it

**Context.** The user asked for subtler targeting reticles and reported that they vanished where the ground isn't flat, for example on the court's spawn plaza. The Place and turret previews (`fx/standins.ts`, `previews()`) were drawn in the stand-ins' tint batch: depth-tested and lifted 0.05 u over `heightAt`, a raycast of the walkable pieces cached on a 1/4 u grid. Two things buried them. `setpiece.plaza-disc` and `plaza-inlay` weren't walkable, so the floor height on the plaza was the floor under the disc. On steps and slopes, a 0.35 u ring segment between two height samples can dip under the mesh.

**Decision.**
- The plaza's disc and inlay are walkable (`kit-scene.ts`, `WALKABLE_PIECE`). Every floor effect on the plaza now lies on the disc, as do the cursor's ray and the camera's.
- The local player's aim preview draws into `Batch.aimBuf`, a fourth batch. It is drawn twice: depth-tested where it can be seen, and a second mesh on the same geometry with `depthFunc: GreaterDepth` at `AIM_GHOST` (0.6) opacity where something covers it. A preview is never lost, and it still reads as lying under a covering piece.
- The preview is quieter: the centre ring is 0.28 u (was 0.35), with thinner lines, the area fill grows from the centre (0.04) to the rim (0.14), and the aim line fades in from the wizard. Its alphas skip the tint batch's `TINT_K` boost.

**Rejected.** Drawing the aim with no depth test: it then sits over the wizard's own body and the props at full strength. A finer height grid or a bigger lift: neither helps when the height comes from the wrong piece, and a bigger lift makes a floating ring on flat ground.

**Since.** The rings, fills and team colour gave way to marks made of the element, in the same buffer; the second pass is at 0.14, and the first is pulled 0.3 u toward the camera, so thin covers don't hide it and bodies do: [aim marks](../design/2026-12-26-aim-marks-are-the-element.md) (2026-12-26).
