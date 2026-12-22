---
status: accepted
date: 2026-12-22
topic: Sim and determinism
---
# The well's knots all stand on the camera's side, two of them on the thick arms in front

**Context.** A cold player needed two and a half minutes at the infirmary's well ([#501](https://github.com/magnevan/wizard-sim/issues/501)). Two of its four knots stood behind it. The two thickest, most flowery vines, the arms lying out in front along the greenhouse's and the east tents' lines, were no targets at all.

**Decision.**
- The four knots are two at the foot of the cage in front and one on each arm (markers `vine-well-0` to `-3` in the infirmary's scene). Still four, so the work at the well is what it was.
- An arm falls with its own knot (`ARMS` in `sim/src/infirmary.ts`), as deep as the knot is cut. Its line stays dark until its turn comes after the well is free, so a line can now be clear and dark.
- After `INF.hint` s with a wizard at the well and no blow on a knot, an arrow on the ground points each wizard to the nearest knot left, and a second one hangs over the knot itself: on the ground alone, chevrons that lead past a cut arm's stump seem to end on it. The clock is in `w.inf.state`, so every screen agrees and a rollback keeps it; it stands while the yard's drill still holds the knots (`wellHeld`).

**Rejected.** Making the arms look dead instead: they are the first thing you see, and what draws the eye should be what you cut. Fading the well over a knot behind it: a rule for one spot, and the vines on the cage would fade with it.
