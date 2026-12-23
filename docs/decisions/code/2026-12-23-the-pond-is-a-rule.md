---
status: accepted
date: 2026-12-23
topic: Sim and determinism
---
# The basin's water is a circle that grows, not wet floor

**Context.** [The Water stop](../design/2026-12-23-the-fight-at-the-water-well.md) fills a basin 31 u across. Water on the ground is floor cells (`surfaces.ts`), each with its own life, spreading and reactions.

**Decision.** The sim keeps one number, how far the water has come from the spout (`BP.front` in `basin.ts`). A place is under water when it is inside the basin and nearer the spout than that. The water puts out creatures, fires, whatever draws creatures, and a wizard's own burning. The view draws the same shape from the same number.

- Filled with puddle cells it would hold thousands of live cells for the rest of the match, all of them ticked, drawn as puddles over the pool's own water, and frozen or charged by the first Cold or Arcane cast.
- It costs nothing with nobody within 50 u of the basin.
- **So the pond isn't a puddle to the spells yet:** Cold doesn't freeze it, and wading doesn't make you wet. Nothing at this stop needs either.

**How it is drawn** (`view3d/basin.ts`). One sheet of the kit's own water, laid flat at load. The shader drops whatever lies past the front, with a line of foam along the cut. Moving the sheet's own points instead left a sawtooth edge as coarse as the mesh. The sheet's rings are in the scene's coordinates, because the kit's water reads its shore by world position.

**The marks at the screen's edge** left foes unmarked only above the rune bar, so a creature in plain sight beside the bar still had a red arrow. Now nothing in sight to the left or right of the bar is marked, in any room.

**The runner's pace** is set each tick from how far the nearest wizard is, rather than from a chase of its own: the same number that keeps it in sight for one slow walker holds it for four.

**Rejected.** Wet cells; a flood fill round whatever stands in the basin (nothing stands in it but the boat, which floats).
