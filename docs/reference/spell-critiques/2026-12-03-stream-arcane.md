# The Shard stream carrying Arcane, round sx1 (2026-12-03)

Recipe `ice,ice,arcane/force` (also `ice,ice,ice,ice,arcane/force`): Ice's Force, the Shard stream (`fx/ice-stream.ts`, kept by the user: "looks great"), carrying Arcane. Ice leads, so the shards keep Ice's look and flight; Arcane changes what happens where each lands. File `game/packages/client/src/view3d/fx/stream-arcane.ts` (class `StreamArcane`, registered with `IceStreamFx.carry(EL.arcane, …)` in `view3d/spells3d.ts`; the hook is `fx/stream-extra.ts`). Its pieces are drawn by `fx/stream-bits.ts` (one draw call of segments, shared with the Cold extra). Knob group `3d.stream.arcane`.

The loop is [the judged loop](../../vfx-workflow.md#5-iterating-without-the-user-the-judged-loop), small: a fresh Claude subagent (Sonnet) judged each round; Codex (`gpt-6.2-astra`, text only, frames attached) gave the final check.

## The rules (sim `effects.ts` tickMissiles)

Mod `burst`: only when a shard strikes a body, a disc of `SHAPES.burstRadius` = 1.4 u at 0.4 of the shard's hit hits everyone round it but the body struck, centred where the shard was in the tick it hit. A ground landing does nothing extra. So the look draws an area only on `land.hit >= 0`, and its reach is exactly 1.4 u. The hook records a shard's last position from the tick before it ended, so the look centres the burst one step on (`x + dx * speed / 60`), where the sim's disc is.

## The concept and the user's words

[`stream-extras-1.jpg`](../spell-concepts/missiles/stream-extras-1.jpg): panel 5 (the coordinator's pick): "on each struck shard a small, snappy magenta rune-ring flicker and a white-hot point: many small bursts, quick, not one big one, readable not a mess", with panel 6's aftermath (faint violet wisps, quickly gone). The extra shows mostly at each landing, plus a small touch on shards in flight.

The user on related Arcane work: "Arcane explosion should look less like gas" (the [Arcane boulder](2026-12-03-arcane-boulder.md): discrete pieces); "I don't know if the runes will read at speed". Arcane's palette: magenta to white-hot, a dark violet rim. No repeated dot patterns on surfaces; no gassy particles.

**Motion line:** each struck shard pops: a white point for two frames, a broken halo of rune-arcs flicking open and gone, a few blades flung low, a thin ring racing out to the reach and fading; a couple of violet threads drift up after. Snappy, a quarter second of action per hit; many of them overlapping on a target under a dense stream.

## The spec

- **Job:** show which shards struck a body and how far each burst reaches (1.4 u), without ever drawing an area for a ground landing.
- **Silhouette:** per hit, a small halo of arcs round a white point, and a thin ring on the floor at the reach.
- **Leading element:** Ice (shape, flight, material); Arcane only the burst and a rim in flight.
- **Movement:** snapping out under drag, never halting; no drift except the rising wisps.
- **Colour:** white-hot core, saturated magenta, dark violet rim and underside (`arcRamp`, the boulder's).
- **Timing:** point 70 ms (held two frames), rune-ring 130 ms, blades about 150 ms, reach ring thrown to 1.4 u in 90 ms and gone by 260 ms, wisps 0.1-0.9 s.
- **Runes:** more Arcane, a slightly bigger point and ring and more blades; Ice's runes give more shards (more bursts).
- **Budget:** about 200 segments per live burst; one draw call.
- **Not:** one big explosion, a gas cloud, an area where a shard hit the ground.

Checklist: (1) bursts only on bodies, no area on ground; (2) reach reads as 1.4 u and no further; (3) many small quick bursts, readable, also in the crowd; (4) discrete pieces, no gas, no dot patterns; (5) Arcane palette, not washed-out pink; (6) Ice the main material, the flight touch visible but small; (7) faint violet wisps, quickly gone.

## Versions

### v1

As the spec, with thin pieces (ring line 0.05-0.09 u, tracer a faint additive streak). (A first build drew nothing: `flat` and `half` are reserved words in GLSL ES 3.00; then the floor ring faded out in the soft depth fade, so flat pieces skip it.) The halo was first laid across the shard's heading and read as a vertical bar from the game camera; it now faces the camera.

Judge (Sonnet): **weak**. 1 pass, 2 partly, 3 fail, 4 partly, 5 fail, 6 pass, 7 fail. Matches: partly. "Biggest problem: contrast and scale. The bursts are pale, thin and low-saturation on a bright sandstone floor, so at game distance they vanish." Suggested a dark violet rim under every bright element, a thicker ring stroke and a bigger white point held about two frames, and a bolder tracer.

### v2

Saturated heat on every piece (ring line and halo in magenta, white only at the core); the point held white for two frames (70 ms); the halo and ring 1.5-2x thicker; the ring's fill more covering; blades tapered streaks. A trial with a long covering tracer (0.9 u) made the shards read as pink bolts, so it's 0.4 u at most, behind the shard's own streak.

Judge (Sonnet): **ok**. 1 pass, 2 partly, 3 partly, 4 pass, 5 partly, 6 pass, 7 fail. Matches: partly ("The close view matches panel 5 well... At game distance it is too faint and small, and the aftermath wisps are missing"). "Biggest problem: At game distance the bursts lose their punch."

### v3

A dark violet band under the reach ring (covering, its outer edge on 1.4 u), so the ring reads on pale stone at game distance; the halo thicker again; the wisps wider, deeper and longer (0.5-0.7 s).

Final check (Codex `gpt-6.2-astra`, frames `sx1-arcane-v3-*` and the concept attached; it suggests, it doesn't grade): **ok**. Matches: partly ("The magenta flicker reads as Arcane and clears quickly, but the individual shard strikes are hard to pick out at game distance"). "Biggest problem — the floor rings dominate. From 0.77 to 0.90 s in the 4-Ice strip, overlapping bands read as one pulsing target marker under the goblin. Even 2 Ice produces a bullseye at 0.85 s. In panel 5, your eye goes straight to the white-hot point where the shard meets the body." Suggested: keep each ring's exact 1.4 u reach but halve its stroke, reach the edge sooner and fade by about 150 ms; concentrate the point's brightness in the first 30-40 ms; dim the in-flight tracer.

### Final (v3 plus Codex's cheaper changes; not judged again)

The reach ring reaches 1.4 u in 70 ms and is gone by 180 ms, its line thinner (0.05-0.09 u, under it the dark band); the tracer dimmed to 0.55. The point already held its peak for the first 35 ms. This pulls against the Sonnet rounds (which wanted the ring bolder at game distance); the dark band keeps it readable while thinner. Sheets: `sx1-arcane-final-close.png`, `-final-four.png`, `-final-two.png`; clips `sx1-arcane-final-four.mp4` and `-final-two.mp4` (2 s from 0.2 s, view 14, `game/shots/fx/`).

## Knobs (`3d.stream.arcane`, all default 1)

`point`, `ring` (the rune-ring halo), `reach` (the floor ring), `blades`, `wisps`, `flight` (tracer), `glint` (ground landings), `light` (a violet light per burst, the two newest only).

## Open problems

- **The bullseye.** A 4-Ice stream hits one goblin several times in a quarter second, so its rings stack into concentric bands. Each is the true reach of a true burst; whether many rings or one marker reads better is the user's call. An option, not built: draw the floor ring only for a body's first burst in each 0.2 s, as the Cold extra does with its puffs.
- **The rune-ring halo** faces a fixed camera pitch (camera3d.ts, about 46°) rather than the live camera; fine for the game camera, tilted in the lab's other views.
- **The wisps** are faint; the judges couldn't find them at game distance, partly under the Ice stream's own mist. Fine by the brief ("faint, quickly gone"), but the panel-6 aftermath barely shows.
- **Runes:** the halo's rune ticks don't read as runes at speed (the user's doubt holds); they read as notches in a broken ring, which is enough.

