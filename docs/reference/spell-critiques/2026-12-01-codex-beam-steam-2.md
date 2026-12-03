# Codex on the Steam beam, round combo-5 (2026-12-01)

Recipe `arcane,arcane,fire,water/force`; file `game/packages/client/src/view3d/fx/beam-steam.ts`. The protocol: three structurally different candidates, an absolute judge on consecutive-frame strips (not stills), then up to six critic rounds on the winner. The previous round's record: [2026-12-01-codex-beam-steam.md](2026-12-01-codex-beam-steam.md).

## The user's words

- On the concepts: "its hard to tell from the concepts which one look best. I think the key is that it should be a pretty concentrated jet of steam, where the arcane power is keeping it shaped until it lands"
- On combo-4: "it looks too slow, a cloud drifting insted of a scalding spray"
- Today: "Steam looks kinda cool, but not like a beam, it's moving 10x too slow."

## Phase 0: spec

- **Job:** a held, scalding beam: Arcane's straight line from staff to target, worn as pressurised steam.
- **Silhouette:** a concentrated straight jet about the Fire beam's width, a short clear-ish spout at the staff, opening into a burst that splits round whatever it hits. Nothing wider than about twice the beam, held or after release.
- **Movement:** fast. Features race along the beam at beam speed (the Fire beam's flow is 12 + 1.5n u/s, about 16.5 u/s at its 3 runes); the front travels out at 26 u/s like Fire's, so the launch reads as steam thrown; at the hit the steam bursts and climbs fast; on release the column is eaten from the staff outward in about 0.7 s.
- **Colour:** cream lit, neutral grey in the rolls (never blue), pale peach heat only at the staff; Arcane, if visible at all, only as the force holding it (pale warm-white rings with a violet edge).
- **Timing:** launch 0 to 0.2 s (front out), held, release 0.7 s, wisps up to 1.4 s more.
- **Layers:** the ray-marched volume (body, hit and launch), scald puffs at the hit (particles), a few rising wisps, damp floor strip.
- **Not:** a drifting cloud, a wide plume, a flat strip, water, frost mist, anything blue; a hit that hides the target; smoke or wisps left wider than twice the beam.

**What made combo-4 fail:** the noise flowed at about 2.25 u/s (`x * 1.6 - uClock * 3.6`) and its rolls at 1.7 u/s: 6 to 7 times slower than the Fire beam's, so it read as a cloud drifting. It also swelled to a radius of about 0.33 plus rolls climbing up to 0.95 above the line, so it read as a plume rather than a jet, and its release spread and rose (R x1.8, rising 1.25).

**What the user liked and we keep:** the warm-lit billowing volume with grey rolls (the light from beyond the beam, the one-sample facing term), the cream/grey/peach palette.

## Phase 1: three structures

All three share the light (from beyond the beam), the palette, a front travelling out at 26 u/s, a hit (a fan against the body, a shell splitting round it, a burst as the front lands), release eaten from the staff outward in about 0.45 s (`after * 2.2`), smaller faster scald puffs and fewer, narrower wisps. They sat behind the knob `3d.beam.steam.mode`.

1. **Pressurised volume** (`dens1`): combo-4's billowing tube, narrowed to about the Fire beam's radius, its noise stretched 3x along the travel and racing at uV = 14 + 1.5n (20 u/s at 4 runes), swells travelling at the same speed.
2. **Core and shearing billows** (`dens2`): a narrow hot core whose streaks race at 1.3 uV (26 u/s), with two rows of billow cells carried out at 0.7 uV (14 u/s), each swelling and lifting off to one side the further it has gone.
3. **Arcane containment** (`dens3`): the steam in a tight channel pinched by rings racing at uV (1.5 u apart), each glowing pale where it grips, flaring open into the billow a stride before the hit.

A first render of 2 and 3 spaced their cells 0.72 and 0.75 u apart; at 14 to 20 u/s that's most of a 30 fps frame's travel, so they strobed backward. Respaced to 1.15 and 1.5 u before judging.

| | Feature speed along the beam (u/s) | Width at the game camera (px, median) | Motion in the middle (`--metrics` inner) |
|---|---|---|---|
| Fire beam (reference) | 16.5 (noise and pulses at 12 + 1.5n, n = 3) | 10 (6 to 22) | 0.42 |
| combo-4 Steam | 2.25 noise, 1.7 rolls | 24 | 0.15 |
| 1 pressurised volume | 20 | 22 | 0.30 |
| 2 core and billows | 26 core, 14 billows | 15 | 0.43 |
| 3 containment | 20 | 11 | 0.27 |

(Width: the longest run of pixels departing from the floor in a column a third of the way along, `tmp/steam5/width.py`; it under-counts thin orange gas on the sandstone, so Fire's figure is low.)

**The judge** (`gpt-6.2-astra`, fresh, A = 3, B = 1, C = 2), verbatim:

> | Candidate | Game-camera verdict | Single biggest problem |
> |---|---|---|
> | A | **Weak.** The line from staff to goblin is unmistakable, but it looks like a white rod with bright joints. | Only the joints convey speed. The material between them looks solid. |
> | B | **Ok.** A continuous, shaded jet reaches the goblin, though its broad white face makes it look heavy. | The folds merge into a smooth ribbon at game distance, which understates how fast they travel. |
> | C | **Ok.** The narrow jet and fast-moving puffs read at game distance, and the slight rise suggests hot vapour. | The larger puffs look like separate balls riding on the beam. |
>
> Checklist: A fails 3 (even white face, hard edges) and 6; B fails 6 ("The jet gathers width immediately, leaving little sense of pressure or heat where it emerges"); C fails 6 ("the first expressive puff happens downstream. The staff end stays faint"). All three pass speed: "a bright joint advances roughly 30 px per frame ... Fire's bright knot advances roughly 22 px"; B "roughly 23 px per frame ... on pace with Fire"; C "roughly 22 px per frame".
>
> All three clear quickly. By the 1.632 s release frame, I can't pick out a rising wisp on the struck goblin or a distinct damp patch on the stone.
>
> **Best first: C, B, A.** Give C a little of B's overlap and grey shading so successive puffs roll into one another while their forward travel stays visible. Borrow A's tight confinement for the first staff-length, with a small peach glint where the steam is born.

**Winner: 2 (core and shearing billows); runner-up and fallback: 1.** My own read agrees: all three finally read as beams and move; 2 has the most life, but its puffs read as separate cotton balls on a thread; 3 is a segmented white rod.

## Phase 2: refining structure 2

| Round | What the critic said, in a line | Built | Kept? | Speed (u/s) | Width (px) | Motion in the middle | Judge |
|---|---|---|---|---|---|---|---|
| 1 | Join the billows into a rolling jet (cells stretched 1.65x along, closer to the core, no random gaps); a fuller core and a nozzle knot at the staff; peach only in the first 0.9 u; keep particle rates after release (dropping the rate to 1e-3 erased living particles); wisps born at the struck end; a longer-lasting damp floor | All | Kept | 26 core, 14 billows | 16 | 0.19 | ok; fails 4 and 6 |

Judge, round 1 (verbatim): "**Candidate A — ok.** At the game camera, the narrow jet reaches the goblin quickly. The soft white puff at contact makes the hit feel gentler than a scalding spray." Fails 4: "the vapour gathers into one rounded puff over its torso. A split around the body or a curl rising off it is hard to see." Fails 6: "it starts as a blunt white puff. During the hold, the first stretch out of the staff is nearly featureless." Biggest problem: "The impact loses the sense of pressure that the moving shaft establishes. A tight split around the goblin, followed by a short rising curl, would make the hit read as hot steam."
| 2 | Replace the hit's fan, shell and burst with two lobes deflecting to either side with a gap on the axis; scald puffs thrown to the sides and curling up, born only once the front lands, fewer and fainter; pressure surges (a denser band every 1.8 u at 0.9 uV, 18 u/s) racing along the jet; the launch tip tapered while the front travels; peach heat freed from the core-only test and stronger | All | Kept (the shaft is better; the hit isn't fixed) | 26 core, 18 surges, 14 billows | 16 | 0.21 | ok; fails 4 and 6 |

Judge, round 2 (verbatim): "**Candidate A — ok.** At the game camera it reads as a fast, concentrated steam beam. The staff and impact are harder to pick out than the moving jet between them." Speed: "steam crests advance roughly 14 pixels per frame at view 14 versus 15 for Fire." Fails 4: "A small curl dips at contact and the goblin stays visible, but the steam mostly bunches against its near side. A split around the body is hard to see." Fails 6: "the first puff is faint and the held staff end settles into a plain white stem." Biggest problem: "The hit gives the weakest impression of pressure. Turn the last roll sharply around the goblin's silhouette and let a thin wisp rise off it."

**Plateau:** the same biggest problem (the hit) twice in a row, and the verdict didn't move. Per the protocol I asked the advisor for a different approach rather than a third tweak of the hit's shape.

**The advisor** (`gpt-6.2-astra`, asked for a different approach to the hit, not tweaks), in short: tuning the hit's shape couldn't work because (1) `gL` is the *near edge* of the body's collision circle, so the torso's centre is about 0.47 u beyond it, and round 2's lobes, centred 0.13 u *before* `gL`, opened their gap in front of the goblin; (2) `max(core, billows, hit)` let the last billow fill that gap, and the hit noise's `sign(h.z) * uClock` moved features *toward* the axis; (3) the hard depth stop cut away the part of a far-side roll that projects onto the torso. Its approach, built as round 3: the jet is *spent* into a fork (`feed` fades the core and billows out from `gL - 0.08`); a folded two-branch tube of segments (nose, cheek, shoulder, a rising, narrowing tip) runs round both flanks and curls up, its noise flowing along each branch; the march looks 0.42 u past the depth over the body (only the fork is drawn there) and caps the steam over the body at 0.38 alpha, as `beam-fire.ts` does; and a peach throat at the staff with a density floor, kicked wider as the beam starts.

| Round | Built | Kept? | Speed (u/s) | Width (px) | Motion in the middle | Judge |
|---|---|---|---|---|---|---|
| 3 (advisor) | All of it, mode 2 only (`hitField` stays for mode 1) | Kept, on my own read | 26 core, 18 surges, 14 billows, about 6 along the fork | 16 | 0.22 | **Not judged:** Codex hit its usage limit ("try again at 4:36 AM") on this round's judge call; the critic model too |

My read of round 3 (no judge available): at the close camera a white curl now wraps round the near side of the goblin with the body showing through it, instead of the round puff in front of it; at the game camera it's a small improvement, still subtle. The shaft is unchanged. The peach throat doesn't show in the strips: at this angle the wizard's hat and hands cover the first 0.2 u, so the staff end still reads as a plain white stem.

### Closing the round (2026-12-02, Codex back)

**The judge on round 3** (`gpt-6.2-astra`, fresh, alone; `tmp/steam5/j3`), verbatim: "**Candidate A — ok.** At the game camera, the narrow jet moves fast enough to feel pressurised. It loses that force at the goblin, where the shaft simply seems to end." 1, 2, 3, 5 pass (2: "A's rolls advance roughly 13–16 pixels per frame at view 14, close to Fire's 15"). 4 fails: "The goblin stays visible, but the small puff at contact barely breaks the shaft's silhouette. A split around the body or a rising curl is hard to pick out." 6 fails: "The front reaches the goblin by about 0.20 s, but it starts as a faint white thread. During the hold, the staff end remains the least distinct part of the jet." Biggest problem: "The impact. The steam stays confined on its way to the goblin, but there's too little change in direction when it lands to sell the scald." My read agreed: the advisor's fork was there in the code but too small and faint to see at either camera.

| Round | What the critic said, in a line | Built | Kept? | Speed (u/s) | Motion in the middle | Judge |
|---|---|---|---|---|---|---|
| 4 (finishing round 1) | Make the existing fork visible: an earlier, wider split (cheek at 0.38 across, segments 0.21 thick), a longer rising curl to 0.94 up, the fork denser (`1.35 * lane.x + 0.18`), the march 0.58 u past the depth over the body (alpha cap kept at 0.38); the held nozzle moved out past the wizard's hands (throat centred 0.38 u out, 0.32 long, mouth 0.72 uW, density 1.35); the launch tip pinched to 55 % of the radius, not 22 % | All, as given | **Kept (final)** | unchanged: 26 core, 18 surges, 14 billows | 0.195 (inner 0.20) | **good**, every item passes |

**The judge on round 4** (fresh; shown beside round 3 as A = round 3, B = round 4; `tmp/steam5/j4`), verbatim: "**Candidate B — good.** The jet holds a straight line until contact, then kicks upward around the goblin. That change of direction makes the pressure readable at game distance." Checklist: 1 pass ("The shaft stays tight all the way to the hit, where the vapour has room to spread"); 2 pass ("The crests advance roughly 12–15 pixels per frame at game distance. The close strip confirms about 20–24 pixels per frame, comparable to Fire's 22–24"); 3 pass ("Shaded rolls read as dense vapour, and the lift at contact reinforces the steam read. The brightest parts look a little chalky"); 4 pass ("Steam visibly splits and climbs around the contact while the goblin's silhouette stays legible. The upper branch is stiff"); 5 pass ("The extra width is local to the held impact. The release tail clears without swelling beyond about twice the shaft width"); 6 pass ("A small, dense puff anchors the jet at the staff while the leading roll travels outward. The source remains visible during the hold"). Biggest problem: "the rigid diagonal at impact. It holds nearly the same angle through all seven frames, so the eye can read it as a second beam." Its suggestions (not built; the round passed): "Borrow A's clearer view of the goblin's torso by shortening B's upper branch and letting its tip curl upward and fade"; "A small peach highlight where the steam is born". Round 3 in the same call: ok, failing 4 and 6 as before.

My read agrees: at view 14 the jet now visibly forks round the goblin and lifts, the goblin shows through, and the staff end has a small knot instead of a bare stem. The upper branch is a fixed diagonal, as the judge says; if the user finds it reads as a second beam, shorten the curl (`tip` in `steamFork()`) first. Final evidence: `shots/fx/cb5-steam-r4-{hold14,hold9,launch,release}.png`, `shots/fx/cb5-steam-final-pack/`, `shots/fx/cb5-steam-final.mp4` (with `-clip.png`), re-rendered from round 4.

Mode 3 (containment) was removed at the end; mode 1, the runner-up, stays behind `3d.beam.steam.mode=1` (default 2).

## Where I disagreed or held back

- Phase 1, before judging, I respaced modes 2 and 3's travelling cells (0.72 and 0.75 u to 1.15 and 1.5 u): at 14 to 20 u/s the first spacing strobed backward on 30 fps strips. Rule: a repeating feature along a beam must be spaced more than twice one frame's travel.
- The protocol's release strip (1.5 to 2.6 s) caught nothing: in the lab's sparse scene the goblin dies about 1.2 s in and the beam lets go about 1.45 s. I used 1.1 to 1.9 s.
- The critics' changes were all built as given; none made it worse on the strips. Round 1's point that dropping a `streamMotion` layer's rate to 1e-3 on release erases its living particles (birth times are rebuilt from the rate) is worth checking in the other beams.

## Lessons

- Speed was the whole complaint and it was one constant: combo-4's noise flowed at 2.25 u/s. Every structure at beam speed (14 to 26 u/s) passed "visibly fast" first time. Measure features in u/s against the Fire beam's before anything else.
- A narrow beam shows less of the grey-roll shading that made combo-4 "cool": the lit/shadow split needs a few march samples across the body, and at the game camera the jet is about 16 px wide. The warm grey reads at the close camera; at the game camera it is mostly white.
- For a hit, know what the line's end point *is*: here the near edge of the collision circle, not the body's centre.

## The prompts

The prompt files are in the job folder (`tmp/steam5/`: `judge-head.txt` with `mkjudge.sh`, `critic-head.txt` with `mkcritic.sh`, `adv.txt`).

**Judge** (fresh each time; phase 1 with three candidates, later one): the spell; Steam's card; the user's three quotes verbatim plus the Fire notes; the six-item checklist; how to read the strips (hold strips are seven frames 1/30 s apart, view 14 the game camera, view 9 closer; launch 0 to 0.25 s; release 1.1 to 1.9 s; ignore the Burning flame); the images per candidate (hold at view 14, hold at view 9, launch, release, eight moments at the close camera), then the same for "REFERENCE (a Fire beam the art director accepted: 'it looks pretty good'; the bar for beam speed, width and energy, not for colour)", then the concept ("mood, not a spec; the art director's words outrank them"). The ask:

```
Judge each candidate (A B C) on its own against the bar (the REFERENCE beam and the art director's words), not against each other and not against any earlier version. For each candidate:
(1) At the game camera, which word would the art director use: terrible / weak / ok / good? One line why.
(2) Pass or fail on each of the six checklist items, one short reason each (use the consecutive-frame strips for motion).
(3) The single biggest problem.
Then rank the candidates, best first, and say in two lines what the best one should take from the others, if anything.
```

**Critic** (`gpt-6.1-terra`): the same spell, card, quotes and checklist; the code path and a paragraph on mode 2's structure; PREVIOUS ROUNDS (what changed, the judge's last verdict, the motion numbers); the build's five images, Fire's two hold strips, the concept. The ask:

```
Name up to three changes that would most improve it against the checklist and the art director's words, ranked. Structural changes (a different shape for the billows, a new layer, removing a layer) are welcome, not only values. Give each as an exact code change in beam-steam.ts (what to change, to what), and say what it fixes in the images. Keep the cost in mind: it's a ray march with 30 steps and 3 density samples per step on a basic machine, so don't add more samples per step. Don't score it.
```

**Advisor** (`gpt-6.2-astra`): the critic's head, the rounds so far with the judge's repeated hit and staff-end failures, the round-2 strips and Fire's close strip. The ask:

```
THE ASK (you are an advisor, not a tuner). Tuning the hit's shape has plateaued. Read beam-steam.ts (dens2, hitField, hitNoise, main's march and its depth stop) and beam-fire.ts (how its hit wraps the body: the march looks a little past the scene depth near the hit, and the fire over the body is capped see-through). Propose ONE different approach for the hit (and, if it fits in the same change, the staff end) that would make the steam visibly split round the body and rise off it at the game camera. Explain why the current approach can't get there, then give the approach as concrete code for beam-steam.ts. Don't add density samples per march step. Text only.
```
