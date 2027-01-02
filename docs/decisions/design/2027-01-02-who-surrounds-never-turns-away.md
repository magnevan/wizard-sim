---
status: proposed
date: 2027-01-02
topic: Enemies
fights: [goblin, skeleton, cultist, dead knight, cult bruiser]
fights-line: Enemies who surround you no longer run off when you turn towards them
---
# Who surrounds you never runs away from you

**Decision.** With the trial rules in which enemies surround you (`hunt.block`, `hunt.big`), nobody runs further off from a wizard who walks.

- One whose place lies further from you than it stands now comes round you as near as it is, across your way.
- One of the front rank whom you outrun, which under Haste is all of them, comes straight at you: it would never reach its place.
- The second rank and the big ones keep to the first rule only, so that they stay spread out.
- When you stand still, nothing changes.

**Why.** The user (chat, 2027-01-02), after a goblin crowd with the trial: "If you run away from the enemies, and then slightly towards them, a bunch of the ones trying to surround me suddenly turned away as well". It made "Bones all round" "much easier than it should be" too.

Each of them runs to where its place beside you will be, and that place moves on ahead of you with your walk. When you turned towards those at your side, their places jumped out beyond them, and they ran off ahead of you. Only those nearly straight ahead were kept from it. In the user's own fight they were under Haste, at twice a walk.

**Measured.** The user's report played again with the same key presses (the world put back on its track at each stored moment): a goblin coming at them turned round 82 times before, 2 times after. A runner who flees for 1.3 s and then turns 60, 100 or 140 degrees for 0.7 s, without a spell (16 tries of 20 s each):

| | Share who run away after the turn | Blows in 10 s |
|---|---|---|
| 38 goblins, walking | 23 to 26 % before, 1 to 8 % after | 26 to 38 before, 31 to 45 after |
| 38 goblins, hasted | 31 to 55 % before, 2 to 21 % after | 10 to 22 before, 14 to 28 after |
| Goblins, skeletons, two bruisers and a knight, walking | 11 to 15 % before, 1 to 3 % after | 41 to 47 before, 45 to 49 after |
| The same, hasted | 21 to 34 % before, 1 to 4 % after | 19 to 22 before, 21 to 29 after |

Running circles without a spell, which this was not about, costs a little less in two of five fights: 2.5 health bars in 10 s instead of 2.9 in the goblin crowd at step 3, and 1.1 instead of 1.3 in crowd-open (ten tries each, the better of 6 and 9 u). In "Bones all round", "Two knights and their bows" and two-stones it is the same.

**Rejected.**
- *Only those ahead of you hold their ground:* those at your side still ran along with you, and after a slight turn they turned round nearly as often as before.
- *Everybody whose place is further off comes straight at you:* they end up in one ball behind you again, and a runner in circles lost less than half as much.
- *Straight at you for the big ones too:* they are always slower than you, so they no longer came from different sides.

**Record.** `send` in `game/packages/sim/src/roles.ts`; the test is in `game/packages/sim/test/hunt.test.ts`.
