---
status: accepted
date: 2026-12-21
topic: Weapons and guards
---
# The plain blade has its own numbers

**Decision.** The plain blade (Sigil alone) is clearly better than the bare staff: it does more per second, its Strike is narrow enough that one swing cannot fell two targets standing 3 u apart, its Sweep can, and its Heavy is worth the charge. It still swings like the sword. No other weapon changed. Numbers: the `blade` rows of `ARMS.blow*`, `ARMS.strikeRecovery` and `STRUCT.reach`, with `ARMS.bladeHeavy` and `ARMS.bladeSweepReach`, in [config.ts](../../../game/packages/sim/src/config.ts). They are starting values for play.

**Why.** The first stage's lesson is Strike, then Sweep for a pair, then Heavy on the brass, so each move has to have a job. The user approved that design on 2026-12-21.

**Rejected.** Keeping the sword's numbers: the blade had no Strike damage of its own to tell it from the staff.

**Record.** [The first stage](../../explorations/2026-12-21-first-stage.md), [the spell pass](../code/2026-12-21-spell-pass-d.md).
