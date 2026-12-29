---
status: accepted
date: 2026-12-29
topic: 3D view
---
# The ox's back bends in two bones over the trail, and his moves run on the sim's clock

**Context.** The ox who follows a bell ([his trail](2026-12-29-an-ox-on-his-own-trail.md)) was drawn from round shapes hinged in the middle. Now he has a sculpted body (Meshy, from Astra's drawing) with bones and moves by Astra: one skin that has to lie over a bending trail.

**Decision.** `tools/kit/fit_ox.py` fits him, his bell and his yoke into `game/content/assets/ox/`; `view3d/ox-model.ts` draws him.
- **Hooves on the trail.** His front hooves stand under the trail's first point, his hind ones under its last. After the mixer has posed him, `middle` and `chest` turn about the world's up, each by its half of the bend and at most 25 degrees; what a bend sharper than that leaves over is shared between front and hind.
- **The mixer writes a bone only when its value changed**, so each frame puts back what it last wrote before it runs. Without that a held pose turns further every frame.
- **Every move's time comes from the sim**: the walk's from the ground he has covered, the shake's and the bellow's from their ticks. Only the blend between them and the ease of the bend run on the view's clock.
- **He is 4 u from chest to hind part in the sim** (it was 6), which is how far his hooves stand apart when he is as wide as his circles. His tightest curve went from 2.6 to 3.2 u, and he stops 5.6 u from the bell, not 6.4. Turning on the spot he takes about 4.2 s for a half turn (`turns` 0.12, was 0.19): he is heavy, and his hooves slide less.
- **The view goes 4 u back to him** for whoever carries the bell while he comes up from under the rune panel (`walk-look.ts`, `oxBelow`), by the same slide as walking down.
- **His coat's red is darkened in the fit**, not in the material: in the golden light the painted red came out orange.

**Why.** A shorter body bends less over the same curve, and that did more for the sharp turns than any limit on the joints.

**Rejected.**
- Loose fur (`pelt.ts`): ten more layers of 17,000 triangles, and the sculpted tufts already read as fur.
- Scaling him up to the old 6 u: he would be wider than what stops the wizards beside him.
- Yaw spread over the skin in a shader: smoother, but his shadow, his yoke and his feet would each need it too.

**Consequences.** Cost, by the counter in `play3d-shot.mjs`'s shots of the same four views, round shapes to body: draw calls fall by 60 to 77 a frame (furrow-beside 290 to 220), triangles rise by 10,000 to 20,000 (560,000 to 580,000 there), shadows included. He is one skin: 2 calls and 34,000 triangles; posing him takes under 0.1 ms. No time on a real graphics card was measured. The three files are 2.5 MB before the build packs them.
In a sharp turn planted hooves slide, since the legs hang from the bones that turn and the walk is one fixed cycle. Only holding each hoof to the ground by its own leg would cure it; that waits until somebody minds.

**Motion check.** `tools/motion-check/check.mjs` measures Meshy's human skeleton (`Hips`, `LeftFoot`), so it can't measure an ox. What it asks was done by hand: a line of meaning for each move, film strips from the game's angle, and the hooves and head measured every tick in the game.

| Move | Means | Found |
|---|---|---|
| walk | a heavy ox plods after the bell, head low and nodding | the loop closes (0.04 degrees between its ends); on a straight a planted hoof drifts 0.2 u at most, in the road's bends about 0.25 u and 0.6 at worst |
| turn | he comes round nose first and his back follows | the skin doesn't tear at the full 25 degrees a joint; in an about-turn a planted hoof slides about 1.1 u a step and 2.8 at worst |
| shake | he flings his head to throw a goblin or a blow off | reads from the game's height; starts and ends in the stand's pose |
| bellow | he lifts his muzzle and calls after a bell gone too far | the muzzle goes up and the mouth opens; starts and ends in the stand's pose |

As a walk begins the blend lets a hoof dip 0.1 u into the ground for half a second. `back` plays when the bell is pressed on him, but it was not filmed. In [the fight for the yoke](2026-12-29-a-root-is-a-rope.md) he plays `lie-down` once and then `sleep` over and over, by the tick he lay down at; straining against a root he treads on the spot, slower than he walks. `get-up` is in the model and nothing plays it yet.
