---
status: accepted
date: 2026-12-22
topic: Sound
---
# A sword sounds like a sword

**Decision.** Conjuring a weapon or a guard plays a steel blade drawn from its scabbard. A sword's blow that lands (the plain blade's or the flame sword's) plays a blade striking a padded body. Sigil's rune bell, gong and shimmer are out of the draw, the swing and the hit. The other elements in the weapon are still heard on top.

**Why.** Magne, while playing: "The sound from spawning the blade, hitting with the blade is awful", then "no don't soften it. They're nonsense sounds. We need good normal sounds". Every draw, swing and hit with the plain blade rang a bell, because Sigil's voice was poured into them as into any spell.

**Trade-off.** Conjuring no longer says "Sigil" to the ear. The rune going into the queue still does.

**Open.** The clips are generated foley, picked from spectrograms and not by ear, to be judged in play. The other takes are in the project files under `sword-sounds/`. To swap one, replace `game/content/audio/sources/made/sword-*.mp3`, fit its cut in `bank.json` and run `npm run audio:bank`. A parry still has the bell. Spears, mauls and the staff land with a plain punch.
