---
status: accepted
date: 2026-12-23
topic: 3D view
---
# No piece of rail is left standing at the turn between two ramps

**Context.** Magne, on the landing between the infirmary's two ramps (#706): "this wall on the ramp looks weird". Two stone posts stood on the paving by themselves. The wall between the ramps ends in a short piece cut across the lower ramp's head. The upper ramp covers the rest of that wall's rail, so the rule that hides a rail under a ramp had hidden all of it but that piece, posts and all. The shore road's two ramps had the same.

**Decision.** Solved by rule, in `kit-render.ts findRampHugs`: a rail on a wall cut across a ramp's head goes when the wall's rail it ran on from, at the same height, lies under a ramp and no standing rail meets it. The wall's end stops short of the ramp's head (`MASON.endClear`), and the posts had hidden a small red gap there, so `rampSides` lays the ramp's top on under that end, up to the landing's cut corner, and faces the landing's side along that cut.

**Check.** The new finding `rail-stub` reports any piece of wall rail under 2 u long that meets no other rail and no cliff (one beside a cliff closes the gap up to the rock). The map editor lists it, and `kit-rails.test.ts` fails if a shipped scene has one.

**Rejected.** Running the upper ramp's rail on to the wall's end: the landing is level there, so it would guard nothing and narrow the turn.
