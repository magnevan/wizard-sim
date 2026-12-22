---
date: 2026-12-21
status: accepted
topic: 3D view
---
# A coat's budget is its level on the glass, and a hedge's health is its leaves

**Choice.** `fx/force-field.ts` draws a coat only as far up the pane as its budget reaches (`coatLeft`), so each bite lowers it and the last one runs it off. The run-off is the segment's look from the step before, kept for 0.75 s (`spent`). `fx/hedge.ts` draws the living hedge as a plant with no stone under it: hoops of thin thorny cane, a few long ones lashing out, and leaves on every side, each leaf standing while the wall's health is above its own share.

**Why.** Both numbers are the sim's, so the looks can't drift from them and a rewind only has to drop what came later. The step a coat is spent the wall is already a plain barrier, so its coat has to be remembered by the view. A coat also tints the pane's frame, so that tint follows the level too: above it the glass is the bare gold of a plain barrier.

**The plant is built from its wall each frame.** Growing, burning, breaking and shaking all move or remove single canes, so there is no fixed model to pose. `fx/thicket-mesh.ts` holds it in one mesh with its own shader (painted bark, painted leaf cards), in the lit scene so it casts a shadow. Every point passes through one function that adds the shake, so a blow throws the whole plant away from the nearest body and the leaves follow a beat later.

**Fire on a hedge.** The wall-hit note says when Fire was in the blow (`look`). The view keeps one blaze a strike and runs it along every segment of that cast's wall. It is only a look: the harm is the blow's own. The flames are drawn with the weapons' fire (`WeaponSurface`), since the placeholder kit's strokes read as stripes and specks.

**Rejected.**

- Fading the whole coat evenly: from the game camera a coat at half strength reads as a weaker coat, not a coat half used.
- A trimmed bush over the rock wall. The user: "I don't think there should be a rock wall under it. And it should shake around a bit when hit. It should also look more Wild and imposing and less manicured."
- Heavy trunks with the leaves behind them. The user: "Trunk is too thick, its weird that all the leafs are on one side." The user then picked the bramble tangle from three concept paintings, with a few of the briar wave's lashing tips (`game/content/generated/fx/raw/briar-hedge-concepts.webp`: A and C).
