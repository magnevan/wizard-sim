---
status: proposed
supersedes: design/2027-01-01-chase-cut-off-hold-back
date: 2027-01-01
topic: Enemies
---
# Small ones surround you before they close in, as a trial

**Decision.** For the user to try, off in the normal game: two trial rules in the fights room, in place of the two of [the version before](2027-01-01-chase-cut-off-hold-back.md).

- **Small ones surround you** (`hunt.block` at 12). Goblins, skeletons, cultists, shades and wolves who are after one wizard make two ranks.
  1. *The front rank*, the twelve nearest, gets all the way round you first. Those who stand where they are needed come straight at you; the others run round, 5 u off (`hunt.wide`), ahead of where your walk takes you. Once no way out is wider than 126 degrees (`hunt.shut`) they close in from all sides together.
  2. *The second rank*, the rest, makes a ring 8 to 10 u off (`hunt.back`), out of reach of the blast that hits the first.
  - Stand still, and six go in at once while the others keep the ring.
- **Rock counts as closed.** They spread over the ways that are open to you, so nobody guards a boulder. One with a boulder in its way goes round it, and behind a long wall they come round its end or through the gap, as they do today.
- **Everyone surrounds you**: that, and [archers who surround you](2027-01-01-threats-from-more-than-one-side.md).

**Why.** The user (chat, 2027-01-01), on recordings of the version before: "It feels like they don't really do a good job of cutting him off, I don't see success in either of the clips. A ton of goblins look more idle in a big lump." And: "A big group of semi-intelligent creatures would be able to basically cut off all means of escape. Goblins are not the smartest, but it's better to start smart then cut back". He asked to "iterate faster with like geometric shapes" instead of clips, so this was made on a page with dots (`game/tools/chase`). On it: "This looks about right. How would it work with more obstacles in the way?"

**A runner who looks for gaps** (`game/tools/chase/try.mjs`, ten runs of 20 s each). Blows landed in 10 s, today and with the rule:

| | Open field | Boulders | Walls |
|---|---|---|---|
| 16 goblins from one side | 16, 27 | 12, 27 | 9, 25 |
| 40 from one side | 21, 37 | 20, 36 | 16, 35 |
| 16 from all round | 12, 34 | 9, 32 | 15, 31 |

Of 40, one blast of 3.5 u reaches at most 32 to 35 % at once, against 50 to 54 % today.

**Running circles without a spell in made fights** (`game/tools/wizard/circle.mjs`, three tries at 6 and 9 u). Health bars lost in 10 s at the better of the two, and the share of the time when all enemies were on one side:

| | Today | With the rule |
|---|---|---|
| The goblin crowd at step 3 | 0.35, 34 % | 2.99, 10 % |
| crowd-open | 0.22, 95 % | 1.32, 30 % |
| gang-open | 0.31, 100 % | 0.41, 70 % |
| Bones all round | 0.82, 92 % | 1.55, 38 % |
| Two knights and their bows | 0.58, 86 % | 1.13, 63 % |
| The waves at step 3 | 0.72, 62 % | 0.83, 28 % |

**With spells** the scripted wizard at the user's level won 69 of 96 tries at these fights, against 82 by today's rules. The goblin crowd at step 3 makes up more than half of that: 4 of 16 against 12 of 16.

**Known weak spot.** Behind a long wall some bunch up against it before they go round.

**Rejected.**
- *Four who cut off, six who chase, the rest wait* (the version before): one or two in the way don't stop anybody, and the rest looked idle.
- *A road block across your way:* you walk round it.
- *Everybody to the spot where they reach you soonest:* they end up in one ball again.
- *Places that ignore rock:* on the boulder field the runner took a little less, and more of them stood where one blast would catch them.
- *Going round a wall by feeling along it:* more blows, but a whole rank pressed against the wall's far side.

**Record.** `game/packages/sim/src/roles.ts`, called from `planFan` (`fan.ts`); `small-surround` and `all-surround` in `game/packages/client/src/trial-rules.ts`.
