---
status: accepted
date: 2026-12-30
topic: Client and UI
---
# The opening tells how far a party has come from what is there

**Context.** Continue in the opening starts at the furthest checkpoint passed ([the campaign save](../log.md#2026-11-13-checkpoints-the-chapter-jump-and-the-campaign-save)), but the opening never said which those were (`Mode.reached`), so nothing was saved.

**Decision.** One table (`packages/sim/src/opening-reached.ts`) lists the checkpoints from the last to the first, each with the state that shows it is passed: the state that the checkpoint's own start lays, or, for a start that is only a place on the way, somebody standing there. The first that holds counts, since what comes later stands for all before it. A test starts at every checkpoint, plays four seconds and expects the table to name that one. With everything unlocked (free play) nothing is told, so trying things out never moves the save.

The save only ever goes forward. The one exception: whoever has come to the end and sets out again gets a new save at the first checkpoint they pass, otherwise a second time through could never be continued.

**Rejected.**
- A counter that each stop raises: one more thing in the world's memory to keep in step with what is already there, and every stop would have to remember it.
- Deeds, as on the wide lands ([a journey is kept by name](2026-12-30-a-journey-is-kept-by-name.md)): the opening is one road with checkpoints that already lay everything before them.

**Consequences.** A new checkpoint in the opening needs a row in the table; the test fails without one.
