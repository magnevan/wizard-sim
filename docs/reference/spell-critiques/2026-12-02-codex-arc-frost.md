# Codex on the Frost arc, round combo-13 (2026-12-02)

Recipes `lightning,cold/force` (even) and `lightning,lightning,cold,cold/force` (heavy); files `game/packages/client/src/view3d/fx/arc-frost.ts` and `arc-frost-vapour.ts` (new). The protocol of [the Steam beam's record](2026-12-01-codex-beam-steam-2.md): a spec and checklist, three structurally different builds judged blind, then critic rounds on the winner, each judged by a fresh Codex with no history. The first draft was round combo-12 (`tools/spell-fx-review/vid/cb12-frost-*.mp4`).

## The user's words

- On the first draft (combo-12): "Conceptually the direction feels good, definitely needs a lot of polish."
- Earlier, on effects that read right: "careful not to change too much".
- On the three phase-1 builds (frames at view 14 and 7): "Frost looks like a good direction." So the polish rounds kept the character and worked on presence.

## The spec

- **Job:** Lightning's held arc wearing Cold: rime lightning on Lightning's own path and beat (`channel()`, same seed, about 4 strikes a second, chaining on).
- **Silhouette:** a jagged bolt from the staff to the goblin, frost ferns off its kinks, mist hanging under it; frost veins spreading on the floor where a fork lands.
- **Movement:** each strike snaps in and never moves; ferns grow out in about 0.1 s, then hold still; the bolt fades to a steel ghost until the next strike; mist hangs a moment, then sinks and spreads with a little snow; floor frost creeps out from the contact, holds, melts unevenly.
- **Colour:** Cold's ramp, white and pale cyan to deep steel (`#ffffff` to `#163e7a`); steel darks and cyan for contrast on the pale sand (white alone is weak there); a pale ice-blue light (`0xd8f4ff`).
- **Timing:** strike 0.14 s (Lightning's hold), ghost about 0.45 s more, mist 2 s, floor veins 2.4 s.
- **Layers:** the bolt's body, ferns, ghost, mist and snow, a pocket of mist round the struck body, floor veins.
- **Not:** pale Lightning (no violet of its own), Ice (no glass, crystals or teal), stamped snowflakes, repeated dark dots or pits, a heavy black outline, mist that rises.

**The checklist** (each judge scored pass or fail):

1. At the game camera it reads as Cold first: frost/rime lightning, not pale Lightning and not Ice.
2. Presence comparable to the pure Lightning arc at the game camera.
3. Strikes and re-strikes like lightning; the ferns grow and then hold still.
4. The mist hangs and sinks; it never rises.
5. The floor veins read as frost spreading over the stone, not stamped snowflakes or stickers.
6. No violet of its own; no repeated dark dots or pits.
7. Contrast on the pale sand: steel darks and cyan, without a heavy black line.

**Evidence per round** (`tmp/frost-loop/jobs.mjs`): a hold strip of eight frames 1/30 s apart (t = 0.600 to 0.833 s) at view 14 and at view 7, a timeline through release (0.05 to 3.3 s, measured with `--metrics`), the heavy recipe's hold strip at view 14, and (from round 2) the heavy recipe's floor veins at view 9, 1.0 to 2.25 s. References: the pure Lightning arc (`lightning,lightning/force`, approved: "looks good. Lets move on") as the bar for presence and rhythm, the Cold beam (`arcane,cold/force`) for Cold's material, and the concept sheet (`arcs/arc-frost-1.jpg`, panel 2 with panel 1's mist and the bottom row's veins). All renders `undying=1`.

## Rounds 0 to 2: polishing the draft before phase 1

These ran before the coordinator asked for phase 1; they polished the first draft's strips (what became mode 1).

| Round | Judge | Fails | Biggest problem (the judge's) | Built |
|---|---|---|---|---|
| 0 (the combo-12 draft) | ok | 1, 2, 5, 7 | "At game distance, the white core is the only part of the spell with a strong silhouette... enough continuous grey-blue frost behind the white detail for Cold to register" | Mist as a cool grey-blue (`vec4(tint * a, a)`, not white), 1.4x wider, denser, a thin veil under the ragged clumps; steel under the strike `half * 3.0`; fern stems `max(0.024, half * 0.7)`; a mist pocket round the struck body; the cyan glow reaching four half-widths. Floor veins rebuilt: a fan of one to three wandering veins away from the bolt (never a ring), a front spreading over about 0.35 s, pieces melting tips first |
| 1 | ok | 2, 5 | "Between strikes, the mist becomes the most visible part of the spell... at game scale you have to search for its spine" | Ghost spine `half * 0.85`, steel `half * 2.3`; the two first stems as hero fronds (1.3x long, 1.4x wide); the first floor vein a 1.5x runner; a ragged flat rime film under the veins (the mist's texture lying flat) |

Round 2 was rendered but not judged: the phase-1 request arrived first.

## Phase 1: three structures

All three share the ghost, mist, veins and light; they differ in the bolt's body (knob `3d.arc.frost.mode`).

1. **Bold strips** (mode 1): the strips and ferns pushed as far as they go: bolt 1.25x wider, glow 1.4x, ferns 1.35x likelier and 1.15x longer.
2. **Freezing vapour** (mode 2, `arc-frost-vapour.ts`): Cold's vapour ray-marched round the jagged path (the newest bolt and the one before it, 26 steps), dense white near the path to steel blue at its torn edges, its noise hanging in world space and drifting slowly down; there from the strike, thinning over 0.35 s; the ferns crisp on top, the core thinner.
3. **Rime crust** (mode 3): short matte frost needles bristling all round the bolt (two every 0.045 u), swept a little forward, thicker in clumps, growing with the ferns and then still; fewer ferns.

The judge saw them blind as A = 3, B = 1, C = 2, with the knob labels cropped off.

| | Judge | Fails | Coverage at peak | Motion (inner) | Contrast at peak |
|---|---|---|---|---|---|
| A, rime crust (mode 3) | ok | 2, 5, 7 | 0.093 | 0.089 | 0.084 |
| B, bold strips (mode 1) | ok | 2, 5 | 0.093 | 0.099 | 0.081 |
| C, freezing vapour (mode 2) | **good** | 5 | 0.094 | 0.123 | 0.069 |
| Pure Lightning arc (reference) | | | 0.106 | 0.054 | 0.085 |

The judge, verbatim:

> | Candidate | Game-camera verdict | Single biggest problem |
> |---|---|---|
> | **A** | **ok.** The white fringe reads as hoarfrost, but the pale floor swallows much of the bolt between flashes. | The needles are so evenly spaced that they turn the jagged path into a fuzzy cord. The kinks need room to show. |
> | **B** | **ok.** The branching sprays at the bends give a convincing window-frost read. The fresh strike lands clearly. | As the flash fades, the span between sprays gets faint enough that the eye loses the connection from staff to target. |
> | **C** | **good.** The white flash, steel-blue body, and frost at the bends read together as a Cold spell even at view 14. | The dark mist hugs both edges of the bolt too evenly. At the strongest bends it gives the arc a thick, smoky outline. |
>
> C on presence: "The steel-blue body keeps the whole path as easy to follow as the reference, including between flashes." All three fail 5 (C: "The broad, even glow around the floor forks makes them look stamped onto the stone").
>
> **Ranking: C, B, A.** From **B**, give C a few larger, clearly separated fern sprays at the sharpest kinks. From **A**, borrow the fine white needles just for the tips of those sprays.

**Winner: mode 2 (freezing vapour), now the default; runner-up mode 1 stays behind `3d.arc.frost.mode=1`.** Mode 3 was removed. Clips of all three as they were judged: `tools/spell-fx-review/vid/cb13-frost-mode{1,2,3}-14.mp4`. Then the user: "Frost looks like a good direction."

## Phase 2: polishing mode 2

Each round's critic was that round's judge (its biggest problem and up to three ranked changes); I weighed them and built what held.

| Round | Built | Judge | Fails | Motion (inner) | Contrast |
|---|---|---|---|---|---|
| 1 | The phase-1 judge's points: the vapour hangs 0.07 u below the bolt and swells and thins in lumps along it (radius x 0.6 to 1.4 by noise), its thinnest edge steel, never near-black; hero fronds at the two *sharpest* kinks (always spawned); floor veins without the broad glow, a narrower film, feathery barbs swept forward | ok | 2, 5 | 0.111 | 0.073 |
| 2 | Ghost spine `half * 1.15` at 0.65; older ghosts' ferns at half strength; floor veins and barbs moved into the floor layer so the mist veils them, white at 0.55, film `0.08 + hw * 5` | ok | 2, 5 | 0.113 | 0.072 |
| 3 | The newest ghost's spine `half * 1.45` at 0.85; floor film tapering `0.02 + hw * 6`, a third of the barbs skipped; vapour density 1.6 to 1.3 | ok | 2, 5, 7 | 0.108 | 0.074 |
| 4 | Presence named a third time running, so a structural change to the body: a dense rime thread right on the path inside the vapour (outside its noise), so the vapour itself draws the bends white between strikes; steel under the strike `half * 3.6`, the newest ghost's steel `half * 3.4` in a bluer tone; ferns off the other kinks 0.55 to 0.35 likely; the floor front creeping over about 0.55 s nearly evenly, a broken patch of frozen paving at the contact, a film tapering from the root, white veins 0.35 | ok | 2, 5 | 0.107 | 0.072 |
| 5 | The newest ghost's spine `half * 1.7` in tone 0.65; chain hops wider (`0.72 * 0.85^(link-1)`); the floor film only at the root, the fine veins over bare stone | ok | 2 | 0.107 | 0.072 |
| 6 (final) | The newest ghost's steel `half * 4.0`, spine back to `half * 1.4`; the vapour draws back 25 % from the path over 0.12 s after the flash, so the ferns' roots show | ok | 2, 5 | 0.114 | 0.073 |

Pure Lightning arc for comparison: motion (inner) 0.054, contrast 0.085, coverage 0.106. Coverage stayed at 0.093 in every round (it is the peak over the whole cast and the goblins' own Chilled status sits in it). Draws: 87 at most (the reference 83).

The judges' biggest problems, verbatim:

- Round 1: "Between strikes, the little white fern tips stay easier to see than the jagged line they grew from. At game distance that makes the eye lose the connection from staff to target while the spell is still being held."
- Round 2: "Between strikes, the mist becomes easier to follow than the bolt. The eye can still see *where it is cold*, but loses the sharp bend that shows *where the lightning struck*."
- Round 3: "Between strikes, I can see *where the cold air is* more easily than *which goblin the staff is connected to*. The close strip already has the right frost detail."
- Round 4: "The visual handoff from flash to ghost is too abrupt... The quiet beat needs a readable frozen bend of its own."
- Round 5: "During the gap before the 0.700 s strike, the ferns are still visible but their supporting kink nearly disappears. That makes them look suspended in fog." Item 5 passed for the first time: "the fork at 1.0 s gives way to a runner at 1.25 s with side branches visible by 1.5 s. You can trace the growth across the paving from its contact point."
- Round 6: "The newest bolt loses its silhouette too soon. At 0.733 s the eye can follow the flash all the way from the staff. At 0.633 s the spell occupies roughly the same space, but what catches the eye is a horizontal bank of mist." Item 5 failed again with unchanged veins: "by 1.75–2.25 s the residue reads as separate white sprigs laid on the paving."

**Stopped at six rounds** with the verdict at ok: every polish judge fails item 2 for the same beat (0.60 to 0.67 s, the trough before the next strike), and item 5 flips between rounds without the veins changing. Round 6's suggestions (not built): the newest ghost's spine in tone 0.5 with a 0.35 glow share, hero fronds 1.7x wide and 1.45x long, the floor veins' roots sharing one noise-edged patch with barbs at 0.22.

## Combo-14: Lightning's strands

The user, on the combo-13 build: "On frost, I really like the rime effect, its inspired to connect that with a lightning effect. However I miss the multiple parallel lightning strands thats present in the regular lightning effect. This feels like its building on an old rejected version of lightning? Maybe the first draft or something."

The cause: the Frost arc drew only Lightning's main channel. `ArcHop.strands()` in `lightning.ts` now gives every line Lightning draws (main channel, splits, twins, forks, tendrils), and the Frost arc draws all of them. Each strand gets the strike core and steel, and the ghost, at its own `half` and `i` as shares of the main channel's. Taper strands narrow along their length, and squared strands fade as k². Ferns grow on the main channel and the splits; twins and forks get fewer, shorter ones, and tendrils none (`FERNS_BY`). The vapour stays on the main channel. Mode 1 (the strips build) still applies and stays behind the knob. The rime, the vapour, the floor frost, the ghost and the mist are unchanged in kind.

Checklist item 8 was added: "has Lightning's parallel strands, splits and forks, as the reference arc does". The refs now include `lightning,lightning,lightning/force` as well. Codex hit its usage limit on round 1, so all three rounds were judged by fresh Claude subagents, each given the same prompt and images (`js1.txt` to `js3.txt`).

| Round | Verdict | Fails | What was built after it |
|---|---|---|---|
| s1 (all strands drawn) | ok | 7 contrast, 8 strands | Narrower steel under the side strands (main 2.6 to 3.0, others 1.6), a core floor of 0.75 for splits and twins with 1.2x glow, twin ferns cut to 0.15, the newest ghost's spine at 1.0 in tone 0.5, the LIGHT glow 0.6 to 0.8, vapour 1.3 to 1.0 with radius base 0.25 |
| s2 | ok | 7, 8 | Vapour 0.75 with radius base 0.16, the steel under the side strands at 2.2 and the main at 3.4, a 0.9 core floor and 1.2x width on splits and twins, a ghost spine floor of 0.8 for them, mist a shade more steel-blue |
| s3 (delivered) | ok | 2 presence, 7, 8 | Not built: side steel 1.3, main 2.4, vapour radius 0.10, ghost spine tone 0.2 at 1.3x, `uKDark` 1.4, `uKGlow` 1.3, ferns biased forward (0.92) |

**Stopped at three rounds, verdict ok, and item 8 still fails.** Every judge saw the forks. Every judge also said the splits and twins merge with the main channel under the steel and the vapour, so no stone shows between the threads.

The judges disagree on the steel. Round 1 asked for it narrower, round 2 wider, round 3 narrower again. I read that as the parallel lines being too close together at view 14 for any underlay to separate them.

With one Lightning rune (the even recipe), `boltStrands()` gives few side strands. The reference at two runes has many more, and the diff from the combo-13 build at view 7 is small (about 6,600 px).

So the real lever is probably the strands' spacing in `lightning.ts`, or extra parallel rime threads of the Frost arc's own, rather than more tuning of widths here. That is for the user to decide.

Delivered: `tools/spell-fx-review/vid/cb14-frost-{even-14,close,heavy-14}.mp4` and `img/cb14-frost-strip.jpg`.

## Combo-15: a snappier cycle, thinner cores, more strands, snowflakes

The user, on the combo-14 build: "it's pretty good, but I have a few concerns. 1. The update cycle is slow, I guess because the rime needs to grow. 2. The core beam looks very thick and there's mostly just this singular beam. We need to look into ways to resolve this. At a base, it seems we could reduce the time to grow the rime (or do it instantly) and increase the strands. I'm wondering if we could break off the rime into snowflakes to help amplify the effect, but I'm not sure if it will look good or not."

**What made it slow.** The growing ferns were only part of it. The rest:
- A replaced bolt's ghost (0.45 s) and the vapour (0.35 s) hung over the next strike.
- The newest ghost's spine was nearly as bright as a strike, so a new strike didn't read as new.

The fix came in three steps:
1. The ferns grow almost at once (`grow` 0.1 → 0.03 s).
2. The vapour thins faster (`vapourLife` 0.35 → 0.12 s) and is lighter (`vapour` 0.75 → 0.35).
3. The older ghosts go sooner (`ghost` 0.45 → 0.2 s, their ferns at 0.35). The newest bolt's ghost stays lit like Lightning's tail, with its spine at 1.1 in tone 0.2 and a 0.45 glow, over a narrower steel line.

**Thinner cores and more strands.** `lightning.ts` is untouched, so the pure Lightning arc is unchanged and no PSNR check was needed. Everything is in `arc-frost.ts`:
- `coreW` 0.6: the main channel's core and steel are 0.6 of their old width.
- `spread` 2: Lightning's splits and streaks are pushed further off the channel.
- `threads` 1.5: rime threads of the Frost arc's own, near-parallel strands beside the channel, more with each Lightning or Cold rune.

**Snowflakes** (`flakes`) are small pale six-armed stars shed from the rime's reach as a bolt fades, tumbling down. They lie near flat, because upright stars read as vertical ticks from the high camera. All three judges recommended the default 0, so they are off by default and stay behind the knob.

Codex was still at its usage limit, so the judges were fresh Claude subagents again. Each got the same prompt, plus focus items A to E: a snappy cycle, several strands at view 14, thin cores, the rime kept, and flakes on against off. They also got a strip from 0.6 to 1.6 s for the candidate and the pure Lightning arc side by side.

| Round | Verdict | A cycle | B strands | C thin | D rime | Flakes default | What was built after it |
|---|---|---|---|---|---|---|---|
| f1 | good | pass | partial | pass | pass | 0 ("practically identical") | vapour 0.5 and life 0.12, mist 0.8, ghost tone 1.3 for 0.35 s, dark 1.2, spread 2, threads 1.5, flakes bigger and laid flat |
| f2 | ok | fail ("flash, dead, flash") | partial | pass | pass | 0 ("stamped asterisk stickers") | the newest ghost lit (spine 1.1, tone 0.2, glow 0.45, steel 2.2), older ghosts 0.2 s with ferns at 0.35, vapour 0.35, flakes 0 |
| f3 (delivered) | ok | pass, caveat | pass, just | pass | pass | 0 | not built: ghost tone 1.8 for 0.3 s, dark 1.6, fern length 1.3 |

**Stopped at three rounds.** The user's two concerns are met. Each strike lands whole and at once, and the core is thin with two or three strands at the game camera.

Two problems remain, named by every judge:
- Between strikes the arc is weaker than the Lightning arc, which keeps a bright line in every frame.
- The steel contrast at view 14 is weak.

Round 3's untried knobs (`ghostTone` 1.8, `ghost` 0.3, `dark` 1.6) are the next step, but a longer ghost works against the snappier cycle the user asked for. Item 8 (strands), which failed in every round of combo-14, passed in f3.

Delivered:
- `tools/spell-fx-review/vid/cb15-frost-even-14.mp4`, `cb15-frost-close.mp4`, `cb15-frost-heavy-14.mp4`
- `cb15-frost-noflakes-14.mp4`, flakes at 0, the default, so the same render as even
- `cb15-frost-flakes-14.mp4`, flakes at 1, for comparison
- `img/cb15-frost-strip.jpg`

## Where I disagreed or held back

- The phase-1 judge called the same build "good" with presence passing ("as easy to follow as the reference, including between flashes"); six fresh judges after it called it ok with presence failing, on renders that changed far less than the phase-1 builds differed. Part of that is judge variance; part is that each round's evidence showed only one candidate, where phase 1 showed three side by side. The final has more definition between strikes than the phase-1 build, not less (the rime thread, the wider steel ghost, the receding sheath).
- I kept to tuning on the ghost's widths and tones after round 4: the spine is a world-width strip, about 1.5 px at view 14, so widening it further turns it into the "heavy black line" the spec rules out. The rime thread in the vapour (round 4) was the structural answer; at view 7 it draws the bends clearly between strikes, at view 14 it is subtle.
- Lightning's own arc gets its presence between strikes from a wide violet haze that outlives the bolt. The Frost arc's equivalent is the vapour and the mist; pushing them wider wins presence and loses the bolt inside them (rounds 2 and 3 say exactly that), so the open question is the balance, not the parts.
- Round 0 to 2's mist sweep found the knob ids are `3d.arc.frost.mist` (not `uKMist`): `knobs3d.ts` drops the `uK` prefix.

## Lessons

- A ray-marched sheath round a jagged path works with the path as a uniform array (20 points, two paths, the distance loop shared between the sheath and its thread); 26 steps were enough at both cameras.
- On pale sand, Cold's presence comes from its steel-blue thin edge, not from white: the phase-1 judge read the vapour's steel body as the thing that "keeps the whole path as easy to follow as the reference".
- A floor effect that should read as spreading needs an asymmetric fan from a contact point, a front that moves at a visible speed (about half a second), and its film at the root rather than under every twig.

## The prompts

In the job folder (`tmp/frost-loop/`): `judge-head.txt` (the spell, Cold's card, not-Ice and not-Lightning, the user's words, the spec, the checklist, how to read the strips), `mkjudge.sh` (one candidate: its five images, the Lightning arc's three, the Cold beam's hold strip, the concept; and the ask for a verdict, the checklist, the biggest problem and up to three ranked code changes in `arc-frost.ts`), `mkjudge3.sh` (phase 1: three candidates, the ask as in the steam-2 record's phase 1), `ask.sh` and `codex.sh` (`gpt-6.2-astra`, read-only, fresh each call). Each round's answer is `j0.md`, `j1.md`, `p1j.md`, `jq1.md` to `jq6.md`; the code at each round is kept as `arc-frost-*.ts.txt`.
