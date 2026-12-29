---
status: accepted
date: 2026-12-03
topic: 3D view
---
# Geysers carrying an element: Earth's warning, the element's own burst, found by where the geyser stood

**Context.** The user's direction for the geysers (Earth's Place with an extra), 2026-12-03: Fire, Frost, Water and Steam burst with the element; Arcane stacks the geyser's and the blast's fuse and burst, timings in sync; Ice: spikes burst from the ground up. Only the plain Earth geyser was drawn; the rest were stand-ins.

**Decision.**
- `earth-ground.ts` draws every geyser's warning (the bulge, cracks, rumble, jets) and its flung tiles, rocks and crater; the dust column and rolling dust ring stay only on plain Earth, since the extra's burst takes their place.
- When a geyser goes off, each element's renderer pushes a still, full-circle burst at the geyser's spot into its own `bursts` list: Fire's wave (`fire-wave.ts`), Frost's ring (`cold.ts`), Water's and Steam's bursts (`water.ts`, `steam.ts`), and Ice's ring of spikes with a quicker front (`ice-spikes.ts`, `Q.geyserFront`). The Arcane blast's wave already fires on any Arcane-looking zone burst (`arcane-nova.ts`).
- Arcane: `zone-sigil.ts` counts an Arcane geyser as a blast, and the same edge (`SIGIL_GLSL`; since 2026-12-29 the line under [the rune stones](../design/2026-12-29-placed-arcane-rune-stones.md)) shows on the bulging tiles, which would otherwise hide the floor decal. Both run off the zone's own timer, so the fuses and the go-off share a tick.
- The sim's burst event for a zone going off doesn't say which kind of zone it was (an Arcane blast fires the same event). `geyser.ts`'s `GeyserWatch` keeps the geysers seen on the last step and matches this step's bursts by position. Each renderer keeps its own watch, so the order of afterStep calls doesn't matter; entries from after a rewind's tick are dropped.

**Rejected.** Adding a zone type to the sim's burst event: it would be a sim change for a view question. Driving the geyser burst through `RingTracker`: its rings follow the caster's path.
