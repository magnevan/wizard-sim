---
status: accepted
date: 2026-12-22
topic: Sim and determinism
---
# The orderly's way to the old soldier is worked out from the drum's clock

**Context.** The [approved script](../../explorations/2026-12-22-opening-made-clear.md) has the woman in white kneel by the hurt old soldier, her lamp flickering out, before she asks for help: that picture is why the party goes to the well. She stood across the yard from him and spoke from there.

**Decision.** `orderlyPlace(w)` (`sim/src/orderly.ts`) gives where she is: at her place until the opening's drum has split, then along a fixed way round the south of the straw to him, then kneeling. It reads `DS.t`, the ticks since the drum stopped, and nothing is kept. Her lines wait for `ORDERLY.speak`, after the lamp is out. The drill therefore runs `DRUM.over` s after it stops, not `DRUM.replay`.

**Why.** The clock already rolls back, stands still when it is over, and is set to its end by every way of ending the yard early, so a party that didn't see it finds her there.

**Choices.**
- The healing circle never moves. It fades as the drum splits, when it no longer heals; a small pool of light goes with her lantern instead, so it isn't taken for a place to heal.
- She runs. Walking, the yard would stay silent for about 9 s.
- Once the old soldier is on his stretcher at the well she is back at her place, since there is nobody to kneel by. Like him, she changes places off everybody's screen, but for two rare cases in a split party: the well comes free while a friend is still looking at them, or a friend's 45 s of waiting at the infirmary ends a drum somebody is still fighting, and she is by him at once.
- The practice room's orderly stays put: the drill starts over there.

- **Since the [four steps](2026-12-22-four-steps-in-the-yard.md)** she kneels while the sergeant's last step goes on, and `ORDERLY.speak` and the lamp's end count from when that is over.

**Rejected.** A body for her: she would block, be aimed at and be hit. A clock of her own: it could disagree with the drum's.

![She kneels by him, her lamp still lit](../../reference/first-stage/guards-yard-orderly-after.jpg)

**Record.** [The orderly](2026-12-22-drum-orderly.md), [the exercise in the opening](2026-12-22-line-in-the-opening.md).
