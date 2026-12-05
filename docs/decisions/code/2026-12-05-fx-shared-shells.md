---
status: accepted
date: 2026-12-05
topic: 3D view
---
# Spell effects share their shells and their event bookkeeping, not their shaders

**Context.** A pass over the spell effects code (`game/packages/client/src/view3d/`) after many new effects. `spells3d.ts` listed about fifteen event-keeping effects by hand in four places (afterStep, replayStep, rewind, reset), so a new effect could be left out of one of them without any error. It also wired four per-seat sprays as four copied arrays. And the Frost, Water and Steam sprays were updated only while Fire drew its real effect, so with Fire as a stand-in they froze. The six carried missiles (`fx/missile-*.ts`) each carried a copy of the same volume box (its vertex shader, frame uniforms and mesh setup) and of the same batch of camera-facing pieces (#64). A survey also found the ray-march prologue, the soft depth fade and several colour ramps repeated across up to 16 effects.

**Decision.**
- `Spells3D` keeps one `logs: EventLog[]` list (`afterStep`, `rewind(tick)`, `reset`), so `EarthFx.rewind` takes a tick like the rest and `Standins` has a `reset()`.
- The sprays are a table (`SPRAYS`: kind, name, element, the stand-in flag that hides each, seeds). Each spray is gated on its own family's flag; the fire floor stays gated on Fire's.
- `fx/missile-core.ts` holds what the missile looks build the same way: `VOL_VERT`, `volFrame()`, `volMesh()`, `SegBatch` (clear, put, end) and `smooth` and `add`. Each look keeps its own shaders, and a thin `Pieces` subclass with its own `seg()` fields.
- The construction order of every effect, spray and piece is unchanged, so object ids, seeds and transparent sort order stay the same.

**Why.** The shells carry no art: moving them leaves every assembled shader string and buffer layout as it was. Frame sheets of all six missiles and all four sprays came out pixel-identical, apart from a texture-load race in the lab that also happens with a comment-only edit (#76). The shaders are each effect's kept look, so sharing their text is a separate, pixel-checked change for each one.

**Rejected.**
- A common `update(ctx)` for every effect: the effects take eight different argument lists, and unifying them touches every effect for little gain now.
- One shared ray-march and soft-fade GLSL kit in this pass: it changes 16 kept shaders, so it is filed on its own (#77).
- `SegBatch.begin()` as the base method: the Ice volley's `begin(td)` takes an argument, so the base has `clear()` and each look keeps its own `begin`.

**Consequences.** A new event-keeping effect joins `logs` once. A new missile look starts from `missile-core.ts`. The other repeats (the ray-march kit, the soft fade, the ring families' bookkeeping, the sim-reading predicates, splitting `life.ts`, `missile-water.ts` and `standins.ts`) are filed as #77 to #81.

**Record.** Issues #64 and #66; follow-ups #76 to #81.
