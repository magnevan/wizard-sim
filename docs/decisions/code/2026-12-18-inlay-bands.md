---
status: accepted
date: 2026-12-18
topic: Content pipeline
---
# The route's last slips: inlay bands, warmer coast paving, gateways in walls, no dirt rings, leafy climbers

**Context.** The route re-film before Magne's walk (`/mnt/project-files/walk-2026-12-18b/gaps.md`, gaps 5, 6, 8 and 9)
still found: the battery court an even field of setts (B-11, issue #281); the ramps' `coast` paving reading grey-blue
beside the warm stone (A-12 to A-14, B-05, B-06), although it passed `test_warm_palettes.py` (warmth 0.29 against a
0.2 bar; filmed, it measured 0.68 where the other roads measure 0.85); the gorge bridge's bell tower showing as two lone
arch piers on the path (A-11: at the game camera only its legs are in frame); dirt circles round the feet of lamps and
a bench (B-02, A-08); and a ramp wall's climber reading as a clump hung halfway up the wall (B-06: its stem is bare to
the fork, so at the game camera the leaves float). The map lead asked for each fix by rule.

**Decision.**
- **Inlays** (`tess_layout.py` inlays(), `stone_styles.py` `inlay`): a laid piece of a style with `inlay` and at least
  `min_area` u2 is framed by a band of a lighter stone `border` u in from its edge and crossed by one more along its
  short axis through its centrepiece (the set piece standing nearest its middle: the battery's crystal, so the axis
  runs from the crystal to the stair); a medallion (a ring of ten stones round a boss) sits where that axis meets the
  frame, unless a piece stands within 2.5 u of the ring. Bands are `w` (0.6) u wide and low in contrast, a tone over
  the setts, as the Astra B-11 target lays them. They are carved out of the field before it is laid, so the setts stop
  at them as at a threshold course. Each inlay stone carries its kind `k` (1 band, 2 boss), packed into the stone
  table as `k * 32768` (`kit-stones.ts` INLAY_K; the wear is now read modulo 32), and the shader paints each kind its
  own colour (INLAY_BAND, INLAY_BOSS) with the style's own wear over both. Only `sandsetts` opts in (the battery
  court); `test_inlays.py` holds it.
- **Warm paving bar raised to 0.3** (`test_warm_palettes.py` WARM): `coast` takes a warmer buff palette (0.42) and
  `cobbles` a warmer one (0.34); the other styles already pass.
- **`lone-gateway`, a compile warning**: a set piece kit.json marks `gateway` (the bridge tower) needs two wall or
  fence runs ending against it. The district's generator (`greybox.py`) runs a garden wall from each flank, west to
  the gorge's rim and east along the plateau, so the tower is the gate of the walled lawn north of the road.
- **No scuffs under seats and lamps** (kit.json `scuff: false` on `dress.lamp`, `dress.bench`, `dress.stone-bench`;
  `kit-ground.ts`): a kept lawn doesn't wear to a dirt circle round a bench or a lamp post. Barrels, crates and posts
  still scuff. Walk A's junction bench moves onto the paving's edge, as its lamps stand.
- **Climbers leaf their lower stem** (`foliage.ts` climb): side shoots of leaves on alternate sides from the foot up to
  the fork, so the green runs down to the ground.

**Rejected.** A grid of pale bands every 16 u with medallions at every crossing (round 2): the lead's look check
found it read as a painted grid on a car park, crossing the play space, with a medallion by a lamp on no axis.
Removing the bridge tower (it is walk A's cue at the gorge, seen from the main gate). Painting the bands
in the shader by position (no laid stones to stop the setts at the band, so it reads as a stain, not an inlay).
Warming `coast` alone without raising the bar (the next grey style would slip through the same way).
