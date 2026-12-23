---
status: accepted
date: 2026-12-22
topic: 3D view
---
# The battery's crystal is built in code and drawn from one state function

**Context.** The well was one Meshy model with a crystal laid over it, so nothing on it could move on its own. Its new look ([design](../design/2026-12-22-battery-crystal.md)) needs four shards and three arms that do.

**Decision.**
- `crystalState(w)` (`sim/src/battery-waves.ts`) says what the crystal shows: healthy, failing, burst, dead or relit, and how far through. `BatteryWell.pose` (`client/src/world/battery-well.ts`) draws exactly that state at that time and keeps nothing between frames, so a rollback or a rejoin lands on the right picture. The sim can change what drives the states without touching the view.
- The shards are cut from the whole diamond by planes (`clip`), so they fit back together exactly and each is a closed solid.
- What moves is named `spin-...`, which the kit's batches leave alone. The three arms are one mesh whose lean is a morph: apart, they put the battery over its frame budget. The crystal's and the disc's light is in uniforms shared by every copy of the materials, because the camera's fade (`fade.ts`) clones a material when a piece hides a wizard, and a clone's own colours would stand still. The beam and the ring are plain materials, so `pose` writes to whichever one the mesh has now.
- The dead shards' places were found by a search for ones where nothing cuts into anything, and a test holds that. They stay inside the ring no foot can enter.
- The base is 1.95 u round: the well's collision and a wizard's own radius already keep feet that far out, so neither the kit's footprint nor the room changed.

**Rejected.** A new Meshy model cut into parts: its pieces would not fit back together, and every change to the look would be a new model. Real physics for the fall: it would not land the same for two players.
