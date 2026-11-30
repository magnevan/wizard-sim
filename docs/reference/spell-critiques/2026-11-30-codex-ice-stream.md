# Ice Shard stream, the reviewer loop (2026-11-30)

Round `ice-2` on the Spell Effects Review, built in `game/packages/client/src/view3d/fx/ice-stream.ts` from the user's notes on `ice-1` (quoted in [the effects thread](../../threads/spell-effects-3d.md), Phase 1.8). The user asked earlier to iterate with a reviewer before seeing a build. Frames at view 16 in the lab's `far` scene (goblins about 8 u out), held 3 s, at 1, 3 and 5 Ice.

| Round | What was built or changed | Reviewer |
|---|---|---|
| 0 | Shards as instanced faceted crystals; puffs of breath recorded from the live shards each tick; crystals; a glitter burst where a shard ends. Bugs found on the way: the sim clears `PF.arc` once a shard is up to speed (so shards are tracked from birth to death, and the stand-ins ask the tracker); puffs laid along the path were back-face culled (now double-sided). | — |
| 1 | Codex critic (text only, frames + the chosen mist concept + the user's notes), three ranked changes: narrow wakes (4:1) puffing out to haze, with holes and lower opacity; puffs by distance flown and a 1.6 s life; longer, narrower shards with a capped glint and smaller crystals. Applied all but the 1.6 s life (2.4 s kept: the user asked for a battlefield haze that lingers). | — |
| Blind 1 | A fresh Codex, shuffled A/B sheets (round 0 vs round 1), the concept and the user's notes. | Preferred round 0, medium: chunkier shards, a softer breath-like haze, more crystals. Its weakness of round 0: trails don't read, the mist is a uniform blanket. |
| 2 | Kept round 1's wakes, restored chunkier shards (0.46 × 0.1 × 0.12), more and bigger crystals, wakes relaxing to round puffs faster, mist life 3 s. | — |
| Blind 2 | The same, round 0 vs round 2, order swapped. | Preferred round 0 again, medium: round 2's peak mist a heavier fog bank swallowing the shards; its remaining weakness for both: the shard-to-mist cause still weak. |
| 3 | Mist thinner (opacity 0.16, life 2.6 s), wakes kept. Shown to the user without a third blind run. | — |

Where I disagreed: the critic's 1.6 s mist life (too short for the user's "very misty" corridor); the blind reviewer's preference for round 0, whose mist doesn't come visibly from the shards (the user's explicit note), so the wakes stayed and the density came down instead. Open: whether the shard-born wakes read in motion (the stills undersell them), the peak density at 5 Ice.
