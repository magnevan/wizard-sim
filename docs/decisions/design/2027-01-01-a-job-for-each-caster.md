---
status: accepted
date: 2027-01-01
topic: Enemies
---
# Each enemy caster gets one clear job, seen from across the field

**Decision.** The user tried it on [a page of dots](../../../game/tools/casters/README.md) and picked all five to be built into New combat (card, 2027-01-01). Goblin shamans and cult priests have an element, and each element asks one thing of you; a necromancer has a job of his own:

| Caster | What he does | What it takes from you | Your answer |
|---|---|---|---|
| Fire | a wall of fire across the way you run | running on | turn, Blink over it, put it out |
| Frost | a freezing cloud that creeps after you | standing still | lead it away |
| Mender | a beam on the big ones only | wearing down a big one slowly | go for him, or step into the beam |
| Glass | a wide pane that advances before the archers | shooting from afar | get round it, or break it |
| Necromancer | calls the fallen back up while he stands | time | push through to him |

They run to keep up with the fight, which none of them does today. Built, with what it came to: [the five jobs in New combat](2027-01-01-casters-in-new-combat.md).

**Why.** The user: "casters, I don't feel they do very much right now. It's kind of hard to tell what they do or if they have much impact" (chat, 2026-12-31). Measured on 2027-01-01, a scripted wizard at the user's level, 8 fights a group, by the New combat rules:

- **Priests and ordinary necromancers never cast their element** ([issue 1265](https://github.com/magnevan/wizard-sim/issues/1265)); only the roads' warded necromancers do, by rules of their own (`trip.ts`). The others throw bolts on the roads, and in the fights room one with an element does nothing at all: two priests with Fire stood there for 40 s each.
- **Shamans cast, and it hardly matters.** Two with Fire cost 0.14 health bars in a fight of 66 s, burns included, two with Cold nothing, two archers in their place 0.15 (and the fight itself cost 0.51 bars with the archers, 0.37 with Fire and 0.35 with neither).
- **A mender does change a fight:** two gave back 746 health and made it 99 s long instead of 60.
- **They walk at 2 to 2.4 u/s and have no run**, while the wizard walks 5.5, so whoever moves leaves them behind.

**Trade-offs.** Fire and Frost together ask for opposite things, which is the point, and could be too much beside enemies who already surround you. Five jobs are five things to learn, so each should first be met alone.

**Rejected.**
- *Only letting priests cast what shamans cast*: those spells barely matter, so it would mend the bug and not the complaint.
- *Enemies who shrug off an element*: the user chose to change the fights and not the spells.
- *Freezing or holding the wizard*: being held wears out quickly, by the user's word on grabbers.

**Record.** `game/tools/casters/`. The necromancer's call is the `bones` rule of the rated fights (`game/packages/sim/src/twists.ts`).
