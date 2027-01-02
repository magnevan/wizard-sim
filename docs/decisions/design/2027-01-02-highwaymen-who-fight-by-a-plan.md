---
status: accepted
date: 2027-01-02
topic: Enemies
fights: [crossbowman, roper, door woman, fencer, captain, rope-across-the-road, behind-the-coach-door, the-captains-whistle, held-up-in-the-street]
fights-line: Highwaymen come in, a gang who fights by one shared plan at a time
---
# Highwaymen who fight by a plan

**Decision.** A new faction beside the goblins, the dead and the cult: human highwaymen, coachmen gone bad. What sets them apart is that they fight together. At any time the gang has at most one plan. Somebody stands still, points and shouts it; the others act on it a moment later, those further off later still; and it can be stopped and it can fail, which they say aloud.

**Why.** The user (chat, 2027-01-02) picked a new human faction from a list of four, picked the look on a card ("coachmen gone bad": top hats, layered capes, coach lanterns; the first paintings "look like pirates"), and then said what it should be about: "I'm interested in the faction that fights more cohesively. It'll be interesting to create an AI structure that allows for this in a believable way."

Believable here means that you can see it happen. A group whose every member simply knows what the others do looks like one machine, or like luck. So the plan goes through a person: one who can be seen, heard, and hit.

**The five.**

| Who | What they ask of you |
|---|---|
| Crossbowman | Stands all round you with the others, as far apart as they can be, so that no one wall stops them all |
| Roper | Works in twos, with a rope across your way. At a walk you stumble on it, at a run you fall. Hurt, stun or floor either and it drops; a Blink goes past it |
| Door woman | Carries a coach's door and covers a crossbowman with it, or walks at you with the others behind her. It breaks, by Fire soonest |
| Fencer | Steps aside from a shot or beam that comes straight at him, and lunges. After either he is open for a while |
| Captain | Calls the plans, and whistles. When he falls the others run, and in a fight with highwaymen only, the groups still to come stay away |

**The plans.**

- **The rope:** the crossbows and fencers come from one side, and drive you to where two ropers wait on the other.
- **The door:** she walks at you with the crossbows behind her, and once she is near they step out and shoot together.
- **All together:** the crossbows hold their shots until all are ready. Only the captain calls it, or it comes of the door.
- **The whistle:** they all come at once for a few seconds, and the crossbows shoot without a wait. Only the captain has one.
- **Get in there:** you are floored or held, and whoever is near goes for you. Nobody has to stand and point for this one.

**What you can do about it.** Floor, stun or freeze the one who calls before the word is out, and there is no plan. Break what it needs (a roper, the door), or make them drop the rope twice, and it fails: they stand at a loss for a moment, and the next isn't the same again. Beat the captain and it is over.

**The trade-off.** One plan at a time leaves some of them doing less than they could. Two at once would be harder, and nobody could tell them apart. Nobody is grabbed for long either: the rope holds a walker for 0.3 s and floors a runner for 0.7 s, since the user finds having your body taken over tiring "if it happens too much" (doc comment, 2026-12-31).

**Rejected.**
- *Each does their own clever thing:* the first version. Every one of them was new, and together they were five enemies in the same field.
- *A plan that nobody calls:* it looks like luck, and there is nothing to break.
- *A rope that is given up at the first hit:* nearly every plan with it was over within three seconds of the call, and a gang whose plans never work doesn't look clever. Now they take it up again once, and run it at you when you turn away from it.
- *Pirates in tricorns, and two more looks:* the user picked the coachmen.

**Measured** (scripted wizard, rules of New combat, 6 tries a fight). At the user's level it wins 18 of 24 and loses a health bar in about 70 s: 6 of 6 in "A rope across the road", 5 behind the door, 4 in the street, 3 against the captain. The expert won 24 of 24 before the rope was made more stubborn.

**Since.** Plans use the ground, turn and end in flight: [plans that fit the ground](2027-01-02-plans-that-fit-the-ground.md).

**Record.** How it is built: [a gang with one plan](../code/2027-01-02-a-gang-with-one-plan.md). The looks are in `docs/reference/highwaymen/`, the fights in `game/packages/sim/src/challenges/gang-1.ts`.
