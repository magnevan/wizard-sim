# Building out the map: the game plan from the grey walk (2026-12-14)

**Status:** a plan for the user. **2026-12-15:** the user took the slice-first order and the infirmary's pause, and wants a seamless world, streamed, in place of step 2's rooms joined at gates ([the decision](../decisions/design/2026-12-15-seamless-world-slice-first.md)); streaming is built in its own thread. Otherwise nothing here is decided. It turns [building the first world](2026-12-10-building-the-first-world.md) (2026-12-10) into an order of work now that the district is locked and the grey walk exists. Each step names what it needs from the user.

## Where it stands

- **The layout is locked.** [The district](../campaign/01-opening/district.md) fixes every stop's place, footprint and height, and [the seams page](../campaign/01-opening/seams.md) lists the 14 joins between places.
- **The whole hour can be walked in grey** (`#district`): one generated room of 746 × 466 u (`tools/opening-paper-map/greybox.py`). `walk_check.py` path-finds the seven walks through it: all seven can be walked, in 12.8 min against the sheet's 12.1. Three legs take a long way round, all of them descents the sheet drew as straight lines (into the gorge, down the harbor stair, the cliff road's west bend). They add about 15 s in all and are left as they are until you've walked them.
- **Each stop now shows its beat** (this session): a brass block for its machine (the bench machine, the infirmary's well, the battery's well, the three dark pylons, the boiler, the frost heart, the coil, the anchor), sand for its fight ground (the ward field, the battery north of its wall, the quay, the cliff road's middle tier) and a marker `stop-<n>` naming what happens there. The cistern's basin and the armillary were already there.
- **The camera pull-out** at lookouts is built as a trial, off unless asked for (`?lookout=3`). First shots (this session): on the courtyard's overlook bay and at the ward line's back gate, 3× reads as a reveal: the plaza, both houses and the gorge in one view, and the pylons in front of you. At the infirmary and the harbor stair, leading half the way to a target 72 to 85 u off pushed the party off the top of the screen, so the lead is now capped at a quarter of the view. Capped, those two show the way down but little of the place, which the paper map had already warned about: the infirmary and the quay are too far from their lookouts for one pull-out, so they need lookouts nearer to them or a reveal in steps. The wizards are a few pixels tall at 3×, so a fight at a lookout would be hard to read. All eight frames: [the lookout sheet](../reference/opening-district/lookouts-2026-12-14.jpg).
- **Arriving by gate is built** (step 2's first part, below): walk out of the courtyard's main gate and you come in at the infirmary's north gate, and back up the same way (`sim/src/arrive.ts`, [why](../decisions/code/2026-12-14-arrive-by-gate.md)).
- **By tier** (the tiers are in [building the first world](2026-12-10-building-the-first-world.md#tiers)):

| Stop | In the grey walk | As its own place |
|---|---|---|
| The start court | tier 1 | nothing |
| The drill yard | tier 1 | sim only: its lesson runs, but it has no 3D scene |
| The courtyard | flat stand-in | tier 3 to 4 (`#court`), parked for polish |
| The infirmary | flat stand-in | tier 4 (`#infirmary`), the art target |
| The battery | tier 1 | sim only: its lesson runs, but it has no 3D scene |
| The ward line, the waterworks, the harbor, the cliff road | tier 1 | nothing |

So the map is wide at tier 1 and has two deep places. The work is to bring the route up together.

## What I need from you when you're back

About 30 to 45 minutes, in this order. Everything after it waits on the first two.

1. **Walk the grey walk once** (`#district`, or Esc › Sandbox). Mark what's the wrong size or distance: a pin in the map editor on the `district` scene, or a line in chat. What to watch for: whether any walk drags, whether the heights read (the ward field at +4 m, the battery at +6 m, the harbor at −12 m), and whether you can find each stop's brass block without being told.
2. **The pull-out:** look at [the lookout sheet](../reference/opening-district/lookouts-2026-12-14.jpg) (or try `?lookout=3` at a lookout) and say whether 3× reads as a reveal, whether it should be 2×, and whether the infirmary and harbor lookouts move closer to what they show.
3. **The 2026-12-10 questions**, now with the district locked. Three still need you; the fourth is answered and the fifth follows from the plan:
   - *Tiers across a slice instead of one stop deep at a time?* My pick: yes. The grey walk has already done tier 1 that way.
   - *The slice:* the start court, the yard, the courtyard, the infirmary, the battery, and walks S, A and B. That's the first 25 minutes. It ends on the battery's fight, and two of its lessons are already in the sim.
   - *Rooms joined at gates for now, built in one world space so streaming can come later?* My pick: yes (below).
   - *Where the infirmary sits:* answered by the district (east of the gorge, on the shore, 8.5 m down). The built scene's cove and north gate already fit it.
   - *Pause the infirmary's polish until the slice reaches tier 2?* My pick: yes.

## The plan

### Step 1. Fix the grey walk from your walk (one session, no new code)

Your marks go into `greybox.py` (sizes, distances, heights) and the district and seams pages in the same change. Then `walk_check.py` runs again and the paper map is redrawn. Repeat until a walk feels right. This is cheap: a stop moved is a few numbers.

**Done when:** you've walked it a second time and nothing is the wrong size.

### Step 2. Cut the route into rooms that join at their seams (a code session: kit and sim)

*Replaced 2026-12-15 by seamless streaming, built in its own thread. What stays from it: each place is its own scene at its district coordinates, and a route check from the first start to the finale.*

The finished game is a chain of rooms, and the one big grey room can't hold built places: it's already 1.4 MB of rows, and the courtyard and infirmary are separate scenes. Before places are built side by side, the joins have to be real:

- **A gate is a seam.** *Half done (2026-12-14):* a gate entry now names the marker you arrive at in the next room (`[marker, room, arrive]`), carried as the checkpoint `arrive:<marker>` so the netcode is unchanged, and the party is stepped in clear of the gate. The courtyard and infirmary use it both ways. Still to do: the pairs live in sim code (`COURT_GATES`, the infirmary's list). They should come from data, the seam ids on the seams page carried by the gate markers.
- **A seam check** in `content:check`: both sides of every seam exist, at the same height (against the district's datum) and facing each other. It's the check the [height thread](../threads/height.md) was waiting for something to check.
- **A route check:** `walk_check.py` grows from one room to a chain of rooms, walking from the first start to the finale through every gate. "Is the world still joined?" becomes one command that can run on every push.

The grey walk stays as the master layout. Each place's room is cut from its footprint plus a margin, so a room built later still sits where the district says.

**Done when:** the courtyard and the infirmary join both ways by walking, and the seam check fails if either gate moves.

### Step 3. Roads and ramps in the kit (a kit session, alongside step 2)

Most of the walks are slopes: the academy stands 12 m over the sea. The grey walk does them with flights of stairs, which is wrong for roads. The kit needs a `road` object: a line with a width that slopes between its ends' heights, with verge, kerb and edge (hedge, wall, bank, wood, cliff) chosen by rule. Then ramps. Without it, every walk is hand-built terraces and costs as much as a place.

**Done when:** walk A (the main gate down to the infirmary, 8.5 m) is one road object in a scene and the compiler is happy.

### Step 4. The slice to tier 2 (up to four sessions at once, once steps 2 and 3 are in)

Each piece is its own session with a short work order: the place, its target tier, its seams, what it may and may not touch, the checks that must pass, the shots to hand back.

| Piece | Work |
|---|---|
| The start court and walk S | A kit scene from the grey walk's footprint; the bench machine and the postings beat as stand-ins |
| The drill yard | Traced from plan D (rev 3, flow 7/10) by `trace_plan.py`, moved to its district place; its lesson's markers wired to the sim's existing yard beats |
| The battery | A plan spec first (it was written straight to LDtk), then traced; its markers (towers, circles, stakes, the well) wired to the sim's existing lesson |
| Walk A, walk B | Each from a one-page walk sheet: its two seams, length, height lost or gained, biome, three beats (leave, middle, arrive), its one view, and what shows of the next stop from its last turn. Built from road objects |
| The courtyard and the infirmary | Only their gates moved onto their seams. No polish |

**Done when:** a scripted run goes from the start court through the battery's fight, and you've played it once.

### Step 5. Play the slice (you)

The first real playtest of the opening. Expect it to send things back: lengths, the battery text that still assumes Fire is your first cast, whether walk B needs a beat. That's what it's for.

### Step 6. Biome recipes, then first art across the slice (tier 3)

Three recipes from what you've already approved: the academy plateau (dressed stone, clipped green), the coast road (the infirmary's meadow, birch and worn paving), the battery's burnt ground. A recipe sets ground, edges, trees, scatter, lamps and wear, so walks are dressed by rule and never by hand. Then the landmark pieces: the yard's and battery's machines, the courtyard moved onto the meadow look so it stops reading as a different game from the infirmary, and a far layer at every map edge (sea, the next hill, the armillary's beam). The Meshy models already on hand are fitted here, when their places are built: the fountain and the guardian lion in the courtyard, and later the crane and the dock sheet at the harbor.

### Step 7. The second half

The ward line, the waterworks, the harbor and the cliff road go to tier 2 the same way, with everything the slice taught. Then the finale. Polish resumes only once the whole route is at tier 3.

## How the sessions run

- **Lanes:** *world* (district, greybox, seams, scenes), *kit* (compiler and renderer: roads, ramps), *gameplay* (sim scripts per stop), *art* (pieces, recipes). One lane per session, one session per scene file. `kit.json`, `trace_plan.py` and `compile.py` are shared, so changes to them are small and merged often.
- **Your machine runs two heavy jobs at most** (servers, Chrome, renders), so the parallel work in step 4 runs as cloud sessions, or two at a time locally.
- **Review by walking, at tier gates,** not a page per feature. Sessions carry on with their own pick on anything reversible and stop only for Meshy credits, canon, a pillar, or anything a player would notice that you haven't seen.

## Risks

- **The big room is heavy.** It costs 1.4 MB in the shipped game and about a minute to compile. Once step 2 is in, the `district` room can leave the shipped build and stay a dev room.
- **Places outgrowing their footprints.** A place's own plans may change its footprint; the seam check is what keeps that honest.
- **Step 2 is the bottleneck.** Until rooms join by seam, parallel place work collides. It's also the least visible step, so it's easy to skip.
