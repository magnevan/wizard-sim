# Status

Part of the [game README](../README.md). What the sim implements, milestone 1 and the open list.

Milestone 1 (deterministic core) is done, and the game has grown past it (online co-op, weapons and guards, Survive). Built in the sim, with tests for each:
- **Runes and the queue:** reserved on queue, spent on cast, refunded on clear or cancel; a queued rune doesn't regenerate, and an element you lack queues as a ghost that regen pays first; regen is one shared budget (R runes/s shared equally among the pools that aren't full, two shares for an empty one: `regenRate` and `runeRate` in `world.ts`); Attune.
- **Cast rhythm:**
  - wind-up grows with the spell's size
  - Earth Force charges
  - channels are free for 2.5 s, then every rune in them costs upkeep
  - recovery, with a short buffer so no press is lost
  - Blink (Shield on Force) is instant
- **Every plain form × cast:**
  - beams, sprays, arcs, the Shard stream, rocks (pierce at full charge), healing shards
  - novas, quakes, discharges (the rings: Shift+RMB released on yourself)
  - the imbued burst, a cone toward the cursor that stretches longer and narrower the further out you aim (held, it shows its shape)
  - patches, delayed blasts, geysers, strikes, springs
  - swings, the healing palm, self casts
- **Payload statuses and interactions:**
  - wet, burning, chill → freeze, stun, expose, knockdown
  - scald and freeze mixes
  - S2 shape mods (push, shatter, chain, burst)
  - Life spells only heal
  - no friendly fire (`FRIENDLY`, three knobs at 0)
- **Surfaces:** water, ice and fire on a floor grid. Lightning surges through water.
- **Shield:**
  - waves, rings, quick arcs and drawn walls
  - rock and spike ice (hit points), barriers (force fields: they stop the other side and let your team through) and coated force fields (Shield + elements: each rune resists its element and bites whoever presses on it; Life heals)
  - Blink, and with elements a parting gift: their ring where you stood
  - the closed ring is Shift+LMB released on yourself, as are Sigil's orbitals and rune motes
  - wards, the mirror ward, stone armour (its coat bites melee attackers), the Life ward
  - Model A energy drain
- **Sigil** (each binds a Sigil rune):
  - turrets that pay each shot from your pool
  - glyphs and line glyphs, orbitals, rune motes
  - the lens
  - the stored spell (pure Sigil on Force: the next spell is held, then released with no wind-up)
  - the plain blade (Sigil alone), conjured weapons with reach
  - the Double (pure Sigil on yourself): a copy that follows you and repeats your spells at half power
  - auras: fire, frost, mist, regeneration, bulldoze, haste, glass cannon, spikes (Ice)
- **Enemies:**
  - six archetypes with telegraphs: goblin, brute, shieldbearer, archer, grabber, fire imp
  - the torchbearer: a small goblin with a torch that runs to the newest flame, `blazes.ts`; some get in at the shield fight, `slipped.ts`, and many in the burning guards' yard, `yard-fire.ts` (more from the F3 Tools panel)
  - steering around rock on flow fields; they edge apart at the width they are drawn ([why](../../docs/decisions/code/2026-12-23-elbow-room.md))
  - a wave director with portals, lulls and breathers (waves.ts; the Tune panel's waves)
  - downed wizards are out until the wave ends (in Survive, anyone can Rally them mid-wave)
  - every attack drawn in four beats: telegraph, strike, impact, recovery (client only, `art/enemy-attacks.ts`)
  - passive targets (flags in `archetypes.ts`): the straw goblin (the drill yard's), the bramble (rooted, only fire hurts it; spawn it from the F3 Tools panel) and the infirmary's vine knot; the hurt at its well (`patient`) are allies that never fight
- **Joining:** a new player joins through the input record (`BTN.join`). Gamepads join seats 1–3 with a fresh press of any button but Start, which opens the menu (`packages/client/src/gamepad.ts`, polled in `main3d.ts`).

**Weapons and guards** (grammar v2; designed in `docs/explorations/2026-11-05-guards.md`, revised by the user's ratings through round 4 in `docs/explorations/2026-11-05-guards-round-2.md`). With nothing queued, your hands act:
- RMB tap = Strike, RMB hold = the weapon's Heavy, Shift+LMB = its Special (some are held), Space = your guard's Defend (hold to block, tap as a hit lands to parry), Shift+RMB = its Retreat.
- **Weapons** (`packages/sim/src/hands.ts`), Heavy / Special: bare staff (big shove / Sweep), Tide trident (wave slash / Sweep), Healing hands (Healing link / **Mend**, held), Frost spear (impaling dash / javelin), Lightning whip (chain lash / Sweep), **Arcane wand** (Strike a light bolt, Heavy a charged piercing bolt / **Siphon**, held: rooted, runes regenerate fast), Flame sword (fire wave / Sweep), Stone maul (fissure / Sweep), **Ice bow** (quick icicles; a drawn lance that pierces its whole line / **Splinter shot**).
- **Eight guards** (`packages/sim/src/guards.ts`), one per lead element: Mirror buckler, Bulwark, Ember targe, Rime kite, Spark ring, Tide shield, **Prism** (a Capacitor: it stores what its raised block takes, and lowering it fires the **Lance**), Leaf aegis. Each has its Defend, Retreat, passive and resistances while carried.
- **Mixing:** the strongest element leads (Life > Earth > Arcane > Lightning; else the most runes of Water, Fire or Cold). Every other element brings its passive and resistance row (half per rune, all at 2). The Leaf takes only the extras' strengths; the other guards' extras are a coat that bites whoever hits the block. Resistance is hyperbolic (damage taken 1 / (1 + r)). Each guard rune past the first adds 15 % guard HP and Retreat distance. Source: `docs/explorations/2026-11-05-guards-round-2.md` ("Merged" and after).
- Numbers: `ARMS` in `config.ts`.

Campaign rooms so far: in 3D, the opening as one world (the old courtyard and infirmary rooms open by URL only); in the sim only (no 3D view yet, so not in the menu), the drill yard and the battery, the opening's beats 2 to 7, as blockouts. Sound is built (above). The rooms themselves are LDtk maps since 2026-11-06 (`content/README.md`; stage 1 of the map pipeline, `docs/explorations/2026-11-06-map-pipeline-stage-1.md`).

The Tune panel (F2) starts waves in a room that has none of its own; with no Portal entities they open on a default ring (`DEFAULT_PORTALS` in `waves.ts`, the old Arena room's, deleted 2026-11-30).

**Survive** (`?room=survive`, room `crossing`, drawn by `view3d/survive.ts`; `docs/explorations/2026-11-05-survive-mode.md`): a river crossing with three holds, endless waves (wave → 3 s breather → pick → 6 s lull), and between waves three altars with power-ups, at another hold each time: each player stands on one for 0.75 s. When everyone is down, the run ends; Space starts a new one (an input, so it works online). Its state is `world.run`, which only a survive world has, so the other rooms' layout and the golden hash are untouched; `runeMax` / `regenOf` give per-seat rune max and regen (the config values outside Survive). Survive starts at 2 runes per element (Sigil 1) and refills every pool when a wave is cleared. Twelve power-ups are built: +1 to three (tap three element keys after stepping on it; `chooseElement`), Deep (element), Wellspring (+15 % R), +1 Shield and +1 Sigil, Bedrock, Pyre, Mirror charm, Clockwork (turrets bind no Sigil rune), Echo (until the next wave is cleared, every spell goes off again 0.4 s later, free), Glass heart, Lingering (what you place lasts 1.5× as long, 1.25× as wide) and Quickstep (a permanent +15 % Haste a stack); numbers in `PERKS`. Echo's pending repeats are state in `world.run` too (`echo*`). Any wizard can Rally a downed ally (stand by them for 3 s). The tools panel's Survive line restarts a run or gives P1 a power-up.

### Milestone 1: deterministic core (the user's pick)

Two wizards on one machine, the Atlas rules driving real casts, the Pixel Battlefield look, and a replay that hashes the same in node and in the browser.

1. ~~The cast pipeline~~, ~~spell shapes, statuses, surfaces~~, ~~structures~~, ~~enemies and waves~~ (steps A–C).
2. ~~**The look** (step D)~~: the Pixel Battlefield actors, floor, lights and HUD and the VFX gallery's effects and deaths are ported (`packages/client/src/art/`). New effects keep being added as features land.
3. ~~**Local co-op** (step E)~~: gamepads join seats 1–3 in the loop (`gamepad.ts`, `main.ts`), and the camera frames everyone (`camera.ts` follows the living wizards in an arena bigger than the view, such as Survive's). Online co-op came on top (above).
4. The rules stay as the generated copy of the Atlas's rules file (`rules-d.js` since 2026-12-13, `rules-c.js` before) (Claude's call: the Atlas is where the user reviews rules, so one source is simpler than a TypeScript port; the typed wrapper covers what the game needs).

(Steps D and E were the pixel game's; the 3D game replaced it on 2026-11-25 and the pixel code was deleted on 2026-11-30.)

Open:
- **Balance** is placeholder everywhere (`packages/sim/src/config.ts`).
- **Checkpoints:** `?at=<checkpoint>` starts a chapter part-way, the same on every peer (a mode's `checkpoints`, mode.ts; the Esc menu lists them under each chapter, and an online host's pick moves everyone there). The battery's (`well-failing`: the last of the free fights, with the crystal nearly out; `burst`: the field clear, a breath before it bursts; `repair`: the fight on foot won, the crystal waiting for Fire) and the yard's (`focus`: at the rack with the lessons done) are in the sim and its tests; the page can't open those rooms until they have a 3D view.
- **The party** (`sim/src/world.ts` Party, PartyState): what a campaign area's world carries from the last one and hands to the next: each element's rune pool, 0 locked, shared by the party. A host's move, the lobby start and the save carry it; `partyOf(world)` reads it out; a campaign area with no pools of its own gives you exactly those. Only campaign modes (`Mode.campaign`: the yard and the battery) have one. The yard's gate hands its party on to the battery (`Mode.leaveTo`). The battery's infusion unlocks Fire at 1 rune.
- **The campaign save** (`client/src/saves.ts`): the furthest checkpoint passed in a campaign chapter, and the party then, in this browser's storage, as you pass it; the Esc menu's Continue goes back there (the opening records none yet, issue #556). A save names a checkpoint, never a snapshot, so it survives new builds. The menu groups scenarios as Campaign (the opening) and Sandbox and tests (the practice ground and the test rooms).
