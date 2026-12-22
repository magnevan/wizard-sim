---
date: 2026-12-22
status: accepted
topic: 3D view
---
# A dispel, a boiling puddle and a full charge are told to the view by the sim

**Choice.** Three events carry what the view can't work out from state: `EV.dispel` (who was dispelled, by whom, and whether it took nothing, stripped something or broke a ward), `EV.boil` (the new cloud, and the middle and radius of the water that went) and `EV.chargeFull` (once, on the tick a charge fills). Events aren't state, so no hash changes.

- `view3d/fx/dispel.ts` draws the thrown spark, the cracked shell and a broken ward's panes; `arcane-nova.ts` keeps the records and the body's own lines, for a dispel on yourself as on an ally. The hit is drawn when the spark arrives, a few ticks after the sim has already stripped the magic (`flightTicks`): the sim stays instant and the spark explains who did it.
- `view3d/fx/boil.ts` draws the water film, the rim flames, the bubbles and the splash crown. The steam cloud's own look starts `STEAM_AT` later, so it climbs out of the crown instead of covering it.
- `view3d/fx/cast-cues.ts` draws the full charge's flash (`FLASH`), on the caster's near side so a back or a rock doesn't hide it.
- `view3d/fx/quad-batch.ts` is the camera-facing quad mesh the dispel and the caster's cues share: a handful of quads rebuilt while a record lives. The boil's bubbles, flames and jets are many, so they are particle batches (particles.ts).

**Why.** The self cast event named the caster only, so a dispel on an ally drew on the wrong wizard. A cloud from a boiled puddle and one placed from a Steam rune are the same zone, so state can't say which should splash. A view that compared `chargeT` between frames would miss or repeat the moment over a rollback.

**Rejected.** A particle batch for the dispel and the flash: they are short and few. Holding the strip back in the sim until the spark lands: a rule change nobody asked for. A ward broken by a dispel playing its own gold shatter as well: it went off before the spark arrived.

**Known limits.** Stone armour that a dispel drops still scatters its slabs on the cast's tick, before the spark lands. A one-rune dispel that empties the Concentration of a ward's holder breaks the ward a moment later by the ordinary rule, so it shatters in gold rather than in panes.
