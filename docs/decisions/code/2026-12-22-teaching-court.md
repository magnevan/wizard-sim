---
status: accepted
date: 2026-12-22
topic: Sim and determinism
---
# The teaching court's beat is sim state, and its lamps go out by being covered

**Context.** The first stage starts in a court where each player conjures a first blade at the bench machine, which then dies and takes the court's lamps with it ([the design](../../explorations/2026-12-21-first-stage.md)).

**Decision.** `sim/src/teaching.ts` keeps the beat in `w.teach` (the opening only). The court is a circle round the bench marker; south of it is the passage out. The lamps are four kit street lamps in `start.scene.json`, each with a marker. The view draws their glow, and covers each lamp's glass with smoked panes as it dies, nearest to the bench first. The people round the bench (a master by the postings board, two graduates who step back) are client-only scenery; they are drawn only with a wizard within 45 u of the bench.

**Why.** Every kit lantern shares one lit material and is batched, so one lamp's glass can't be darkened by itself.

**Rejected.** A second glass material chosen per instance in the kit renderer: more map plumbing for four lamps in a placeholder beat.

**Consequences.** The cover's height is measured from the kit lamp; a new lamp model needs it re-measured (`view3d/teaching.ts`). The people block nothing and are not in the sim. They had stand-in models at first, a nurse and two groundskeepers; their own came the same day ([look](../design/2026-12-22-court-people-cream-navy.md)).

**No blade since the evening of 2026-12-22** ([why](../design/2026-12-22-four-plain-steps.md)): a wizard's lantern lights as they come within `LESSON.light` u of it, so there is no spark, no prompt for runes and no keys panel in the court. The first graduate walks up to hers the same way. What follows on blades and sparks is how it was before.

**Rebuilt the same day** as [your graduation](../design/2026-12-22-the-opening-made-clear.md): the bench machine is gone and each lit lantern is drawn over the unlit model (its panes, a glow, the spark that flies to it). A few choices in it:
- The view gets every time from two clocks in `w.teach`: one from when a wizard is first in the court, one for the phase, which now runs on for `LESSON.over` s after the court's lamps are out so the graduates' run is the same for a late joiner. `lit` holds when each seat's blade was lit.
- The keys panel is hidden by asking the sim (`unasked`), not by a client timer: it comes back at once for a player who queues a rune on their own.
- The graduates run a fixed line of points in at the gate hall's door, not the guard's route: that one goes through the straw goblins you are asked to cut a way through, and two people who had just run through them would make nonsense of it.
- The camera leans toward the bench (`CourtLook`), because at the start the lanterns sat at the screen's edge, under the teacher's words.
- Casting quickly can't skip the ceremony: only walking out ends it before `LESSON.shown`, when the first graduate has had her moment. A review found that a blade in the first second did.
- A lit lantern's glow is laid over the stone behind it, not added to it, which washed out in the sun; the lantern's own frame stays dark in front.
- The teacher is drawn mirrored, so that her free hand is on the lanterns' side; her gesture is lifted by hand (`OFFERS`), as the clip's was lost from the game camera.
- Their hats are part of the body's mesh, coloured from the navy and gold already in its texture, so a person is still one draw (`tools/sprites-3d/people_moves.py` `HATS`).
