---
status: accepted
date: 2027-01-02
topic: 3D view
source: "project thread, 2027-01-02: the user asked for the guard post's real look, a flooded cistern and a burning barn"
---
# A fight can have a place of its own, drawn instead of the land

**Decision.** A fight (`Challenge`) may name a `look`. The client then hides the land the fight is at and draws that place in its stead: `view3d/places.ts` finds its file (`view3d/places/<look>.ts`, fetched only when such a fight comes up), gives it a light of its own (a mood in `world/mood.ts`), draws the light of its lamps on the floor plan, stopped by walls and shut doors, and keeps it in step with the world. What the rules know of the place stays where it was: its walls and furniture are the fight's `rocks`. So `look` changes nothing in the sim, and old ratings still hold for a fight that only gets one.

**What a file gives.** `make(fight, effects)` returns everything drawn, in the fight's own u, with what burns (`lamps`), what is shut (`shut`), and if it wants them the height of its ground (`ground`) and a step each frame (`frame`). Its props are the kit's models, named in `places/art.ts`, which the build reads to ship them.

**Why not a room or a kit scene.** The fights to rate share one land, so that going from one to the next loads nothing but the fight. A land of its own per fight would bring the map pipeline, its bakes and a load of a minute or more, for a place of some 35 by 14 u that is built in a moment from a few hundred boxes.

**Why the lamps' light is worked out once.** How rooms are lit is still on trial ([light on the floor plan](2027-01-02-light-on-the-floor-plan.md)). A place only says what burns and what is shut, so that the other way can be put in at one spot, in `PlaceView`, without touching a place. `?indoorlight=` does that now: `PlaceView.lit()` hands the place to the trial (`indoor-light.ts`), which lights it either way, with the light room's buttons beside the fight.

**What it costs.** Going to such a fight and back changes the number of lamp maps the materials read, so they compile again once; that falls in the load. The masonry the hall of doors was built with (`view3d/masonry.ts`) is now shared with the places.
