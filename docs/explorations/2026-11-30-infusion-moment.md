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

## Next

Build the chosen take in the 3D game for the infirmary's Life: the ball and trail as effects in the 3D renderer, the hitstop and recoil on the client only, the HUD mote in the HUD.
