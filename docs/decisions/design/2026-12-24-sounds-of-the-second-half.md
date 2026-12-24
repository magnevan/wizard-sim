---
status: accepted
date: 2026-12-24
topic: Sound
---
# The opening's big things past the harbor have their own sounds

**Decision.** Seven things that were silent, or borrowed a spell's sound, are now heard:

- **The quarry's hammer** creaks as its head goes up, and lands as iron on stone.
- **The haul road's wagons** groan when somebody heaves, rumble on their wheels until they crash, louder as they go faster, and break up as wood and stone.
- **The lighthouse's crystal** buzzes unevenly while it is wild and chokes when seawater hits it. A bolt crackles over whoever it is aimed at, then cracks: with a splash on somebody wet, dry on stone, and far off over the sea.
- **The court's loose ring** grinds quietly while it hangs, and drops into its track with a thud and a short ring. The breath of silence now starts 0.4 s later, so the landing is heard.
- **Your lantern**, as you come home to it, catches softly in place of the chime. A friend's is quieter.

A bolt aimed at you counts as a warning, so a crowd can't drown it. No wall muffles these: most of them stand in or against stone of their own, and the crystal's tower was hiding the crystal.

**Why.** The user watched films of each moment from the real game with its sound and answered one by one: yes to the hammer, the bolt, the crystal choking and the lantern. The grinding: "Seems ok, just make sure it's not too loud and doesn't repeat". The wagon: "Sounds about right, timing may be a little off, and sounds are a bit repetative". The ring's landing: "It's fine for now, but feels a bit off".

So the grinding is a little quieter than on the film and is two copies of the recording at different speeds, which don't line up again while anybody stands there. The wagon's wheels used to stop a second before the crash; now they last until it, and every heave and crash picks its pieces afresh. The user has not heard those two changes.

**Refused, and still silent.** The ring struck from its track ("Weird static"), the lamp's crystal going dark ("a little mild, you'd expect more of a rise and a blow"), the wide portal ("more like distant thunder, or maybe a stomach growling") and the last portal ("Sounds like thunder"). Rumble recordings slowed down read as thunder.

**Trade-off.** Sustained sounds share a handful of voices, so each of these is only started within 45 u of you or the camera.

**How.** `game/packages/client/src/audio/set-pieces.ts` reads the sim's state; the plans are in `recipes.ts`; sources in `game/content/audio/README.md`.
