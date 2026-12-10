# Time of day outdoors, cheaply (2026-12-09)

**Status:** answered by the user on 2026-12-09 ([design record](../decisions/design/2026-12-09-time-of-day-per-visit.md)); the answers and what they change are at the end, and replace recommendations 5 to 7. The first build (night and dusk in the infirmary) followed the same day: [thread and checklist](../threads/time-of-day.md). The test shots below came from a throwaway patch.

**Question.** How can outdoor places get good time-of-day lighting without costing frame time? The user's frame: "we don't necessarily need time and day to move super smoothly or maybe even pass while you're outside it could be more like a time that changes like transition between areas".

## What a player would see

Each outdoor place has an hour, and the hour belongs to the place and the story: the opening is a morning ("the morning everything breaks"), a later stop can be reached at dusk, another at night. You don't watch a clock run. You notice that the shadows are long and amber when you come out of the pass, and that the windows are lit when you reach the town. A co-op partner sees exactly the same hour, because it comes from where the party is in the campaign, not from anyone's clock.

At this camera (steep, close, no sky in view) the hour is carried by five things, in rough order of strength:

1. **The colour and length of shadows.** Long amber-and-blue shadows say evening more than anything else.
2. **The colour of light against the colour of shade** (warm sun and cool shade by day, the reverse by moonlight).
3. **What glows:** windows, lanterns, crystals, and the spells themselves.
4. **The grade** of the whole picture (saturation, contrast, a tint in the darks).
5. **Small life:** fireflies, chimney smoke, crickets, fewer or more cloud shadows.

None of these needs a sky, an atmosphere model or a moving sun.

## What the game has today

- One sun with a shadow map, a sky-and-ground fill light, a neutral environment map, ACES tone mapping on an HDR target (`setupStage` in `game/packages/client/src/lab/kit-render.ts`; `view3d/fx/stage.ts`). The sun's direction is fixed and the same in every scene (`view3d.ts`).
- Cloud shadows on every lit material, and a weather block for wind and clouds (`lab/weather.ts`, `cloudify` in `lab/kit-ground.ts`).
- Eight real point lights shared by all spells (`view3d/fx/lights.ts`).
- **The cast lab already has day, dusk and night** (`MOODS_3D` in `lab/cast3d/main.ts`, `?mood=`): nine numbers each (sun strength, colour and position, the fill's two colours and strength, environment strength, background, exposure). Its comment: "the 3D game has no time of day yet". The port plan already said "a room's mood becomes a light preset" ([port-3d-plan](2026-11-25-port-3d-plan.md)).
- The pixel game had four moods per room and the lesson from Graveyard Keeper that a colour grade per hour does most of the work ([lighting](2026-11-09-lighting.md)).
- **The ground cache stores the floor's colour before lighting** ([code record](../decisions/code/2026-12-03-ground-cache.md)), so changing the light never forces a rebake. This is the main reason the cheap route is cheap here.

## The options

| | What it is | Frame cost | Other cost | Verdict |
|---|---|---|---|---|
| **A. An hour per place** | A mood preset in each scene's data, applied at load | None: the same lights with other numbers | Each mood must be tuned and checked for readability once | **Recommended, first** |
| **B. The hour moves on story beats** | A place holds two or three presets and blends between them over 20 to 60 s when something happens (the fight ends, the well is repaired, you cross the ridge) | None worth measuring: a handful of uniforms blended on the CPU | The in-between must also look right, so only neighbouring hours blend (afternoon to dusk, not noon to night) | **Recommended, second** |
| **C. The hour follows where you are** | On a long outdoor walk, the mood blends by the camera's place along the route | As B | A place's art has to hold at every blend; players at two ends of a big map see different light on their own screens | Possible later, for one long walk |
| **D. A slow clock while you're outside** | Time passes on its own | As B on the GPU | Every place must look good and read well at every hour; low sun angles need a larger shadow box or the shadows cut off; the hour stops meaning anything about the story; needs a synced clock in co-op | Not recommended |
| **E. A full day cycle** (sky model, moving sun and moon, the environment map re-made as it moves) | | Real: environment refreshes, a second shadow caster at night, more shadow area | All of D's, larger | Rejected |

A, B and C are the same machinery (a preset, and a blend between two presets). The only difference is what drives the blend. D adds nothing a player would miss, and takes away the control that makes an hour look good.

**The trade-off to name:** a dark hour costs readability. Enemies, ground warnings and a partner's wizard are harder to see at night, while spells get louder. That's an argument for a ceiling on darkness, and it's why each mood is tuned by hand instead of computed from a sun angle.

## What the test showed

The lab's three presets, applied unchanged to the infirmary's lawn in the game (a throwaway patch, software rendering, so no frame times; the two wizards stand by a lamp post). Dusk also moved the sun lower and further round.

| Day (as now) | Dusk | Night |
|---|---|---|
| ![day](../reference/time-of-day/day.jpg) | ![dusk](../reference/time-of-day/dusk.jpg) | ![night](../reference/time-of-day/night.jpg) |

- **Nine numbers already change the hour.** Dusk is recognisably later than day with no new rendering at all, and the ground cache needed no rebake.
- **Dusk reads as a dimmer day, not as evening.** The picture is darker and browner, but the shadows aren't longer or bluer in any way you notice, and nothing glows. This is the gap the grade (3) and a per-mood sun direction (2) are for.
- **Plants ignore the light.** At night the bushes and flowers stay at daylight brightness while the lawn and paving go nearly black. The foliage shader works out its own colours from which way the sun points and divides the sun's strength and colour back out (`lab/foliage.ts`, `fSun`, `fLit`), so it never gets darker or warmer. The white flowers painted on the lawn do the same to a lesser degree. This is the one real code job in the cheap route: plants, and anything else that paints its own light, must take the mood's light level and tint.
- **Night as preset is too dark and not blue.** The paving is close to black and the grass turns brown-green; a goblin there would be hard to see. It needs a stronger, bluer fill, which is tuning, not code.
- **The lamp is dead.** A lit lantern with a pool of light under it would do more for "night" here than any change to the sun.
- **The wizards hold up** at all three: their colours stay distinct. Enemies and ground warnings weren't in the shot and need the same check.
- **Not tested:** spells at night in a real scene (the cast lab shows them on a flat floor), water (its sky colour is a constant, `WATER.sky` in `lab/kit-water.ts`), the lawn's wind sheen (an added warm colour that won't dim), and frame time on a real graphics card. Nothing here adds a pass or a light, so no change is expected, but it's unmeasured.

## Recommendations

1. **Time of day is authored, not simulated.** An hour is a property of a place at a point in the story. No clock.
2. **Build A first:** make the plants take the light (see the test), then move the lab's presets into scene data (`mood` on the kit scene), with `?mood=` and a Tune row to try them anywhere. Give each mood its own sun direction as well as colour, and its own cloud and wind settings, so a mood is light and weather together.
3. **Add a grade to the last pass.** The picture already goes through one full-screen pass to the screen (`OutputPass`). A few numbers there (saturation, contrast, a tint for the darks and one for the lights) are the cheapest large improvement, and what separates "dimmer day" from "dusk". A painted LUT is the upgrade if the numbers aren't enough.
4. **Cheat the sun.** Keep it at least about 25° up whatever the hour, and say "evening" with colour and direction. Lower than that and shadows stretch past the shadow box and lose sharpness.
5. **Night is blue, not black.** The moon is the same one shadow-casting light, cool and dim; the fill stays high enough that a goblin on grass is plain at a glance; exposure stays near 1 so spells keep their brightness against a darker world. No second shadow caster.
6. **Lamps and windows are fakes.** A glow on the glass that a `night` value turns up, a soft additive pool on the ground under each lamp, and no real light. A real point light costs every lit pixel in the world, which is why spells share eight. If a place wants one or two real lamps (a brazier you fight round), they take slots from that same pool.
7. **Then B,** for one moment in the opening as the proof: for instance the light warming as the well is repaired.
8. **Leave for later:** C, a time-of-day rule in the sim (night favouring Cold, say: allowed by pillar 6, but it would make the hour gameplay state and belongs in an idea file of its own), and indoor places.

**What to avoid for frame time:** real lights per lamp, a second shadow-casting light, re-making the environment map while playing, volumetric light shafts, a sky simulation. Each costs milliseconds; everything recommended above is uniforms on work the frame already does.

## Questions for the user

1. Authored hours per place, with changes only on story beats: is that the right frame, or do you want time to pass somewhere (a hub you return to, say)?
2. How dark may night get? The proposal is "clearly night, everything still readable without a carried light".
3. Which place should be the first to get an hour other than day?

## The user's answers, and what they change (2026-12-09)

- **The frame is right, and simpler still:** the hour is fixed for a visit. "One location may have different moods at different times you visit it, but we don't have to change the mood while you're in the location". So a scene holds several named moods and the campaign picks one on the way in. Option B (blends on story beats) is dropped for now.
- **Night is quite dark:** "it should be hard to see things, especially around the corners. It might be a little brighter near your character... quite hard to see things unless it is near some sort of lamp or torch". This replaces recommendation 5.
- **A carried light** (a torch) comes later; a little light near each wizard until then.
- **Spells should light things at night,** "at least effects like arcane and fire".
- **The infirmary first.**

A dark night moves the work from the sun to the local lights, so recommendations 5 to 7 become:

5. **Lamps and torches are baked, not faked and not live.** With the night this dark, a glow drawn on the ground isn't enough: lamp light has to fall on walls, plants and bodies, and stop at corners. Because the hour is fixed for the visit, every lamp's light, with the walls' shadows in it, can be drawn once into a light map for the scene and mood (a top-down texture, made at load or by `tools/kit/bake.py` like the floors' heights), and every lit material reads it with one texture sample, the way they already read the cloud shadows. Any number of lamps then costs the same as none. What it can't do: a body doesn't block lamp light, and a lamp can't be switched during play without a second map.
6. **Live lights are for what moves:** the wizards' carried light and the spells. Spells already ask for real lights from the pool of eight, so fire and arcane will light the dark as soon as it is dark; they need tuning for night, and the plants fix must cover these lights as well as the sun. The carried light takes up to four of the eight in co-op, so the pool grows a little or the carried light is done as a cheaper term of its own in the shaders (a soft disc of light round each wizard, as the cloud shadows are added).
7. **Dark round corners comes from reach, not from shadows, to start with.** Live lights here cast no shadows: a shadow-casting torch means drawing the scene six more times a frame for each one. A carried light with a short reach (about 5 u) leaves the far side of a building dark anyway, and the baked lamps do stop at walls. A spell's light will pass through a wall; whether that bothers anyone is for the first night scene to show.
8. **The moon is nearly free, and night may be cheaper than day.** In a night this dark the moon's shadows hardly show, so its shadow map can be small or off (the Shadows setting measured about 2 to 4 ms between high and low). A fixed sun doesn't save anything by itself today, because the shadow map is redrawn every frame as the camera and the bodies move; it does allow the still casters' shadows to be kept between frames later.

**The trade-off, plainly:** this night hides enemies, your partner and what a friendly spell is about to hit. That is the point of it, and it cuts against reading a fight at a glance. Proposed line: ground warnings, HUD marks and spell effects are never dimmed by the mood, and the first night scene is where it gets judged.

**Proposed first build, the infirmary at night:** plants take the light (sun, lamps and spells); a dark night mood beside day, picked by `?mood=`; the lamp posts lit, from a baked light map; a small light round each wizard; then Fire and Arcane cast there to see how they light the place.
