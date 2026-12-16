# The grey walk, walked: a level designer's review (2026-12-14)

**Status:** a review for the user, nothing decided. It walks [the opening's district](../campaign/01-opening/district.md) as built in grey (`#district`) and judges the layout against [the level-design rules](../campaign/level-design.md) (mainly 17 to 25). It feeds step 1 of [building out the map](2026-12-14-building-out-the-map.md): the user's own walk, then the fixes in `greybox.py`. Grey on purpose, so there are no art notes.

## How it was walked

- `walk_check.py --paths` writes each walk's shortest path through the built room as sim points about every 22 u. `game/scripts/walk-film.mjs` (`npm run film:walks -- --gpu`) loads the district once in headless Chrome and, at each point, stands both wizards side by side facing along the walk, snaps the camera to them at the game's distance (cam 34) and takes a frame. 155 frames for the seven walks, in 7 minutes on this machine (54 s of it the first load). The frames are in `game/shots/walk-film/` (not in git; run the script to get them back).
- I read each walk frame by frame, alongside a per-frame list of height, heading (down, up or across the screen) and the nearest stop, worked out from the scene.
- Each concrete point is a pin by `walker` on the `district` scene (`tools/kit/scenes/district.pins.json`), naming the frames, the rule and a change.

## Top five findings

1. **Several walks go a long way with their target off screen** (p4, p7, p9, p13). Walk A runs about 190 u straight across the screen from the plaza to the gorge bridge. Walk B climbs 120 u of empty lawn up the screen without seeing the battery. Walk C runs eight screens along the ward line with the pylons cut off at the top edge, because its road is 20 u south of them. Walk E lands on the quay 100 to 140 u from both harbor machines. The fix is cheap in the generator: move the road nearer the cue, or put a tall cue at the end.
2. **The hub can't be judged in grey** (p3, p16). Every walk crosses the courtyard stand-in: about 27 frames of blank paving over the hour. The armillary is only a 0.6 m dais, so the finale arrives at a ring on the floor. Walk F also comes in on a diagonal and ends beside it, not on its axis.
3. **Stops don't show their question on arrival** (p5, p8, p10, p12). The battery's well shows on the last frame, and its fight ground, beyond the wall, never shows. The ward line's fight ground is 138 × 86 u, nearly five screens wide, and from where the walk ends none of the dark pylons is in view. The cistern, where the waterworks' fight is, has no fight ground or marker. Low brass blocks appear only a few units out when you walk down the screen.
4. **The cliff road is three near-identical sideways runs** (p15, p14). It takes about 14 frames of one wall and flat dirt, and starts from a corner of the quay that looks like a dead end. Its faces do read as height. Each run wants to be about two screens long, or to have one beat in it.
5. **The first minute has two avoidable faults** (p1, p2). The wizards vanish behind an 8 m campus block on the lane to the yard, about 40 u twice (walk S and the start of A). The grey terraces aren't cut by the fader, so the player is simply gone. The apron out of the start court splits several ways with no sign of the yard. Also, the way into the gorge is behind you (p11): you see the boiler, then turn away from it to find the flight.

**What works:** height reads wherever a drop faces the camera, and on these walks the main drops do: the ward field's 4 m wall (D-03), the battery's 6 m face (B-17), the shore flights (A-22, B-10), the harbor stair down its 12 m cliff (E-23, the best descent in the hour) and the cliff road's tiers. The two gorge bridges read at once (A-20, C-03). The infirmary descent (A-22 to A-25) and the view of the wheel house from the plateau (D-19) are the arrivals the rules ask for.

## Per walk

| Walk | Verdict | Pins |
|---|---|---|
| S, the start to the yard | Short and right in length, but the first fork has no cue, and the party disappears behind a block for about 10 s | p1, p2 |
| A, the yard to the infirmary | Leaves and arrives well (the shore flight, 40 u down onto the well). The middle is a blank hub and then a six-screen sideways run to the bridge | p1, p3, p4, p5 |
| B, the infirmary to the battery | The weakest early walk: a 110 u sideways exit, then 120 u up the screen with nothing ahead. It arrives up the screen with the fight out of view | p6, p7, p8 |
| C, the battery to the ward line | The bridge is a good beat. The rest runs along the ward line without showing it, into a fight ground too big to read | p9, p10 |
| D, the ward line to the waterworks | Leaves well (the 4 m face) and sees its target early. The way down is behind you | p3, p11 |
| E, the waterworks to the harbor | The cistern basin reads as an arena but isn't marked. The longest hub crossing, then the best descent, landing nowhere near a machine | p3, p12, p13 |
| F, the harbor home | Height reads, but it's monotonous: three stacked runs, a hidden start, a diagonal finish onto a stand-in | p3, p14, p15, p16 |

## What the frames can't tell

- **Pacing.** The frames are 22 u apart, standing still. They don't show the 4.2 u/s rhythm, the camera's lag on flights, or how long a run feels. The user's walk is still the test.
- **The courtyard and the infirmary** are flat stand-ins here. Their emptiness (p3, p6) belongs to the stand-ins, not to the built scenes. I can't say whether the built infirmary's well shows from the flight foot (p5).
- **Fights.** Nothing fights in the grey walk, so the fight-ground sizes (p10) come from screens, not from play.
- **Seen from the side.** One facing per frame, centred on the party. Something just off screen to the side, which a player would see by stepping over, never shows.
- **The pull-out.** These frames are all at rest. The lookouts are in [the lookout sheet](../reference/opening-district/lookouts-2026-12-14.jpg).
- An aside outside the layout: the brass machine blocks draw the wall edge's black window slits, some floating above the block (A-25, F-21), so the machines read as broken buildings.
