---
status: accepted
date: 2026-11-30
topic: 3D view
---
# Steam's casts are drawn from the Scalding spray's parts, with the cloud as the fog turned over

**Context.** The Steam pass of phase 2 gave Fire + Water (the sim's `scald`) its 3D casts. The Scalding spray already existed (`fire.ts`, element `steam`, kept on round `combo-1`), and Cold's freezing fog (`zone-fog.ts`) already drew a ray-marched mist over a zone's disc.

**Decision.** `game/packages/client/src/view3d/fx/steam.ts` draws the Steam ring (ring sheet 1, the kettle burst), the Steam burst (burst sheet 6, the wall of vapour: the ring's animation cut to the aimed fan), Scald (cloud sheets 4 and 5) and the scalded bodies (cloud sheet 6), from the Codex sheets in `docs/reference/spell-concepts/steam/`. The Steam cloud (Place, `ZONE.steam`) is the same fog as Cold's in `zone-fog.ts`, turned over: taller, thick through its middle, its noise rising instead of sinking, warm white with grey in its rolls (the spray's), a faint warm light and damp stone under it instead of rime.

**Why.** The user said the ring and the burst share largely one animation, so the burst is the ring cut to the fan rather than a second effect. The cloud reuses the fog so Cold's mist and Steam read as opposites by one set of controls (steam rises where Cold's mist sinks, per Steam's card in `docs/systems/spell-look.md`).

**Consequences.** Both files keep the same inputs (the sim's zones, events and a note of when each was first seen), so a frozen frame or a rewind draws the same.

**Record.** [Spell effects in 3D](../../threads/spell-effects-3d.md) (the Steam pass); [carried beams](2026-12-02-carried-beams.md) for the Steam beam.
