---
status: accepted
date: 2026-12-29
topic: Sim and determinism
---
# Those who come from far find the fight, in every try

**Context.** On two wide lands the woodcutters' fight never closed ([issue 1133](https://github.com/magnevan/wizard-sim/issues/1133)). Replayed, it had two causes. The scene script wrote the same road marker for two places, so a runner's place lay up to 724 u away; and after a lost try the ones he had fetched went back to that far place and stayed there through the next fight. Since [nobody appears on anybody's screen](../design/2026-12-29-nobody-pops-into-a-fight.md), all of them also start further off, some outside the field that leads enemies to a wizard (64 × 48 u round each).

**Decision.**
- `tools/wilds/region-scene.mjs` never writes a road marker twice, and `test/road-check.ts` fails a land whose runner or newcomers have a place further than `TRIP.arrives.most` from the stop.
- For lands already dealt, a runner with a place that far runs to the next road marker (`runsWhere` in `trip.ts`), and newcomers skip such a place (`farFrom`).
- Whoever has been fetched belongs at the stop from then on: after a lost try they wait where the runner stood, and wake with his crew. A crew that lives at the stop, and that he only wakes, keeps its own places (`stayed`, `sendHome`).
- Somebody in a fight with rock between them and a wizard who is outside that field walks to the road at the stop first (`roundRock`). The way there is one search over the land for each stop, kept, as for a runner.
- An archer takes shelter behind a brute or a shield only within 16 u (`COVER_FROM` in `enemies.ts`). Without a limit one of them left a fight for a brute asleep at the next stop, 50 u off.

**Rejected.** A bigger field round every wizard: it is worked out every few ticks, and its cost grows with its area. The middle of the stop as the place to walk to: a mound or a pit can lie there.
