---
status: accepted
date: 2026-12-30
topic: Spell grammar and elements
fights: [spells]
---
# An aimed burst reaches past the ring, and Earth's line always goes its full length

**Decision.** Shift + right click aimed away from you covers about three times the ground it did. Damage is as it was: 1.6 × the runes, where the ring round you is 2.

| At one rune | Before | Now | The ring round you |
|---|---|---|---|
| Cone, aimed close | 2.5 u, 12 % of the ring's ground | 4.5 u, 39 % | 4.2 u |
| Cone, aimed far | 8 u, 37 % | 8.1 u, 37 % | |
| Lightning's fork, close and far | 4 u, 8 u | 5.5 u, 9.9 u | 5 u |
| Life's healing palm, close and far | 3 u, 9.6 u | 5.3 u, 9.5 u | 4.2 u |
| Earth's line | 4.5 to 8 u by the aim, 0.9 u wide | 12 u at any aim, 2 u wide | 5.2 u |

- **Cones** still get longer and narrower as you point further off, but now it only trades width for length: the ground covered stays the same. They grow with [the square root of their runes](2026-12-24-more-runes-more-ground.md) as before, and stop at 12 u (was 8).
- **Earth's line** no longer looks at how far you point. Each extra rune adds 0.9 u, and the 12 u cap isn't for it.

**Why.** The user, after playing: "the arc bursts are much much worse than the full AOE bursts ... the burst area is just too small compared to the full AOE", and of Earth's: "the area a directed one covers seems kind of pitiful compared to an AOE one. I think those should be able to stretch pretty far to hit their desired niche. ... does the length depend on how far you aim the mouse? We could maybe make it always be the full length". The cone was shorter than the ring, narrower and weaker, so alone it was never the better cast.

**Measured.** How many of eight goblins standing in a loose clump (3 u deep, 6 u wide, 40 random clumps) one cast hits, with the nearest 2, 4 and 6 u away. They stand still, so this is about the ground covered and not about a fight.

| Hit at 2 / 4 / 6 u | Aimed before | Aimed now | The ring |
|---|---|---|---|
| Fire, one rune | 3.6 / 3.0 / 2.5 | 7.8 / 6.2 / 4.0 | 5.8 / 1.6 / 0 |
| Earth, one rune | 3.1 / 3.0 / 2.5 | 4.9 / 4.8 / 4.8 | 7.8 / 3.7 / 0 |
| Earth, three runes | 4.1 / 4.0 / 3.4 | 6.5 / 6.5 / 6.6 | 8 / 8 / 6.6 |

Lightning's fork hits six either way: it is held by how many targets it takes, not by its ground.

**Trade-offs.** Aimed casts are stronger alone and in co-op alike, so fights get somewhat easier for whoever uses them. A friend in front of you is caught from further off. The ring stays the harder hit when they are all round you.

**Rejected.** Smaller rings at one rune, which the user also wondered about: they picked those sizes on 2026-12-24, and shrinking them would weaken every element's panic button. A harder hit for the aimed burst: the complaint was its area, so that goes first and the number can follow.

**Record.** `SHAPES.imbue*`, `forkRange` and `palmRange` in `game/packages/sim/src/config.ts`, `imbueReach` in `compile.ts`; Earth's rows of stones in `game/packages/client/src/view3d/fx/earth-ground.ts`; tests in `game/packages/sim/test/more-ground.test.ts`. Replaces the 8 u cap and the burst's sizes in [more runes, more ground](2026-12-24-more-runes-more-ground.md) and [the burst's reach](../code/2026-12-21-self-ring-and-burst-reach.md).
