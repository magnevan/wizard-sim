---
status: accepted
date: 2026-12-04
topic: Spell grammar and elements
---
# Arcane rings carrying an element: a fixed blend in the element's colour; charge raises intensity only

**Decision.** An Arcane nova carrying an element blends the two: Arcane's discrete shockwave in the element's colour with the element's own ring. The blend is set by the runes and never changes with charge. Charge makes the element stronger: a bigger, denser, brighter release; while charging, the orbiting runes, streaks and core are drawn in the element's material; a little of the element may creep over the floor at the caster's feet as flair, not out to the ring's reach.

**Why.** The user, 2026-12-04: "Generally I want to blend the effects, with the color of the added element. Arcanes special thing is that it can charge, so we need some way of increasing the intensity of the other elements." On the brainstorm ([exploration](../../explorations/2026-12-04-arcane-carried-rings.md)): "I don't feel like the blend should change. the player decided the blend when they picked runes. 1,2, 3 seem fine. 6 could be ok flair, but it probably should only creep near you".

**On the first concept sheets** (round `combo-21`; the user, 2026-12-04: "These look quite good"):
- Arcane's own nova gets **glyphs on the ground**; an element it carries shows in the **glyph design**.
- The nova is **centred on the caster** (the sheets drew it off to one side).
- The burst (Shift+LMB aimed away) is **an arc of the same ring** in front of the caster, toward the cursor, never a whole circle set down somewhere else.

**On the second sheets** (round `combo-22`; the user, 2026-12-04): "Looks good. There should also be a blast of the element, but the ring part looks good. I don't know if we have to generate new concepts for this, just base it on the existing elemental blast." So the nova is the glyph circle in the element's design plus the element's own built ring (or burst, for the arc) as the blast, scaled by charge; no new concepts for the blast. Then: "lets tint the shell like you suggested, and stamp glyphs on the same frame": Arcane's afterimage rings in the element's colour, the element's blast as the front instead of Arcane's shell (a tinted shell stays behind the knob `3d.arcane.carried.shell`), and the glyph circle stamped on the release frame. Built as a first draft ([code record](../code/2026-12-04-arcane-carried-glyphs.md)).

**Rejected.** Charge sliding the look from Arcane toward the element: the runes already chose the blend. The floor leak as a telegraph of the ring's full reach.

**Open.** Whether charge climbs the element's own rune ramp (Fire to blue-white), stepped or smooth charge, and what charge does in the rules (rule set D).
