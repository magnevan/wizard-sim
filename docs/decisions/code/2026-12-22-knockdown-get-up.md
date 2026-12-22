---
status: accepted
date: 2026-12-22
topic: 3D view
---
# A knockdown is drawn as a throw and a get-up that finishes after control returns

**Area:** `game/packages/client/src/art/live-pose.ts` (`FALL`, `RISE`, `knockPose`), `view3d/bodies-track.ts` (`knockdown`), `art/model-pose.ts` (`knock`, `floorProps`, `liftGuard`); issues #143, #25 and #444

## What

A body the sim knocks down (`b.down`, any length) or takes out of health (`b.downed`) plays the first second of its death clip in 0.3 s, lies there, then gets up on a `rise` clip (Meshy's library Arise). It is on one knee when the sim lets it act again and is upright 0.35 s later, blended into its legs if it walks; a blow, a cast or a block cuts the rest short. Under 0.4 s in all, it only drops to its knee. The sim's times are unchanged.

## Choices

- **The get-up runs past the knockdown.** `STATUS.knockdown` is 0.6 s: a fall and a whole get-up inside it would be too fast to read, and a longer knockdown would be a rules change.
- **It falls along the knock.** The body turns so its back goes the way it was pushed, since there is one fall clip and it goes backwards; it turns back to its own facing as it rises, and doesn't follow the aim while lying.
- **It keeps its weapon, but a guard falls.** A staff dropped and back in the hand 0.3 s later reads as a pop. A held prop is tipped level where it would sink into the ground. A strapped guard is placed by the torso's height, which is nothing on a lying body (it cut through him), so it lands flat beside him, clear of the body, and is lifted back. A wizard out of health drops it the same way.
- **Any model with a `rise` clip** does this: the wizard, the brute, and since issue #444 the smaller goblins and the ally soldier. The rest (the imp, the straw goblin) keep the held frame.
- The death clip throws the body a third of its height into the air; a knockdown keeps 40 % of that, the brute 15 %.
- **A knockdown the sim takes back** (a rollback's correction) ends at once, a body killed while lying stays as it lies, and one killed while getting up sinks back from there (`deathFrom`).
