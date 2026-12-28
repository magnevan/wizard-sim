---
status: proposed
date: 2026-12-28
topic: Balance and tuning
---
# One fight in three lengths, to feel how runes run out

**Decision.** A test room, "One fight, three lengths" (`#lengths`), plays the goblins' toll gate as a short, a standard and a long fight, with rune regen at 0.5 a second. The fights on the roads are unchanged. (The regen everywhere but in the opening became [0.5 as well](2026-12-28-half-a-rune-a-second.md) later the same day.) What the room proposes, for the user to judge by playing it:

- A fight's size is counted in full sets of runes. A wizard on the roads starts with seven, one of each element. The short fight is about one set, the standard two to three, the long four to five.
- Longer fights are hard through **overlap**: the next group comes when three of the one before are left. A pause long enough to refill (about 14 s at 0.5) makes each group a short fight of its own.
- The short fight can't be hard by using runes up, so it closes the road behind you instead.
- A longer fight has more enemies, not tougher ones, and the long one has something to reach: the war drum that calls still more.
- Each friend makes a group 60% bigger, so four wizards meet nearly three times the health one does.

Numbers: `LENGTHS` in `game/packages/sim/src/config.ts`; who comes in each: `FIGHTS` in `game/packages/sim/src/lengths.ts`.

**Why.** Magne, 2026-12-28: "in our game you start with effectively 7 runes of power before you have to dip into regen. This means that you have quite a bit of burst in short encounters, and you'll struggle more in longer. We should consider this." In eight of the user's fights replayed from reports, at regen 0.5, there were never fewer than 3.6 runes left, so most fights end inside the first set. A scripted wizard loses about 30 health in the short fight, 230 in the standard and 500 in the long. It is no measure of how hard they are for a person, only that length now costs something.

**Rejected.**
- Waves on a clock: a quick party meets pauses and a slow one is buried.
- The next group once the last is beaten: the same enemies in waves 20 s apart cost the scripted wizard a quarter of what they do together.
- Changing the roads' own fights first: how long a fight should be is felt, so it is played before it is decided.
- A smaller map of its own: the road's gate is drawn already, so the room is that road with other starts.

**Record.** The analysis: [Balancing short and long fights](https://claude.ai/artifact/GrCzgwebmzmyDpgzduSsUQ).
