---
status: accepted
date: 2027-01-02
topic: Enemies
fights: [guard-post]
fights-line: The guard post's doors stand shut from the start, and you walk back through them one way, instead of barring them
---
# A door you walk back through, one way

**Decision.** The guard post's two inner doors stand shut from the start. A wizard walks through one by just walking, and only inward: once the enemies are coming there is no way out again until the door is broken. Enemies, Blinks and every spell stop at it. Brutes break it in a few blows, and small enemies slowly. While you make ready you may walk both ways. Arrows on the floor and a sign over the next door show the way; they turn gold, and a line says so, when you are losing the room you stand in. Rules and numbers: `GUARD_POST` in `packages/sim/src/post.ts`.

**Why.** The user played the first version, where you shut a door by standing at its bar with the doorway empty: "I don't even understand what the door mechanic is intended for. I didn't close any doors. Usually I just lost my position and got boxed in somewhere", and "The door close mechanic feels awkward, I think it would have to be something closed that you could just retreat through". Later: "it could be one way". Falling back stays the heart of the fight, since they then won it by "stepping back to recover".

Measured, the bar could hardly have worked when it was needed. With one brute behind you the door shut after 2.4 s. With five goblins less than about 8 u behind, either all five came in with you or it never shut.

**An enemy at your heels** stays outside: the door is a wall to everybody but you, and you slide through it faster than you walk. So there is nothing to win or wait for first.

**No slipping back and forth.** One way settles it: each door can save you once. A Retreat or a blow doesn't carry you back out either. What's left is hiding, which has to lose. Each door is now a good deal frailer than the barred one.

| Plan (scripts, which prepare nothing) | The bars | The doors you walk through |
| --- | --- | --- |
| Behind both doors, and nothing else | Beaten at 75 s | First door gone at 17 s, second at 30 s, beaten at 43 s |
| The player's level, holding the gate hall | Won 4 of 24 | Won 6 of 24 |
| The same, holding the bell room | Won 2 of 24 | Won 5 of 24 |
| The same, falling back | Won 3 of 16 | Won 7 of 24 |

So it is about as hard as it was, perhaps a little easier. 24 tries don't tell the three plans apart.

**Rejected.**
- A door that can be shot through: "probably an auto win, because you can kill everything until the brute".
- A door you can walk through both ways: stepping out, hitting and stepping in again would be free.
- Keeping the bars beside it: a second rule for the same door. The live game master's made rooms still have doors you bar.

**Open.** In co-op a friend who is left outside can still walk in, since the door lets every wizard through. But one who goes down outside can't be reached from the inside, by foot or by spell, until the door is broken.

**Record.** The fight as a whole: [A guard post held room by room](2027-01-01-a-guard-post-held-room-by-room.md).
