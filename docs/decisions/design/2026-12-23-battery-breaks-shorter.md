---
status: accepted
date: 2026-12-23
topic: The opening and the battery
---
# The battery's enemies run the stretch nobody sees, so the breaks between waves are half as long

**Context.** After playing the battery the user wrote: "breaks between waves are alittle long" (F9 pin p55, 2026-12-23, [#711](https://github.com/magnevan/wizard-sim/issues/711)). Measured at a lotus, from the last goblin's fall till the next group was in reach: about 8.5 s, and 14 s before the brute. Only 0.5 to 1.5 s of it was a set pause; the rest was the walk from the trees, off the top of the screen.

**Decision.** At the defences every enemy comes out of the trees at one fast pace (`BWAVES.come`), whatever its own, and slows to its own about where the screen begins (`comeTo`). The pause before each group of the lesson is 0.7 s, not 1.5. The next group is in reach after about 5 s, the brute after 7. The lesson still waits for a clean field between its steps, so each cast is learned on its own.

**Rejected.** Sending the next group while the last still stands, in the lesson: two casts would be asked for at once. Spawning them nearer: wizards on foot in the field could see them appear.

**Not changed.** The fight on foot after the crystal bursts (its second group already comes while two of the first stand), and the quiet before the burst, which is there for the crystal to be seen.
