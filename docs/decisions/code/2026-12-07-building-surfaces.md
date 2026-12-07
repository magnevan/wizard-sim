---
status: accepted
date: 2026-12-07
topic: 3D view
---
# Building surfaces are the kit's painted tiles with normal and height maps derived from the painting, drawn with parallax over per-face metre UVs

**Context.** Buildings made in the map editor's building mode were plain colours. They need stone, slate and timber that read like the kit's painted places ([thread](../../threads/building-kit.md)).

**Decision.**
- Every face gets texture coordinates in metres on its own plane (`game/packages/client/src/lab/building/mesh.ts`). A wall's v is its height, so courses line up from wall to wall. A material repeats by its own tile size.
- `src/lab/building/surface.ts` makes the materials: `limestone` on walls (tinted honey; drawn at 3 m, so courses are 0.375 m; joints darkened and sunk less), `dressed-stone` on everything dressed (a painted pale smooth limestone, 4 u a tile, light relief; tinted honey), `slate` on roofs (tinted greyer), `deck` (tinted) on doors. `ashlar` stays a kit tile but is not used on buildings. Tints are material colours in `editor/building.ts` (`TEX`) and `building/place.ts` (`buildingMats`). A surface is a plain colour until its pictures have loaded, since an unloaded texture draws black. Each is the kit's painted tile plus a normal map and a height map.
- `tools/kit/relief.py` derives those two maps from the painted tile (joints are the thin dark lines; the slow tone of the paint is taken out first; a little grain stays; the maps wrap). They go in `game/content/generated/textures/relief/`. Run `python tools/kit/relief.py [name ...]`.
- The material is a `MeshStandardMaterial` with a parallax patch: the view ray is stepped down through the height map (6 steps, then refined), and the joints are darkened a little. It is skipped where the shift is under a pixel.
- `slate`, `limestone` and `dressed-stone` are new painted tiles (Codex), installed by `tools/kit/textures.py` and listed in `relief.py`. After adding a tile, touch `surface.ts` or restart the dev server: it reads the texture file list when transformed.
- A Show toggle, Texture (key X), turns it on and off; in clay the relief shows alone.

**Gilt.** `volumeGroup` takes a `gold` material slot: ridge capping, finials and gable emblems wear it when given, and window frames use the same `gilt()` (`surface.ts`). Not in clay.

**Ground.** In the coloured, textured view the ground is paved with the kit's `plaza` tile at half size; plain otherwise.

**Evening light.** Building mode has a Show toggle, Evening (key U, `localStorage` `building.light`, URL `&light=day|sunset`): a pale gold sun about 55 degrees up, from the front right and oblique to the walls, a bluer sky fill at about half its former strength, a lower environment light and a warm ground (`LIGHTS` in `editor/building.ts`), the light the concept pictures are painted in. It is on by default in the coloured view; Clay always uses plain daylight. It is building mode only: scenes and the game keep their own light, and the evening light and shadow settings are building mode's own.

**Shadows.** The sun's shadow box, depth range and bias are fitted to the building on each rebuild (`fitShadow`), and the blur radius is tight (0.35). `__building.sun` is the light, for looking at these settings. Hoods and sills stand 0.11 m out of the wall (`PROUD` in `openings.ts`, was 0.07) so they cast a shadow that shows.

**Tone patches, low blocks.** A surface gets broad patches of tone: the paint read blurred at two far larger scales (`mottle`). A flat block 0.75 m tall or less (a landing, a step) wears dressed stone on its walls too. `test/building-mesh.test.ts` checks wall texture coordinates in metres and that low blocks are dressed.

**Glazing.** Window panes are their own material, `glazing()`; see [the glazing record](2026-12-07-building-glazing.md).

**Finding: fill against shadow.** With a strong sky fill every shadow lifts to near the lit tone and the form goes flat. The evening fill is halved and bluer, the environment light lower, so the shadows carry the form.

**Finding: blur against thin shadows.** Three's default soft-shadow blur washed out any shadow thinner than about 10 cm, so sills and courses cast nothing visible. A tight blur and a shadow box fitted to the building bring them back.

**Finding: glass needs a recognisable thing bent, and a mirror.** A first glass that bent a blotch pattern read as a noise texture. Glass reads when something recognisable (shelves, lamps) is bent and the surface mirrors the sky.

**Finding: pale paint, warm light.** The concept's golden stone is mostly light, not paint. A stone tile painted warm and then lit warm goes orange (the first `ashlar` did). So the `limestone` tile is painted pale and neutral, as in daylight, and the evening light does the warming.

**Why.** The paint stays the one source (surfaces come from painted sources, not drawn in code), so the relief always matches the paint and a repainted tile is re-derived in one command. UVs rather than the kit's world triplanar mapping, because a normal map and parallax need a tangent frame, and courses must follow each wall and each roof slope.

**Rejected.**
- Asking Codex for a separate height map: it does not line up with the paint.
- Procedural stone drawn in code: against the art rule, and it would not match the kit's painted look.
- Displacement: needs dense geometry.
- A bump map only: no depth at glancing views.

**Consequences.** A per-pixel march, kept to 6 steps and skipped at distance; software rendering is about twice as slow with textures on. One fixed set of surfaces for every building for now. Known limits: step risers wear the wall stone; the interior behind the glass is always a library, the same in every window; per-block tone variation is only broad patches; the evening light and shadow settings are building mode's own; buildings are editor-only. A fresh-eyes check rated the match to the concept about halfway; the gaps left are thinner gold lines and contact shade at the bases. Parallax has no self-shadowing and flattens at silhouettes. These textures are editor-only: the game build ships only the textures named in `view3d/kit-art-for.ts`.

**Record.** [The thread](../../threads/building-kit.md).
