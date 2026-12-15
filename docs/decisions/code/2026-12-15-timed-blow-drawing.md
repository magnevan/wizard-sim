---
status: accepted
date: 2026-12-15
topic: 3D view
---
# Timed blows are drawn from the sim's countdown; hit-stop only warps the drawn clocks

**Context.** The sword and maul pilot ([design record](../design/2026-12-15-weapon-blow-timeline.md)) needs the body to reach the clip's contact frame exactly on the sim's blow tick. The sim knows that tick only once RMB is released.

**Decision.**
- `view3d/bodies-track.ts` records each seat's press time and, while `seats.blowT` counts down, the predicted contact time (the step's time plus `blowT` ticks). That is the same clock the blow's `move` event later sets `shotAt` from, so the snap ends where the follow-through starts. It hands `RigState.tb / tbSince / tbTo / stage` to `art/live-pose.ts`, whose `TIMED` table holds each clip's start, cocked and contact times. The maul's movesets (`smash`, `smashCombo1`, `smashHeavy`) now start their paths at the contact frame, and the sword's one-shot starts at its contact with no ease-in (`SHOT_TIMING.attack0`, lead 0).
- Hit-stop (`view3d/hitstop.ts`) reads the step's `move` and `hit` events into one stop per seat and per victim. The seat's `shotT`, the victim's recoil and the trace's age (`fx/weapons.ts`) go through `stopWarp`. The victim's pose is held like a frozen body's (`bodies.ts` `frozenPose`). A Heavy's stop starts on its wave's first hit within 0.25 s of the blow.
- The sword's charge pose is clip time 0.2, not the cocked 0.36: at 0.36 the blade sits behind the back, under the hat brim, so the game camera can't see the heat on it.
- The charge looks need the blade's line, so `Bodies3D.weaponBase` (the prop's grip) joins `weaponAt` (its tip) in the effects' frame.

**Why.** The countdown is state the sim already has, so the drawing needs no guess of its own, and a rollback re-simulation lands on the same tick. Warping only the drawn clocks keeps the sim free of cosmetic pauses.

**Rejected.** Delaying the effects by a fixed lead (the old `SHOT_LEAD`), because the gap varied with how long RMB was held. A sim-side hit-stop, because the sim would have to pause every seat in a rollback session.

**Consequences.** Another weapon joins the pilot by adding its key to `ARMS.strikeStartup` (and snaps) and a `TIMED` entry with its clip times (`scripts/clip-paths.mjs`). The camera kick plays for any seat's blow on screen, not only the local one.
