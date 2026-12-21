---
status: accepted
date: 2026-12-21
topic: 3D view
---
# A cliff run stops at the corner where it meets a deeper one

**Context.** Issue #287: at the infirmary ramps' landings (sim 253,18 and 273,18) a retaining wall seemed to end in a torn edge with a dark hole behind it. The wall was whole. The landing's own cliff (0 to -4.25 m) meets the deeper cliff in front (0 to -8.5 m) at the wall's end, and every cliff run is laid past its ends to close outside corners. So the shorter run stuck out over the deeper drop, and its foot, painted dark and wet, hung in the air and cut through the wall's top. The sea cliff at sim 353,20 showed the same foot halfway up its face.

**Decision.** `cliffStops` (`kit-cliff.ts`) finds each face's end that shares its corner with a face whose foot is more than 0.5 m lower and whose top is at least as high (so its rock covers the corner's whole height). The run stops `CLIFF.stop` short of that corner, and the deeper face's rock, which still runs on past it, closes the corner. It is a rule over the compiled scene, with nothing to place and no more meshes. A thin sliver of the foot still shows at the sea cliff, where the shallow run stands proud of the corner.

**Rejected.**
- *Fallen stones stacked at the wall's end:* green, faceted blobs that did not read as the cliff.
- *An Astra repaint with rock wrapping the wall's end:* it laid a lump of rock over the parapet. Magne found it weird (2026-12-21).
- *Running the wall on into the rock:* it poked through the cliff's face, took the corner's buttress away, and left the dark foot showing.
