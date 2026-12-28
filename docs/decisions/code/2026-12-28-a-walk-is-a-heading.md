---
status: accepted
date: 2026-12-28
topic: Netcode
---
# While you only walk or stand, your input carries a heading, not the exact cursor

**Context.** A friend's page guesses our next inputs, and every wrong guess is replayed. A mouse player walks towards the cursor, so walking and aim say the same thing twice, exactly: the view follows the wizard with a lag, the ground slides under a still hand, and the aim changes a little on most ticks. Nothing uses that exactness while no button is down.

**Decision.** `client/src/input.ts` `sample()` sends the nearest of 128 headings (2.8 degrees apart), as the walk and as an aim 4 u out, while the player only walks or stands. With the cursor on a body the aim is the way to its feet, as the exact aim is, and the walk still goes to the ground under the cursor. The exact cursor goes out, as before, on every tick with a button or a rune's key (a second press of Sigil or Shield dismisses what the cursor is on), for 12 ticks after the last button, and while a cast, a blow, a block, a Special, a fixture or one of Survive's echoes is under way.

**Why there.** The page's own world runs the rounded input too, so nobody's position drifts apart. Rounding on the receiving side would have.

**Measured.** With scripted mouse players at about 100 ms round trip (`walk-headings.test.ts`), wrong guesses fell from 45 to 10 % with a turn every 1.5 s, and from 35 to 8 % with one every 4 s. Real hands move more. Four F9 reports hold 36 minutes of recorded play without the idle stretches; run over simulated links, by a model of the guessing and not the session's own code (wrong guesses, and ticks replayed a second):

| Round trip, uneven | Exact cursor | 128 headings |
|---|---|---|
| 100 ms, 1 % lost | 63 %, 36 | 31 %, 18 |
| 200 ms, 1 % lost | 69 %, 75 | 36 %, 41 |
| 400 ms, 15 % lost | 73 %, 116 | 42 %, 69 |

**Rejected.**
- Working out the walk from the guessed aim on the receiving side: more wrong guesses, not fewer.
- A dead zone for a shaky hand while casting: 67 % wrong now, 63 % with 4 px and 55 % with 8, for a less exact aim.

**Consequences.** Your own wizard walks and faces in steps of 2.8 degrees; over 10 u that is at most 0.25 u off the cursor's line, and the walk corrects itself as it goes. A new use of the aim with no button down must be added to `aimInUse`. Gamepads send what they did. Playing alone sends the same headings, though it has nobody to guess: one rule for the mouse, and F9 reports from solo play show what a match would.
