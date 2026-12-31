---
status: accepted
date: 2026-12-30
topic: 3D view
---
# Weather is drawn as one sheet over the picture

**Context.** Nine weathers, up to eight at once, each over the whole fight. The camera looks down, so weather shows on the ground, in the light and in what falls. The laptop is near its limit in big fights.

**Decision.** One full-view pass reads the picture's depth, finds the ground under each pixel and draws every weather's look there in one shader (`game/packages/client/src/view3d/fx/weather-glsl.ts`): pools and rings, rime, dark, flowers, the clear sky, and the front that spreads while one is cast. What falls is instanced in one batch a kind; bolts, rocks and impacts use the effects the spells have (`fx/weather.ts`). With no weather, none of it is in the scene.

Two have a pass of their own. A drought is hot air, drawn into the pass that bends the view (`HEAT_FRAG`). Fog (`FOG_FRAG`) goes over all the other effects, and what the sim lets nobody see through it isn't drawn at all: neither the enemy, their health bar, nor the arrow to them.

The sheet also gets a small picture of the ground's height round the view, read from the map a few rows a frame. It tells the ground from what stands on it, and where the ground lies lower than round about, which is where rain gathers.

**Why.** The cost is one pass whatever the number of weathers, and nothing grows with the map.

**Rejected.**
- Ground materials that change with the weather: every floor shader would carry nine looks, compiled for each kit.
- Cracks in the ground for a drought (the first version): over paving and grass they looked laid on, and the user worried how they'd translate to different terrains.
- A flat plane over the ground: it cuts through steps, slopes and walls.
