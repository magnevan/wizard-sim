---
status: accepted
date: 2026-12-26
topic: Maps and content
---
# On the generated roads you get tired, and a bar at the bottom shows how rested you are

**Decision.** Travelling and casting in a fight tire you; casting outside a fight and pacing about one place don't. You go from rested to tired to exhausted, and sleeping at a camp is what takes it away. A thin bar along the bottom of the screen, under the HUD, has a marker for how rested you are. The tired stretch is a small part of it and the exhausted one a sliver, as long as `TIRED` makes them. Pointing at a stretch says what it does.

*(Claude's, to be tried:)*
- Tired: runes come back a little slower. Exhausted: much slower, you walk a little slower, the runes you attuned to at camps are gone, and at a camp you can lay traps but only sleep. You can always fight.
- The whole party tires at one pace, the average of what it does, so whoever casts most isn't worn out first. Who joins late is as tired as the others.
- The pace is set so that a road played with its fights gets you tired on its last stretch, and exhausted only if you linger. The numbers are `TIRED` in `config.ts`, with knobs in the Tune panel; the Tools panel can make you rested, tired or exhausted.
- Sleep counts from the morning on, so a fight in the night is fought as tired as you lay down. Whoever keeps watch sleeps off half.
- The bar is only there where you can tire. Nothing else announces a change: the stretch you are in is lit. *(Since 2026-12-29 [the edges of the view](2026-12-29-tired-shows-at-the-edges.md) do too.)*
- The sky still goes by how far along the road you are, not by how tired you are.

**Why.** The rules are the user's from [make camp](2026-12-26-make-camp.md). The bar, 2026-12-26: "Maybe we can begin with something really simple? A wide stylized horizontal bar showing a marker for how rested you are. Highlighting the region where you are exhausted and tired. You can hover over each section to see an explanation of what it does". On its first version, wide and at the top: "Looks good, but make tired a smaller bar, exhausted just a sliver. And it should be a bit thinner, try to fit it in the bottom", and "Should be tunable too".

**Rejected.** A candle by your health that burns down, a drowsy eye among the buffs, and a sun that sets behind the right panel: "a little bit on the nose".

**Trade-off.** The HUD stands a little higher on these roads to make room for the bar. Slower regen makes the later fights harder, which is what should make you want to camp.
