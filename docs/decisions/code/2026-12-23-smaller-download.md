---
status: accepted
date: 2026-12-23
topic: Build and deploy
---
# The build packs the art; the sources stay as they are

**Area:** `game/packages/client/pack-art.ts` (the build step), `world/gltf.ts` (`modelLoader`), `world/stones-pack.ts`, `game/scripts/download-size.mjs`

**Context.** Playing with a friend on the public page, the user waited a long time for the download. A first visit to the opening fetched 145 MB in 344 files: 74 MB of models, 54 MB of PNGs, 6 MB of JPEGs, 4 MB of stone layout (gzipped), 2 MB of code (gzipped). The lobby alone was 12.4 MB. GitHub Pages already gzips the text; gzip takes 5% off the biggest model and 4% off a painted texture, so sending the art gzipped was no answer.

**Decision.** `packArt` in `vite.config.ts` catches every `?url` import of a picture, model or stone layout under `content/` and emits a packed one. The dev server, the labs and the tools read the sources.

- **PNG:** WebP at quality 90; lossless where it has alpha or is under 40 kB. A normal map or relief (by name, `-normal.png`, `-relief.png`) becomes a 4:4:4 JPEG at 90, since WebP halves colour detail and a normal's directions live in the colour. **JPEG** (the nova's glyphs, looks): WebP at 83.
- **Model:** each accessor through meshopt (`EXT_meshopt_compression`), floats first rounded to a grid (positions and clips 16 bits, texture coordinates 15, normals 11), pictures to WebP at 83, the whole file gzipped (Pages doesn't gzip a `.glb`; characters' JSON alone, thousands of clip channels, was 5 MB). `modelLoader()` unzips and decodes; a plain GLB loads through it too.
- **Shared pictures:** props cut from one Meshy sheet each carried a copy of it (9.7 MB of repeats in the opening). One that several kit models carry is a file of its own, `assets/shared-<hash>`, which they name, so the browser fetches it once.
- **Stone layout:** by columns, in whole thousandths and steps from the last value; comes back exactly (`stones-pack.test.ts`). Half the size after gzip.

**After.** The opening: 50.8 MB. `node scripts/download-size.mjs` (after a build) prints both the total and the largest files, for `--room <name>` or `--query join=new`.

**Rejected.**
- `KHR_mesh_quantization` (integers and a node transform): smaller again, but the kit reads and merges raw float positions in many places. Rounded floats need no change there.
- Reordering vertices for the codec: 4% on the models, and it changes vertex order.
- Packing the sources in git: the kit's tools and labs read and rewrite them, and lossy files would be packed again and again.
- KTX2 for everything: some pictures are read back into a canvas; code/2026-12-21-ktx2-textures covers those that aren't.

**Consequences.** A build with an empty cache takes about 35 s longer (CI, always); after that results come from `game/node_modules/.cache/pack-art`. `PACK_ART=0 npm run build` ships the sources, to compare. A new model loader in the game must be `modelLoader()`, and a picture must come in by `import` or `import.meta.glob` with `?url` (a `new URL(..., import.meta.url)` ships unpacked).
