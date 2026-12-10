---
status: accepted
date: 2026-12-10
topic: Spell grammar and elements
supersedes: [design/2026-12-05-ice-area-carries]
---
# An Ice ring or burst no longer bursts or chains off the bodies it strikes

**Decision.** An Ice-led ring (Area) or burst (Weapon cast) carrying Arcane or Lightning hits only what it reaches. Arcane no longer sets off a burst round each body it strikes, and Lightning no longer zaps on to each body's nearest neighbour. The extra still adds its damage and status (Expose, Shock). Ice now follows the same rule as every other ring and burst ([no Chain or Burst on rings](2026-12-10-no-chain-burst-on-rings.md)), and the Atlas says "No chain" or "No burst" on those cells.

**What stays from [Ice's area carries](2026-12-05-ice-area-carries.md).** Carrying Cold or Water, each struck body still gets that extra's Shard-stream landing in the view, with nothing past the hit, as before. Water still pushes (the Push shape change is untouched), and Cold's shape change is Shatter, which a ring never read. Only the Arcane and Lightning half of that record is replaced. Without the hits, the view no longer draws Arcane's or Lightning's stream landing on the struck bodies: a burst or hop that doesn't happen isn't shown, the same reason the 2026-12-05 record gave for making the sim match.

**Why.** The user, 2026-12-10, on PR #105 (asked whether Ice should keep the exception): "ice ring and burst too I think, to avoid the square scaling." Each struck body setting off its own burst or zap makes a ring's damage grow with the square of the crowd ([#69](https://github.com/magnevan/wizard-sim/issues/69)).

**Rejected.** Keeping Ice's per-hit burst and chain as the exception, the state between 2026-12-05 and this record. Keeping the view's Arcane and Lightning landings as decoration without damage.

**Record.** PR #105; `tools/spell-atlas/rules-c.js` (and `rules-d.js`) `noShape`; `game/packages/sim/src/effects.ts` `carryOnHit`; tests `game/packages/sim/test/ice-carries.test.ts` and `carried-shapes.test.ts`.
