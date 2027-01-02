---
status: accepted
date: 2027-01-02
topic: Balance and tuning
---
# The player draws the pressure they felt while their fight is shown again

**Decision.** After a rated fight, alone, its card asks "How much pressure were you under, from start to end?". The fight then plays again at its own speed, and the height of the mouse on the whole screen draws a line: none, some, a lot, too much. It waits for a click before it begins, and a click stops it again. While it is stopped you can go back 5 s or to any place on the line, or leave it there; what you draw again replaces that stretch, and the rest stays. The line is optional, can be drawn before the guess is seen or after, and goes out with the rating.

**Why.** [Pressure can be computed](../../explorations/2027-01-02-pressure-in-fights.md) from a fight's recording, but that is danger, and only the player can say if it is what they felt. A page with five old fights to draw was made first. The user: "I'm going to need to fight new fights to draw what i felt i think. Maybe we can build something into the challenge replay" (2027-01-02).

The builder's own calls, open to change:
- The whole screen's height is the scale, so that the eyes stay on the fight and not on the pad.
- There are no buttons while the line is drawn: the hand that reaches for one would draw a peak nobody felt.
- The line grows in the lower right corner, where no enemy comes from: at the top it hid the archers.
- Four words stand along it, so that "a lot" in one fight is "a lot" in the next.
- The computed curve isn't shown in the game: who has seen it draws towards it.
- It asks for pressure alone. Power, what you are about to do to them, is a second line to draw and a second time through the fight.

**Rejected.** Drawing during the fight: the hands are busy, and it would change how it is fought. A question every few seconds: it stops the replay again and again, and says nothing of what lies between.
