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

## Round 2 (same day)

Round 1's next step was accepted as the direction. Remove the Water nova splash entirely, with no veil and no mist. Draw a short crescent of clear water with a bright rim, at most about 0.12 s. Throw 4–6 big lit drops forward past the body, gone at the floor within 0.3–0.4 s. Ground landings get 2–3 drops at most, and nothing is drawn in flight. Judges: a fresh Claude subagent for rounds 1 and 2, and Codex (`codex exec`, text only, the same brief and pictures) for the final check. Evidence names are `sx2-water-*`.

### The spec (checklist unchanged: A to F above)

- **No Water nova splash** (`water.ts` is no longer imported) and no shed drops. The in-flight records are ignored.
- **Slaps** are rationed to one per body per `beat` (0.35 s), and at most 8 are drawn at once. The drops are rationed too, not only the splash (in round 1 every hit threw its own drops).
- **Drops:** 4 plus 1 per rune (`drops`). One or two are big (0.17–0.21 u) and the rest small (0.06–0.09), all × `dropSize` 1.3. They are born at the body's far side, their exit, and thrown at 7–9.5 u/s along the heading (±0.3 rad), 1.5–2.5 u/s up, under 20 u/s² of gravity. They're gone at the floor or after 0.5 s.
- **Drop look:** written in linear colours. The stage tone-maps, so round 1's "deep teal" values came out pale. That was the cause of "pale dots". The drop has a blue-teal body that is lighter on the lit side, a darker edge, a bright rim on the lit side, light refracted to the far side, and a white glint. Its alpha is 0.82–0.97.
- **Ground landing:** `floor(3 × ground)` tiny drops, which is 2 at the default 0.7.
- **Light:** a pale blue pulse, 0.6 for 0.12 s.

### Versions and verdicts

- **r1 (Claude judge): weak.** A mesh crescent lay flat round the struck side with fingers and a rim, and the drops were opaque shaded teal balls. Verbatim: "identical teal-blue spheres, opaque, all the same size … glass marbles or ball bearings"; "the slap is a pale beige petal fan … a dry paper sunflower"; at view 14 it was "nearly invisible". A and F passed; B, C and E failed; D was partly met.
- **r2 (Claude judge): weak.** The crescent became a rising, ragged crown of uneven tongues. The drops were made clear: see-through, with a dark edge and a lit rim. The bodies turned out to be shoved only about 2 u/s, so slow drops were not the cause of the hanging. Verbatim: "a flat, whitish-translucent row of spikes … frosted cellophane"; the drops are "greyish-blue glass beads … sit by the struck goblin's side … for about 0.25–0.3 s"; "at the game camera the fan is not visible at all". A, E and F passed. This was the same biggest problem twice, so by the stall rule the slap's technique was changed: the mesh sheet was swapped for particle tongues. No advisor was asked.
- **r3 (Codex, final check): weak.** This build has no mesh sheet (`sheet` 0). The crown is 12 particle tongues, cyan streaks with white heads, at random angles round the struck side with random speeds, up and out, lasting 0.08–0.15 s. The drops are faster and teardrop-stretched, one or two big. Verbatim: "the large, smooth ovals read too much as pearly beads; the splash tongues read as separate petals rather than a crown of water"; "drops seem to linger beside bodies"; at the game camera it "reads as scattered beads beside goblins rather than water bursting off a forceful hit". A, E and F passed; B, C and D failed. Match: partly.

### Final state and open problems

- **What holds:** there is no veil and no mist. Nothing shows on the floor or in flight. The slap shows only on struck bodies. Ice stays the main look, and the crowd stays readable.
- **What fails:** the peak isn't one connected wet mass. Particle tongues read as petals, and a mesh fan reads as paper. The next try is a thick-based crown that is connected and breaks up only at its tips, for example the tongues drawn as one ribbon strip round the struck side, or Water's own wave front shrunk (`wave.ts`).
- **Unexplained "lingering":** every judge saw drops hanging by the body, although the shader launches them at 7–9.5 u/s from the far side. In a red/green test the headings were correct. The likely cause is the high camera. A drop at 0.7–1 u height projects onto the body's silhouette, and the low-angle throw keeps it in front of the body on screen for its first frames. The next step is a one-goblin scene with a time-slice strip along the heading, to measure the drops' screen speed before any more look work.
- **Unseen at the game camera:** at view 14, 1 u is about 90 px, so a 0.2 u drop is 18 px and a tongue is a few px. Every judge said the hit is too slight to read as heavy there.
- The white haze and star glitter round struck goblins are Ice's own (`sx2-water-r1-off.png`).

Evidence (`game/shots/fx/`): final `sx2-water-r3-game.mp4` (3 s, view 14), `sx2-water-r3-game-crop.png` (12 frames at 1/30 s round the goblins), `sx2-water-r3-close.mp4` and `-close-crop.png`, `sx2-water-r3-sheet.png`, `sx2-water-r3-sheet4.png` (four Ice + Water), `sx2-water-r3-crowd.png`. Rounds: `sx2-water-r1-*`, `sx2-water-r2-*`. Water off: `sx2-water-r1-off.png`.
