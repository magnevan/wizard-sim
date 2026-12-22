---
status: accepted
date: 2026-12-22
topic: Sim and determinism
---
# The hurt at the well are ally bodies whose state is kept by name, not by body

**Context.** The hurt who come to the freed well ([design](../design/2026-12-22-hurt-come-to-the-well.md)) must be healed by the spells as they are, be the same for a late joiner and after a rollback, cost nothing while nobody is there, and be known again at the battery.

**Decision.** Each is a body of its own archetype (`ARCH.patient`: an ally that never attacks), so every heal reaches them as it does an ally soldier. What became of them is in `w.inf`, one slot for each entry of `PATIENTS` (`sim/src/patients-roster.ts`): phase, clocks, health. The body is only its showing: with no wizard within `PATIENT.leave` of the well the bodies are taken out, and put back where the phase says. Who was mended is `w.party.saved`, sent and saved as ids (`PartyState.saved`), which outlive both the room and the list's order; `savedPatients(w)` reads it at any time.

Three mode hooks keep them safe, and all of them know nothing of patients: `spares` (a body `tickDeaths` leaves at 1 hp), `planted` (a body nobody shoves by walking into it) and `struck` answering `nudge`.

Someone mended is put to full health at once. They are safe at `PATIENT.safe` of it; without the jump their bar stayed up and scripted newcomers went on spending Life on people who no longer needed it.

The clock of a sinking one runs only while a wizard is within `PATIENT.seen` of them, so nobody is lost out of sight.

**Why the moves are clips.** Lying, sitting up from it and getting to their feet are one Meshy clip (`standup`), so slumping is that clip run backwards by the share of time gone (`client/src/view3d/patients.ts`), and healing runs it forwards again. The old and the young soldier and the two wounded got it, a limp and a groan from the same library (`tools/sprites-3d/soldier_moves.py`).

**Rejected.** Client-only people, as the ward's sleepers are: they can't be healed. A generic "wounded ally" state on every ally: only these need it. Saving who lived as a bit mask: it breaks when the list grows.

**Consequences.** `PATIENTS`' order and ids are fixed; new people go at its end. The ward's other sleepers stay scenery (`view3d/townsfolk.ts`). The yard's old soldier leaves the yard's bench when his stretcher is by the well.
