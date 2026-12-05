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

## Concept sheets, round 1 (`combo-21`)

Five Codex sheets (`docs/reference/spell-concepts/arcane-rings/`), three blends of the release and the charge each. Codex's own blend won on all five: Arcane's circle built of the element, magenta only at the glyph nodes. The user: "These look quite good. A few notes: 1. We introduce glyphs on the ground to the arcane nova. Then when we add elements those elements can be represented in the glyph design 2. The pictures show the nova not centered on the character which is wrong. 3. The pictures may be showing the arc view as being a circle, just not on the character. This is wrong, it should be an arc of the ring". The "arc" is the burst (Shift+LMB aimed away: a fan of the ring's power toward the cursor, `docs/current-state.md`). So round 2: a sheet of floor glyphs for Arcane's own nova, and the five element sheets again with the element in the glyph design, the nova centred on the caster and the burst as an arc of the ring.

## Concept sheets, round 2 (`combo-22`)

Six sheets: Arcane's own floor glyphs, and the five elements with the element in the glyph design. All six centre the nova on the caster and draw the burst as an arc of the ring. Codex's pick for Arcane: a ring of chunky diamond cartouches between two rings (each glyph a separate shape an element can redraw). Elements: Fire as flame sigils in diamonds on the geometric circle, Cold as a great snowflake in rime rings, Water as foam crescents, Steam as steam curls (faint on pale paving), Lightning as forked spokes, right in shape but drawn magenta-pink instead of lavender. The element sheets were made alongside Arcane's, so they follow round 1's geometric circle; they get redrawn on Arcane's chosen glyphs if those differ.

## Where it goes

Recorded as a [design decision](../decisions/design/2026-12-04-arcane-carried-rings.md). The release (directions 1 and 2) can be built now on the blasts' code; the charge (3, 6) is built for the lab preview and plays in the game once the sim holds an Area cast.
