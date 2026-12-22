# Sound

Part of [Current state](../current-state.md). The game code and data own exact values.

- **Spell audio** uses the shared recipes and any enabled element kit. Life, Arcane, Cold and Lightning have their own kits in the game. The checked-in standalone bank includes rune queue pips and the temporary Haste hum. The dev Sound Lab and local reference kit are described in [Sound direction](../presentation/sound.md).

- **The engine** is client-only, in `game/packages/client/src/audio/`: sim events and state drive it, and the sim didn't change. One-shots come from shown steps, late remote events play after the replay, and sustained sounds follow the state and fade. Same decision.
- **Every sound varies** by rune count, room (hall, cave or outdoor reverb), walls in the way, pan and distance from the camera, and random pitch and clip; a limiter keeps crowds pleasant. Same decision.

- **Sound starts on your first input.** Master, Effects and Music (reserved) volumes are in the Esc menu's Settings. `?sound=0` turns it off. Same decision.
