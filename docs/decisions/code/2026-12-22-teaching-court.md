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

**Consequences.** The cover's height is measured from the kit lamp; a new lamp model needs it re-measured (`view3d/teaching.ts`). The people block nothing and are not in the sim. They had stand-in models at first, a nurse and two groundskeepers; their own came the same day ([look](../design/2026-12-22-court-teacher-and-graduates.md)).
