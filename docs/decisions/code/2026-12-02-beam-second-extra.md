---
status: accepted
date: 2026-12-02
topic: 3D view
---
# A beam's lesser carried element draws its own beam's parts, scaled by its share of the runes

**Context.** A beam can carry two elements. Under rule set C the most numerous carried element sets the beam's look (the design call is [In a combined spell, the second element dominates the look](../design/2026-12-01-second-element-dominates.md)); the lesser one needed a look of its own. Rounds `combo-7` to `combo-11` tried it for Lightning on Fire's beam (Fire+Lightning), then the other pairs.

**Decision.** `game/packages/client/src/view3d/fx/beam-mix.ts` draws the lesser element as that element's own beam signature parts, scaled by its share of the runes (`f.share2`):
- **Lightning lesser** (on Fire's or Cold's beam): the Lightning beam's near-parallel filaments beside the core, arches of struck bolts bowing out from the jet and travelling toward the target (runs of arches, each landing back on the jet 1.2 to 2.5 u along, with forks off its crown, struck one after another and fading), leaps to the floor, a crown of arcs over the held body. More runs and filaments with more Lightning, so an even split has twice the runs of two to one.
- **Fire lesser** (on Lightning's beam): Fire's burning gas as a thinner, fainter sheath of flame round the rail, without its own white core (the rail is the core).
- **Cold lesser** (on Lightning's beam): Cold's freezing vapour the same way.
One knob, `3d.beam.mix`: 0 the lead's beam alone, 1 the lesser element drawn (the default).

**Why.** The user approved the approach on `combo-10`: "This approach looks good". Their rule for the balance: "the balance between elements in the spell should feel like it roughly matches the rune, though in a 50/50 split it's ok that one side dominates a bit". On `combo-7`'s faint filaments: "arcs traveling along the flame, maybe arcing to the floor and air sounds good". On `combo-9`: "the pure lightning beam has near parallel lightning rays to accent the core, but the fire/lightning ray is not utilizing that at all", which is why the Lightning beam's own sheath filaments (`beam-lightning.ts` `sheath()`) run most of the jet's length near-parallel to its core, struck anew several times a second as still frames. The arch structure came from the concept (`beam-fire-lightning-2.jpg`) and three Codex judge rounds: a glow round the jet read as "a continuous parallel luminous rail", hops hugging the flame as "an attached lower rail", and twice "Lightning lacks a sufficiently large, branching silhouette outside the flame". Records: `docs/reference/spell-critiques/2026-12-02-codex-beam-fire-lightning.md`. `combo-11` ("These are good") kept the two-extra beams.

**Rejected.** A faint accent of the lesser element (`combo-7`); a blend of the two looks (`combo-9`); a glow round the jet; hops hugging the flame.

**Consequences.** The sim's beam doesn't chain (#51), so the arches are drawn only; they don't carry damage.

**Record.** [Spell effects in 3D](../../threads/spell-effects-3d.md) (rounds `combo-7` to `combo-11`); the beam module layout is in [carried beams](2026-12-02-carried-beams.md).
