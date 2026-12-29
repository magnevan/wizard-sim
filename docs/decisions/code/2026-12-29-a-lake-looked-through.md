---
status: accepted
date: 2026-12-29
topic: 3D view
---
# The lake's water reads the picture behind it

**Context.** Water blended over the ground as a colour with an alpha. Magne: "it doesn't look like real water, the impact of depth isn't correct and no refraction".

**Decision.**
- **A pass of its own between the world and the effects** (`fx/stage.ts` `through`): scenes drawn one after another, each reading the picture so far and the world's depth. The lake has two, its walls and then the face, the lips and the wave, so a far wall shows through the water in front of it.
- **One function, `looks`** (`lake-water.ts` `SEES`): the eye's ray is bent at the surface (1 to 1.33), followed to what the depth buffer says stands there (three steps), and the picture is read where it lands. Each u of water takes its share of red, green and blue, on the way down to the thing as well as up to the eye, so red is gone after a few u.
- **How much water** is measured along the ray in ten steps against the same dry shapes as the sim; it ends where the ray comes out into a lane, and a second wall beyond is read from the picture as it was drawn.
- **Caustics are light on the ground**, put on what is seen through the water, not lines on its face. They are the zero lines of two drifting noises.
- **The mirror** is a sky of two colours and the sun's glint by Fresnel, without reflections of the shore.

**Rejected.**
- three's own transmission: it draws the opaque world a second time, and knows no depth of water.
- A planar reflection: another whole draw of the world, for what is a few per cent of the light at this camera's angle.

**Consequences.** One copy of the picture a scene when smoothing is off (with it on, the resolved picture is read). What the picture doesn't hold (behind a house, off the screen) can't be seen through the water; the read is held to the picture's edge.
