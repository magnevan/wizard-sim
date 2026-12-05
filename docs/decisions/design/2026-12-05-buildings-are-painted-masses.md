---
status: accepted
date: 2026-12-05
topic: Maps and content
---
# Buildings are painted masses at real size; set pieces stay for one-offs

**Decision.** A building on a place is no longer one fixed model dropped on the ground. It is a footprint painted on the corner grid, like a terrace, at real size (the great hall's ranges are 12 m deep and three storeys, not a 7 m prop). The compiler fills in what a building needs: square corners, windows, pilasters, a roof. The designer paints the footprint, clicks a wall section to make it a door, a window or plain, and picks the roof; everything else follows by rule, so a building looks finished when painted and only the exceptions are placed by hand. The user's picture of it is The Sims' building tool: "you can draw walls, place windows, doors, roofline". Unique set pieces stay for true one-offs (the armillary, the beacon, wells and tents). The library and workshops become masses too. Interiors are out of scope for now.

The courtyard's north side gets a real redesign on this footing. The brief: the court is the southern outcrop of the academy, and the academy runs on north, off the map. `court-b`, a copy of the courtyard, is the first massing to react to; it is not the design.

**Why.** The user, on the plan's five questions (2026-12-05):
- Masses at real size, set pieces kept for one-offs: "yes that sounds correct".
- The north side: "Yes, the north side needs to be re-designed overall. This map is very much in a prototyping stage. Right now the design has some awkward elements like how its not clear how it's connected to a larger school. My sense is that this is like the southern outcropping, and the overall academy is to the north."
- Interiors out of scope for now: yes.
- Library and workshops as masses: "Yes they should be".
- On what a mass is: "in my head this becomes a bit more like how you'd build in the sims or something like that, you can draw walls, place windows, doors, roofline".

The terrain is made of pieces that fit, so impossible terrain cannot happen; the buildings were fixed meshes with awkward joins and a toy scale ([the plan](../../explorations/2026-12-05-modular-buildings.md)).

**Replaces.** The trade-off taken on 2026-11-24 in [the courtyard thread](../../threads/kit-courtyard.md): "unique building set pieces for the hub's three landmark buildings, not modular facades". The old set pieces stay in git and in `kit.json` until the user approves the replacement.

**Open.** What a wall is made of: A, whole made bays, or B, a painted wall with made features set into it. The user asked what a bay is (one vertical slice of a facade between two buttresses, usually one window or door, 2.4 m or 3.6 m wide) and has not picked. The question stays open until the art test (step 2 of the plan) shows both.

**Rejected.** Keeping set-piece buildings on the court (awkward joins, one texture budget whatever the size, a new model for every variation). Drawing facades in code as the final look (already rejected; the grey boxes now in the renderer are labelled stand-ins for judging scale and layout).

**Record.** [Exploration](../../explorations/2026-12-05-modular-buildings.md) · [thread](../../threads/modular-buildings.md) · code: [bays and roofs](../code/2026-12-05-building-bays-and-roofs.md).
