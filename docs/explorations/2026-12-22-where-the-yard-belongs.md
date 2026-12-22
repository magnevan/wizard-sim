# Where the drill yard belongs

Three rounds of proposals and attacks by fresh agents, 2026-12-22, after the user asked for a shorter walk to the infirmary and then found a drill inside the dry cistern "really random". Decided: [the guards' yard by the main gate](../decisions/design/2026-12-22-guards-yard-by-the-main-gate.md).

Times are path-finding on the built map at 4.2 u/s. Positions are in sheet coordinates (sim = sheet + (−63, +67)).

## What was tried

| Place | Spawn to it | It to the infirmary | Why not |
|---|---|---|---|
| The old yard | 29 s | 109 s | The walk the user wanted shorter |
| The dry cistern (165, −104) | 60 s by the gate | 55 s | A drill in failing waterworks; not seen from the gate; its drum is off the screen from the road |
| A guards' yard on the cistern's site, Water in the old pit | 55 s | 56 s | Also unseen from the gate; Water needs an invented spring and a pump house |
| A full swap, with a 300 u channel to the old pit | 60 s | 54 s | Takes 156 s out of the walks around Water, which are meant to be long; loses the gorge exit |
| **The guards' yard by the gate** | **45 s** | **62 s** | **Chosen** |

## The place

![Coming out of the main gate](../reference/first-stage/guards-yard-gate.jpg)
![On the yard's steps](../reference/first-stage/guards-yard-steps.jpg)
![The map with walking times](../reference/first-stage/guards-yard-map.jpg)

Paintings over real game-camera frames. The guardhouse is long and low, not eight-sided as the second one has it.

- **Floor:** round, packed earth, radius 14, sunk 0.5 m, centre and drum at (116, −72). A low wall on the west, north and east. Three steps down from the road, centred on (116, −58), outside the 14 u so nobody flickers in and out of the floor on them.
- **Guardhouse:** on the west side, x 91 to 100, y −84 to −64, clear of the gate's lodge. Its weapon racks are nearly empty.
- **Banner** by the steps, at about (107, −58), tall enough to see from the gate.
- **From the gate** you see the steps, the near floor and a soldier at work. The drum enters the picture about two seconds later.
- **The grove** there today goes, and is planted again behind the guardhouse.
- **The hedge** closes the lawn between the great hall and the yard, with a gate for the gorge path at (57, −80).

## What it changes in the story

Who sends you, the straw on the road and the test itself have since changed: [the opening made clear](2026-12-22-opening-made-clear.md) wins.

- **Why you go.** Something got through this morning and most of the guard is on the wall. The court's master sends you to the gate because the sergeant is short of hands, and she wants to see what you can do first. An escort for the postings was dropped: the postings haven't been read out yet.
- **The healer** is the infirmary's orderly, there for the wounded who come in from the wall. Her lamp was filled at the Life well. It dims in the break and goes out with the last crack, and she can't refill it: the well is choked. She asks you to come, so she replaces the runner.
- **On the way there,** straw goblins have fallen off a cart along the balcony. You can cut them with the new blade, and they lead to the yard.
- **The armillary's second of silence** comes right after the drum stops. The lamps by the gate go out with it, and the soldiers turn and look toward the courtyard.
- **The old yard** is where students test their machines. Dead bench machines are piled at its shut gate.

## To mind while building

- The sergeant's ground is 14 u, with no collision. Here that is wall and steps: keep her within about 12.5 u.
- The drum counts every seat in play. In the one world it has to count only wizards near the yard, and leave everyone else's blade alone.
- The floor grazes the cistern road's west edge.

## As built (2026-12-22)

In the game's camera: [at the main gate](../reference/first-stage/guards-yard-built-gate.jpg), [at the steps](../reference/first-stage/guards-yard-built-steps.jpg) and [on the floor](../reference/first-stage/guards-yard-built-floor.jpg). The drum, its straw goblins and the sergeant were grey stand-ins in these pictures; they got their models the same day ([why they move as they do](../decisions/code/2026-12-22-maul-led-moves.md)). The banner stands east of the steps, not west as painted: the gate's lodge hid it there, and nearer the steps it covered the fight.
