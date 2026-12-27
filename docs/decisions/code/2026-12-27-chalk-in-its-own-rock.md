---
status: accepted
date: 2026-12-27
topic: 3D view
---
# The chalk hills' cliffs, steps and boulders are cream chalk with flints, in the pass's way

**Decision.** The chalk hills get painted rock of their own (`rocks-chalk.json`, `textures/rocks-chalk.png`, made by `tools/kit/fit_rocks.py`) and use it as the pass does: cliffs are walls of whole crags (`cragWall`), boulders are single crags (`cragGeometry`), fallen blocks lie at the feet. The target is Astra's repaint of the game's own pictures. Before, a cliff was the common rock recoloured grey, a low step a thin torn white ribbon, and a boulder looked like plaster.

- **Low steps are banks under turf** like the meadows', with a picture of their own (`textures/bank-chalk.png`: topsoil, chalk with two rows of flints, rubble). In broken stretches rock stands out of them (`chalkSteps`, `world/kit-meadow-bank.ts`), the rest is healed over.
- **No rock on a step that faces away from the camera** (`CHALK.away`). Seen from behind, a row of its tops is a kerb round the lawn. A few lone stones on its brim, sunk in the turf, mark the drop.
- **A cliff keeps some of its tops over the turf** (`CHALK.cliff`), about half. All of them read as a kerb from above. None left a drop of three metres with nothing to show it from the lawn over it.
- **The rock keeps its painted colour** (`inLandRock`'s `paint`). The chalk recolouring every other stone gets there turns it grey.
- **No single big flints on a cliff** (`fit_rocks.py unpitted`). One crag has a few, each in a pit, and drawn several times as large they looked like windows.
- **No grass hangs over the low steps' brim.** It takes the ground's colour, and where that is bare chalk it was a pale jagged fringe.
- **A lone crag is as deep as the ground it takes up** (`CRAG.fill`, on the pass too). A body is stopped by all of that ground, and in front of a thin stone it met an invisible wall. What hangs over near the ground is brought down into it (`CRAG.foot`): sinking the stone deeper only made its foot smaller, and it seemed to hover.
- **One picture for all rocks cut from one Meshy sheet.** They share it already, so it is laid on the sheet once, twice as wide, not four times.

The bare scarps drawn before (`scarpMeshes`) are what is left where the rock hasn't loaded. A cliff has no rock then, as on the pass.

**Not done.** The shores: Astra's target for them waits for the new rivers.
