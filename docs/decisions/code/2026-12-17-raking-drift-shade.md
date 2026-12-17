---
status: accepted
date: 2026-12-17
topic: 3D view
---
# Drift shade on open lawn as raking tree shadows

**Context.** On lawn with no tree nearby, the morning's drift shade (`clDrift` in `lab/kit-ground.ts`, the shade of trees out of view) drew soft round discs. In the whole-route review of walk-2026-12-17 (A-08, A-09, B-03 to B-05, C1), they read as camouflage. The four repaints in `astra/2026-12-17/` keep open lawn in sun and shade, but as cast shadows of trees out of view: long masses stretched along the sun, with leafy, broken edges.

**Decision.** (Rounds one and two below are history; round three holds now.) `clDrift` now takes the sun's direction on the ground and draws ellipses about 3:1 along it.
- Round one: 14 to 24 u long, up to two in each 14 u cell, with about a fifth missing.
- Each has a lobed outline and a solid middle.
- A drift mass is held at 0.75 of a pool's density (was 0.6), so the leaf clusters inside it are denser. It is drawn at 85% of a real pool's darkness (was 60%).
- Where drift falls is unchanged: the bake's open mask (lawn, or a path beside one, not inside a walled court). Roads still take only the paving hint (`pave`, Magne's card).
- Real tree pools are unchanged.

**Round two (the lead: still "dark splats": small masses, crisp, finely lobed outline).**
- Masses are now 30 to 50 u long and 10 to 16 u wide where they read, up to two in each 38 u cell, with about 15% missing. That covers about 40% of open lawn (a Monte Carlo estimate of the same pattern), in banks with broad sunlit gaps.
- Each mass is blurred over the outer 60% of its width. Its edge is broken only by slow, crown-sized shapes (6 and 11 u noise; round three: 5 and 10 u, drawn out along the sun), with no fine lobes.
- A drift mass fades in over its outer part (`fadeIn`) instead of cutting in at full darkness, and its leaf clusters have softer edges. The leafiness inside comes from the leaf clusters and sun flecks.
- The darkness is 72% of a real pool's.

**Round three (the lead: round two "barely different from before; lawn still flat yellow"; with #257, Magne liked the repaints' foliage and dappled shade).**
- Why round two hardly showed: a drift mass was folded into the tree pools' leaf-cluster threshold, so at most about half of it was ever leaf, and `fadeIn` with the 0.75 density held it lighter still. It read as a 15% darkening.
- Drift is now its own layer in `leafShade`: solid shade inside the mass, its blurred edge bitten into leaf shapes by the same clusters, sun flecks where the clusters part most (about one patch in six), and thinner leaf between clusters. It is drawn at 0.9 of the leaf shade's strength. Tree pools are unchanged.
- Masses are longer, 40 to 60 u where they read (half-lengths 30 to 42 u; each mass tapers out between 0.7 and 1 cell (27 to 38 u) from its middle, because only the 3x3 cells round a point are visited and a longer tip would end in a straight line where its cell stops being looked at; rounds one and two had the same hidden cut), about 30% missing, so they cover about half of open lawn in raked bands with sunlit gaps between. The edge's crown-sized bites are drawn out along the sun too (noise read in sun-aligned coordinates, a third as fast along it), so edges rake instead of curling into cauliflower outlines. A frame can still fall in a gap: A08's near lawn does, and there the shade crosses the road.
- Leaf shade, both pools and drift, is deeper and cooler. The sun's share in shade is (0.16, 0.3, 0.56), was (0.25, 0.29, 0.52), and the sky's share is tinted (0.7, 0.94, 1.15), was (0.88, 0.9, 1.12), so grass in shade goes blue-green rather than olive. The sky's share drops by up to 0.45 in full shade, was 0.3.
- Lawn hue (`grLush`, morning 0.8): saturation 1 + 1.5 lush (was 0.5), tint (0.52, 0.96, 0.3) (was 0.9, 1.08, 0.78), an emerald. The warm sun turns that yellow-green where it falls, and the leaf shade turns it blue-green. With lush, `lawnVary`'s straw-warm end is held near green, and its darker mottle is at 40%, so the leaf shade makes the lawn's darks, not camouflage patches.
- Astra's look check (a second eye against the repaints) asked for this round's cooler shade, longer raked bands and about half coverage; the brief's 35 to 45% read as isolated masses on flat lawn.
- Rejected: a second layer of 10 to 16 u dapples in the masses' gaps. It covered every frame but read as the small splats round one was dropped for, and it cost nine more ellipses a fragment.

**Round four (the lead on PR 264: a straight-edged block at L04, streaks east of the B-04 wall, lime sunlit grass).**
- The block and the streaks were the bake's open mask (`lamp-bake.ts` `bakeContact`, a), not the masses. Its edge follows texels and footprints, so it is square and stepped. Its ring of eight fixed directions hit a thin wall only along lines parallel to the wall, which drew pale streaks that the darker lawn made plain (#265).
- The ring is now turned by a random angle at each texel, so misses are fine noise. `leafShade` reads the mask as a blur of four taps 4 u out, turned by a noise, and fades drift in across that blur (`smoothstep(0.15, 0.7, …)`). A mass thins out across the mask's edge instead of ending on it. That costs 4 texture reads on every fragment that takes leaf shade.
- The mask no longer shuts the 3 u round a built piece (`wall`); only courts shut it. A free-standing arch cut a sunlit hole into the shade round it. Under a roof, the cast shadow does the work.
- A cast shadow inside leaf shade takes no extra sky (`shadeFill`, scaled by 1 - leaf shade), so it is never lighter than the shade round it.
- The plants' cards (alpha-to-coverage) take the lawn's full leaf shade, not paving's half, so a clump doesn't read lit inside a shade band.
- The lawn in sun is warmed toward gold (direct light × (1.06, 0.9, 0.66), fading out under leaf shade), so it isn't lime. Its shade stays blue-green.

**Why.** A shadow with a direction reads as cast by something. A round blob with no direction reads as a pattern on the grass. The lead first proposed removing drift far from trees, then reversed that after the repaints.

**Note.** This is the light builder's shader (`range-light`, `Mood.dapple`). The ground builder made the change while that builder was offline. The light builder should review it when back.

**Rejected.** Drift only within two crown heights of a tree: the repaints keep shade on open lawn.
