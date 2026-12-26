---
status: accepted
date: 2026-12-26
topic: Content pipeline
---
# A house in a look gathers things at its foot, and wears the ground round it

**Decision.** Two rules, for every building in a [look](2026-12-26-building-looks.md):

- **Things at the wall** (`building/foot.ts`, tuned by `yard` in the look): firewood on a blind stretch of wall or inside an open shed, boards leaning, stones half sunk in the ground, with moss and mushrooms where the look has them. The stones lie in clumps, most of them round one big one at a corner, and the wall between is empty: strung evenly along it they read as dots from the game's camera.
- **Worn earth** (`kit-ground.ts` `homeYards`): the lawn is bare along the walls in places and grows up to them in others, and is trodden before the wall the door is in. Inside a house it is all bare, so an open shed has an earth floor and no grass comes up through the boards when a house is cut away. The tufts that line every building's walls are left out where the earth is bare.

**Why.** The user said of the old wood's trees that they look stamped on the ground, and that the small details where things meet it make the world look real. The houses had the same clean line where the wall met the grass.

**Why both.** The game's camera looks steeply down, so the eaves hide most of what stands at a wall. The earth reaches out past them, and it is what shows on most sides; the woodpiles and stones show on the near side and at the corners.

**Why at load.** Both come from the building file and the look when the scene is drawn. No scene had to be compiled again, and random roads that were kept before this get it too. Nothing of it blocks a wizard.

**What it costs.** No more draw calls. A view of a full log village draws 3% more triangles (850,000 to 875,000, shadows included). Faces inside a woodpile are left out.

**Limits.** The door is taken to be in a four-cornered house's third wall, where every `village-*` shape has it; a house with more corners gets the worn edge but no trodden patch. A look named only in the building file, not where the house is placed, gives no worn earth (no file does that today). Buildings without a look, the academy's among them, are as they were.

**To take the earth over.** The worn earth is one function with one call: leave `homeYards(…)` out of `buildGround` and the ground is as it was, with the things at the walls untouched. A simulation that weathers the land is meant to replace it.
