---
status: accepted
date: 2026-12-24
topic: 3D view
---
# The opening's hours are numbers, and its lamps' light is packed with the contact map

**Context.** [A day passes in the opening](../design/2026-12-24-a-day-in-the-opening.md) while people play. A mood was made for one visit: setting another recompiles every lit material when its lamps come or go, and bakes the leaf shade for its own sun. Either would stop the game for seconds.

**Decision.**
- **The hour is one number in the sim** (`day.ts`, `w.day`): 0 before sunrise to 6 dusk. Each tick it asks how far the party has come, from what the stops already know of themselves (the bench, the drum, the main gate, the lighthouse, the bend, the way back), and moves toward that hour at a set pace (`DAY.takes`). It never goes back. Its first tick puts it straight at the right hour, so every checkpoint starts in its own light. The last fight brings the sunset too, for a party that ran past the bend, and an evening that is behind catches up at a bounded pace, never at once; a start at a bare point far from the court (`here:`) is gold.
- **The view blends a table of looks** (`world/hours.ts` `LOOKS`): lights, sky, exposure, water, plants, leaf shade, colour grade. All are uniforms, so nothing compiles or bakes. `?hour=` holds an hour, `?mood=golden` gives the old fixed light.
- **The sun changes sides behind a cloud.** Between sunrise and gold its light goes to nothing; at that hour its place moves from east to west, and the ground takes the second of two contact maps, baked at load with the leaf shade of the other sun. Shaded ground and walls also lose some of the sky's light, which stays when the sun is gone, so that side fades out with it (`mdSunK`); otherwise every shadow would flip over in one frame. The leaves' length along the sun stays the same on either side while they show, since a length that changes slides the pattern.
- **The lamps' light lies in the contact map's drift rows**, in the three channels they left empty: other lamps, the way back's lamps, and those times their place in the order they light. So it takes no texture and no sampler (the paving has none to spare), the sky's reflections stay, and one uniform turns the lamps up and down. With the lamps off the lookup is skipped. The way back's lamps have their own switch (`homeLit`), so they light with the street's still out (`mdStreet`). The scene's lamps are all of one colour, which is a constant.

**Trade-offs.** The sunrise sun is low, so its shadow pass takes in more: 6 to 7% more triangles at the main gate and the guards' yard. The lamps' glows are one draw for each of two groups, not a sprite a lamp. One contact map more in memory (2048 texels wide for the opening) and its bake at load. The lamps' light has about 2.3 texels a u across and 1.1 along, against 4 for night's own map: soft pools, no crisp edges. A texel there covers a lantern's top and the ground at its foot, so nothing takes more light than it would 4.5 u from the lamp (`uLeast`); otherwise each lamp stood in a small bright square. The road out of the infirmary has lamps that are dark until it opens; they give no baked light at all.

**Rejected.** Night's lamp map for the whole opening: it takes the environment's sampler, so the gold would look different. A map baked when the hour comes: a hitch in play. Working the hour out from the clock: a paused or slow party would drift from the story, and a rollback could show it twice.

**Checked.** The stills' mean colours match the pictures the user chose from to within a few steps of 255 in each channel (`hours.test.ts` holds that the gold is untouched, number for number, whatever hour came before).
