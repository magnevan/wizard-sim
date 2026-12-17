---
status: accepted
date: 2026-12-17
topic: 3D view
---
# Foliage takes the scene's light, as the ground does

**Context.** Foliage cards (lab/foliage.ts) get their colour from a painted ramp looked up by the card's own light. Cast shadow only nudged that lookup (55%). So a bush in a building's shadow, or under a tree's leaf shade, stayed nearly as bright as one in open sun, while the lawn beside it went dark and cool.

**Decision.**
- The ramp still sets the plant's form and hues, with its hue shifts kept. Cast shadow now moves the lookup only 30%.
- On top of the ramp, the card is multiplied by the scene's light as the ground takes it, over what the same card would get in open sun and sky:
  - the sun as far as cast shadow, clouds, leaf shade and contact let it through (the cloudify cut to `reflectedLight` is already in);
  - the sky as shaded there.
  - The sky drops a little deep in the plant, toward its foot.
  - Only part of the lobe's turn from the sun counts again (0.6 to 1), so the shade side stays soft.
- Blossoms keep a floor of 0.5 in deep shade, weighted by their blossom share. They still visibly drop.

- Blossoms get the same light's colour on top: the sun's warmth on their lit side and the sky's blue in shade, never paper white. The sprite's own value moves a blossom half as far as it moves a leaf, so neighbouring florets differ softly at game camera instead of reading as speckle.
- The contact patch under each plant stays dark out past the plant's edge (about 0.3 at 80% of its radius), so a bush sits on the lawn. It keeps the recipe's size: a wider flat patch is cut by the lawn's bumps into a hard arc.

- A bush carries about half as many blossom cards, each half as large again, so each floret reads as a flower at game camera and not as speckle (it also draws fewer cards). The white bloom palette's light end is a warm blush rather than paper white, and the kit's flower beds bloom pink, blue and lilac.

**Rejected.** Lowering the ramp's lit end in shadow. That would lose the cool shift that cast and leaf shade give the lawn, and would leave bushes under trees unshaded by leaf shade.

**Consequences.** It's shader arithmetic only: it adds no scene nodes, meshes or passes. Plants now sit in the same light as the ground beside them.
