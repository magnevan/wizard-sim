---
status: accepted
date: 2026-12-22
topic: Sim and determinism
---
# The drill in the one world is a wrapper round the opening's mode, and its pieces are the practice drum's

**Context.** The drum, the sergeant's bout and the orderly were written for the room `drum`, alone. The opening needs them in the guards' yard, among other places.

**Decision.** `sim/src/yard-gate.ts` wraps the opening's mode (`withDrill`), as `withInfirmary` does, and calls the same `drum.ts`, `line-bout.ts` and `orderly.ts`. What differs is asked in those files with `practiceDrum`: who the drum acts on, whether it starts over, who is nudged, how far she walks.

- **Who counts.** `drumParty` (blades, swats, bursts, healing) is the wizards on the floor within `BOUT.floorFor` s; `drumCounted` (cracks, the stillness) leaves out the idle. In the practice room both are every seat.
- **Asleep.** With nobody within `GATE_YARD.wake` only that distance is checked. The tick it fell asleep is kept, and the time is added to the seats' off-floor clocks on waking.
- **Waiting.** With nobody who counts, the arms turn and nothing else moves on.
- **Once.** A stopped drum never calms, and after `DRUM.replay` s nothing of it ticks. A start past the yard sets it stopped.
- **One beat.** The infirmary's well knots take no blow while an entered drill runs. A wizard at the well ends a drill nobody entered, or one with nobody at the keys on its floor (a friend who dropped out still stands there), and otherwise leaves the exercise `GATE_YARD.hurry` s and the whole drill `GATE_YARD.wait`, so nobody can be held at a shut well for long.
- **The map.** The `drum`, `orderly` and `yard-steps` markers; without them, the drum at the yard's place (sim 53, -5) and offsets from it.
- **Drawing.** Nothing of it is posed while nobody is near, and it has no point lights in the one world: two more lights would cost every fragment of the map.

The old yard's lesson left the opening with it. The room `yard` keeps its lesson, since the courtyard's west archway leads there and it has its own tests.

**Rejected.**
- A second set of drum rules for the opening: they would drift from the room where they are tried.
- Laying the bodies at the start: every tick would carry ten bodies from across the map.

**Not built.** The nurse's line and an arrow back to the yard for whoever waits at the infirmary; the soldiers leaving.

**Record.** [Where the yard belongs](../../explorations/2026-12-22-where-the-yard-belongs.md), [first to arrive starts a beat](../design/2026-12-15-first-to-arrive-starts-a-beat.md), [the first stage](../../explorations/2026-12-21-first-stage.md).
