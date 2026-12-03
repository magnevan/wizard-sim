# The Shard stream carrying Cold, round sx1 (2026-12-03)

Recipe `ice,ice,cold/force` (also `ice,ice,ice,ice,cold/force`): Ice's Force, the Shard stream (`fx/ice-stream.ts`, kept by the user: "looks great"), carrying Cold. Ice leads, so the shards keep Ice's look and flight. File `game/packages/client/src/view3d/fx/stream-cold.ts` (class `StreamCold`, registered with `IceStreamFx.carry(EL.cold, …)` in `view3d/spells3d.ts`; the hook is `fx/stream-extra.ts`), drawn with `fx/stream-bits.ts` (shared with [the Arcane extra](2026-12-03-stream-arcane.md)). Knob group `3d.stream.cold`.

The loop is [the judged loop](../../vfx-workflow.md#5-iterating-without-the-user-the-judged-loop), small: a fresh Claude subagent (Sonnet) judged each round; Codex (`gpt-6.2-astra`, text only, frames attached) gave the final check.

## The rules

Cold's mod is `shatter`, which adds nothing to a stream shard: Cold only adds its chill to each shard's own hit. No area at all. So the look stays inside each shard's own small reach, and it must not join up into a patch that reads as an area.

## The concept and the user's words

[`stream-extras-1.jpg`](../spell-concepts/missiles/stream-extras-1.jpg), panel 3 (the coordinator's pick): "each shard puffs white frost that washes on a little in the flight direction and sinks", scaled down to the rule: "a colder, whiter, denser breath puff at each landing that sinks, and frostier breath in flight, all within the shard's own small reach. Quiet; Ice stays the main material." The user on the [Frost boulder](2026-12-03-frost-boulder.md): the snow cloud above and obscuring, the tail straight, snow falling after. Cold's look: `fx/cold.ts`. No repeated dot patterns; no gassy particles that move unnaturally.

**Motion line:** where each shard ends, a small dense white puff bursts out, is carried a hand's width on the way the shard flew, stops in the air and sinks, gone in well under a second; a couple of flakes drift down after. In flight, each shard trails a short white frosty wake.

## The spec

- **Job:** say "these shards carry extra cold" without drawing any area.
- **Silhouette:** a white puff at each landing, a white wake behind each shard.
- **Leading element:** Ice (shape, flight, glitter, the approved breath mist); Cold only whiter frost.
- **Movement:** burst out, carried on under drag, sink; flakes falling slowly.
- **Colour:** white heart, cool blue rim (no cyan glow).
- **Timing:** burst 0.1 s, the puff gone by about 0.6-0.85 s (by runes), flakes 0.1-1.2 s.
- **Runes:** more Cold, slightly bigger puffs and more of them; Ice's runes give more shards.
- **Budget:** under 10 pieces per landing; one draw call.
- **Not:** a frost cloud attack, a patch on the ground, a frost ring.

Checklist: (1) no area, nobody looks chilled who wasn't struck; (2) each landing a whiter, denser puff that washes a little forward and sinks; (3) frostier breath in flight, visible but small; (4) quiet, Ice the main material, no smothering; (5) not gassy, natural motion, no dot patterns; (6) reads as "Cold added" at game distance.

## Versions

### v1

3-5 soft lumpy puffs per landing (out to 0.5 u, washing 0.35 u, sinking, 0.9 s), 1-3 small flakes, and a faint frosty wake on each shard.

Judge (Sonnet): **weak**. 1 pass (marginal), 2 partly, 3 fail, 4 pass, 5 partly, 6 fail. Matches: partly. "Biggest problem: at game distance the landing puff is too small and too low-contrast to read as Cold. The effect is safe but invisible." Suggested denser, more opaque puffs with a white core and cool rim, about 1.3x; a visible plume along the flight; a visible wake.

### v2

Denser puffs (a covering white heart, a broken cool-blue rim), up to about 0.6 u, each drawn out behind along the flight into a short plume, living 1.1-1.4 s; a brighter wake. A first try washed 0.35 u and reached the next goblin, so the wash is 0.25 u.

Judge (Sonnet): **ok** ("leaning weak at game distance"). 1 pass (marginal), 2 pass, 3 partial, 4 partial, 5 partial, 6 pass (weakly). Matches: partly. "Biggest problem: at 4 Ice the stacked puffs merge into one opaque, uniform white mass that hides the goblin, which is cloud-like rather than a frost puff." Suggested capping the stacking, lumpier puffs, bigger slower flakes.

### v3

A landing within 0.6 u (or on the same body) and 0.2 s of a full puff gets a faint echo (two small puffs at 0.35, shorter) instead of another full one; lumpier puffs (harder noise cut); flakes bigger (0.095 u) and slower (0.55 u/s), from the top of the puff, only on full puffs; the wake moved behind the shard (it had washed the painted shard white).

Final check (Codex `gpt-6.2-astra`, frames `sx1-cold-v3-*` and the concept attached; it suggests, it doesn't grade): **ok**. Matches: partly ("The shards still read as clear ice, and the white frost is visible at game distance. The little forward wash and sink are hard to pick out"). "Biggest problem — repeated hits make Cold look like a patch on the ground. Through the 0.75–1.22 s strip, the shards change position every frame, but the white mass at the goblin's feet holds much the same silhouette. In the crowd, adjacent puffs visually join across the gap between goblins. That suggests an area of chill." Suggested: a dense core for about 0.1 s, then sink and fade by about 0.4 s; pull the outer edge in to about one goblin radius; taper and dim the wake.

### Final (v3 plus Codex's changes; not judged again)

The puffs pulled in to about one goblin radius (0.14 → 0.36 u, spread 0.05-0.13 u), the plume shorter, life 0.6-0.85 s by runes (echoes 0.7 of that), the wake narrower and at 0.6. Codex's 0.4 s was not taken: it would cut the sink the brief asks for. Sheets `sx1-cold-final-close.png`, `-final-crowd.png`, `-final-four.png`, `-final-two.png`; clips `sx1-cold-final-four.mp4` and `-final-two.mp4` (2 s from 0.2 s, view 14, `game/shots/fx/`).

## Knobs (`3d.stream.cold`, all default 1)

`puff` (size), `density`, `wash` (how far on the flight), `sink`, `flakes`, `wake`.

## Open problems

- **Ground landings puff too.** The chill is the shard's own hit, and a shard that ends on the ground hits nobody; the brief asked for a puff at each landing, so they puff, at the same size. If the user reads that as "frost where nothing was chilled", puff only on `hit >= 0` and give ground landings the echo.
- **The echo chain:** a landing's full-or-echo depends on the full puffs before it, so when the hook drops the oldest records the chain can in rare cases shift; any shift is past the puffs' life, so nothing visible changes (a pure function of the kept records).
- **The forward wash** barely reads at game distance; both judges asked for more, and more broke the no-area rule (it reached the next goblin). Left small.
- **Not separately judged:** the final tightening. It's smaller and quieter than v3, so the game-distance read (v1's problem) may have slipped back; the user should look at `sx1-cold-final-four.mp4`.
