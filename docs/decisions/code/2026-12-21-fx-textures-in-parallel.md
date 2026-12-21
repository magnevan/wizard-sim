---
status: accepted
date: 2026-12-21
topic: 3D view
---
# The effects' textures load all at once, behind the loading screen

**Context.** Seven effect files (fire, earth and ice sheets, the fire curtain and walls, the ice missile, the arcane nova's glyph circles) awaited their painted textures at their module's top level. A top-level await holds every module evaluated after it, so the page's game code waited for each file's downloads in turn, and nothing, not even the loading screen, ran until all were in (about 13 MB). In the user's Chrome on a slow evening connection the page stayed blank for about 3 minutes, the downloads strictly one file after another.

**Decision.** Each file starts its loads as it is imported and hands the promise to `fxTexLoad` (`view3d/fx/tex-ready.ts`). `main3d.ts` shows the loading screen first, then awaits `fxTexReady()` before making the view, whose effects read the textures as they're made. The cast lab awaits it too.

**Why.** Throttled to 1 MB/s headless, the loading screen is up after 1.3 s and every texture download starts at once.

**Rejected.** Letting the effects pick a texture up whenever it arrives: each material reads its textures (and a has-texture flag that changes the shader) when it is made, so every file would need a hook.

**Consequences.** A new effect texture loaded at import must go through `fxTexLoad`, or it is read as missing.
