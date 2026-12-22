---
status: accepted
date: 2026-12-22
topic: Sim and determinism
---
# A spoken line comes from a speaker with a place, heard only near them

**Context.** The user, playing the opening: "When someone is talking to us, we can't see who's talking." Lines were one caption at the top of everyone's screen, in one queue for the whole map. Only the sergeant and the hurt are bodies in the sim; the teacher, the nurses, the old soldiers and the road's guard are scenery the client draws.

**Decision.** `sim/src/speakers.ts` has one row per speaker: their name, their place, how near they are heard, and where they are (their body, a spot worked out from the world, or an offset from a marker). The client's scenery (`townsfolk.ts`, `teaching.ts`, `patients.ts`) stands them where that table says. A line names its speaker (`lines.ts`), and `talk.ts` keeps one queue per place in `w.talk`. The first in a queue starts only once a wizard can hear it. Which line one screen shows (`captionNow(w, seats)`: the nearest speaker's), and where its box goes (`client/src/speech-place.ts`), is worked out from that and never kept in state.

**Why.** Earshot decides when a line starts, so the sim has to know where a speaker is, and a second list in the client would drift from it. A queue per place lets the yard talk while the court does.

**Rejected.**
- Giving the scenery people bodies: they would block, be hit and be aimed at, for the sake of a point on the ground.
- Letting a line nobody hears step aside for the next in its queue: an answer would then come before what it answers.
- One queue per speaker: two people in one yard would talk over each other.

**Consequences.** A new speaker is a row in `SPEAKERS`; one who talks at two places is two rows with one name (the sergeant's yard and battery). Moving a piece they stand by means moving their offset, which `client/test/speech.test.ts` and `road-out.test.ts` check. The wounded guard who speaks as you leave by the main gate is the soldier with the sling in the yard, about 35 u off, so his box is at the screen's edge.

**Record.** Builds on [which caption shows is sim state](2026-12-22-captions-in-state.md).
