---
status: accepted
date: 2026-12-17
topic: 3D view
---
# The golden grade and mood: light toward the Astra repaints

**Context.** The Astra repaints of six opening stations (A-05, A-07, B-08, B-11, Y1-00, C3-00) share a golden low sun, violet shade on stone and blue-green shade on lawns. Grade preset 2 (`?grade=2`) barely showed next to them.

**Decision.** The opening uses the golden mood and grade 3 ([design](../design/2026-12-17-golden-light.md)); the mood names its grade (`Mood.grade`), which `?grade=` overrides.
- A mood `golden` (lab/mood.ts): the morning with a lower (about 30°), more amber sun, a violet sky fill, exposure 1.2 so the lower sun doesn't darken the frame, and finer, denser leaf shade (size 0.8, cover 0.1, pools 2.4).
- Grade presets 3 and 4 (view3d/fx/stage.ts setGrade; 4 is 3 stronger): warm/cool split by display luminance (gold light, violet shade), darks lifted violet and contrast eased a little, and the lawn split by light: lit greens turn toward yellow-green, shaded greens toward blue-green, all greens a little darker. The amber sun alone leaves lit grass olive, so the grade turns lit greens back to a warm yellow-green rather than toward gold, and darkens every green a little (gLawn): lit lawn read lime from its brightness, not its hue.
- The spell mask is unchanged: where the effects drew, the grade fades out.

**Rejected.** A 3D LUT fitted from the repaint pairs: the pairs don't line up pixel for pixel, so the fit regresses to a flat, washed-out average and can't make the light/shade split that carries the look.

**Consequences.** Costs the same passes as presets 1 and 2 (the effects drawn twice, one full-screen pass) plus about 30 more operations a pixel. What the grade can't reach: the targets' fine dappled leaf shade over paving and courts (the leaf shade's own pattern, kit-ground.ts leafShade) and the pale setts of the battery court (their albedo).
