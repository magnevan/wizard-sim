---
status: accepted
date: 2026-12-21
topic: 3D view
---
# Plants are built from whole-spray cards, not surface-filling leaf cards

**Area:** `game/packages/client/src/world/foliage.ts` (`mound`, `spreadingTree`, `raceme`, `cascade`), `foliage-garden.png`; the look is [plants read as distinct kinds](../design/2026-12-21-plants-distinct-kinds.md)

## What

`mound` draws one plant with about 15 leaf cards and 5 to 7 flower cards, each card a painted hosta, fern, leaf spray or whole flower head. It serves beds, flowering drifts and default bushes. `spreadingTree` puts a crown on each fork of a bent trunk, all its wood merged into one mesh. The sprite atlas grew from 8 x 8 to 8 x 12 cells for the painted garden sheet; every painted cell starts as a code-drawn stand-in, so a missing sheet still draws.

## Trade-offs and surprises

- Far fewer cards: a 3 m bed went from about 1,100 to under 100, a cherry from about 2,450 to about 200, a birch from about 2,100 to about 830 (seed 42). `foliage-garden.test.ts` holds the budgets by count and by summed card area.
- Cards are larger, so one wrong tone shows. The base goes black if its cards sit too deep in the ramp and washes to mint if they face the sky too much; tune `mound`'s depth and normal together, at the game camera.
- The card shader draws plants a step darker and less saturated than their palette, blossoms most, because the user found the flowers far brighter than the concept. Compare the share of near-white pixels in a bed with the concept's before changing it: both are near 9 % at the yard road.
- A birch keeps smaller leaves than the other trees: at a larger size its crown read as ground cover.
- `card` has an `aspect` for narrow sprites (lupins, racemes), so they don't pay for empty width.
- Bushes that set their own leaf size, sprites, density or lobes, and birches and tub fruit trees, still use the surface `fill`.
