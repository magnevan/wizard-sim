---
status: accepted
date: 2026-12-17
topic: 3D view
---
# Bare-earth patches on lawn: trodden brown, fewer out in the open

**Context.** In the whole-route review of walk-2026-12-17, the bare patches on lawn (A-08, B-04, B-05, the ring round the L03 ruin and the standing stone) read as too orange and too many. The repaints in `astra/2026-12-17/` keep a few small brown earth patches with pebbles.

**Decision.**
- `groundEarthT` (`lab/kit-ground.ts`) tones packed earth a trodden mid brown: saturation 0.72, times (1.1, 0.98, 0.78). It was a sunlit ochre: saturation 0.88, times (1.3, 1.2, 0.8). This is the earth of every worn place on lawn, so paths, verges, scuffs and patches change together.
- `buildGround`'s random open-lawn patches get stricter thresholds with distance from paths and paving. The thresholds rise by 0.05 and 0.04, phased in from 3 to 8 u from the nearest path or paving. Far from a path that leaves about 40% of the patches (a Monte Carlo estimate of the same noise). Near paths the count is unchanged. Scuffs at the foot of pieces and the verge along paving are unchanged, since feet or pieces explain them.

**Why.** Earth that is lighter and more orange than the grass shouts. Trodden earth sits a little darker than the lawn, and it should be found where something wore it.
