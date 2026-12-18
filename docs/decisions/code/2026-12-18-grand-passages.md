---
status: accepted
date: 2026-12-18
topic: 3D view
---
# Gate passages can be grand entrances: archivolt orders, jamb shafts, vault ribs and lamps

**Context.** The court's great hall carries the north road through a 9 m pointed arch, the academy's grand north entrance (Magne, 2026-12-18: it "can't just be a thin facade"). Drawn as a plain gate passage it read at the game camera as a flat dark hole in ashlar: the hood moulding is 0.14 m wide, made for doors, and lost at that scale. The lead's look check asked for a moulded archivolt on jamb shafts and a vaulted passage you can see into, warm-lit, as in the Astra repaint (`/mnt/project-files/astra/2026-12-18-buildings/gc-pair.jpg`). The east gatehouse had the same problem.

**Decision.** A `Passage` (`game/packages/client/src/lab/building/model.ts`) takes three optional fields, drawn in `arcade.ts withArches`:
- `orders`: up to 4 rings of archivolt round the head on both faces, each 0.45 m wide, the innermost standing proudest (each order 0.16 m less), each on an octagonal jamb shaft from a plain base to a gilt capital at the springing (an abacus slab over a bell narrowing to the shaft and a necking ring; the abacus rises 5 cm into the ring's foot so no seam shows, and each ring's ends are closed level at the springing).
- `ribs`: a transverse rib under the vault and down both walls about every that many metres.
- `lamps`: a wall lantern on each side wall between the ribs, the street lamps' iron lantern hung on a bracket (`arcade.ts wallLantern`): iron back plate, arm and brace, a pyramid cap, iron corner bars round glass lit from inside (kit-lights.ts's lantern glass, its candle picture on every pane), a gilt band, finial and knob, and a soft warm glow on the stone round it (an additive picture that casts no shadow). It hangs as high as fits under the springing (0.1 m clear) and at least 2 m up where it can.
The editor's passage card has fields for all three. `tools/kit/court_buildings.py` gives the hall three orders, ribs every 2.6 m and lamps, and the gatehouse two orders, ribs every 2 m and lamps.

**Why.** They are dressing on an arch the kit already cuts and walks, so one passage gains the look without new volumes or hand-placed pieces, and every gate in the game can use it. Nothing of it stands inside the way: the shafts stand on the face beside the opening, and the ribs are thinner than the clearance the room keeps and the lanterns hang above head height, so `compile.py` needs no mirror and the room is unchanged (`building-arcade.test.ts` checks the walk is the same with and without).

**Rejected.**
- Making the portal its own volumes (a frontispiece, piers): they would stand in the way, need `compile.py` to mirror them, and still not mould the arch.
- Widening the hood moulding: one flat band does not read as a portal at 9 m, and doors use the same hood.
- Real lights in the passage: the kit's buildings carry no lights; the lit glass and the glow picture on the wall carry it.
- The first lamps (2026-12-18), a gilt box with a pane of window glass in it: at the game camera they read as flat gold squares, not lanterns (lead's look check). The window glass is painted as a room seen through a pane, not a flame.

**Consequences.** A passage's orders stand up to 0.7 m proud of its face, so a passage near a wall's end can push its outer shafts past the corner; set fewer orders there.
