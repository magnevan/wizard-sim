---
status: accepted
date: 2027-01-02
topic: Sim and determinism
fights: [rocks]
fights-line: A hard blow no longer throws anybody through a wall
---
# No blow throws anybody through a wall

A wall pushes a body out on the side its middle is on (`collideWalls`), and [a crowd's pushing](2026-12-29-no-shove-through-a-wall.md) was already undone when it put somebody past one. Blows were not: in the flooded cistern 9 of 32 goes of a scripted wizard never ended, because a dead knight had knocked them out of the hall. Two ways led through:

- **By speed.** Two blows at once carry a body more than 0.7 u in a tick (42 u a second), which is as far as it stands from the wall it leans on. `holdAtWall` now looks after each body's own move: one that went 0.6 u or more and crossed a wall that stops it is put back. Slower ones can't get past, so nothing is asked for them.
- **By a corner.** With two walls close together, the first pushed a body over the line of the second, which then put it out on the far side. That needs no speed beyond an ordinary blow. When more than one wall pushed a body and it ended across one, it goes back to where it stood before it moved that tick. To where it was after the move isn't enough: from there, so near the line, the next step crosses it. Only walls that were cast or laid for a fight count here: the land's own banks overlap in places, and somebody climbing out of the harbor has to be pushed across one.

Measured in the cistern: 560 knocks of 20 to 60 u a second from seven spots beside its walls at 45 u a second and up sent somebody out from every one of the seven spots before, and from none after.

Rejected: moving in smaller steps (every fight beside a wall would play differently, and it costs more passes), and thicker walls (the same for every doorway).
