# The infusion moment

2026-11-30. The user: "some sort of cool infusion animation that can happen when the player unlocks an element (maybe also reused for other power ups). I'm imagining a colored ball of light that flies from a source and impacts the player. It should read very loudly and feel satisfying for the player."

Review page: [Infusion Moment](https://claude.ai/artifact/XCW1GNdL6dqsjtQKEDrmLa) (`tools/infusion-fx/`). Five takes animated in a 2D stand-in of the game's camera, so they can be judged as motion before anything is built in 3D.

## Where it's needed

- **The infirmary** ([thread](../threads/infirmary-kit.md)): cutting the well free gives you Life, your first element. The well is the source. Nothing is attacking, so the moment can take its time.
- **The battery** ([current state](../current-state.md#rooms)): the well runs dry and every seat is infused with one Fire rune of its own; goblins come through the gate right after. Today only the HUD rune flashes (`client/src/hud.ts`, `unlockAt`).
- **Later, power-ups** (Survive's between waves): the same move at about half the force.

## The player experience

Seen from the receiver's side: the source gathers light, which tells you where to look; the ball flies, so you see the element arrive; it hits and freezes the picture for a moment; your wizard wears the colour and sheds embers; a mote leaves the wizard for the new HUD slot, which pops. That last beat ties the spectacle to the button you can now press.

A co-op partner sees the stream from the source, the ring on the ground, the flash and the glow on your wizard. Their camera doesn't shake, and their picture never freezes for your hitstop.

## The takes

| Take | Beats | What it costs |
|---|---|---|
| Comet (`inf-comet`) | Gather, launch on a high arc, slam into the chest | The baseline: about 1.3 s to contact |
| Drawn in (`inf-pull`) | Rises and hangs, the wizard pulls it in a spiral, it implodes and bursts | The slowest (2 s to contact), and the most "you did this" |
| Tether (`inf-tether`) | A crackling tether, the ball rides it fast, a pillar of light | The tether reads as Lightning whatever the element |
| Catch and release (`inf-ascend`) | Caught, the wizard lifts while runes circle, then a shockwave throws the goblins back | Two beats; the shockwave is gameplay (knockback) if kept, which at the battery would clear the gate's first goblins |
| Volley (`inf-volley`) | Three small motes tick in from the sides, then the big ball | Rhythm builds the anticipation; busy at four seats |

## What makes it loud, and what each layer costs

- **Wind-up** at the source: without it a fast ball is missed.
- **Hitstop** (about 90 ms) and **slow-mo** (the last metres at a third of the speed): picture only. The sim never pauses (rollback, 2-tick input delay), so both only change how the frame is drawn; slow-mo is held under 0.15 s so the picture doesn't trail your inputs for long.
- **Recoil**: the body takes the hit and settles. The [spell effects lessons](2026-11-26-spell-effects-lessons.md#8-impacts-oomph-is-motion-and-timing-not-brightness) found half a hit's weight is on the body.
- **Flash**: those lessons ruled out loud and repeated flashes. An infusion is one rare hit, so one flash fits their "one flash, then a status" rule (the glow afterwards is the status). The page can turn it off to test whether motion alone carries it.
- **Shake**: the receiver's camera only.
- **Sound**: a riser, a whoosh, then a low boom with a bright two-note chime, so the hit reads as a reward, not damage. Placeholders: the real sounds follow the [sound direction](../presentation/sound.md).

## Questions on the page

`q-1-world` does the world wait (recommended: no, it plays over live play); `q-2-source` where the ball comes from; `q-3-coop` one ball per wizard, one that splits, or staggered; `q-4-powerup` the same move smaller for power-ups.

## Round 1: what the user said

- **Catch and release: keep.** "I like the liftoff and glow." The knockback doesn't matter: this isn't done in combat.
- **Drawn in: maybe.** The orb not going straight in is good; it should spiral around the player instead.
- **Tether: maybe.** The pillar at impact is the draw (likened to a level-up in World of Warcraft); the tether could be interesting.
- **Comet: no** (basic). **Volley: no** (doesn't feel right here).
- `q-1-world` hold: the sim doesn't pause, but these moments are scripted with no enemies about, or the wizard is immune. `q-2-source` the place. `q-3-coop` one ball each, staggered. `q-4-powerup` the same move, smaller (Survive is only an alpha test tool now).

## Round 2: in 3D

The same page, rebuilt in 3D from the game's own pieces: the wizard model with its clips, the infirmary's well with the ball leaving its crystal, the game's camera at its real distance (and a Close view), daylight as in the game and a dusk light, one or two wizards (staggered 0.3 s), and the layer switches. The shaders (orb, trails, tether, pillar, sigil, shock ring, glyphs, the grass and paving) are built from the `shader-art-coding` skill's library (noise, fBm, turbulence, 2D distance shapes, pulses). Each element's motes move in their own way (Fire rises, Water falls, Cold drifts, Lightning jitters, Earth drops, Arcane spirals, Life floats).

| Take | From round 1 | To the hit |
|---|---|---|
| Catch and release (`r2-ascend`) | As kept: the catch, a 1.1 m lift with three runes circling and a sigil drawing itself, then the release as a ring of light and a landing | 2.7 s to the release |
| Orbit (`r2-orbit`) | Drawn in, now circling the wizard three times, tightening, its trail drawing rings, then imploding into the chest | 3.1 s |
| Tether and pillar (`r2-pillar`) | Tether, with the pillar as the main event; the tether a flowing stream rather than lightning | 1.3 s |
| Combined (`r2-combo`) | New: tether, then two orbits, then the catch and lift, released as a pillar and a ring | 3.4 s |

What round 2 found while building it: in daylight on grass, an effect bright enough to bloom goes white and loses its element, so the sigil, pillar and body glow are held to the element's colour with only a narrow white core (the [lessons'](2026-11-26-spell-effects-lessons.md#3-narrow-and-strong-beats-wide-and-soft) "narrow and strong"). The model has no idle clip; the first frame of `block` stands in. The ball held at the chest draws over the body, or the body hides it.

Questions: `r2-pick` which goes into the infirmary first, `r2-length` whether the length is right, `r2-flavour` whether each element should get its own orb and trail.

### Round 2: what the user said

- "Looks pretty sweet." **`r2-pick` Combined** goes into the infirmary first.
- The orbit should not "suddenly change direction once it gets close to you", and should already be entering in an orbit. Fixed the same day: the ball no longer flies in straight and then starts circling from a standstill. Both Orbit and Combined now follow one inward spiral (`inspiral`), which leaves heading in and curls into the circle as it closes.
- `r2-length` fine. `r2-flavour` motes are enough: different motes per element can be tried, but colour alone is reasonably fine.
- The sound is "terrible": the synthesised placeholders are out, and the infusion's sound is a later pass (the [sound direction](../presentation/sound.md)).

## Built in the game (2026-11-30)

The user: drop the tether, build Combined, then its sound with ElevenLabs.

- **The page** dropped Combined's tether: the ball rises out of the crystal, hangs a beat and spirals straight in.
- **The game** plays it when the infirmary's well is freed (the sim's burst with `EV.infuse`, already one for the whole party): `client/src/view3d/fx/infusion.ts`, hosted by `spells3d.ts` like the other effects. Every piece is a pure function of the time since the event (the ball's path, its trail sampled from that path, one particle batch of seven groups, the runes, sigil, ring and pillar), so rollback and frozen frames redraw it; records are keyed by tick and cut back on rewind. Each active seat plays its own, 0.3 s after the one before. The wizard is lifted, leans back at the catch, the release and the landing, plays the model's own `gather` then `self` clips, and flashes white at the release (`bodies.ts`, its `fx` hook). The local seat's view jolts at the release (`spells3d.ts` render). The HUD's mote flies from the chest to the Life socket, which flashes as it lands (`hud3d.ts`; `HudCore.slotCentre` and `flashSlot`). The game has no bloom, so the glow is HDR values under ACES tone mapping and a soft halo round the wizard.
- **Sound:** 17 takes from ElevenLabs on the approved descriptions (`tools/sfx/infusion-1.json`: rise, spiral, charge, release, land, rune), one of each at random in `audio/recipes.ts` `composeInfusion`, timed by `client/src/infusion-beats.ts` (shared with the picture). The free plan's clips stay in `.reference`, so only the dev server plays them (`audio/infusion-clips.ts`).

## Its sound, round 2 (2026-11-30)

The user, in the Sound Lab's Infusion tab: the frills are Right (rise 1, spiral 3, land 2, rune 3); the charge "sounds like a voice saying wah!", and catch, charge and release should be one cohesive sound, "the most important part of the animation". Six takes of one core sound, from the catch through the level-up (`tools/sfx/infusion-2.json`), each placed with its climax on the release (`tools/sfx/hit-time.py`). Take 2 is Right, "the only one that has the burst", but the wizard floated for a while before it started; so the hold was fitted to it: the release now comes 1.08 s after the catch (it was 1.54 s), and everything after moved 0.46 s earlier (`client/src/infusion-beats.ts`).

## Next

1. The user picks a take per beat in the Sound Lab's Infusion tab (`client/src/audio/infusion-lab.ts`, on the 3D page: `/index.html?lab=infusion&at=free#infirmary`; marks and notes in `content/audio/lab-notes.json` as `infusion/<beat>/take<n>`), or asks for new ones. Until then each play cycles the takes, and `?infusionTakes=` pins them.
2. The infusion's look per element when another unlock uses it (the battery's Fire is the pixel game's own effect today).
