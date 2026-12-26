---
status: accepted
date: 2026-12-26
topic: Maps and content
---
# On the generated roads you get tired, and a bar at the top shows how rested you are

**Decision.** Travelling and casting in a fight tire you; casting outside a fight and pacing about one place don't. You go from rested to tired to exhausted, and sleeping at a camp is what takes it away. A wide bar at the top of the screen has a marker for how rested you are, with the tired and exhausted stretches marked. Pointing at a stretch says what it does.

*(Claude's, to be tried:)*
- Tired: runes come back a little slower. Exhausted: much slower, you walk a little slower, and the rune you attuned to at the last camp is gone. You can always fight.
- The whole party tires at one pace, the average of what it does, so whoever casts most isn't worn out first. Who joins late is as tired as the others.
- The pace is set so that a road played with its fights gets you tired somewhat past its middle, and exhausted only if you linger. The numbers are `TIRED` in `config.ts`, with knobs in the Tune panel; the Tools panel can make you rested, tired or exhausted.
- Sleep counts from the morning on, so a fight in the night is fought as tired as you lay down. A watcher is to rest less; for now everybody rests in full.
- The bar is only there where you can tire. Nothing else announces a change: the stretch you are in is lit.
- The sky still goes by how far along the road you are, not by how tired you are.

**Why.** The rules are the user's from [make camp](2026-12-26-make-camp.md). The bar, 2026-12-26: "Maybe we can begin with something really simple? A wide stylized horizontal bar showing a marker for how rested you are. Highlighting the region where you are exhausted and tired. You can hover over each section to see an explanation of what it does".

**Rejected.** A candle by your health that burns down, a drowsy eye among the buffs, and a sun that sets behind the right panel: "a little bit on the nose".

**Trade-off.** The bar takes the top middle of the view, so sound captions and the line about a late friend move down under it. Slower regen makes the later fights harder, which is what should make you want to camp.
