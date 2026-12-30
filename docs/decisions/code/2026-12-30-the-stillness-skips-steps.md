---
status: accepted
date: 2026-12-30
topic: Sim and determinism
---
# The Stillness slows time by letting some steps stand still

**Context.** Under the Stillness everything slows alike: bodies, shots, burns, regen, timers. The sim counts most of that in whole ticks of a fixed 1/60 s, in many files.

**Decision.** The step's length never changes. `throughStillness` (`game/packages/sim/src/weather.ts`) adds the pace (0.5 to 1) to a small sum before each step; when the sum isn't yet a whole step, that step stands still: nothing in the world moves, and only the weather's own clock runs on. `tickOf` counts the steps that stood still, as it does for a held moment, so the netcode sees every tick. Presses made during one wait in `w.weather` and go into the next step that runs. All of it is in `buffers()`, so rollback and replays hold.

The view skips its before and after on those steps and draws the time between two steps more slowly (`view3d/stillness.ts`), so the slow motion is smooth.

**Why.** Every timer slows by the same share without a line changed in any of them, and none can be forgotten.

**Rejected.**
- A shorter `DT`: timers counted in whole ticks wouldn't follow, and golden trails would part everywhere.
- A pace for each body: the user wants regen, spells and timers slowed too, and one fight in one time.

**Consequences.** Anything that counts steps from outside must use `tickOf(w)`, not `w.clock[0]`. A slow that is local to one fight would need another way.
