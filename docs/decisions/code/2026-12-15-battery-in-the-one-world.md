---
status: accepted
date: 2026-12-15
topic: Sim and determinism
---
# The battery's fight runs in the one world, its parts read from markers, under an `opening` mode

**Context.** The slice ends on the battery's fight. The battery's lesson (`battery.ts`, `battery-waves.ts`) ran only in its own room, which names its parts with tagged props, its portals and a fixed wall line (`BATTERY.wallY`). A kit scene set into the opening has only markers, and the opening ran under the sandbox mode.

**Decision.** `siteOf(def)` (battery.ts) gathers a battery's parts: props and markers with the tags `tower`, `circle`, `stakes` and `well`, the gaps from the room's portals or else its `gap` markers with the towers' id prefix (`battery--`), and the wall's line and the gate's fire from two `gate-fire` markers (else `BATTERY.wallY` and `BATTERY.gate`). Every use of the props and the wall line goes through it, so the battery room plays as before. The room `opening` gets its own mode, `opening`: free play's pools, the battery's possession and lane rules, the gate's fire, and the battery's lesson once a wizard first comes within `BATTERY.arriveReach` of its well (the first to arrive starts the beat, as decided for streaming). Stepping away from a defence in a mode that isn't a campaign area gives your pools back full. Checkpoints `battery`, `battery-well-failing` and `battery-repair` put the party at the battery's starts.

**Why.** Markers are what kit scenes already carry, and tags keep the code finding parts by role. One mode for the whole world keeps the hand-over by position in one place, ready for the other places' lessons.

**Rejected.** A `battery` room cut out of the world and joined by a gate: the user wants the opening seamless. Running the lesson from the start of the world: its goblins would stand at the stakes for the whole walk, and its script owns the encounter, so the dev panel's waves don't run in `#opening`.

**Consequences.** The siteOf cache holds the last room asked about (the sim may not use a Map). The battery's lesson is the only one running in the one world; the yard's waits for step 3 of [the streaming plan](../../explorations/2026-12-15-world-streaming.md); the infirmary's [was added later](2026-12-21-infirmary-in-the-one-world.md).

**Record.** [The battery plan](../../explorations/2026-12-15-battery-plan.md).
