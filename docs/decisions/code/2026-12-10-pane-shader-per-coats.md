---
status: accepted
date: 2026-12-10
topic: 3D view
---
# The shield's pane shader is built per set of coats on screen

**Area:** `game/packages/client/src/view3d/fx/force-field.ts`, `coat-kit.ts`, `coat-fire.ts`

## What

The pane's fragment shader used to contain every coat (`LOOKS`, seven of them) and, inside the Fire coat, every fire mode. Now `paneMat(ids)` builds and caches one material per set of coats worn on screen this frame, with only those coats' GLSL in it. A coat whose own source varies names its build with `CoatLook.variant()`; the Fire coat compiles its older modes (0 to 6, behind `CF_ALL`) only while one of them is the chosen mode.

## Why

The user opened the Studio on this branch and it froze the whole machine, then crashed the browser. Measured in headless Chrome on the real GPU (D3D11), a plain shield in the Studio blocked one frame for about 100 s on this branch against about 10 s on main. Tests, same page:

- all seven coats in the pane: about 90 s (the branch as committed);
- Fire coat only, old fire modes compiled out: about 23 s;
- with this change, plain shield: about 19 s; a Fire shield in mode 8: worst frame about 2 s.

The old fire modes alone cost over a minute when a Fire shield is worn.

## Trade-offs

- The first time a new set of coats appears, its shader compiles then, so a hitch moves from startup to first use. For a coat as heavy as the old fire modes that hitch is still long. Before coats ship, this wants asynchronous compiling or a warm-up at load.
- Materials are cached and never evicted; there are few sets in practice.
- **Since 2026-12-23** the set is per segment, not per screen, and compiles in the background: [code/2026-12-23-shields-ready-soon-after-load](2026-12-23-shields-ready-soon-after-load.md).
- All materials share one uniforms object, so nothing else changes per coat.

## Not done

Only a plain shield and a Fire shield (mode 8) were measured after the change. The other coats were not re-run.
