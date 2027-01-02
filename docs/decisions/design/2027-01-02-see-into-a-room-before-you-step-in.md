---
status: accepted
date: 2027-01-02
topic: Rooms, Survive, death
---
# You see into a room before you step into it

**Decision.** Magne, 2027-01-02, after playing the barrow: "fog of war was also a little weird, where I'd just walk into the darkness before a room was revealed." He left the how to Claude. Indoors a dark room comes out of the dark as soon as a wizard within 9 u has a clear line into it, with everybody who is in it. Walls and shut doors stop the look (`seesInto` in `sim/src/indoors.ts`, so any indoor place can use it; the distance is `BARROW.looks`).

- **Those inside wait.** They stand where they are until a wizard comes in, comes near or hurts one of them. So stopping in the doorway to look is safe, and the first move is yours.
- **You can start a fight from the doorway.** A hit from outside wakes the room, and its dead come out to you. Before, nobody was there to hit. This is the price of showing who waits; in the hall, its closing door and the dead in its walls still come only once everybody is inside.
- **Starting over** goes by the rooms you have been in, not by those you have only looked into.

It changes one line of [the barrow's record](2026-12-28-a-barrow-in-plain-blocks.md), "a room is dark and empty until somebody comes in". The rest of that record stands.

**Rejected.** Showing only the strip of floor that the line of sight covers: it is truer, but it moves with every step and hides enemies behind door frames, which is hard to read from above in a fight. Showing every room from the start: nothing is left to find, and the place reads as a floor plan.
