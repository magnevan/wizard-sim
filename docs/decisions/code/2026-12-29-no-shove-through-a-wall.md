---
status: accepted
date: 2026-12-29
topic: Sim and determinism
fights: [rocks]
---
# A crowd can't shove anybody through a wall

A wall pushes a body out on the side its middle is on (`collideWalls`). Bodies push each other apart just before that, one pair after another, and two or three heavy ones on top of a wizard move him over 0.7 u in one tick. That is as far as he stands from the wall he is pressed against, so his middle was past it and the wall put him out on the far side: inside the rock, with no way back.

- `collide` now notes where everyone stood before the pushing. Whoever was pushed across the line of a wall that stops them is put back there, and the wall then does what it always did.
- Only the pushing is undone, and only for whoever crossed. The golden and the mode hashes didn't move.
- It asks for the walls along the push (`terrainAlong`), the cast ones among them, and only for bodies that were pushed.
- Rejected: pushing apart in smaller steps with the walls between them (every fight against a wall would play differently, and it costs more passes).
- Not covered: a blow or a leap that carries somebody through a wall by their own speed. It would take over 40 u a second; whether several blows at once can reach that wasn't looked into.
