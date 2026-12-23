# An agent plays the sergeant's four steps cold

2026-12-22. One question: does a new player see by themselves that the drum went wrong? The user had not ("It just read like a normal part of training"), which is why [the lesson was rebuilt](../decisions/design/2026-12-22-four-plain-steps.md). One fresh agent started at the first second of build `f4d24f7b`, told only "You have just started the game." It played 90 moves, just over 5 minutes, to the infirmary's well. Method: the `playtest` skill.

## The answer: yes

Asked "Tell me what happened in the yard, in order", it told of the blade, the Strike, the Sweep, then: "the machine turned purple, smoked and spun", a dummy "knocks the old man flat", "I run in through the danger ring and hold right mouse on the drum. It cracks", it "collapses", and the orderly runs to the old man. And: "I understood the cause and effect well: we overdid it, the machine broke, a man got hurt, his treatment emptied the lantern, so I go to the well."

| Asked | Said |
|---|---|
| Why were you in the yard? | The guard said the sergeant needed help at the main gate, then that she would teach them to defend themselves. |
| A crowd of goblins comes at you. What do you do? | Make a blade, let them close in, Sweep with Shift + left mouse: "When there's a lot of them round you, do this". Right click for single ones, hold it for tough ones, hop when a ring fills. |

**From the first step onto the floor to "That'll do.": 46 s of play** (116 to 162 s on the clock). It lost 34 health: 30 to the arms on two runs in, 4 to one maul blow.

![Four stills: the drum breaking, the drum stopped, the passage, the well](../reference/playtests/2026-12-22-sergeants-lesson.jpg)

1 and 2: the drum breaks and is stopped. 3 and 4 belong to the findings.

## What to fix

1. **The paved passage looks more like the way than the guard's dirt track** (still 3): about 25 s lost, down the stairs and back. [#604](https://github.com/magnevan/wizard-sim/issues/604)
2. **At the well, swinging in the leaves does nothing and says nothing** (still 4): six swings, no prompt on that side. [#605](https://github.com/magnevan/wizard-sim/issues/605)

Smaller, not filed:
- In the yard: the first Sweep took one goblin of the pair and nothing said why; they stepped between the two and it worked. They took the hop to go toward the cursor, as both earlier players did. They were unsure whether "we" hit it too hard meant them.
- After it: "main gate, over the bridge" after a talk about the well sounds like two errands, as before; the gold arrows settled it. "Two on the horn, and I come" sounded odd just after the horn had blown.
- They never learned what the orderly's green circle does: they stood in it for two seconds after the drum had stopped, when it no longer heals.

## What worked

- The break: "The lesson breaking into real danger. The red ring, the order and the cracking drum were all readable, and the collapse was satisfying."
- Purple on the drum was tied to the lamp in the court: "a repeated sign of trouble".
- The maul's filling disc, the sergeant's "That'll do.", and "You mend machines." "Mostly."

## How cold it was

It saw the folder name `wizard-sim` and a line calling the project "Magicka-inspired", nothing about the yard; but the questions at the end of its brief named a yard and a crowd of goblins, so it expected both. It was not told that anything breaks. It plays without sound, and time stops while it thinks, so it can't say whether the break is too quick to follow. A person still has to.
