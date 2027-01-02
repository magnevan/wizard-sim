---
status: accepted
date: 2027-01-02
topic: Visuals and deaths
---
# Spells light the ground at night

**Decision.** Magne, 2027-01-02: "when I change the time to nighttime, the lighting looks quite bad. It didn't seem like my spells shed any light, so everything was just super dark in the wild." From nightfall on, a spell's light is seven times as strong and reaches 2.6 times as far as by day, and a beam throws light along its whole length (`NIGHT_LIGHT` in `view3d/fx/lights.ts`). By day and at dusk nothing changes; under a roof see [moving light indoors](2027-01-02-moving-light-indoors.md). How dark the night itself is stays as it was: [the wizards carry a light](2027-01-02-wizards-carry-a-light-by-night.md) instead.

**What was wrong.** The lights were there, but two things hid them:

- They were set for the day, where they only tint the ground beside a spell. Against the night they were too weak and too short to see on grass.
- The shade of clouds and leaves, and the shade on a side turned from the sun, dimmed all direct light on the ground and on bodies, a spell's too. They now dim the sun alone (`keepPoints` in `world/dark-lights.ts`), also by day, where the difference is small.

**Details that made it read.** The light comes from a little higher above the ground, falls off more slowly, and is mixed a little with white, since green grass throws back almost nothing of a pure red or violet light. More white or more strength drowned the spell itself: a flamethrower became a pale floodlight with no edge.

**Lamps and other lights of the world** are set for their own hour and stay as they were. When more than eight lights are asked for, they are chosen by their strength by day, so spells don't push a lamp out at night that they wouldn't by day.

**Cost.** The same eight lights as before: no light is added. Each covers more of the screen at night, which has not been timed.
