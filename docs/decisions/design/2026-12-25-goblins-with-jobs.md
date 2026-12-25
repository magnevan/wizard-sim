---
status: accepted
date: 2026-12-25
topic: Enemies
---
# Goblins with jobs in a fight: one runs for help, some go round you, archers keep their ground

**Decision.** In the fights of `#trip`:
- **A runner.** One goblin makes off as the fight starts, a little slower than a wizard walks. If he gets there, the others come: those who haul the logs for the woodcutters, a second band from the camp for the ambush, the rest of the raiders in the village. Stop him and nobody comes by his doing.
- **Some go round.** They pass you on the side they are on and come at you from behind, aimed a little ahead of where you walk.
- **Archers keep their ground** while you are in their range, and don't trail after you.
- **An ambush you can't see.** Nobody is on the screen until you are at the cart. Some come down the road at you, the others from the side.
- **The runes the opening leaves you with**, one of each element, and fewer goblins to match. A friend brings a couple more goblins, and the camp's chief.

Numbers: `TRIP`, `STOPS` in `game/packages/sim/src/trip.ts`. They hold in this room only.

**Why.** Magne's first playthrough, 2026-12-25: "everyone is kind of doing the same thing, so I just kind of walk in a circle and kite them", "There's also no sense of waves or re-enforcements", "We have to think about tuning based on where the player actually is in power", and a pin at the ambush: "if this is an ambush, they should be hidden better". This is the playtest the rule for enemy behaviour waits for (docs/explorations/2026-12-18-enemy-director.md).

**Rejected.**
- Waves on a clock: a cause you can stop gives the player something to do about them.
- A horn: it needs a sound Magne has heard first.
- Goblins behind logs and boulders by the road: the camera looks down on them, so they stood in plain view.

**Open.** How strong a wizard is on this road once progression is settled. Test wizards beat each fight alone in about a minute; with friends they fall often, partly to each other's spells, so the fights for two or more wait for people.
