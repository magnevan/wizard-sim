# Wizard weapons and their motion

Status: active · Last touched: 2027-01-02 (weapons you choose and carry)
Record: [weapon motion flow](../explorations/2026-11-20-weapon-motion-flow.md) ("As built", then the rounds) · [warband art](../explorations/2026-11-16-warband-art.md) ("The Model Viewer", "Animation fixes from the viewer")

## Where it stands

The wizard's weapons are conjurations built in Blender (`tools/sprites-3d/wizprops.py`) and held by the live 3D wizard. The weapon-concepts, weapon-fixes, model-viewer, anim-fixes and wizard-arms branches are all merged into main. Done so far: blended transitions, the jab, the trident, the bow, and the maul's combo with keyed swing arcs. The maul's latest round (keyed arcs, 3675fb0) is waiting for the user's look.

## Next

- [ ] The user tries [the weapons you choose and carry](../decisions/design/2027-01-02-weapons-you-carry.md): five weapons, three off hands, and the choosing screen (trial "New combat, with weapons you choose").
- [ ] The user tries [runes through the weapon](../decisions/design/2027-01-01-runes-through-the-weapon.md): sword, maul and a shield you can strike from behind, the trial "Sword, maul and shield" in the fights room. Also on the phone page: any rune through the sword, as the same hit or shaped by its element (`FRONT.any`). And runes built into the sword, a quarter of each spent per blow that lands (the trial "Runes built into the sword"), which also has [a swing that steps in, a hop back and heavier hits](../decisions/design/2027-01-01-step-in-and-heavier-hits.md), and [swings that chain](../decisions/design/2027-01-01-a-chain-of-three-swings.md), [each with its own sound](../decisions/design/2027-01-01-three-blows-three-sounds.md). And [a shield paid with Concentration](../decisions/design/2027-01-02-a-shield-for-who-stays.md) (the trial "A sword of your runes, and a shield you hold up"). Then: a raised shield three steps wide (cover for a friend, holding a choke), found shields in place of conjured ones, the spear, and talismans in the shield's slot.
- [ ] [Try the Flame sword with full rune pools](../explorations/2026-12-27-flame-sword.md). Record when swinging beats repositioning and when the sword blocks a spell you wanted.
- [x] The user's verdict on the sword and maul pilot: "looks good" (2026-12-15), Strike, Heavy and Sweep. The other weapons follow next (round `arms-3`).
- [x] The user's verdict on round `arms-3`: spear kept; whip, trident, bow and the maul's charge to tune; wand and hands redone from concepts.
- [x] The user's verdict on round `arms-4`: sword, maul and spear kept; whip Sweep, trident and bow to tune; wand Heavy picked (column 3), wand bolt: none, "6 is closest".
- [x] The user's verdict on round `arms-5`: trident kept; whip Sweep still two motions; bow static and no mist seen; wand bolt 4 picked.
- [x] The user's verdict on round `arms-6`: all kept (the whip "a little awkward in slow motion, but we can go with it for now", the bow "good enough for now").
- [ ] The user's verdict on round `arms-7` (polish): the whip Heavy's chain jumping 60 ms apart, the maul back on the shoulder between quick Strikes.
- [ ] Siphon: the user asked whether it was scrapped; it is still the wand's held Special. Their call.
- [ ] The user's verdict on the healing hands' weapons-1 look, rebuilt without beads (round `arms-4`, item `hands-w1`).
- [x] The bow's Special: the user picked [Hail](../decisions/design/2026-12-15-ice-bow-hail.md) over the Splinter shot (2026-12-15); built in round `arms-6`.
- [ ] A later balance pass (the user, 2026-12-15: "leave it for a later balance pass"; don't tune before it): the bow runs hot (its Strike and Heavy spam at about 14 damage a second, two thirds of the Shard stream, where the other weapons sit near half their spell); the wand's charged shot (7.9 to 6.7 DPS) and the whip's Heavy (9.5 to 8.8) dropped with the snapped charge stages.
- [ ] The user says yes or no to Astra's sounds for the spear, the whip and changing weapons (in the recordings "Five weapons you carry"); yes: `NEW_ARM_SOUNDS` in `game/packages/client/src/audio/vary.ts`.
- [ ] A whoosh at the swing's start: the sim has no event for it (the blow's sound already lands on contact).
- [ ] The user's verdict on the maul's swing. Between quick Strikes it now rests on the shoulder after a smash, and at the swing's raise (hip height, at the side) after a swing (round `arms-7`).
- [ ] Movesets for the sword, the whip and the focus.
- [ ] The user reviews every weapon.
- [ ] Guards read big and hang at the side. There's no blocking pose yet.
- [x] The guards redo, concepts (branch `claude/guards-redo-*`): the user sent back the Mirror, Spark, Tide and Prism after arms-1, then picked from six Codex directions each in round `shield-12` (Mirror 3, Spark 2, Tide 4, Prism 6; `docs/reference/wizard-arms/guards-redo/`).
- [x] The first build of those picks (round `shield-13`): rejected whole (glitter, flat ribbon bolts, a Tide that was "obviously bad"; the orbit variant dropped).
- [x] The second build, from the barrier's own glass and coats and Lightning's own bolts (round `shield-14`): the Mirror kept; Spark "effect could be cooler. Retreat has placeholder", Tide "Doesn't read as water", Prism "Looks too thin".
- [x] The third build of the Spark, Tide and Prism (round `shield-15`): the Prism kept; the Spark "Look better" but every guard needs sparks when hit; the Tide back to the drawing board, "similar to the water shield fire fighters use".
- [x] Round `shield-16` ([record](../decisions/design/2026-12-15-guards-redo.md)): hit sparks on all four guards and the Tide as a firefighter's fog nozzle, both kept; the Spark's hit made a crackling spark shower after "It's not really sparks now". Only the guards throw hit sparks, not the barrier (Magne: "Just the guards"). These four draw no kit marks after a parry or Retreat any more; the Tide's wave needs Water's own effect (#176).

Known issues to file or fix: a phantom trident (paused until the user has a cleaner repro); the staff appears mid-lunge when a blow spends the last use.

## How to work here

- Check every bought clip with `game/scripts/clip-paths.mjs` before wiring it in.
- Then look at it in the 3D game (`npm run shot:3d`, or the dev server on a real GPU). The Model Viewer, `viewer-shots.mjs` and `blow-film.mjs` went with the pixel game on 2026-11-30.
- The wizard's Meshy rig task, for `meshy_animate` on new clips: `01a1e8a6-cef9-7556-8eb0-2a3fa41b20c8`.
- The user flags motion that obviously feels wrong and doesn't want it overthought.

## Done

- 2026-12-15 The sword and maul pilot: blows land on contact, the body timed to them, hit-stop, camera kick, charge looks (round `arms-2`)
- 2026-12-15 The pilot's Sweep: the blade turns once and hits each body as it passes; the body and the ring follow it (round `arms-2`, item `sweep`)
- 2026-11-17 Model Viewer (`/models.html`), the Stage tools (`?stage=1`), the viewer's animation fixes, the conjured props in game
- 2026-11-20 Blended transitions, the jab moveset, the press buffer and cancel window
- 2026-11-21 Trident, bow, two-handers, the maul's smash and combo (336e8b4, 7ea008b, 3675fb0)
- 2026-11-22 The Ice bow's Heavy is a lance, one big icicle piercing its line (#8; [ice rework](../explorations/2026-11-22-ice-rework.md))
