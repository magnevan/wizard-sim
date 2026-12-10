---
status: accepted
date: 2026-12-10
topic: 3D view
---
# The courtyard's frame: thinner kit models, a cached shadow map, shelved source pieces, matte lighting

**Context.** The court ran at about 16 fps idle at 1920 x 1080 on the user's machine (Radeon 780M, ANGLE/Direct3D 11): about 62 ms a frame in `npm run profile -- court-idle`, 43 ms of it on the GPU in `world` (which includes the shadow map), 482 draw calls and 5.7 M triangles a frame. Measured part by part with `scripts/gpu-parts.mjs` (in-page A/B against an interleaved baseline, GPU waited on each frame):

- the court held 7.9 M source triangles: 321 piers at 4,000 each, about 350 balustrades at 6,000, 37 cliff runs at 30,000;
- the shadow pass redrew 4.4 M of them every frame (17–20 ms) although almost nothing in the scene moves;
- about 10 ms of CPU a frame went to three walking some 9,000 hidden objects: the source pieces `kit-batch.ts` keeps for raycasts and fading (`updateMatrixWorld`, `projectObject`);
- of the remaining fill, about 16 ms was a floor (flat colour, same passes) and 18 ms was surface shading, a third of it the physical lighting's specular lobe and environment lookups on stone that is rough and not metal.

**Decision.**
- **Thinner kit models, in place.** `scripts/kit-lod.mjs` welds and simplifies each `content/generated/meshy/kit/*.glb` (meshoptimizer through gltf-transform, 1 % error, never under 6 % of the triangles) and marks the file (`asset.extras.lodFrom`) so a second run leaves it alone. 600 k triangles across the 74 models became 248 k. The full-size models stay in `meshy/kit-full/`; run the script after `slim.py` on a new model.
- **A cached shadow map** (`view3d/shadow-cache.ts`, `?shadowcache=0` to compare): the kit's still casters are drawn once into a depth picture of their own; the live map is not cleared, each frame puts back from the cache only the patches the movers drew on in the frame before, and draws the movers. The sun's box steps over a 6 u grid (48 u half side in place of 45) so the cache holds between steps, and the shadows' texels stay put on the ground while the view moves. The file's header says how it rides three's own shadow pass.
- **Shelved source pieces** (`kit-scene.ts` `shelf`, `kit-batch.ts` `whole`): a piece whose every mesh went into a batch leaves the scene for a detached group, and comes back only while the fader cuts it out of its batch.
- **Opaque things draw near to far** (`view3d.ts` `frontToBack`) rather than by material first: with about 170 draw calls the state changes cost less than the hidden pixels did. The ground plane draws last.
- **Matte lighting** (`kit-ground.ts` `isMatte`, `?matte=0` to compare): scene materials that are rough (0.8 and up), not metal and have no roughness or metalness map light with Lambert's diffuse and a fitted curve for the sky's sheen on the irradiance they already have, in place of the GGX lobe, the environment's reflection and the DFG lookup. Wet sand keeps the full lighting (`userData.shiny`). Bodies and effects are untouched.
- The clouds' shadow finds the world position by the view matrix's transpose (it is rigid) rather than `inverse()` per pixel.

**Why.** court-idle at 1080p: about 62 ms to about 28 ms a frame (16 to 35 fps); `world` on the GPU 43 to about 18 ms; 482 to 170 draw calls; 5.7 M to 0.85 M triangles. court-horde: 55 to 41 ms. By step: models about −15 ms, shadow cache −5, shelf −10 (CPU), draw order −1, matte lighting −4.5. Pictures: the plaza at camera 20 and 26 before and after the thinning show no difference at play distance; with the shadow cache on, invalidated and off at the same instant after a fight (20 goblins, a rock wall) the frames are identical; matte against full lighting at the same instant differs by 1–2 % in places, mostly in blue.

**Rejected.**
- Copying the whole cache into the map each frame (a full-screen `gl_FragDepth` pass over 4096²): about 5 ms, nearly the whole gain. Hence the patches.
- Floors drawn last by `renderOrder` (so walls hide them first): slower (36.6 against 34.2 ms), the floors being most of the screen.
- Lambert alone for matte surfaces: 0.5 ms cheaper than with the fitted sheen, but 3–5 % short in blue (the picture warms).
- Keeping the sun's GGX lobe in the matte path: no measurable saving left.
- A hash without `sin` for the clouds: a different pattern for under 1 ms.
- LoD levels switched by distance: the camera's distance barely varies, one thin level serves.

**Consequences.**
- The cache is a second depth texture the size of the shadow map (64 MB at 4096²). The still pieces are redrawn when the view's middle crosses a 6 u step (one heavier frame), when the scene is rebuilt, and when the map's size changes; anything else that changes a still caster must call `ShadowCache.invalidate()`.
- A mover is found by `castShadow` anywhere outside the kit's still set; its patch is its bounding sphere with a margin (skinned meshes 1.6 times). A caster that reaches past that leaves a stale shadow until the whole map is put back (every 240 frames at most).
- Code that walks the kit scene for a piece's meshes must not assume a piece is under the scene: batched pieces sit on the shelf.
- A new kit material that should shine (a polished floor) needs roughness under 0.8, a roughness map, or `userData.shiny`.
- Left, each a look or feel trade-off for the user: 2x smoothing (about −1.5 ms), resolution 0.85 (about −7 ms), clouds from a texture (about −2 ms; the laid stones' shader is at Direct3D's 16 samplers), anisotropy 4 (about −1 ms). The effects scene costs about 2.5 ms with nothing cast.
