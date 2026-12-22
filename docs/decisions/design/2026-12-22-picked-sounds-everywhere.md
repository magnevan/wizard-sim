---
status: accepted
date: 2026-12-22
topic: Sound
---
# Every Life and Arcane cast is made of the picked sounds

**Decision.** The casts the Life and Arcane kits don't cover now build on the same clips the user picked, in place of the old wind chimes, warm chord, detuned saws and falling "pew":

| Part | Life | Arcane |
|---|---|---|
| Attack | Grace (bowed strings), at half level | the plasma rupture |
| What holds, or swells and fades | Canopy (leaves) over Current's soft air | the plasma roar and its tearing edge |
| Landing on something | Current's soft touch | the plasma rupture |
| A weapon's swing | the short bow of each heal | the plasma rupture |

That covers the cone of an imbued burst (the Healing palm), sprays, the heal-stone, boulders, charging, orbitals, glyphs, auras, wards, blinks, coated barriers, conjured weapons and every mix in which another element leads. A charge building, and a stone in flight, use only the first half of the held sound: the leaves, or the plasma roar. The pure beam, spring, ring, blast and nova keep their kits as they were ([record](2026-12-22-life-and-arcane-sounds.md)).

**Why.** Magne, while playing: "Are the placeholder sounds for life, arcane still in the game?", then "I think the life beam uses the new sound, and the full aoe, but not the arc".

**Trade-off.** Casts of one element sound more alike than if each had a sound of its own.

**Open.** The choice to reuse the picks was the coordinator's, to be judged in play. Any cast that feels wrong can get its own layer in the kit. Two old clips stay: Sigil's shimmer still has the detuned saws under it, and the graduation lanterns still use two of the wind chimes (issue #561).

**How.** `ELEMENTS.life` and `ELEMENTS.arcane` in `game/packages/client/src/audio/recipes.ts`.
