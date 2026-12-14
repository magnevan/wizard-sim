# Spending the expiring Meshy credits before the grey walk (2026-12-14)

**Question** (the user): "My Meshy subscription is about to renew, so I want to generate some assets that I might need before I lose my credits. But I haven't done the grey walk yet."

**Answer.** The [grey walk](../threads/opening.md) settles where each stop stands, how big it is and how far apart the stops are. Nor does it depend on who you fight or what stands in a place. So the batch was things that don't depend on the layout: creatures proposed in the [encounters brainstorm](2026-11-16-opening-encounters.md), kit pieces the courtyard trace had asked for, and props for stops that have none yet. Left out: each stop's machine (its design belongs to that place's concept round), buildings (the building kit makes them), plants (grown in code), anything that moves or changes state (effects), and roads and cliffs (the compiler draws those to size).

**How it ran.** All of it ran in a cloud session. Codex was signed in with a device code ([tools/CLAUDE.md](../../tools/CLAUDE.md#codex-in-a-cloud-session)), and Meshy was called through its v2 API with a key held by the environment ([code record](../decisions/code/2026-12-14-meshy-api-from-cloud-sessions.md)). Codex drew every picture (free). The user approved two batches of pictures and their cost before any Meshy call. The user then chose to leave the remaining 198 monthly credits unspent.

**These are stock, not plans.** Which enemies are in the game is not decided: the encounters' creature list is a playtest assumption, and the user isn't sure all of these will be used. Making a model decides nothing. A creature joins the game only through its own design decision, and nothing (archetypes, fights, places) should be built on the assumption that one of these is in.

## What was made

338 of the 536 monthly credits, in 20 calls. Every call is a line in [`tools/meshy/ledger.jsonl`](../../tools/meshy/ledger.jsonl) with its task id, settings, credits and files.

**Creatures** (128 credits). Pictures are in `tools/sprites-3d/input/creatures/`, prompts in `tools/sprites-3d/prompts/creatures/` and downloads in `tools/sprites-3d/output/<slug>/`. Designs come from the [rift-touched](../reference/element-order/creatures-rift.jpg), [harbor](../reference/element-order/creatures-harbor.jpg) and [overgrowth](../reference/element-order/creatures-overgrowth.jpg) concept sheets, and the render style from the roster's archer picture. Each model is Smart Topology (`meshy-t2.5`, about 15,900 triangles, `meshy-n1` texture), 15 credits.

| Creature | Where the brainstorm proposed it | Rig (5) | Clips (3 each), as named in `clips.glb`, and the move each could stand in for |
|---|---|---|---|
| Rift wolf | Ward line, harbor, cliff, finale | quadruped, walk and run | `leopard_skill2` (a pounce, could serve as a bite), `wolf_dead`, `wolf_idle_fight` |
| Crag ram | Cliff road | quadruped, walk and run | `horse_Sprint` (a charge), `cattle_alert` (a telegraph), `cattle_dead` |
| Rift aurochs | Finale, as a boss | quadruped, walk and run | `leopard_pounce02` (a lunge), `leopard_roar_start` (a telegraph), `cattle_dead` |
| Gorse imp | Waterworks, battery slope | biped (`meshyrig`, 0.7 m), walk and run | `Crouch_Pull_and_Throw` (a throw or spit), `Knock_Down` |
| Brine crab | Harbor | none: Meshy rigs bipeds and four-legged animals only | none |

The imp's picture has no flames: per the rule on modelling the structure only, any fire on it would be an effect. Stills of each body mid-clip: [creatures-models-posed.jpg](../reference/meshy-batch-2026-12-14/creatures-models-posed.jpg). Pictures: [creatures-pictures.jpg](../reference/meshy-batch-2026-12-14/creatures-pictures.jpg).

**Kit pieces and prop sheets** (210 credits). Meshy 7.1 with Meshy 7 textures, 30 each. Each model is saved as `game/content/generated/meshy/kit-src/<place>/<name>.glb`, with the picture sent beside it as `<name>-picture.png`; prompts are in `tools/concept-gen/prompts/2026-12-14-meshy-batch/`.

| Piece | Place | What's in it |
|---|---|---|
| `court/fountain` | Academy | Two-tier sandstone fountain, dry: the water is drawn in the game |
| `court/statue-guardian` | Academy | Seated winged lion with a star shield, on a plinth |
| `harbor/crane` | Harbor | Timber treadwheel crane with chain and hook |
| `harbor/sheet-boats` | Harbor | Rowing boat with oars, fishing boat with a bare mast and cabin, cargo barge; all level, unlike the angled boat on the court's quay sheet |
| `harbor/sheet-dock` | Harbor | Lobster pot, three fish crates, anchor, capstan, tar barrel, net-drying rack |
| `ward/sheet-ward` | Ward line | Ward pylon with an empty crystal socket, marker stone, brazier, spear and shield rack |
| `waterworks/sheet-waterworks` | Waterworks | Sluice gate, valve wheel, pressure gauge, hand pump, hose reel |

Every object on the four sheets came back separate ([sheets-models.jpg](../reference/meshy-batch-2026-12-14/sheets-models.jpg)), so `split_sheet.py` (or `split_flat.py` for the boats, which Meshy laid out in depth) can split them. Singles: [pieces-models.jpg](../reference/meshy-batch-2026-12-14/pieces-models.jpg). Pictures: [pieces-pictures.jpg](../reference/meshy-batch-2026-12-14/pieces-pictures.jpg).

**Drawn but not modelled** (the user left them out): the [founder statue](../reference/meshy-batch-2026-12-14/unmodelled-setpiece-statue-founder.jpg), [five cliff rocks](../reference/meshy-batch-2026-12-14/unmodelled-sheet-rocks.jpg) and a [road sheet](../reference/meshy-batch-2026-12-14/unmodelled-sheet-road.jpg) (cart, wheelbarrow, signpost, sacks, hay bale, milestone). Their prompts are with the others, so either can be modelled later.

## What was learned

- **Spread a sheet before sending it.** Codex drew several sheets with gaps well under the half-object width that [making a place](../campaign/making-a-place.md#building-it-on-the-kit) asks for. `tools/meshy/respace.py` finds each object as a connected shape on the plain background and lays them out again with 0.6 of the widest object's width between them, all on one ground line. It's free, and all four sheets split cleanly. Cutting by columns failed where a signpost's arms reached over its neighbours.
- **Meshy now rigs four-legged animals** (`animation_type: quadruped`, 5 credits, walk and run included) and has 127 four-legged library clips that fit any four-legged rig (wolf, horse, cow, leopard, deer and others). The sprites-3d README's note that our own skeleton is needed for creatures is out of date for anything with four legs. Nothing in the library attacks with horns or claws, so the attacks are borrowed (a leopard's pounce, a horse's sprint).
- **v2 settings that worked:** `ai_model` alone picks the model (no `model_type`), `texture_model` is required, `target_formats: ["glb"]`, biped rigs with `skeleton_template: meshyrig`. Monthly credits are spent before permanent ones.
- **Nothing is fitted yet.** Fitting (`fit.py`, `slim.py`, the export to `game/content/assets/models/`) needs Blender, which is on the user's machine, and waits until a place or a fight needs the piece. No creature here is exported, added to the roster or given a sim archetype, and none should be until the user decides it's in the game.

## Next steps

For whoever picks this up. Each step stands alone; none is urgent, and the grey walk ([opening thread](../threads/opening.md)) comes first.

1. **Merge.** This batch is [PR #162](https://github.com/magnevan/wizard-sim/pull/162) from branch `claude/gallant-wozniak-qzn0h7`. The grey walk is on another unmerged branch, `claude/inspiring-ride-2dgvww`. Both touch `docs/threads/opening.md`, `docs/explorations/README.md` and `tools/CLAUDE.md`. This branch edits an existing line of `opening.md` (the kit's list of missing pieces) as well as adding lines, so whichever merges second may need a conflict resolved there. Merging is the user's call.
2. **Fit the fountain and the guardian lion** when the courtyard's polish pass ([kit-courtyard](../threads/kit-courtyard.md)) or the grey walk's campus needs them: `fit.py` then `slim.py` (Blender, on the user's machine), a `setpiece.*` entry in `tools/kit/kit.json`, and placement in a scene. The fountain's bowls are dry; its water would be drawn like the stream's.
3. **Split and fit a sheet only when its place is being built:** the harbor's boats, dock props and crane with the harbor; the ward props with the ward line; the waterworks props with the waterworks. Use `split_sheet.py <sheet.glb> <out> 1 <names>` for the dock, ward and waterworks sheets (one row, names left to right as in the tables above), and `split_flat.py` for the boats, which Meshy laid out in depth. Until then the full-size models stay in `kit-src/` untouched.
4. **The creatures wait for a design decision.** None is decided for the game. If the user decides one is in, follow [adding a creature](../../tools/sprites-3d/README.md#adding-a-creature-the-checklist): `ROLES`, `roster-opts.sh`, `export.sh`, then a sim archetype. The clips already bought may or may not fit the move it ends up with; any other library clip costs 3 credits. The crab would need our own skeleton (Meshy can't rig eight legs).
5. **The three drawn but unmodelled pictures** (founder statue, rocks, road) can be modelled later from the 55 permanent credits, or the next month's, if a place wants them. Their prompts are in `tools/concept-gen/prompts/2026-12-14-meshy-batch/`.
6. **Doing more Meshy work in a cloud session:** Codex has to be signed in again in every new session ([tools/CLAUDE.md](../../tools/CLAUDE.md#codex-in-a-cloud-session)). The Meshy key stays on the `wizard-sim` environment, so `python3 tools/meshy/meshy.py balance` works at once ([tools/meshy](../../tools/meshy/README.md)). The user still approves pictures and their cost before each call. Run `respace.py` on every sheet first.
