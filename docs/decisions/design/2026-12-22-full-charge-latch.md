---
date: 2026-12-22
status: accepted
topic: Sound
---
# A full charge sounds like a catch snapping shut

**Decision.** When a charged spell becomes full (the Arcane nova and burst, the Rock, the heal-stone) it plays Latch: two hollow taps that click up a fifth, over in a quarter of a second. Each of the three has its own voice of the same cue. The user picked it from three versions that Astra made and revised by ear.

The nova and burst also get the rising charge the Rock and the heal-stone already had, and every rise ends as the charge fills, so the taps stand alone.

**Why.** The user wanted sound to carry this moment: "I think it could lean on audio ques and a quick flash".

**Trade-off.** Released the very tick it fills, the nova covers the second tap.

**Rejected.** Bell, one clear glass strike (Astra's own choice, since it comes through a release at once). Bloom, a warm note opening into a chord. Both left the code with the Lab tab that compared them; pull request 485 has them.

**How.** `latch` in `game/packages/client/src/audio/synth.ts`, `composeChargeFull` in `recipes.ts`, and `EV.chargeFull` in `director.ts`. The look is the [flash](2026-12-22-dispel-boil-full-looks.md).
