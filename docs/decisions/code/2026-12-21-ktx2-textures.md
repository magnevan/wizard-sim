---
status: accepted
date: 2026-12-21
topic: 3D view
---
# Painted textures ship as KTX2 where only the GPU reads them

**Area:** `game/scripts/textures-ktx2.mjs`, `game/content/generated/textures/ktx2.json` (+ the `.ktx2` files), `game/packages/client/src/world/tex-ktx2.ts`, `world/kit-render.ts` (`loadTextures`), `view3d/kit-assets.ts`, `vite.config.ts` (`basisTranscoder`, `assetsInclude`); issue #260

## What

Painted textures are the rule for organic surfaces ([painted organic surfaces](../design/2026-12-17-painted-organic-surfaces.md)), so their download and video memory grow with each one. A texture named in `ktx2.json` is encoded by `npm run textures:ktx2` to a `.ktx2` beside its PNG (Basis Universal through the `ktx2-encoder` package, in Node, no native tool). `tex-ktx2.ts` loads the `.ktx2` with three's `KTX2Loader`, which transcodes it to what the GPU has (BC7/BC1/BC3, ASTC, ETC2) and keeps it compressed there; without a `.ktx2`, or if it fails to load, the PNG loads as before. `?ktx2=0` forces PNGs, to compare.

- **Albedo: ETC1S** (`mode: "etc1s"`): about a seventh of the PNG on disk, 4 or 8 bit a pixel on the GPU (a quarter to an eighth of RGBA8).
- **Normals, heights, and anything with data in alpha: UASTC** (`mode: "uastc"`, zstd packed, `normal: true` for a tangent normal map): near lossless, 8 bit a pixel. `cliff-rock` (height packed in alpha) is this; ETC1S would smear the height.
- **The encoder flips the picture** (`isYFlip`) so the `.ktx2` reads like a PNG loaded with `flipY`; a compressed texture can't be flipped on upload, and UVs don't change.
- **The PNG stays the source** (labs, editor, `tools/` read it). `ktx2.json` keeps a `src` stamp (PNG hash + settings + encoder version); `npm run check:textures` (part of `npm run check`) fails when a listed texture has no `.ktx2` or a stale one.
- **Download and video memory per texture** are in `frame-cost`'s output and JSON (`textures`, from `wizardSim.textures()`), measured on the loader's own bytes.

## Trade-offs and surprises

- **A compressed texture has no picture to draw.** Code that reads `texture.image` into a canvas can't take one. The ground's reads moved to build time (issue #411): `textures-ktx2.mjs` writes `ktx2-stats.json` (the lawn's and meadow's mean colour, the paving's 7-course joint positions; `"stats": "mean" | "joints"` in `ktx2.json`) and the client reads that (`setLawnMean`, `setBasinJoints`). The fence's greyed rock and deck are baked as their own `rock-grey.ktx2` / `deck-grey.ktx2` (`"from"` + `"grey": [saturate, brightness]`, no PNG; `kit-render.ts` `loadGreys`, which redraws the PNG on a canvas when `?ktx2=0` or the twin fails). Still not listed, for the same reason: the foliage sheets, banners and glyphs, and `kit-stones.ts` sheet means / `inTrimStone` (made models' own textures).
- **Build: `kitGameArt` drops kit-render's globs**, so the game gets its URLs from `kit-assets.ts`; its texture glob takes `.ktx2` too, and `kitArtFor` names a texture's twin so the build ships it. `assetsInclude` is needed for `.ktx2` to be a file at all. The PNGs of listed textures still ship as the fallback (about 20 MB in `dist/`, not downloaded).
- **The transcoder** (three's `basis_transcoder.js` + `.wasm`) is served at `<base>basis/` by a plugin, from three's own copy, so it can't drift from the loader. The loader asks a throwaway WebGL2 context which formats exist (`KTX2Loader.detectSupport` wants a renderer, and the textures load before there is one in the kit code).
- **Headless Chrome** (SwiftShader) reports BC7, so measurements there show the real packed sizes; a GPU with none of the compressed formats gets RGBA8 (no saving in memory, the download saving stays).
- **ETC1S on albedo costs some fine detail**; stills of the opening before and after look the same at the game camera. A texture whose grain reads poorly goes to `uastc` in `ktx2.json`.
- **Not done:** `relief/*-normal.png` and `-height.png` (`building/surface.ts`'s own loader) are the intended UASTC set; `building/surface.ts` still loads PNGs.
