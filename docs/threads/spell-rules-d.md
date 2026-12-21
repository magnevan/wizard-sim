# Building spell rules D into the game

Status: the swap merged to main 2026-12-13 (PR #149); Sigil part built; casting styles built 2026-12-21, with the painted HUD and rune rebinding (local branch, not yet merged); the rest tracked as #148 · Last touched: 2026-12-21
Record: the target rules are `tools/spell-atlas/rules-d.js` (audit: `node tools/spell-atlas/audit-c.js rules-d.js`, 0 inert additions, 47 cells, 1210 spells). Why each rule is what it is: [elements](../world/elements.md), [casting-styles](../ideas/casting-styles.md), [spell ramifications](../explorations/2026-11-28-spell-ramifications.md), [spell pass](../explorations/2026-11-27-spell-pass.md). The design thread is [element-identity](element-identity.md).

## Where it stands

Built so far: the spell pass's Sigil changes ([record](../decisions/design/2026-12-13-sigil-part-of-d.md)): Haste on pure Sigil Self, the Lightning aura, the Lens on pure Sigil Force (cut again 2026-12-14: that cast is now no spell, [record](../decisions/design/2026-12-14-lens-cut.md)), the snare glyph, glyph charges, and the Double and stored spell removed, written into `rules-c.js`. Then the swap: the game runs `rules-d.js` (synced into `game/packages/rules/src/rules-d.gen.js` by `npm run sync-rules`; a test fails when that copy is stale), with Steam a rune in the queue that plays as C's scald for now ([record](../decisions/code/2026-12-13-steam-rune-as-scald.md)). D's text runs ahead of the sim: the spell cards already describe Concentration, Bindings and the rest below. Every number in D is a placeholder (the user). Each change gets its 3D effect as it's built ([spell-effects-3d](spell-effects-3d.md)), so changed spells get their new look once.

## Next

An order that keeps the game playable on main after each step:
- [x] **The casting styles in the sim:** Shield and Sigil pools go; a Concentration pool with its own regen; Bindings (count and cooldown); the shared regen budget over seven pools; the HUD's Concentration bar and Bindings; Survive's starting Bindings. (Built 2026-12-21; the painted HUD and rebinding by drag followed the same day, [record](../decisions/code/2026-12-21-painted-hud-dom.md).)
- [x] **What each thing costs:** a rate per kind (ward, specific ward, barrier), Blink as a lump, rock and ice walls, stone armour, guards and weapons as Bindings, devices as a Binding plus their runes.
- [x] **Disruption:** a registry of held magic (Concentration structures, Bindings, buffs, imbues); Arcane damage plus disruption by its runes; Expose removed; shields weak against Arcane; Arcane coats resist it; stone and ice out of its reach.
- [x] **Arcane's casts:** the charged ring and burst (their 3D look is built: `view3d/fx/arcane-nova.ts` `drawCharge`, previewed with `?archold=`; point it at `PHASE.charge` when the sim holds), and the one charge rule for every charged cast (Rock, bow); the dispel on you or an ally; the Opening aura (regen, more damage taken, easier to disrupt, no wards); the dormant Arcane glyph; Siphon on a target; the Prism as anti-magic; Arcane on weapons (disrupts) and guards (resists).
- [ ] **Shield:** general and specific wards; no mirror or turn-back (the parry keeps it); coated fields' coats as ammunition; the charged rock wall; the living hedge.
- [ ] **The spell pass:** Shift+LMB Place and Shift+RMB the burst; damaging auras hit friends (a smaller radius); the plain blade and the plain Mirror buckler; spell shaping as a technique unlocked later. (Its Sigil part is built: see Done.)
- [ ] **Water's states:** Ice's impact as physical; steam hiding you from anything that aims (they fire at your last seen spot; melee walks toward it); state changes across casts (Fire on ice leaves water, Fire on a puddle makes steam, Cold through steam makes drizzle).
- [ ] **Lightning:** jumps prefer the wettest body in reach, then the nearest; its stun interrupts channels.
- [ ] **Teaching:** the tutorial's Shield and Sigil beats, the help panel, the Spell Atlas page on D, `docs/current-state.md`. D's descriptions need the [plain-text pass](../presentation/game-text.md) C got on 2026-12-13: only the 40 lines D shared with C were carried over.
- [ ] Later, its own idea: world spells ([world-spells](../ideas/world-spells.md)).

## How to work here

- Follow `game/CLAUDE.md` and `game/packages/sim/CLAUDE.md`: `npm run check` and `check:browser` for sim and client changes; after a sim or rules change, `npm run audit`, `balance`, `balance:weapons` and `scaling`, with their reports committed; the golden hash changes only on purpose, said in the commit.
- After any change to `rules-d.js`, run its audit and keep inert additions at 0.
- A step that reads wrong in play goes back to the design thread before it's patched around.

## Done

- 2026-12-21: Arcane's casts, step 4b: the dormant Arcane glyph (a body holding no magic walks over it), Siphon on a target (20 D a second stripped into your regen; on nothing, rooted +50 % regen), the Prism as the anti-magic guard (raised, blocks 80 % of Arcane, no physical weakness), Arcane on weapons (blows add D, 0.5 of their physical damage) and on guards (Arcane resistance, no bite). No state moved, hashes unchanged. First-pass numbers in `SIPHON`, `DISRUPT.blow`, `ARMS.prismBlock` ([record](../decisions/code/2026-12-21-arcane-gear.md)). Not yet: enemies holding magic (so these meet only wizards), the Shield rework (step 5).

- 2026-12-21: Arcane's casts, step 4a: one charge rule for every charged cast (full charge 0.4 × √n s, releasing early spends only the charged share and refunds the rest; the Rock, the heal-stone, the Arcane nova and burst), the dispel on you or an ally (30 D a rune through the disruption registry), and the Opening aura (regen ×1.5, damage taken ×1.25, disruption ×1.5, no ward holds), replacing Attune and the glass-cannon aura. The Arcane charge look plays from real holds. Golden and mode hashes re-recorded on purpose (new and removed state arrays; the Rock now charges in 0.4 s a rune). First-pass numbers in `CHARGE`, `DISPEL`, `OPENING` ([record](../decisions/code/2026-12-21-arcane-casts.md)). Done in 4b below.

- 2026-12-21: disruption: Arcane is damage plus disruption (D = Arcane's share of the runes times the damage): a barrier, field or ward's holder drains 0.5 × D extra (an Arcane coat resists 40 / 57 / 67 %), turrets lose D of 60 HP, glyphs and orbitals a charge per 15 D, a hit wizard's weapon a use per 10 D and aura or Haste 0.1 s per D; stone, ice and released effects are out of reach; Expose is removed. First-pass numbers in `DISRUPT` ([record](../decisions/code/2026-12-21-disruption.md)). Devices are hit only by bursts; Arcane's own new casts are step 4.

- 2026-12-21: the painted HUD (concept A: health, Concentration, the rune keyboard, the Bindings, the banner) replaces the pixel rune bar, and Esc › Controls › Rebind runes swaps runes between keys by dragging ([record](../decisions/code/2026-12-21-painted-hud-dom.md), [controls](../current-state/controls.md)).

- 2026-12-21: what each thing costs: Concentration per kind (general ward 1 a point turned away, specific ward 0.33 a point absorbed, barrier a lump of 15 then 0.25 a point of a blow; Blink stays 25); rock and ice walls (one Binding a cast), stone armour (held by its wearer) and guards hold a Binding while they stand; devices already were a Binding plus runes and nothing double-charges. First-pass numbers, one-line whys in `CASTING` ([record](../decisions/code/2026-12-21-what-each-thing-costs.md)). Not yet: coats as ammunition and the Shield rework (step 5).

- 2026-12-21: the casting styles in the sim: Shield and Sigil leave the rune pools; Concentration (100, regen 10 a second, 25 to an old Shield rune, so Model A's drains were multiplied by 25) and Bindings (3; Survive 1; back 4 s after a thing ends); R is 0.8 over seven pools; the pixel HUD's E cap is a Concentration bar and its D cap the Bindings. Guards and walls are not Bindings yet. All numbers are the lead's placeholders ([record](../decisions/code/2026-12-21-concentration-and-bindings.md)).

- 2026-12-13: the swap: `sync-rules` reads `rules-d.js`; the Steam rune in the queue (Water + Fire combine; Cold and Ice cancel it; element id 11), its spray, burst, cloud, self cast, aura, heal lend and placeholder weapon and guard, all as C's scald spells ([record](../decisions/code/2026-12-13-steam-rune-as-scald.md)). Its sound and HUD icon are placeholders. Not yet: the Steam veil scalding instead of soaking (it is still C's Mist + Fire aura), and Steam hiding you (Water's states).

- 2026-12-14: the Lens cut: Sigil alone on Force is no spell ([record](../decisions/design/2026-12-14-lens-cut.md)).
- 2026-12-13: the spell pass's Sigil part, ahead of the swap: Haste, the Lightning aura, the Lens on Force, the snare glyph, glyph charges; the Double and the stored spell removed ([record](../decisions/design/2026-12-13-sigil-part-of-d.md)).
