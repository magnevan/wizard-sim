# The Shard stream carrying Lightning (2026-12-03)

Recipe `ice,ice,lightning/force` (also `ice,ice,ice,ice,lightning/force`): Ice's Shard stream with Lightning in it (mod `chain`). File `game/packages/client/src/view3d/fx/stream-lightning.ts` (class `StreamLightning`, registered with `IceStreamFx.carry(EL.lightning, …)` in `view3d/spells3d.ts`; the hook is `fx/stream-extra.ts`). Knob group `3d.stream.lightning`. A draft: the user hasn't seen it yet.

The loop is [the judged loop](../../vfx-workflow.md#5-iterating-without-the-user-the-judged-loop): a fresh Claude subagent as the judge each round. Three rounds were judged, the most the brief allowed. Codex wasn't run for a final check; the third round's Claude judge stands as the last verdict.

## The rule (sim `effects.ts` `tickMissiles`)

Only where a shard strikes a body, a zap jumps on to the nearest other body within `SHAPES.arcJump` (3.5 u) at 0.4 of the hit. The zap is an event with the stream's Ice look. The struck body also gets Lightning's Stunned crawl (lightning.ts). A ground landing does nothing extra.

## The user's words and the concept

- Concept [`stream-extras-1.jpg`](../spell-concepts/missiles/stream-extras-1.jpg), panel 2 (the user's pick): "a jagged white-lavender bolt jumping from each struck goblin to the next".
- On an earlier arc: "only a single bolt", "missing the multiple parallel lightning strands that's present in the regular lightning effect".
- The extra shows mostly at each landing, with a small touch on shards in flight.

## The spec

- **Hop:** Lightning's own bolt (`boltStrands`, drawn with Lightning's `BoltBatch`), running chest to chest (1.15 u up), from the struck body's surface to the next body's. The main channel has splits and forks, plus near-parallel strands beside it (2 by default, more with runes). It's bowed up over the bodies by `arch`. A short hop is drawn at the kinks of a full 3.5 u jump and shrunk onto the hop: by S along it, by √S across it.
- **Timing:** one connection draws one bolt at a time. It strikes at most once per `gap` (0.22 s), on the first zap of each beat. Each strike holds 0.035 s and fades in 0.11 s, with a fresh shape each time, a white flash on both bodies, a star of short sparks on the next body and a violet light pulse.
- **Struck spot:** a small crackle of 3 to 6 short jagged sparks thrown back off the body (0.22 s).
- **Ground landing:** a tiny spark, at half strength.
- **In flight:** a hair-thin crackle along the shards. It's off by default: it can't be seen at game distance.
- **Checklist:** A hops only between bodies; B reads as our Lightning (white core in violet, several strands, not a band); C snappy; D readable at view 14; E restraint; F Ice stays the main look.

## Versions

- **v1–v6 (before judging):** the hook delivered no zaps at all. `ice-stream.ts` compared `e.tick !== tick`, but a step's events carry the tick before `step.ts` bumps the clock. That was fixed in the hook (see below). Then: overlapping hops of different shapes smeared into a white band, so a newer hop now replaces an older one on the same connection. Short hops were nearly straight under their glow, so they now use the full-jump scaling. Their own glow reach is ×`reach` on this batch only.
- **v7, round 1 (Claude judge): weak.** "Most frames show a soft white-lavender smear: a glowing band with a few kinks … reads as one blurred bolt"; "the hop is on screen in almost every frame … one band that stays put"; at view 14 "a player would not see lightning jumping between goblins". Changes: one strike per connection per 0.22 s, a faster fade, two parallel strands, the in-flight crackle off.
- **v9, round 2: weak.** The same biggest problem: "a soft, low-contrast haze or band rather than a bright jagged multi-strand bolt … neither looks like our Lightning nor shows at view 14". By the stall rule the approach changed once. A darkening "shade" pass under each hop (reverse-subtract) was tried to give the white bolt a dark violet edge on the pale paving. It turned the sand magenta, and on a dark floor it cut black holes with rainbow fringes, so it was removed. The haze was cut to 0 and the hop raised to chest height.
- **v11, round 3 (final): weak.** Verbatim: "No frame shows a crisp white jagged core with splits, forks or parallel strands. The close still at t=0.9 s, the clearest hop, is a soft lavender glow between two goblins"; snappy "PARTLY … the strikes do come and go between frames … but what flashes is a soft glow, not a bright strike"; at view 14 "I can't pick out a single hop between goblins. The only lightning colour that shows is the pink J at the feet" (that J is Lightning's own Stunned crawl to the floor, not this effect); A, E and F pass. The biggest problem: "the hop has no bright white jagged core or visible strands … it renders as a soft violet glow".

Evidence (`game/shots/fx/`): `sx1-lightning-v11-close.png`, `-close-clip.png` and `.mp4` (close, 1/30 s), `sx1-lightning-v11-game-crop.png` (view 14, 60 frames) and `sx1-lightning-v11-game.mp4`, `sx1-lightning-v11-crowd-crop.png`; the reference arc is `sx1-lightning-ref-arc.png`.

## Final state and open problems

- The rule shows correctly: hops appear only between bodies and never come from the ground, and the flicker has gaps. The look fails: on the pale paving, Lightning's additive white core and lavender glow over a 1–2 u hop saturate into a soft white-lavender smear. In the sparse and crowd scenes the bodies are close together (1–2 u), so the hops are short and partly hidden behind the models. At view 14 they don't read.
- What I'd try next. One option: don't widen or brighten the strike frame (its ×1.3 width and ×1.5 brightness are what blow out), and lower `reach` further. Another is a structural change: draw the hop longer than the gap, as a bolt that overshoots into the next body and forks over it, or as a few quick re-strikes within each beat (the round-3 judge's suggestion). Showing it on a darker floor would tell whether the problem is the paving or the bolt.
- Lightning's Stunned crawl (its arc down to the floor) reads at view 14 as "a strike from the ground". That's lightning.ts's own, outside this effect.
