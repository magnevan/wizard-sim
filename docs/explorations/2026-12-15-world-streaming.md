# Seamless world streaming: the plan (2026-12-15)

**Status:** being built. **2026-12-15:** the user chose to load the whole slice once before true streaming; that is in (`#opening`, [code record](../decisions/code/2026-12-15-world-scene-composed.md)): one scene composed from the places at build time, which the sim walks too. Streaming by distance (step 2 below) waits until load time or memory asks for it. The user chose a seamless, streamed world over rooms joined at gates ([the decision](../decisions/design/2026-12-15-seamless-world-slice-first.md), from [the map plan](2026-12-14-building-out-the-map.md)); this page is how to build it. What follows was the plan as proposed; where the build went another way is said in place.

## What the player should feel

You walk out of the courtyard's main gate, down the road and into the infirmary's cove without a fade, a loading screen or a camera jump. Nothing appears in front of you: what is on screen, and a screen or two past it, is always already built. Online, each player's screen streams around their own wizard, so splitting up costs nothing more than walking apart does today.

## How it's built

**One world space.** Every place is its own kit scene, as now, placed at its district centre ([the district](../campaign/01-opening/district.md): x east, y south, the armillary at 0, 0). A small manifest lists them: place id, scene, offset, footprint. The walks between places are scenes too (the map thread's road objects), placed the same way. The grey district stays the master layout and the stand-in for anything not built yet.

**The sim loads everything, always.** *(Built another way: the places are composed into one scene at build time and the sim's room is made from it, so the sim and the art agree at the seams; [code record](../decisions/code/2026-12-15-world-scene-composed.md). The point stands: collision is never streamed.)* Collision is the part that must be the same on every peer at every tick, through rollback, so the sim never streams. When a world is made it joins every place's rock, cliffs and blocking props at their offsets into one terrain (it already handles one 746 × 466 u room this way: segments with a spatial lookup, outside `buffers()`, so a snapshot costs the same). What made the grey district heavy is its per-cell rows (4.5 MB as a room file, about 1.4 MB shipped); those become per-place grids looked up by place, so empty ground between places costs nothing. The world's hash is its manifest plus each place's hash, so peers on different map versions still refuse to start.

**The client streams the art.** *(Not yet: the whole slice loads once, the user's pick on 2026-12-15; this is the plan for when load time or memory needs it.)* A streamer holds several kit scenes at once, each at its offset, and loads by distance from the camera:
- a place starts loading when it comes within about three screens (90 u) of the view's edge, and unloads past five, so walking back and forth on a border never thrashes;
- building a scene is cut into slices of a few milliseconds a frame (pieces, then batching, then the lamp bake), so a load never shows as a hitch;
- heights, the cursor's ray, fading and townsfolk ask whichever loaded scenes cover the point;
- anything not loaded yet draws as its grey-box block, so even a load that's late shows the right shape, never a hole.
The loading screen stays for the first load and for a jump (menu, checkpoint), never for walking.

**Places' beats hand over by position.** Today a world runs one mode (the yard's lesson, the battery's fight) fixed by its room. In one world, the active place is sim state: it changes when a wizard walks into another place's region, and that place's mode takes over its hooks and state. This is the one part a player would notice; see the question below.

## Order of work

1. **The manifest and the joined sim world.** *(Done 2026-12-15, as the composed scene.)* The courtyard and the infirmary placed at their district offsets, walk A's ground between them from the grey district. Done when a bot walks from the courtyard's main gate to the infirmary's well with no room change, and the existing rooms' golden hashes don't move.
2. **The streamer.** Several scenes at once, the load and unload rings, sliced building, grey stand-ins. Done when a scripted walk from the courtyard to the infirmary and back shows no frame over 25 ms from loading (`check:stream`, built on the F7 profiler), and memory returns to where it was after the round trip.
3. **Places hand over.** The active place as state, modes switching by region. Done when the yard's lesson and the battery's fight run in the one world as they do in their rooms.
4. **The route check.** The map plan's step 2 check (every seam joined, at the same height, facing) runs on the manifest, so it guards the streamed world.

Steps 1 and 2 don't change anything a player does in today's rooms; step 3 does.

## The question for the user

When the party splits up online, what starts a place's beat? **Answered 2026-12-15:** the first wizard to arrive starts it, one place's beat runs at a time, and the others get the off-screen arrow to it ([the decision](../decisions/design/2026-12-15-first-to-arrive-starts-a-beat.md)). The alternative was that a beat waits until the whole party is inside: fairer to a late player, but it needs a "waiting for the others" state at every place.

## Risks

- **Memory.** Two or three scenes of the infirmary's weight at once. The unload ring and the per-scene art loading already in `kit-assets.ts` should hold it; step 2 measures it.
- **The lamp bake** is per scene and costs a frame or more. It may need to run per place over several frames, or once ahead of time in the compile.
- **Seats far apart online** each stream their own ring, so one screen may hold more places than another. That's fine for the sim, which holds everything.
