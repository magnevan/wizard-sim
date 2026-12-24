---
status: accepted
date: 2026-12-24
topic: 3D view
---
# Wet and frozen ground is made of the ground's own picture

**Area:** `view3d/fx/wet-look.ts` (the look), `wet-ground.ts` (standing water and ice), `water.ts` (the floor a splash leaves damp), `stage.ts` (`FX_U.uScene`, `uGraded`)

**Context.** Rain's floor was two sheets of see-through blue over each other, and ice was drawn as the sim's own 0.5 u squares by the stand-ins (#769). Both lay on the ground like stickers: the same colour on sandstone, grass, snow and planks, and left out of the golden grade, which spares spells.

**Decision.**
- **The look reads the world as it was just drawn** (`uScene`: the resolved copy of the frame, as the effects already read its depth). Stone goes darker and richer, what is darker than its surroundings (joints) fills with water first, green ground shows less sky, and ice lets the ground through. Nothing has to say what it is laid on. Only snow is asked for by name, from the snow's own shader.
- **What the ground loses goes in alpha and what it gains in rgb**, never a repaint, so overlapping sheets add up and the smoothed edges of feet standing in it stay clean.
- **It is graded as ground.** The grade's mask leaves out whatever a spell drew; this look leaves itself out of the mask (`uGraded`).
- **One sheet for all standing water and ice**, from the sim's cells. Their values are spread over their neighbours in the shader and the edge is drawn where they pass a half, so the squares never show and the drawn edge stays within about a third of a u of the real one. The ice's edge is roughened by its own plates, the water's by soft noise.
- **The view keeps when each cell was wetted or frozen**, by the sim's clock, as the fire floor does, for spreading, drying, frost and the damp that stays 5 s after. A weapon's frost is the weapon's to draw, so the sheet is brought up to date after the weapons, which name the cells that are theirs. Damp has no bright edge and no sky in it: what shines still counts as water.

**Rejected.** Wetness in every ground material, as the snow is: truer light, but a branch and a texture in every lit shader of the world for something a few u across, and the stones' shader has no texture unit left. A decal with a painted puddle: the old look with better paint, still blind to what it lies on.

**Consequences.** The look costs a dozen reads of the frame for each pixel of wet ground, and nothing elsewhere. With Edge smoothing off the effects draw into the very texture they would read, so the frame is copied first, only on frames where something wet is drawn. Things that stand up out of the water (tufts, flowers) stay dry. Effects drawn before it in the frame (another decal) aren't seen through the water.
