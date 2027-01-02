---
status: proposed
date: 2027-01-02
topic: Enemies
fights: [shade]
fights-line: Shades are smoke until they stand up beside you
---
# The shades turn running against you

**Decision.** The user asked for the shades to become real enemies instead of a trick with lamps (chat, 2027-01-02). They are now a faction of three, each of which takes away a part of running. They fight so in the fights to rate and in [the dark town](2027-01-02-the-dark-town-is-a-fight.md).

| Who | What it does | What it takes from you | Your answer |
|---|---|---|---|
| Shade | goes as low smoke, which spells find little of; stands up where you are running to, strikes, and stays solid for a moment | running on, and picking them off from afar | turn back as it rises, then hit it |
| Follower | walks in your own footsteps, one behind the other; goes under where you blinked and comes up where you landed | the circle you came by, and Blink as a way out | run a line and burn it behind you |
| Tall shade | lays a long arm over the ground and sweeps it round, from the side you are running to | the way round | step in close, where the arm goes by, or get behind a wall |

Hurt, each of them [slips away once](2027-01-02-hurt-shades-slip-away.md).

**Why.** The user on the shades: "those are not really fights. They're really based on a gimmick, and you can easily defeat at least the ones in the random general town by just kind of teleporting between lights and placing a fire" (2026-12-31). On fights in general: what won them was movement, and running circles beats more goblins just as well. Shades are shadows, so they can be where a body couldn't: beside you, behind you, under you.

**What it came to** (scripted wizards, 2027-01-02):

- One who never casts and only runs circles loses 0.5 to 0.6 health bars in 10 s in the four fights of the [first round](../../../game/packages/sim/src/challenges/shades-1.ts). The fights that the user found dull cost 0.3 to 0.45, the fun ones 0.6 to 1.
- On the [page with dots](../../../game/tools/shades/README.md), all three kinds together: one who reads them won 12 of 12, one who circles 5, one who stands still none.
- The one at the user's level won the three kinds alone 8 of 8 each, and the three together 6 of 8.

**Trade-offs.** Three things to learn, so each has a fight alone first. A shade that is smoke shrugs off most of a spell, which could feel like a wasted cast: it still loses 30 %, a burn it caught while solid goes on in full, and the smoke lies low, with only its eyes sharp, so the two states look different. At most two stand up at one wizard at a time, which makes a big pack long rather than deadly.

**The warning is longer everywhere:** a shade's wind-up went from 0.55 to 0.75 s, also for the older shades who stay on the roads.

**Rejected.**
- *Lamps that hurt or stop them*: the trick the user wanted gone. In the town light is an edge, not the way to win.
- *Smoke that nothing hurts*: waiting for them would be the only thing to do.
- *Shades that hold you*: the user finds being held wears out quickly.
