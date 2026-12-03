# The Shard stream carrying Water (2026-12-03)

Recipe `ice,ice,water/force` (also `ice,ice,ice,ice,water/force`): Ice's Shard stream with Water in it (mod `push`). File `game/packages/client/src/view3d/fx/stream-water.ts` (class `StreamWater`, registered with `IceStreamFx.carry(EL.water, …)` in `view3d/spells3d.ts`; the hook is `fx/stream-extra.ts`). Knob group `3d.stream.water`. A draft: the user hasn't seen it yet.

The loop is [the judged loop](../../vfx-workflow.md#5-iterating-without-the-user-the-judged-loop), with a fresh Claude subagent as the judge each round. Codex wasn't run.

## The rule

A shard that strikes a body shoves it along the shard's heading (sim). A ground landing does nothing extra.

## The user's words and the concept

- Concept [`stream-extras-1.jpg`](../spell-concepts/missiles/stream-extras-1.jpg), panel 4: a wet slap shoving the goblin, with drops thrown on past it.
- On the Mud ball ([its record](2026-12-03-mud-ball.md)): "The drops after look a bit gassy, and they react weirdly with the ground, because they fall down and then rapidly shoot to the side"; "rotating around in a way that clearly doesn't look like water". That was fixed by reusing Water's own splash (`water.ts` `drawWaterSplash`), as this effect does. The Water spray's lit, round drops were praised. No dot patterns. "We don't need extra puddle effects."

## The spec

- **Slap (body hit):** Water's own nova splash (`drawWaterSplash` on a `water.ts` `Slot`, no douse, wet floor hidden) at a small radius ((0.75 u + 0.12 per rune) × `splash` 0.7). It's faced along the shard's heading, centred 0.35 u past the body, and played ×`quick` faster. A body gets at most one splash per `beat` (0.25 s), and at most 8 are drawn at once. A few white streaks (18 slots, ×`slap`) burst off the struck side, last 0.2–0.28 s, and die under gravity.
- **Drops:** round lit beads (the Water spray's bead look, deepened to teal by `deep`). There are (6 + 2 per rune) × `drops` of them, spawned on the far side of the body and fanned ±0.5 rad round the heading. They fly at 2.4–5.6 u/s × `throw`, pop 0.8–3 u/s upward under 9.8 gravity, and are gone where they meet the floor: no sliding, no resting.
- **Ground landing:** at most 6 + 4 × `ground` tiny drops.
- **In flight:** drops shed behind the shards. Off by default (`shed` 0): they scattered as dots over the floor.
- **Light:** a pale blue pulse of 0.8 for 0.15 s on a body hit.
- **Checklist:** A slaps only on bodies, ground tiny; B reads as water; C true motion; D heavy and directional at view 14; E restraint, no dot patterns; F Ice stays the main look.

## Versions

- **v1 (not judged):** particle-only. The drops worked and bodies were shoved, but the slap read as cloudy puffs (the gassy risk), and the pale drops were faint at view 14.
- **v2 (not judged):** the slap was made streaks, and the drops a deeper teal.
- **v3, round 1 (Claude judge): weak.** Verbatim: "the splash has no direction or weight. Its drops hang and spread on the near side instead of shooting forward past the goblin and dropping, so it reads as mist and confetti, not a wet shove"; "the scattered cyan ellipses on and just above the floor form exactly the repeated dot pattern the user dislikes"; at view 14 "a pale white smear builds up on the floor on the incoming side". F passed. In v3 the Water nova's splash was added and the drops and ground splash were cut.
- **v4, round 2: weak.** The drops spawn from the far side, bigger (0.09–0.18 u), and the splash plays ×1.8. Verbatim: "the water has no body, no shape and no direction. It is scattered pale dots plus a white smear that hang around the goblin, not one hard wet hit thrown forward"; "flat pale-cyan ovals with no highlight or dark edge … bubbles or confetti"; F passed. This was the same biggest problem twice, so by the stall rule the approach changed: far fewer drops (6 + 2 per rune), a ±0.5 rad cone, and the splash at 0.7 size. With the effect switched off (`sx1-water-v5-off.png`), the "white floor haze trailing back toward the caster" turned out to be the Ice stream's own mist ring, not this effect.
- **v5, round 3 (final): weak.** Only F passed, and only just. In the judge's words: "the drops are many small, unlit, same-size dots that hang round the body instead of a few lit drops thrown forward, so it reads as gas or confetti and not as a wet hit"; "the 'crescent' reads as a white semi-transparent veil that washes the goblin out"; at view 14 "a soft white smear on the cluster, with no forward cone". Match: No.

## Final state and open problems

- The rule shows: bodies get shoved, and the extra sits at the landings. The look fails on all three rounds for the same reasons. The water reads as pale dots and a white veil, not one wet hit thrown forward.
- The near-side and hanging beads most likely come from the Water nova splash's own beads, which start at the body (`beadX`/`beadY` = the hit point). The pale dots are this file's bead look, which is too pale on the sand paving. Next: drop the nova splash's beads, or the whole splash, and keep only a short, mostly clear crescent with a bright rim (at most about 0.12 s). Make 4–6 bigger drops with the Water spray's own material (a highlight and a darker rim), launched fast from the far side and gone at the floor within 0.3–0.4 s. Cut ground landings to 2–3 drops or none.
- The white floor haze behind the group is the Ice stream's own mist ring (`sx1-water-v5-off.png`), outside this effect.

Evidence (`game/shots/fx/`): `sx1-water-v5-close.png`, `-close-clip.png` and `.mp4`, `sx1-water-v5-game-crop.png` (view 14, 36 frames) and `sx1-water-v5-game.mp4`, `sx1-water-v5-crowd.png`, `sx1-water-v5-off.png` (water off). Earlier rounds: `sx1-water-v3-*` and `sx1-water-v4-*`.
