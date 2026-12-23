---
status: accepted
date: 2026-12-22
topic: Sim and determinism
---
# The hurt at the well are ally bodies whose state is kept by name, not by body

*Since then ([the whole camp](2026-12-22-the-camp-in-the-sim.md)): the tents mend nobody and are out of the code, the hurt from the road come once the camp's part is done, and a sinking one has 14 s. The rest holds.*

**Context.** The hurt who come to the freed well ([design](../design/2026-12-22-mend-hold-advance.md)) must be healed by the spells as they are, be the same for a late joiner and after a rollback, cost nothing while nobody is there, and be known again at the battery.

**Decision.** Each is a body of its own archetype (`ARCH.patient`: an ally that never attacks), so every heal reaches them as it does an ally soldier. What became of them is in `w.inf`, one slot for each entry of `PATIENTS` (`sim/src/patients-roster.ts`): phase, clocks, health. The body is only its showing: with no wizard within `PATIENT.leave` of the well the bodies are taken out, and put back where the phase says. Who was mended is `w.party.saved`, sent and saved as ids (`PartyState.saved`), which outlive both the room and the list's order; `savedPatients(w)` reads it at any time.

Three mode hooks keep them safe, and all of them know nothing of patients: `spares` (a body `tickDeaths` leaves at 1 hp), `planted` (a body nobody shoves by walking into it) and `struck` answering `nudge`.

Someone mended is put to full health at once. They are safe at `PATIENT.safe` of it; without the jump their bar stayed up and scripted newcomers went on spending Life on people who no longer needed it.

The clock of a sinking one runs only while a wizard is within `PATIENT.seen` of them, so nobody is lost out of sight.

**They set out as the well comes free.** They first set out on its last knot, since the nearest stretch of road off everybody's screen is about 11 s away at a hurt soldier's walk. A cold player who couldn't find that knot then stood among five wounded people with no Life and a prompt to use it ([playtest](https://github.com/magnevan/wizard-sim/issues/503)). The old soldier on his stretcher fills those seconds.

**No stretch of the way can hold one up.** Each has a time limit (`PATIENT.detour`), after which they make for the next point, or sit down where they are: pushed off the line, one could be caught on a corner by the road's gap for good.

**The shield and the bow are props of the two models** (`tools/sprites-3d/props.py` `soldier-shield`, `soldier-bow`), hidden unless a pose asks, so the ward's sleepers and the rest of the bunch, who share the models, don't carry them. The same prop is taken out of a copy of the model to lie on the ground. The goblins' shield, tried first, read as a tin plate there.

**Why the moves are clips.** Lying, sitting up from it and getting to their feet are one Meshy clip (`standup`), so slumping is that clip run backwards by the share of time gone (`client/src/view3d/patients.ts`), and healing runs it forwards again. The old and the young soldier and the two wounded got it, a limp and a groan from the same library (`tools/sprites-3d/people_moves.py`).

**Rejected.** Client-only people, as the ward's sleepers are: they can't be healed. A generic "wounded ally" state on every ally: only these need it. Saving who lived as a bit mask: it breaks when the list grows.

**The bunch go to a lit tent themselves.** Mending only those on cots made cutting worth one soldier, late. They first sit down together at the well, and leave only once both sinking ones are settled and nobody has healed them for a few seconds (`TENTS.settle`, `TENTS.untended`), so the ring has its moment. A tent line has one thick knot, which costs a cutter about half their health; two a line cost nearly all of it. A station mends wizards too.

What that is worth, in scripted runs with eight hurt (s from the well being free to all mended, a slow player and a steady one):

| Two wizards | Slow | Steady |
|---|---|---|
| One heals, one stands idle | 40.9 | 33.9 |
| One heals, one cuts | 31.6 | 29.6 |
| Both heal | 26.8 | 22.9 |

With the bunch leaving for a lit tent at once, a healer and a cutter took 19.6 and 18.6, but the ring never had anyone to heal. The lead chose the ring's moment until the user has played it. Shorter waits gain little: most of the time is the walk.

**The lines without knots keep their markers.** `vine-<group>-<k>` says where a line's vines are; which groups get knots is `infirmary.ts`'s to say, so the map didn't have to be made again.

**The hurt on the road up are a list of their own** (`sim/src/wayside.ts`): no clock, no nurse, nobody to choose between, and they aren't kept as saved. In `PATIENTS` every rule about the bunch would need an exception for them. Their spots are u from the well, like the patients', so the map didn't have to be made again; a test holds the bench to its place. The one on the bench has his body at its end in the sim, wide enough to take in the seat he is drawn on: a bench stops a beam, so a body on the seat could be healed from one side only, and a slim one beside it was missed by whoever aimed at him. Each is held to their place, so a shove never leaves one leaning on air. Once well they walk down to the camp, and leave the world for good when no wizard could have them on screen: people left standing in the road looked forgotten.

**Lines are heard only near whoever says them**, here and by the well: with a friend far ahead, the nurse's "I have this one" showed 67 u away. The line still runs for everyone in the sim, so nobody's captions fall out of step; the client hides it (`hears`).

**If it proves too easy.** In scripted runs a wizard alone can lose one of the two; two or more wizards lose nobody. The numbers stay until the user has played it. The change to try then is one more sinking patient than there are wizards.

**Consequences.** `PATIENTS`' order and ids are fixed; new people go at its end. The ward's other sleepers stay scenery (`view3d/townsfolk.ts`). The yard's old soldier leaves the yard's bench when his stretcher is by the well.
