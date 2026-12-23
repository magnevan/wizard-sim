# An agent plays the battery's new ending cold

2026-12-23. Three questions from [the plan for the ending](../decisions/design/2026-12-22-crystal-bursts.md): when did you get Fire, what did you mend and why, and where are you going? One fresh agent played from `?at=battery` on build `9e12f335`: 82 moves, 216 s of play, to the line that says the opening ends. Method: the `playtest` skill.

## The answers

| Asked | Said |
|---|---|
| Every new ability, and when | The turret's fire, one move at a time from its signs. Then "Fire rune, my own: noticed from the rune circle, the sign and the flame on F". |
| What you repaired, and why | "The crystal, because the Sergeant said it runs the battery and the wall. Both came back." |
| Where you were heading, and why | "At the dead lamp past the bridge, heading for the dark well", because the sergeant sent them before the goblins found the hole. |

They were never stuck. Not clear to them: whether the dark pylon is "the well" itself.

![Four stills: the lotus out of Fire, Fire landing behind the crystal, the speech box on the crystal, stripes on the grass](../reference/playtests/2026-12-23-battery-end.jpg)

## What to fix

1. **A wizard alone was put down straight behind the crystal's frame**, so Fire landed on somebody half hidden (still 2: "I can hardly see my own big moment"). Fixed in the same pull request: nobody lands due north of it.
2. **The sergeant's words lay over the crystal** (still 3): "for a moment it looked as if the crystal was talking". Fixed: words keep off it, and she walks up beside it before she speaks of it.
3. **An empty lotus takes an order and fires it seconds later** (still 1): it looked like a misfire. [#620](https://github.com/magnevan/wizard-sim/issues/620)
4. **Stripes over the grass by the last pylon**, in one picture only (still 4). [#621](https://github.com/magnevan/wizard-sim/issues/621)

Smaller, not filed:
- "You've learned to channel fire" comes back during the fight, long after they had used it.
- One archer left over was the hardest enemy on foot: 23 health an arrow, and it backs off. For [#493](https://github.com/magnevan/wizard-sim/issues/493), which waits for a person's hands.
- Their flame burned the guard who leads west, who ran into it.
- Getting into the first lotus took three tries at finding the ring to stand on.

## What didn't hold

"The collapse has no visible cause." The burst fell between two of their pictures: one shows the view turned to the whole crystal, the next is 0.6 s after it. A person sees it. They had no sound either.

## What worked

- **The best moment: "the crystal's pieces drawing together as I heat them, then channels and wall lighting up. I understood what I'd fixed and why."**
- The turret's moves turning out to be theirs on foot: "a very neat way to teach".
- The sergeant turning up in person, and the bridge as a rest with the guard for company.

## How cold it was

It knew the words spoken up to the infirmary and that the Life well had given a rune, so it half expected the crystal to do the same. It saw the project's folder name and a line calling it "Magicka-inspired". Time stops while it thinks, so it can't judge the fight.
