---
status: accepted
date: 2026-12-25
topic: Sim and determinism
---
# The sergeant's lesson waits 8 s for a friend, then goes on

**Context.** With two players the lesson could be held up for good by one who wandered off, and one player could also be hurried past a step they had not done (second whole playtest).

**Decision.** A step (a blade, the pair's Sweep, two hops) ends when every wizard in the yard has done it, or `YARD_LESSON.wait` s after the first one did (`stepOver` in `game/packages/sim/src/yard-lesson.ts`). Whoever hasn't done it keeps their own prompt for that time. A Sweep that folds a pair counts for the friend whose straw it was. The Sweep step ends in an act: after `DRUM.sweptFor` s (the same 8 s) whoever has swept is asked to Sweep again, and that pair sets the drum off, so the break is always something a wizard did.

**Why.** Each step's clock starts with the first to do it, so a lone wizard is never timed.

**Rejected.** Waiting for everybody: one idle friend stops the game. Not waiting: the second player never gets to do the step.

**Record.** The opening lead's brief after the second whole playtest.
