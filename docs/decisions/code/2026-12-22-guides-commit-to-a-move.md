---
status: accepted
date: 2026-12-22
topic: Sim and determinism
---
# Whoever leads commits to a run or a stand, and the people you pass answer you

**Context.** Magne's playtest pins (#560, #562, #566, #570, #573). The young guard stopped and started at every step you took: with one distance both to stop at and to go from, 40 s of walking behind him gave 940 stops and starts, and he turned half round in one tick each time.

**Decision.**
- Two distances (`sim/src/guide.ts` `LEAD`): they stop `ahead` u past the hindmost wizard and run on only once `closed` u of that is gone, and they stand at least `stand` s. The same walk now has 16 stops and starts.
- A body can have its own turn rate (`archetypes.ts` `turn`); a guide turns half round in 0.25 s, in the sim, so every client sees the same facing.
- Thorns only hold a leader when a knot stands within `LEAD.wide` u of the route. Whoever waits at them remembers the clump, and once it is cut runs to `LEAD.through` u past it, wherever the wizards are and even if they were on their way back to call.
- The graduates run in lanes `LANE` apart, each with its own start, and only close up at the gate hall's door (`client/src/view3d/teaching.ts`).
- The hurt on the road up call once, as they come into the picture (`sim/src/talk.ts` `callFor`), and nobody calls who is already well. The heal prompt there is only for a wizard who has healed none of the hurt yet (`w.inf.hasHealed`): whoever has knows how.
- The two at the ramp are 0.94 u apart and hold one looped pose each (`held`, `holds`), made by `tools/sprites-3d/pair_moves.py`.
- The one on the bench sits along it, bent over his bandaged leg on the seat (`leg`, `tools/sprites-3d/bench_moves.py`): the parapet in front hides whatever hangs down, so a leg stretched out ahead of him wouldn't be seen. His body reaches to where he is drawn (`WAY.seatR`), so a beam aimed at him there finds him.

**Why.** The two distances are what stops the flicker; the least stand only covers a wizard who dodges back and forth across one of them.

**Rejected.** The `idle` clip for anyone standing and facing you: it swings the body about 100 degrees to each side, so they look behind them. They sway between two moments of a clip that faces ahead instead. Leaning the two whole bodies together: from the game's camera they read as two people standing side by side.

**Since.** The two distances of the first point gave way to [keeping the wizard's pace](2026-12-23-guides-keep-your-pace.md); the rest stands.

**Consequences.** The pair's pose only fits at their distance, so moving one means making the clips again. In #566 the exact cause in Magne's game wasn't reproduced; a knot off to the side and a leader on their way back are the two ways found to miss a cut, and both have tests.
