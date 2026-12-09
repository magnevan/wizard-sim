---
status: accepted
date: 2026-12-09
topic: 3D view
---
# A building's corners are rounded in the shader, and its foot is shaded by a footprint picture on the ground and a darkening in the stone

**Context.** Next to the library concept the procedural buildings had two known causes of flatness: knife-sharp corners on walls and piers, and a foot that sat on the paving with no shade, so the building looked pasted on ([thread](../../threads/building-kit.md)). Ambient occlusion (GTAO, about a metre across) was already on, but it is screen-space, building-mode only, and too faint at the ground.

**Decision.**
- Corners: the existing shader rounding of outside corners (`edge` attribute in `mesh.ts`, `round` in `surface.ts`) widened from 3 cm to 7 cm on walls and 10 cm on dressed stone. At 3 cm it was under a pixel and faded out at any whole-building view.
- The stone's foot: `foot` in `SurfaceOpts` darkens the paint toward the mesh's own y 0 (a building's ground), quadratically over 1.4 m, 42% at the ground. It is measured in the mesh's space, not the world's, so a building placed on a raised level in a scene is shaded at its own foot.
- The ground: `contactShade` in `building/contact.ts` draws the footprint of every volume standing on the ground into a canvas, as a sum of rings grown from 0.6 m to 2 m (an even ramp) plus a tight seam at 0.6 m, and lays it on the ground as a warm brown, see-through plane. Both the editor (`editor/building.ts`) and placed buildings (`buildingGroup`) carry it. It is never picked by a ray, and `disposeGroup` frees its own material and picture.

**Why.** The shade is ambient light the walls hide from the ground and the ground from the walls: static, and the same from every view, so it can be baked into a picture and a gradient instead of a screen pass. The full shade starts 0.6 m out because plinths, pilasters and buttresses stand 0.3–0.8 m proud of the wall line and hid the darkest part. A Gaussian blur of the footprint alone was half-strength at the wall and about 6% a metre out, which nobody could see, so the ramp is built from grown rings. Each layer is drawn whole in white on a canvas of its own, so volumes that meet add no darker blot where their halos overlap.

**Rejected.**
- Bevelled geometry on every edge: many more triangles and a rework of every face builder (walls cut by openings, piers, courses) for an edge a few pixels wide.
- A stronger GTAO: screen-space, editor-only, noisy at the ground, and absent where buildings stand in scenes and the game.
- A shadow-casting skirt or a second shadow light: costs a shadow pass for a shade that never moves.

**Consequences.** One canvas picture per building (at most 1024 px across, 6 cm a pixel) and one plane. From a low camera the ground shade is thin, because the ground is foreshortened. It reads from the game's camera, the one that matters. Volumes standing on a raised level other than the ground cast no ground shade. Editor-only like the other building surfaces until buildings are ported.

**Record.** [The thread](../../threads/building-kit.md), [surfaces](2026-12-07-building-surfaces.md).
