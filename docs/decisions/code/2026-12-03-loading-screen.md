---
status: accepted
date: 2026-12-03
topic: 3D view
---
# A loading screen that holds the picture until the shaders are compiled

**Context.** Issue #28: the first Fire ring cast hitched while its shaders compiled. `FxStage.warm()` already started compiling every effect's shaders on the first frame, but it didn't wait for them, and the world's (kit) shaders compiled synchronously inside that first frame's render. The game showed a "loading court..." line at the top left while the scene and its art loaded, then played straight away.

**Decision.**
- `FxStage.hold` (on in the game; `View3D` option `hold`): at the render after a scene loads (`rewarm()`), the stage binds its own HDR target and calls `renderer.compileAsync` on the world scene and both effect scenes (hidden effects made visible for it, as before), then draws nothing until all three resolve. The target must be bound: three's program keys include the output colour space and tone mapping, which follow the target, so programs compiled against the screen wouldn't be reused. The wait is capped at 15 s, so a program that never reports ready (a lost context) can't hold the picture for good.
- `View3D.busy` is true while a scene loads or the stage holds. `loading-screen.ts` covers the page at boot and follows `busy` on room changes, showing itself only past 150 ms so a quick switch doesn't flash.
- Offline, the sim doesn't step while the view is busy, so a room change no longer plays the new room on the old scene for a moment. Online it can't wait (the session's clock is shared), so the screen covers the room change and the sim runs on.
- After the compile, the screen stays for two drawn frames (`FxStage.settle`): what `compileAsync` doesn't reach (the shadow map's depth programs, the passes after the effects) compiles as they draw, still behind the screen. The warm-up also uploads the effects' textures (`renderer.initTexture`), which three otherwise does at their first draw.
- The sun's shadows are set to `PCFShadowMap` (`lab/kit-render.ts`), not `PCFSoftShadowMap`: three 0.187 dropped PCFSoft and swaps it for PCF at the first shadow render, and the shadow type is part of every program's key, so every shader warmed before that frame compiled again on first use. The old warm-up was mostly wasted this way. It looks the same, since three already drew PCF.
- A ground decal (`fx/decal.ts`) starts with an empty position attribute rather than no attributes, so the program the warm-up compiles for it is the one the filled mesh uses (whether there's a position attribute is in the key too).
- Shots and the bench (`headless`) keep the old behaviour: no screen, no hold. They draw a fixed number of frames, and a held frame would come out blank.

**Why.** Compiling behind a screen moves the stall to where the player expects one. Measured on this machine's GPU (headless Chrome, D3D11, a fresh profile so no shader cache), the first Fire ring on the practice ground went from 9 shader programs compiled during the cast and a 220–250 ms frame to none and a 56–70 ms frame (the second ring: 7 ms). The rest of that first frame is first-use CPU work, not shaders (it stays with sound off).

**Rejected.** Awaiting the compile in `main3d.ts` before the loop starts: the compile needs the effects' target at its real size and the same render path as later frames, which only `FxStage.render` has. A progress bar driven by the bytes downloaded: the kit art loader has no progress events, so the bar follows the load's steps and creeps between them.
