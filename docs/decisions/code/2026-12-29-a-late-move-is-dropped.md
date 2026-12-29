---
status: accepted
date: 2026-12-29
topic: Netcode
---
# A game master's move that comes too late isn't made

**Context.** The dev server gives a page 8 s to answer. A page that is building a land doesn't answer in that time, but the question waited in it, and the move was made on the next land after the game master had been told that nothing had answered ([issue 1136](https://github.com/magnevan/wizard-sim/issues/1136)). In a match, moves on the stops numbered 32 and up also reached another stop: a cheat's argument travels in one byte, and these need nine bits.

**Decision.** The question carries when it is too late (`until`, 4 s; the rest of the 8 is for a match, where a move can take 3 s to be made). `GmLink` refuses a move after that, and answers for one that was on its way when another land began. A game master's cheat sends what doesn't fit in the byte in the three bits that name a seat for other cheats, which these don't use (`cheatInput`, `cheatIn`).

**Rejected.** A wider argument for every cheat: it changes the input's size on the wire for the sake of one kind. Fewer stops: they are the content.
