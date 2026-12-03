# Ice rework: the stream, the lance, and Ice higher in the form order

2026-11-22. From issues [#9](https://github.com/magnevan/wizard-sim/issues/9) (the basic Ice cast isn't fun) and [#8](https://github.com/magnevan/wizard-sim/issues/8) (the Ice bow's Heavy is just three clicks). The user's direction: try a machine gun of shards, "an alternate version of beam", and make the bow's Heavy a large piercing shard. Moving Ice up the form order is an exploration only. Built on branch `worktree-ice-rework`; see "As built" below. Decision: [Ice Force is the Shard stream; the bow's Heavy is a lance](../decisions/log.md#2026-11-22-ice-force-is-the-shard-stream-the-ice-bows-heavy-is-a-lance-explorations2026-11-22-ice-reworkmd).

## What was wrong

**The Ice shards (Ice Force)** were a one-shot shotgun: five shards (six with a second Ice) in a fan 0.035 turns apart. Up close they all landed. At the range you actually fight from, they spread about 1.3 u apart at 6 u, so a goblin (radius about 0.5) took one shard of five. In the hands it felt underpowered: you aimed, pressed, and watched most of the shards fly past. Pressing again only repeated the miss. Nothing about the cast rewarded aiming better.

**The bow's Heavy** drew a fan of three icicles. At range only the middle one landed, so a full draw did about what one Strike does, for two uses and a second of drawing. When all three did land (point blank) it was three Strikes in one, and the user's note was exact: you may as well click three times.

## Ice Force: the options

Each option is judged by how it feels to hold and what a partner sees.

| | Option | Feel in the hands | What it costs | Verdict |
|---|---|---|---|---|
| A | **Shard stream** (channel): a shard every 0.1 s along your aim, loose at first and tightening as you hold | You hold Force and walk it onto the target; you lead runners, and sweep it across a pack | Another channel beside the beam, sprays and arc: Force-and-hold now covers most elements | **Built** |
| B | **Converging volley**: the one-shot fan focuses at the cursor's distance (the note in #9: "maybe based on how far you aim") | Aim at a goblin and every shard meets on it; aim close for a wide spray | Turns aim distance into a second input on Force, which nothing else reads that way (the burst already does, on Weapon); still a tap-and-wait rhythm | A good fallback if A feels too much like the beam |
| C | **Spin-up gatling**: A, but the rate climbs from slow to fast over the first second | Commitment: you start firing before the enemy arrives; preparation pays (pillar 7) | Weak at the start of a fight, when you most need it; a hidden ramp the player has to learn | A variant of A to try if A feels flat. A's tightening spread is a softer spin-up already |
| D | **Ice lance on Force** (hold to charge one piercing shard) | Big, satisfying hit | It's the Earth rock's charge and now the bow's Heavy too: three verbs doing one job | Rejected: the lance belongs to the bow |
| E | **Keep the shotgun, make it close-range** (shorter, much harder) | Point-blank blast | The Ice burst (Weapon) and the ring already own close range | Rejected |

### Why A, and how it differs from the beam

The Arcane beam is instant and hits the first body along its line at 30 u, and only that body. The stream is a hose of missiles:

- **Travel time.** Shards fly at 30 u/s for 10 u. Against a runner you lead the target; against a slow brute it lands nearly all of it. The beam needs no leading.
- **Sweep, not pierce.** Each shard stops at the first body it meets, but each shard is its own hit. Sweep the stream across a pack and every goblin in the arc takes some. The beam can't spread damage that way.
- **Things stop it.** Walls, barriers, a raised guard and a mirror ward (which turns shards back at you) stop it shard by shard. A friend's coated force field lends each shard its elements as it passes.
- **Short.** At 10 u against the beam's 30, it's a mid-range weapon. It's quicker and more forgiving than Lightning's arc and travels further than a spray.
- **Spin-up.** It starts loose (±0.03 turns) and settles to ±0.006 over 0.6 s. A held, steady stream is accurate, and a twitchy one sprays.

For a co-op partner, a stream reads as a visible line of shards with a gap between them. Friendly fire stays (pillar 3). Each shard hits whatever it meets first, ally or not, and a partner can step out of the line between two shards.

**The trade-off:** six of the ten elements already cast a channel on Force (Arcane, Lightning, Fire, Water, Cold, and Life's beam), and with Ice seven; only Earth, Shield and Sigil don't. Force-and-hold is becoming the default verb. The stream earns its place by being the only channel made of missiles (dodgeable, sweepable, blockable one hit at a time). If play shows it reads as "the beam again", B is the fallback: it keeps Ice a one-shot.

### Numbers (as built)

Measured in the sim (1 Ice is two runes, a Water and a Cold):

| Spell, held 2.5 s (its free channel) | at 3 u | at 6 u | at 9 u |
|---|---|---|---|
| Shard stream, 1 Ice (2 runes) | 74 | 70 | 64 |
| Shard stream, 2 Ice (4 runes) | 125 | 120 | 109 |
| Arcane beam, 1 Arcane (1 rune) | 37 | 37 | 37 |

That is about 35 a rune for the stream against 37 for the beam. It matches the beam rune for rune, as `iceBlast` already does for the ring. It loses a little at range to the spread, and a lot against movers, which the table doesn't show. Each shard carries 0.1 s of the channel's damage times `streamPower` (2), about 3.2 for one Ice. All the numbers are in F2 Tune under `shapes.stream*`.

## The bow's Heavy: the lance

One big icicle in place of the fan. It pierces every body in its line at any draw, and the draw makes it harder (0.6 to 1 × `arms.lanceScale`, 1.5 at a full draw, against a Strike's 0.45), wider (radius up to 0.35 u, against an arrow's 0.15) and longer-flying (to 1.1 s). Walls still stop it.

- **Why it beats three clicks:** on one target a full draw is 1.5× an Ice hit, against 0.9× for the two Strikes the same two uses would buy. On a line of three goblins (a corridor, the battery's lanes, the shieldbearer's escorts) it's 4.5×.
- **What a partner sees:** a long shard with a trail and its own light, clearly bigger than the quick icicles. While you draw, a glow gathers at the bow's tip and grows with the draw (it replaced the old "full draw" glint).
- **Cost:** the bow loses its only spread shot, so its whole kit (Strike, lance, Splinter shot) is single-line. The Splinter shot is the bow's crowd answer now: it bursts into shards where it lands.

## Ice higher in the form order

Today the strongest element picks the form: Shield / Sigil > Life > Earth > Arcane > **Ice** > Lightning > the sprays. "Moving Ice up" means Ice would lead spells it now only colours. The Atlas audit, run with each order (`rules-c.js` loaded with its `PRIORITY` line rewritten and every queue's cell compared, by a throwaway script):

| Order | Cells | Distinct spells | Inert additions | What changes |
|---|---|---|---|---|
| Now | 43 | 944 | 0 / 9090 | – |
| Ice > Arcane | 43 | 944 | 0 / 9090 | 38 Force queues: the Ice beam (34), Frost, Lightning and Water beams with an Ice in them (11) become Shard streams carrying Arcane; the same on Area, Place and Weapon (the Arcane nova, blast and burst with Ice become the Ice ring, Caltrops and the Ice burst) |
| Ice > Earth | 43 | 944 | 0 / 9090 | All of the above, plus every Earth spell with an Ice: the Ice boulder, the three fast ice shards (Earth + Water + Cold), Mud ball, Frost boulder, Arcane boulder with Ice; the Ice quake and geyser |
| Ice > Life | 43 | 944 | 0 / 9090 | All of the above, plus every heal with an Ice: the Healing shards, Healing ring, spring and palm with Ice become harmful Ice spells |

The counts don't move, because a moved queue becomes an Ice cell carrying the old leader as payload, and that still counts as a distinct spell. The real question is what each moved spell *is*.

**Ice > Arcane (recommended, if Ice moves at all).**
- *Gains:* with the stream built, the Ice beam (Arcane + Ice) and the Shard stream are two held channels of ice damage. That redundancy is the strongest argument for the move. Arcane as a payload carries a real shape change, **Burst**: each shard would burst where it lands, giving an exploding-shard stream, a new verb. On Area it becomes an Ice ring that bursts, and on Place, caltrops that burst.
- *Loses:* the Ice beam's reach (30 u against 10) and the Arcane nova and blast shapes whenever an Ice is in the spell. Arcane + Ice + Lightning + Lightning stops being a beam that chains and becomes a stream that chains.
- *Pillars:* fine for pillar 2. The language stays readable ("Ice makes shards; what else is in them changes how they hit"). It takes the long-range option away from Ice, which suits its identity of quick flight at mid range.

**Ice > Earth (not recommended).** Earth carries no shape change as a payload, so Earth + Ice would be a stream of slightly heavier shards. That's an inert-feeling addition the audit can't see: it counts a new payload, but nothing changes in the hands. It would also undo the three fast ice shards the user asked for (2026-11-11), and the charge (hold to throw harder) leaves every Earth + Ice spell.

**Ice > Life (rejected).** Life leads every spell but Shield and Sigil, so every heal stays a heal. With Ice above it, Life + Ice would hurt whoever it touches. That breaks pillar 3 (empowering an ally is something you set up on purpose, and a heal mixed with Ice would strike them). It also deletes the Healing shards, which seek hurt allies.

**What "controls the form more" buys:** two things move together. The first is fewer runes to reach an Ice spell (an Arcane no longer steals the form). The second is that Arcane in an Ice spell becomes a modifier. The cost is the Ice beam and Arcane's own shapes whenever Ice is present. Ice > Arcane is a one-line change in `rules-c.js` (`PRIORITY`) plus `compile.ts`'s switch, plus a check that `p.mod === 'burst'` on a shard reads well (it would burst 10 times a second; it may need a share per shard).

## Open questions (Claude's pick first)

1. **Does the stream feel like Ice, or like the beam again?** Pick: keep it; if it reads as the beam, try B (the converging volley) next.
2. **Should the stream tighten (as built), spin up its rate (C), or neither?** Pick: as built; it tightens.
3. **Move Ice above Arcane?** Pick: yes, after the stream has been played. It resolves the Ice beam/stream overlap, and Arcane bursts are a new verb. Not above Earth, never above Life.
4. **Should the lance pierce only from a partial draw on, like the wand's charged bolt?** Pick: no. It always pierces, because piercing is its identity; the draw buys power and size.

## As built

- `compile.ts`: Ice-led Force is `stream`, a channel. Life + Ice keeps the `shards` volley (Healing shards).
- `effects.ts` `channelTick`: the stream branch. It fires a shard every `streamGap` by the channel's own clock, so the Double, turrets and Survive's Echo keep their cadence. Its aim wobble is a low-discrepancy walk with no rng, so it stays deterministic.
- `config.ts` `SHAPES.stream*` and `ARMS.lance*` (the fan's `fan*` fields are gone). `hands.ts` `lance`. The client draws shards bigger by their radius (`art/vfx.ts`), and the bow's draw glow grows (`view-structures.ts`). The help panel shows the stream per second (`help-model.ts`).
- Rules text: `tools/spell-atlas/rules-c.js` (Shard stream, the bow) and `npm run sync-rules`. Atlas: 43 cells, 944 spells, 0 inert, unchanged.
- Golden hash re-recorded (`ca350d7c` → `81800b89`). With only Ice Force reverted the old hash returned, so the change is the stream's.

## Round 2: the user's notes on the stream

The user liked the stream and asked what its DPS was ("it might be a bit high"). They also asked for three more things: extra Ice runes should fire faster rather than harder, the base should come down, and the stream should have a channel cost like beams. They also suggested trying a version where the ice arches out before racing to the target.

**The first build's DPS**, which was high: 1 Ice about 28/s, 2 Ice about 48/s, against 15/s for a one-rune Arcane beam and 25/s for two.

**Built:**
- **Fire rate grows with Ice.** At one Ice the stream fires `streamRate` 7 shards a second. Each extra Ice raises the rate on Ice's form curve (+70% a rune: about 12/s at two, 17/s at three), and each shard is lighter to match. More Ice reads as a faster gun, not bigger shards.
- **Lower base:** `streamPower` 2 → 1.3.
- **The arc, on trial** (`shapes.streamArc` in F2 Tune, off by default). Each shard leaves to one side (alternating), slow, then curves onto the cursor point while speeding up, and flies straight once past it. The shards meet at the cursor's distance, so aiming further focuses them further out. This is the converging-volley idea from #9 in a held form.

**Measured (sim, a still dummy, 2.5 s held), damage a second:**

| | at 3 u | at 6 u | at 9 u |
|---|---|---|---|
| Stream, 1 Ice | 19.0 | 17.8 | 17.8 |
| Stream, 2 Ice | 32.1 | 30.9 | 28.5 |
| Stream, 3 Ice | 45.2 | 44.0 | 40.4 |
| Arcane beam, 1 | 14.7 | 14.7 | 14.7 |
| Arcane beam, 2 | 24.7 | 24.7 | 24.7 |

The arc lands the same on a dummy at the cursor; it differs on movers and off-cursor targets. Per rune paid, one Ice (two runes) is about 9/s against the beam's 15. Per slot in the queue, it's 1.2–1.3 × the beam: the price of travel time and misses.

**The channel cost already applied.** It's the same rule as beams (`cast.ts`): past the free 2.5 s every rune in the channel costs `RHYTHM.upkeep` (0.4 a second) from its own pool, and an Ice pays from Water *and* Cold. Held 8 s, a one-rune stream and a one-rune beam both stay topped up, because regen outpaces upkeep. A 3-Ice stream ran Water and Cold dry and stopped. A 3-Arcane beam kept going, because it draws its 1.2 a second from one pool and the stream from two. A test now pins it.

**Open:** does the arc earn its place? It looks livelier and focuses at the cursor, but it no longer goes where the shards point, and sweeping a pack gets harder. Pick: keep it off until the user has tried it (F2 › Spell shapes › streamArc = 1); if it wins, it becomes the default and `streamSpread` matters less.

## Round 3: priced as two runes

The user: the stream should hit "more similar to two runes, because that's how much of the regen we are using"; reaching a higher top damage is fine. So `streamPower` is 1.3 → 1.7, the factor a second rune adds to a beam (1 + 0.7). Measured as above, damage a second at 3 / 6 / 9 u:

| | at 3 u | at 6 u | at 9 u |
|---|---|---|---|
| Stream, 1 Ice (2 runes) | 24.9 | 23.3 | 23.3 |
| Arcane beam, 2 Arcane | 24.7 | 24.7 | 24.7 |
| Stream, 2 Ice (4 runes) | 42.0 | 40.4 | 37.3 |
| Arcane beam, 4 Arcane | 43.3 | 43.3 | 43.3 |
| Stream, 3 Ice (6 runes) | 59.1 | 57.5 | 52.8 |

One Ice now pays what it costs. Since a queue holds five slots, three Ice (six runes' worth) gives a top damage no beam reaches. It also pays upkeep on six runes past the free 2.5 s, so it can't hold for long.

## Round 4: a wider arc, more lanes, a beam's reach, five Ice

The user: the arc "looks pretty good, but it's a little hard for me to tune the parameters". They asked for the shards to arc out a little further, and for the stream to jump from 2 to 4 or 6 streams past a number of runes. Then, mid-build: the range should be "probably unbounded, similar to beams"; and a bug, "I can't go to 5 runes with ice, it caps at 4".

- **One knob for the bow.** The first arc steered on a turning rate from a launch angle. Two coupled numbers made it hard to tune, and worse, a wide bow couldn't come round onto a near cursor: the cursor sat inside the shard's turning circle. With the bow at 2.5 u, at 3 and 6 u it landed 3 and 0 damage a second. Now each shard flies a quadratic curve from the hand to the cursor where it left, bowing out exactly `streamArcWidth` (2.5 u) at its widest, capped at 0.45 × the aim distance. It always arrives, then flies straight on along its last heading.
- **Lanes by Ice:** 2 lanes at one Ice, 4 from `streamLanes4At` (2), 6 from `streamLanes6At` (3). The shards take turns across them, and the inner lanes bow a third or half as far as the outer ones.
- **Reach 30 u**, a beam's (`streamRange`, was 10).
- **Five Ice:** an Ice is a Water and a Cold, and both pools held 4, so the queue stopped at four Ice. Water and Cold now hold 5, like Fire. The cost: five-Water and five-Cold spells are possible too, and both carry a little more reserve.
- The arc is **on by default** (`streamArc` 1; 0 is the straight stream).

**Measured** (a still dummy at the cursor, inside the room, 2.5 s held), damage a second:

| | 3 u | 6 u | 9 u | 15 u | 20 u |
|---|---|---|---|---|---|
| Arc, 1 Ice | 24.9 | 24.9 | 23.3 | 20.2 | 17.1 |
| Arc, 2 Ice | 42.0 | 40.4 | 40.4 | 35.7 | 29.5 |
| Arc, 3 Ice | 59.1 | 57.5 | 56.0 | 51.3 | 42.0 |
| Arc, 4 Ice | 74.6 | 73.1 | 71.5 | 65.3 | 51.3 |
| Straight, 1 Ice | 24.9 | 23.3 | 23.3 | 20.2 | 14.0 |

The drop at range is flight time inside the 2.5 s window, not misses. The arc lands as well as the straight stream on a target at the cursor, slightly better at range because the curve corrects the spread. Its cost is the other way round: a target nearer than the cursor sees the lanes cross past it.

**Tuning view** (the user: "show some debug view where the arcs are shown as lines"): Tune › URL options › Shard stream arcs (`?arcs=1`, live) draws, while you channel the stream, every lane's curve from the hand to the cursor (cyan inner lanes, yellow middle, magenta outer), and each arcing shard's own path, faint. The lines come from the sim's own `streamLane` / `arcControl` / `streamAimD` (`effects.ts`, which the shards use too), so moving `streamArcWidth`, `streamArcReach` or the lane thresholds in F2 moves them at once. The VFX Lab's hit overlay (`&hit=1`) draws the same curves (`art/arc-debug.ts`).

## Round 5: lanes round the body, a float before the race

The user (with `?arcs=1` on): the arc lines first sat off the body and the cursor, because the view drew from the already-turned world and turned the points again; fixed, and confirmed ("arcs look correct now"). Then: "more spread out around your body, when there's 6 some arcs should fire out behind you, then do a big arc out and towards the target". And: "acceleration is too rapid, I want them to dwell a little bit, like float out on the arc, and then rapidly accelerate to the target".

- **Lanes are directions now.** Each lane leaves in its own direction: the inner pair a third of `streamArcSpread` either side of the aim, the middle pair two thirds, the outer pair all of it (0.4 turns, about 144 degrees, so behind you). Its curve's pull point sits out along that direction: `streamArcWidth` (4 u) for the outer lanes, 0.6 of it for the inner, never more than `streamArcReach` (0.8) × the cursor's distance, and at least 1.5 u. The shard spawns on that side of you, so a backward lane doesn't fly through you. The curve still always ends at the cursor.
- **Float, then race.** Speed follows the curve, not the clock. A shard floats at `streamArcStart` (0.25) of full speed through the first `streamArcFloat` (0.35) of its curve, then speeds up to full over the next `streamArcBoost` (0.15). It replaces `streamArcRamp`, which was in seconds. Longer loops float over more ground, so the outer lanes dwell longest.

## Round 6: a minimum turning radius

The user, on round 5's curves: "the rear arcs should be larger, the turning radius of the ice shard is too small and it looks weird, we can also make the front shards reach acceleration faster than the rear shards". Then, on a smoother curve with two pull points: "the actual turn still looks really rapid, the arcs still have a sharp corner, I want some sort of minimum radius on them".

A pull-point curve can always pinch: its tightest bend has no floor. So the path is now built from a radius:

1. **Float out:** the shard leaves your side in its lane's direction and floats straight at `streamArcStart` (0.35) of its speed for a third, two thirds or all of `streamArcOut` (1.5 u), for the inner, middle and outer lanes.
2. **Turn:** at that speed it turns on a circle of `streamArcRadius` (2.5 u; 1.3 × for the middle lanes, 1.6 × for the outer) until it faces the cursor where it left. The radius holds whatever the speed. Only where the cursor would sit inside that circle (a very close aim), where it could never come round, does the radius shrink, just enough to land.
3. **Race:** it speeds up to full over `streamArcBoost` (0.12 s) and flies straight in, and on past.

The front lanes turn least, so they race first; the rear lanes make the biggest loops and dwell longest. `streamArcWidth`, `streamArcReach` and `streamArcFloat` are gone. The overlay (`?arcs=1`) draws each lane's whole path from the sim's own `arcPath` (`effects.ts`), which steps the same turn the shards fly.

At a 7 u aim with three Ice the loops are big: the rear lanes swing about 6 u out, and the middle lanes go past the target before coming back in. `streamArcRadius` is the knob if that's too much.

## Round 7: the user's tuning, 8 and 10 lanes, hidden behind you, born out of the air

The user tuned it in F2: "a radius of 1.5 and arcout at 0 (not needed with radius), streamarcstart at 0.5 feels about right". Those are the defaults now (`streamArcRadius` 1.5, `streamArcOut` 0, `streamArcStart` 0.5).

**Lanes for four and five Ice:** "continue that pattern for 4 and 5. It would be rare, since that's 10 runes channeling, but could be cool as a super end game thing", filling in "1 4 2 5 3, with 1 2 and 3 retaining their existing position". So a pair a tier: 8 lanes from `streamLanes8At` (4 Ice), 10 from `streamLanes10At` (5). Tier 4 leaves at half of `streamArcSpread`, between 1 and 2; tier 5 at five sixths, between 2 and 3 (`STREAM_TIER_AT` in `effects.ts`). A lane at share f turns on (0.7 + 0.9 f) × `streamArcRadius`, which keeps 1, 1.3 and 1.6 for the first three. The overlay colours the new tiers green and orange.

**Shards behind the wizard showed over them:** the shards draw on the effects layer above every body, and a channelling wizard was left out of what hides effects (so a beam isn't cut by its own caster). Now a channelling wizard still hides missiles, though not their own beam, and each shard draws through `behind()`, so one in a rear lane disappears behind its caster's silhouette and comes back round.

**Shards popped into being.** The user asked for some birth effect, look open. Claude's pick, built: they crystallise out of the air over 0.12 s (`SHARD_BIRTH` in `vfx.ts`, `K.shardBirth`). Six frost motes draw in from round the spot, a cold haze gathers, the shard grows from a fifth of its size and its trail fills in, then a four-point white glint flashes as it sets and fades. A bow's arrow still leaves the bow whole. Other looks to try if this doesn't read: a frost ring round the caster where the lanes leave (the air freezing while you channel), or each shard snapping out of a small rune glyph.

## Round 8: off the beat

The user, on the birth effect: "birth effect looks good. Now I'm wondering if we should add some randomness to the effect, because it repeats very obviously. Maybe some slight jitter in spawn timing?"

- **Timing (sim):** each shot leaves early or late by up to half of `streamJitter` (0.6) of the gap between shots, so at one Ice the gaps run about 5 to 12 ticks instead of a strict 8 or 9. The rate is the same (every shot fires once; a test counts them), and the first shot still leaves at once. There's no rng: the offset is a hash of the shot's number, the same every run, so rollback and replays agree.
- **Path (sim):** each shard's lane direction is nudged up to `streamArcJitter` (0.015 turns) either way, from a second hash, so a lane is a loose bundle rather than one line.
- **Birth (client):** each shard is born at its own pace (0.75 to 1.3 × the 0.12 s), with 4 to 7 motes from 6 to 12 px out at their own angles. The glint sits at its own spot along the shard, is 2 to 4 px, and shows on about three in four.

Both sim knobs are in F2 Tune › Spell shapes. Setting `streamJitter` to 0 puts the stream back on the beat.

## Round 9: the waves come from the lane order

The user, 2026-11-23: "I have some trouble noticing the jitter, even as I tune it all the way to max and all the way off and watch at 0.25. Maybe a better way of doing this is having some "randomness" ... to which spot spawns an ice shard next? ... ice shards arrive in these distinct waves".

Why: the shots went round the lanes in a fixed order, and the lanes' paths take different times (short at the front, long loops behind). So each round's arrivals at the cursor fell into the same pattern, round after round. Timing jitter of a fraction of a gap can't hide a pattern that repeats every six shots.

Built: `streamShuffle` (1). Each round of the lanes fires in its own order, a shuffle from a hash of the round's number (`effects.ts streamLaneOf`). Every lane still fires once a round, so the spread stays even. The jitter stays too.

Measured on a dummy at 7 u, two to six seconds into the channel. Clumping is how much damage varies between 6-tick windows (the spread over the mean); the beat is the strongest repeat in the arrivals (0 is none):

| Ice | In order, no jitter | In order, jitter | Shuffled, jitter |
|---|---|---|---|
| 1 | 0.65, beat 0.50 | 0.65, 0.23 | 0.65, 0.23 |
| 2 | 0.89, 0.60 | 0.90, 0.40 | 0.75, 0.12 |
| 3 | 1.01, 0.46 | 0.88, 0.41 | 0.58, 0.11 |
| 5 | 1.34, 0.58 | 1.45, 0.53 | 1.04, 0.28 |

The jitter alone barely moved either number, which is why it was hard to see. One Ice is unchanged: its two lanes mirror each other and take the same time.

If it still reads as waves, the next step is to time the arrivals rather than the launches. Each lane would launch early by its own path time, so the shards reach the cursor evenly spaced whatever their lane. That needs a little per-lane state in the sim (the path times change as the cursor moves).

## Revisited 2026-12-02: Ice above Arcane, before the Ice beam is drawn

The user, with the Ice beam next on the [spell effects](../threads/spell-effects-3d.md) thread: "I'm considering a bit if arcane+ice should be a beam or use the shard shape from ice... explore for me the ramifications if we made it into a shard shape instead? Like the ripple effects of defining strength like that". Nothing decided.

**Scope, re-audited** (a throwaway script loads `rules-c.js` and `rules-d.js` with `PRIORITY` swapped and diffs every queue with both an Ice and an Arcane over the five casts). It changes 294 (queue, cast) pairs, the same 294 under C and D. The section above counted only the spell casts. Each of the Sigil and Shield sub-leads uses the same order, so they move too:

| Cast | Today | With Ice > Arcane | Queues |
|---|---|---|---|
| Force / Area / Place | Ice beam, Ice nova, Ice blast | Shard stream, Ice ring, Caltrops (carrying Arcane) | 34 each |
| Force / Area / Place, Ice outnumbered | Frost, Lightning, Water beam, nova or blast with one Ice | the same Ice cells | 11 each |
| Weapon burst | Arcane burst | Ice burst | 45 |
| Sigil + Weapon | Arcane wand | Ice bow | 19 |
| Shield + Weapon | Prism | the Ice guard | 19 |
| Sigil turret, orbitals, glyph | Arcane beam turret, Arcane orbitals and glyph | Shard stream turret, Ice orbitals and glyph | 19 each |
| Shield + Force | Arcane blink (leaves a nova) | Ice blink (leaves an Ice ring) | 19 |

The order checks presence, not counts. So after the swap, four Arcane and one Ice make a stream, just as one Arcane and four Ice make a beam today.

**What changes since 11-22:**
- *The reach argument is gone.* The stream reaches 30 u like a beam (round 4). The difference that's left is where it ends. A beam hits the first body along 30 u. A stream shard lands at the aim point ([decision](../decisions/log.md#2026-11-30-stream-shards-land-at-the-aim-point)) and travels, so you lead runners.
- *Rule set D gives the swap a reason.* "Ice is matter, like stone, out of Arcane's reach", and Earth (matter) already outranks Arcane. Earth > Ice > Arcane > Lightning > sprays reads as one rule, "matter carries magic". Today's order needs a special case ("Ice is a missile form like Earth, but Arcane outranks it").
- *The effects side.* The Frost beam (Arcane + Cold) spent nine critic rounds getting away from "a solid ice sword held at the goblin" ([critique](../reference/spell-critiques/2026-12-01-codex-beam-cold.md)), and ended as a beam of freezing cold with frost feathers. An Ice beam has to be ice, so it walks back into that object read, or it ends up as a second Frost beam. A bursting shard stream reuses the kept stream, ring and caltrops and adds one Arcane accent.

**Gains:** one held ice-damage channel instead of two; Arcane's Burst becomes a new verb on Ice (exploding shards, a bursting ring, caltrops that blow up when stepped through); less new effects work.

**Losses:**
- Hitscan Ice damage (the easy-aim option for Ice).
- The Prism whenever an Ice is in the guard. It's the only guard that blocks beams, and it would be replaced by a guard every beam passes. (The sim picks a guard's lead with the spells' `formOf`, so this row is real.)
- The Arcane wand with an ice orb.
- Arcane nova and blast shapes whenever Ice is in the spell.

**Costs to check before building:**
- Burst on every shard is an explosion about 10 times a second. It likely needs a share per shard (or a burst every Nth shard), or it beats packs by far.
- An Arcane + Ice stream pays upkeep from three pools (Water, Cold, Arcane), so it runs out sooner than either alone.
- Shards are blocked one by one by walls, guards and raised blocks, and only the Prism stopped the beam, so the spell's counters change.

**Ways to split the difference** (each adds a rule to remember):
1. Swap the order for the spell casts only and keep today's sub-lead order for weapons, guards and devices.
2. Keep the order, but draw the Ice beam as a hitscan line of shards (the look only).
3. Let whichever element has more runes lead between the two. This breaks the presence rule every other element follows.

**Claude's pick:** swap it uniformly (Earth > Ice > Arcane), as the 11-22 study recommended once the stream had been played, which it now has. Accept the bow and the Ice guard taking over from the wand and the Prism, and give the per-shard burst a share. In code it's three `PRIORITY` lines (`rules-c.js`, `rules-d.js` and the sim's `elements.ts` `formOf`), then `npm run sync-rules`, the golden and mode hashes if a replay casts both elements, and a new atlas audit.

**Decided the same day:** swapped everywhere (the user: "the ice and earth both being matter and being closer together makes sense to me"); [decision](../decisions/design/2026-12-02-ice-above-arcane.md). No extra share for the burst was needed: a shard's scale is already its share of the channel.

