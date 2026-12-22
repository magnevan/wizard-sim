---
status: accepted
date: 2026-12-22
topic: Sim and determinism
---
# The armillary's silence is read off the drum, and only sound and view change

**Context.** For one second the armillary falters. [The yard's note](../../explorations/2026-12-22-where-the-yard-belongs.md) puts it right after the drum stops (it replaces the courtyard gate of [the first-stage design](../../explorations/2026-12-21-first-stage.md)).

**Decision.** `silence(w)` in `sim/src/drum.ts` says before, during or after from the drum's own clock, so it needs no state of its own and a rollback or late joiner agrees. During it all sound is muted, every street lamp is out and the yard's soldiers look toward the armillary. So that it is seen with no hum to lose, the dead drum's light (held until then) gutters and stays out, a flare on each staff's tip dies and comes back, and the wind stands still. After it the background loops play slightly slower, so slightly off key, for good.

**Why.** No sound file may go in unheard by the user, so it is made of what already plays. The lanterns share one material, so all street lamps go out together; only those near are seen.

**Consequences.** With `?ambience=` absent no background plays, so there is no hum to stop: the second is only the effects falling silent. A yard nobody entered never gets it. A start past the yard, or a drill ended on a party that has left, skips the second but finds the background already off key, as the story would have it.
