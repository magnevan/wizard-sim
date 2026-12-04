# Arcane rings carrying an element, and what the charge does to them (2026-12-04)

**Question.** How does the Arcane nova show an element it carries (the Fire, Frost, Water, Lightning and Steam novas), and how does Arcane's charge raise the other element's intensity? Pillars 2 (a spell reads as what it's made of) and 3 (a partner sees a charged ring coming). Today each draws exactly as the plain element ring ([checklist](https://claude.ai/artifact/Kwh9yrDCTVmnXQRcHQ6vxT), Rings tab); the charge is drawn only in the lab (`?archold=`), since the sim holds no Area cast before rule set D.

**The user's frame.** "Generally I want to blend the effects, with the color of the added element. Arcanes special thing is that it can charge, so we need some way of increasing the intensity of the other elements."

## Directions

1. **Bigger and brighter** (closest to Magicka): the Arcane circle and shell in the element's colour; charge makes the element's ring larger, denser, brighter.
2. **The blasts' composition**: Arcane's sigil and wave with the element's own ring bursting out together (kept on the Arcane blasts, `geyser.ts`); charge scales the element's ring.
3. **The charge in the element's material**: the orbiting runes as embers, frost crystals, droplets or sparks; the streaks off the floor and the core in the element.
4. **Charge slides the blend from Arcane to the element** (a tap mostly Arcane, a full charge the element's own ring).
5. **The element's own rune ramp as the dial** (a full-charge Fire nova burns blue-white, as five Fire runes do).
6. **The element leaks onto the floor while charging**, showing where the ring will reach.
7. **Discrete charge levels** (after Monster Hunter's greatsword and Mega Man's charge shot): a flash at each level, one element wave a level on release.
8. **Leftovers scaled by charge** (scorch, frost, puddles), only if the sim leaves them.

## The user's answers

- **4 rejected:** "I don't feel like the blend should change. the player decided the blend when they picked runes." The blend is fixed by the runes; charge raises intensity only.
- **1, 2 and 3:** "seem fine".
- **6:** "could be ok flair, but it probably should only creep near you", so a small creep at the caster's feet, not a telegraph of the ring's full reach.
- Not answered yet: 5 (the rune ramp as the dial), 7 (stepped or smooth charge), 8 and what charge does in the rules (radius, damage, the element's status). 5 fits the frame (more of the element, the blend unchanged); 7 and 8 wait on rule set D.

## Where it goes

Recorded as a [design decision](../decisions/design/2026-12-04-arcane-carried-rings.md). The release (directions 1 and 2) can be built now on the blasts' code; the charge (3, 6) is built for the lab preview and plays in the game once the sim holds an Area cast.
