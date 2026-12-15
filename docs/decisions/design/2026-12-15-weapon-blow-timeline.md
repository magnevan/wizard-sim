---
status: accepted
date: 2026-12-15
topic: Weapons and guards
---
# A weapon blow lands when the weapon connects: the sword and the maul pilot

**Decision.** For the Flame sword and the Stone maul (the pilot; the other weapons are unchanged), a blow has a timeline in the sim and the body follows it:

- **Strike.** It winds up from the press, not the release. It lands on its contact tick: the press plus `ARMS.strikeStartup` (sword 0.14 s, maul 0.38 s), or the release plus `ARMS.strikeSnap` (0.06 s, 0.1 s) if that is later. The startup comes out of the recovery, so the weapon's rhythm (`ARMS.strikeRecovery`) and its DPS stay the same.
- **Heavy.** It charges in three stages: the charge pose at the end of the tap window (0.25 s), a second stage at `ARMS.chargeStage2` (0.65 s) and full at 1.25 s. Its power snaps to the stage (0, 0.5, 1), so what the pose shows is what lands. It lands `ARMS.heavySnap` after the release (0.08 s, 0.12 s).
- **Sweep** (Shift+RMB Special; added after the user's first look at `arms-2`, where the 360 didn't read). It winds up as the Strike does, from the press, then the blade turns once round the wielder over `ARMS.sweepSpin` (sword 0.28 s, maul 0.36 s), easing in and out. It hits each body as the blade passes that body's bearing, instead of everything at once on the release. The startup and the spin come out of the recovery, so the rhythm stays.
- A stun cancels a blow that is still winding up.
- **The body.** From the press, the clip's wind-up plays to its cocked frame over the startup less the snap, and holds while RMB is held. After the release the snap goes from cocked to the contact frame, which lands on the sim's blow tick. The follow-through then plays over the rest of the recovery. The maul's combo place (smash, then the flat swing) is decided at the press.
- **Effects.** The sword's crescent and the maul's rubble start on the blow tick, so they appear when the weapon connects. A Sweep's ring grows behind the blade as it turns, following its path, and lingers 0.3 s after the spin. During the spin the sword is held out at its contact frame and the maul out level, and the body turns with the sim's blade (the drawn blade stays within 2° for the sword and 7° for the maul).
- **Hit-stop, drawn only.** When a blow hits something, the attacker's swing, the victim's pose and the blow's trace hold for 60 ms (sword Strike) or 110 ms (maul Strike), plus 40 ms for a Heavy, then catch up over three times that. A Sweep's first contact stops the swing; each later body it passes only shakes, so the spin doesn't stutter. The victim shakes, leaning away along the blow's line. The maul and both Heavies also give the camera a small kick along the blow. The sim never pauses.
- **Charge looks** replace the gem swirl for these two. The sword is held low across the body while heat climbs the blade from the tip (orange, then yellow, then white), with flames licking off it. For the maul, the wizard holds it overhead and sinks a little while stones lift from the floor and cling to the head. Each stage flashes; held past full, the charge shimmers.

**Why.** The weapons felt bad because the sim resolved a Strike on the release and its effect was drawn from that tick, while the body played its wind-up after. The crescent and the rubble showed 0.2 to 0.3 s before the weapon visibly connected, and a tap waited for the release. The user approved this pilot from the plan, [Weapon attacks rework](https://claude.ai/artifact/QMEDPWSstrFuacuap7rmvQ). It is under review on round `arms-2` of the review page.

**Rejected.** Keeping the instant blow and only moving the effect later, because the hit would still land before it is seen. Pausing the sim for hit-stop, because co-op runs rollback and every seat would have to agree on the pause.

**Record.** Code: `sim/src/cast.ts` (`strikeFrom`, `landBlow`, `sweepTick`), `sim/src/hands.ts` (`chargeStage`, `stagedCharge`, `sweepSlice`), `client/src/art/live-pose.ts` (`TIMED`), `client/src/view3d/hitstop.ts`, `client/src/view3d/fx/weapons.ts` (`chargeSword`, `chargeMaul`). Thread: [weapons](../../threads/weapons.md). The code half is in [code/2026-12-15-timed-blow-drawing](../code/2026-12-15-timed-blow-drawing.md).
