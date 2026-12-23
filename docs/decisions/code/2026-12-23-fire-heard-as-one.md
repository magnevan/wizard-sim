---
status: accepted
date: 2026-12-23
topic: Audio
---
# Fire is two crackles that swell and die, not clips that start and stop

**Decision.** `FireEar` (`game/packages/client/src/audio/fires.ts`) adds up the flames round the listener, near ones counting most, into one crackle for bodies and one for the ground. Each follows its level and place smoothly: it swells in about 0.1 s and dies over a second or two. A burning cart or bale counts as ground fire; a spell's flash doesn't. Each start begins at a random point of the recording.

**Why.** Magne, after a playtest: "burning sounds start and stop sort of weirdly. I guess the flame sound plays once and stops?" Burns there last about a second, and each one cut the same opening of the same clip in and out at full level. All the floor fire on the map shared one loop at its plain middle, so it jumped as fires went out behind you.

**Also.** The ground is read from the floor's live cells, not by a scan of the whole map's 1.4M cells four times a second. A loop begun before the clips had loaded played a stand-in once and then stayed silent; loops now restart when the clips are in.

**Rejected.** A loop per fire: a road of small fires would fill the ten sustained sounds the game allows.
