# Sound

Part of [Current state](../current-state.md). The game code and data own exact values.

- **Spell audio** uses the shared recipes and any enabled element kit. Life, Arcane, Cold and Lightning have their own kits in the game. Life and Arcane casts outside their kits are built from the same picked clips ([decision](../decisions/design/2026-12-22-picked-sounds-everywhere.md)). The checked-in standalone bank includes rune queue pips and the temporary Haste hum. The dev Sound Lab and local reference kit are described in [Sound direction](../presentation/sound.md).
- **A full charge** clicks like a catch snapping shut: two quick rising taps, in a voice for Arcane, the Rock and the heal-stone, quieter from a partner. The charge rises before it (the nova and burst too) and goes quiet once it is full ([decision](../decisions/design/2026-12-22-full-charge-latch.md)).

- **The engine** is client-only, in `game/packages/client/src/audio/`: sim events and state drive it, and the sim didn't change. One-shots come from shown steps, late remote events play after the replay, and sustained sounds follow the state and fade. Same decision.
- **Every sound varies** by rune count, room (hall, cave or outdoor reverb), walls in the way, pan and distance from the camera; a limiter keeps crowds pleasant. Same decision.
- **Repeats differ:** takes are dealt like cards, parts of a sound vary by themselves, and one heard over and over gets quieter ([decision](../decisions/design/2026-12-26-no-sound-twice-the-same.md)).
- **Swords** are drawn, swung and land as steel, with no rune bell ([decision](../decisions/design/2026-12-22-sword-sounds.md)).
- **Thorns and vines** chop like wood when you hit them and fall apart in twigs when they break ([decision](../decisions/design/2026-12-23-vines-sound-like-vines.md)).
- **Enemies** have voices: goblins, brutes, shield goblins and archers their own wind-ups, blows and deaths, goblin casters a sound per element, and whoever comes through a portal a charge cry now and then ([decision](../decisions/design/2026-12-26-enemies-have-voices.md)). The sun cult, the dead, the rope goblin and the fire imp have their own too ([decision](../decisions/design/2026-12-26-the-cult-and-the-dead-have-voices.md)).
- **The opening's second half**: the main gate, the cold store's doors, the waves, the quarry's hammer, the wagons, the lighthouse's source and its bolts, the west road's lamps, the court's loose ring, its portals and soldiers, and the lanterns and letters at home have their own sounds (decisions: [first round](../decisions/design/2026-12-24-sounds-of-the-second-half.md), [second](../decisions/design/2026-12-25-portals-rip-and-letters-rustle.md), [third](../decisions/design/2026-12-26-enemies-have-voices.md)).
- **Archers' arrows** land with a thunk in a body, and a clack on the ground or a wall ([decision](../decisions/design/2026-12-22-arrows-sound-like-arrows.md)).

- **Ambience** (on trial, silent by default): `?ambience=plain` or `=magic` plays a quiet background under each place of the opening, fading from one to the next as you walk. B switches set, V plays the calm or uneasy mix, and the Esc menu's Settings gain an Ambience volume. [Decision](../decisions/code/2026-12-22-ambience-layers.md).
- **Sound starts on your first input.** Master, Effects and Music (reserved) volumes are in the Esc menu's Settings. `?sound=0` turns it off. Same decision.
