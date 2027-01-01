---
status: proposed
date: 2027-01-01
topic: Enemies
---
# A fight that one spell solves isn't shown to the user

**Decision.** Before a new fight is offered to the user, the scripted wizard plays it twice: with all its spells (`player`), and with one attack only, the burst and the beam of Lightning, Arcane and Fire (`one`; it also keeps its plain ward, Haste, heal and Blink, but has no walls, glyphs, turrets or weapons). If `one` does as well, the fight is solved before it begins, and goes back to its builder. The four kinds of fight in rising steps (crowd, bows, knights, waves) stay in the list but are no longer offered as the next one.

**Why.** The user, after nine goes at those steps, seven of them with Blink's numbers changed (chat, 2026-12-31): "fundamentally the problem was that all of these just had fixed solvable strategies, so adding just more enemies didn't really help difficulty just made it more tedious." ... "The archers were the closest to becoming unsolvable, but those also involved a simple "exploitative" strategy to beat them".

Their replays show two such strategies:

- **One attack.** In six of the won fights, 54 of 62 attack spells were the same three runes: Lightning, Arcane and Fire.
- **A circle round the archers.** They ran four to five full circles. An archer aims 80 % of the way ahead of a walker, along a straight line, so somebody who keeps turning isn't there: about 65 of 825 arrows struck. Worked out on the same three paths, arrows aimed along the curve would have struck 123 to 133 times. Who sees that they no longer miss will move differently, so that is an upper guess.

**What the check says of the fights we have.** Eight tries each on the ordinary rules, 2026-12-31 (`node tools/wizard/run.mjs --skills player,one --fights ... --n 8`):

| Fights | Won with every spell | Won with one attack |
|---|---|---|
| Seven steps: crowd, bows and knights at 3 and 5, waves at 3 | 33 of 56 | 32 of 56 |
| Seven rated fights: two-stones, the-lane, on-his-feet, far-drum, three-calls, two-menders, hooks-in-front | 56 of 56 | 56 of 56 |

None of them asks for a second attack. Health lost is about the same too. No enemy in these fights resists an element, which is one reason.

**What it can't tell.** `player` is fitted to the user's habits. It shows that a fight allows one attack (and a fight that `one` fails may ask for a wall rather than a second attack), not that every player would play it so. It doesn't run circles either, so it can't find the plan that beat the archers. Passing the check doesn't make a fight fun.

**Tried.**
- Two more kinds at a constant thirty enemies, with more who can reach you or thorns closer around you. They were the same mistake with another number, so they were dropped before anybody rated them. In the first, the scripted wizard won as often at step 5 as at step 1.
- Scripted wizards that play a whole plan by rote, such as circling and bursting. They lost every fight the user had won by that plan, being far clumsier with it, so they can't judge one.

**Record.** `one` in `game/tools/wizard/mind.ts`; the steps: [the hardest fight a player can win](2026-12-31-find-the-edge-in-steps.md).
