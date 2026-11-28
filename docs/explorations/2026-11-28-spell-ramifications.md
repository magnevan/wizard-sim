# What the element identities change in the spells (2026-11-28)

Every cell of the Spell Atlas (`tools/spell-atlas/rules-c.js`), checked against the [element identities](2026-11-28-element-identities.md), the [casting styles](../ideas/casting-styles.md) and the [spell pass](2026-11-27-spell-pass.md) (Shift casts swapped, Haste, the Lens on Force, glyph charges, world spells). The user rates each change on the [Spell Ramifications page](../../tools/spell-ramifications/index.html) (db collection `answers`, one doc per item id below, `{choice: yes/tweak/no, note}`). Nothing is built. Thread: [element-identity](../threads/element-identity.md).

## The rules applied
1. **Who is still paying:** released (runes once), Concentration (held against pressure), a Binding (a made thing).
2. **Arcane** concentrates (beam, charge and release, delayed blast) and disrupts what's paid for, by amounts, power against power. Matter is out of its reach.
3. **Walls stop everything;** coats decide what each hit costs; wards resist magic only.
4. **No switches:** no absolute reflection, immunity or dispel.
5. **Lightning** follows rules you can learn and disrupts actions; **Fire** consumes; **Water** is the medium; **Cold** controls.

## Only the cost changes
| Spell | Today | New |
|---|---|---|
| Blink (Shield, Force) | a Shield rune | a lump of Concentration |
| Elemental blink | a Shield rune + elements | a lump of Concentration + elements (released) |
| Barrier, ring of barriers, coated field and ring | drain the Shield pool (+ elements once) | drain Concentration (+ elements once) |
| Wards, on you or an ally | the Shield pool as a battery | Concentration |
| Rock wall, arc, ring of stone; ice wall, ring of ice | a Shield rune + Earth or Ice, paid once | Earth or Ice + a Binding |
| Stone armour (Shield + Earth on yourself) | paid once | Earth + a Binding |
| The nine guards | paid once | a Binding |
| Weapons, the sculpting wand | bind a Sigil rune | a Binding |
| Turrets, the Lens | bind a Sigil rune | a Binding (turret shots still draw from pools) |
| Glyphs, line glyphs, the snare glyph | bind a Sigil rune | a Binding (with charges, per the spell pass) |
| Orbitals, rune motes | bind a Sigil rune | a Binding |
| Auras, Haste | bind a Sigil rune | a Binding |

Everything else keeps its cost: sprays, rings, missiles, beams (upkeep as now), patches, rain, fog, heals, every Earth, Lightning and Ice spell.

## Changes to judge
Claude's recommendation is given with each; ids are the page's.

**Arcane**
- `c-expose` **Expose becomes disruption.** Today: "for a moment its wards and resistances don't count, and structures take extra damage", a switch that also hits rock. New: each Arcane rune in a spell disrupts by an amount: it drains the Concentration of the fields and wards it hits, strips HP or charges from Bindings, shortens timed magic and lowers magical resistance. No bonus against flesh or stone. Recommended: it's the core of Arcane's new identity.
- `c-arcane-shield` **Shields are weak against Arcane.** Today a barrier stops enemy beams outright. New: Arcane hits on a field or ward cost extra Concentration; an Arcane coat (Shield + Arcane) resists that; a spell disrupts by its Arcane runes only, so a fire beam (Arcane + Fire) disrupts less than a pure Arcane beam. Recommended.
- `c-nova` **The Arcane ring charges and releases.** Today an instant blast ring. New: how long you hold before releasing charges it (bigger, stronger, capped near 1.5 s); a tap still gives a small quick ring, so it stays a panic button. The Arcane imbued burst charges the same way, since the ring and the burst are one cast. Recommended; it costs a slower emergency ring.
- `c-attune` **Attune becomes opening yourself.** Today: twice the regen for 3 s an Arcane rune, a 16 HP sting a rune, 25 % more damage taken. New: it strips the magic held on you (buffs and hostile effects, by amount); field regen doubles (not Concentration); while it lasts, magic acts 25 % more on you both ways (spells and heals), blows unchanged; the sting stays. Recommended. Question: may you open the ally under the cursor (a support verb: free them of a hostile effect at the price of their buffs)? Claude: yes.
- `c-arcane-aura` **The Arcane aura becomes a disrupting field.** Today (Sigil + Arcane on yourself) a glass cannon: more damage, easily knocked down; it overlaps opening yourself and isn't something that "affects those around you". New: magic near the wearer is disrupted a little every half second (enemy wards and fields drain, glyphs and turrets lose HP), your partners' included. Recommended: walk it into an enemy shield wall, keep it away from your healer's wards.

**Shield**
- `c-mirror` **The mirror ward stops being absolute.** Today Shield alone on yourself turns back the next few shots. New: it turns shots back while it holds, each one draining Concentration by its damage, so a big hit gets partly through; Arcane shots aren't returned, they pour in. Recommended (no absolute reflection).
- `c-turnback` **Barriers turning shots back** follow the same rule. Recommended.
- `c-prism` **The Prism becomes the anti-magic guard** (the user's idea). Today: Arcane +1 resistance, Physical −0.25; it stores what it blocks and Lances it; the only block that stops beams and sprays; Phase and Clear. New: some resistance to every element, weaker against blows (about −0.5); Capacitor, Lance, Phase and Clear kept. Optional: its block disrupts the ward or field behind what it stops. Lean yes; it overlaps wards a little.

**Life and Earth**
- `c-hedge` **Shield + Earth + Life is a living hedge.** Today a rock wall that heals those sheltering against it. New: it also regrows its own HP slowly, and Fire burns it fast (Fire consumes growth). Small, optional; a first pull on the Life thread.
- `c-imbue` **Imbued resistances count as magic.** The line made exact: physical states (wet, burning, chill, frozen, knocked down) are the world's; magic is anything held, bound or lent (wards, auras, Haste, imbues). Arcane cuts imbues by amount. Recommended: opening yourself needs it.

**Lightning**
- `c-arc` **Lightning's path follows stated rules.** Its jumps prefer the wettest body in reach, then the nearest (tall and metal later), and the help panel says so; its stun interrupts channels as well as wind-ups (to check in the sim). Recommended: small, and it makes "unpredictable" learnable.

**Across the game**
- `s-economy` **The rune budget without Shield and Sigil.** Claude: scale the shared regen R by 7/9 at first, so the field elements regen as now; Concentration refills on its own while nothing's held; start with 3 Bindings (Sigil had 3 runes) and a 3 s cooldown; Survive starts with 1 Binding as it starts with Sigil 1.
- `s-boosts` **Attune, Siphon and zones touch only field pools,** never Concentration or Bindings, which grow through training. Recommended.
- `s-power` **A caster power stat** on every caster (the wizard's grows with the campaign, enemy casters by type), used by disruption first: disruption = Arcane amount × attacker power / holder power. Recommended.
- `s-world` **World spells:** their element runes stay bound (as decided); pure Sigil time warp holds a Binding; pure Shield Nullify holds Concentration. Recommended.
- `s-kit` **A weapon and a guard are two Bindings.** With 3, a sword and a guard leave one for a turret or a glyph: a real limit on melee builds. Claude: accept it and tune the count; the alternative is a free slot for one carried weapon.

## Already agreed
- An Arcane rune in a rock wall makes a **charged wall** (stores the magic that hits it, glows, bursts when it breaks or is dismissed); numbers open.
- **Arcane gets no bonus against stone:** rock walls, stone armour and boulders take its plain damage.
- A shield takes an Earth-carried spell's impact in full, its coat resists only its elements (already the rule).

## What else moves with it
The HUD (a Concentration bar and Bindings in place of two rune pools), the tutorial's Shield and Sigil beats, the help panel and the Atlas's rules text (`rules-c.js`, then `npm run sync-rules`), Survive's starting pools, the balance reports.

## Round 1: the user's answers
- **Yes:** `c-expose` (with a list of every shape it touches, round 2), `c-arcane-shield`, `c-imbue`, `c-arc`, `s-boosts`, `s-kit`.
- **With changes:** `c-hedge`: only the regrowth and the fire weakness, no healing those behind it. `c-mirror`: what happens to blows, and does it have to reflect? `c-nova`: a tap shouldn't waste runes; more runes, a longer possible charge; release early for a refund; not linear. `s-world`: Nullify is Arcane's now, and time warp feels like Cold.
- **No:** `c-attune`: Arcane on yourself is just a dispel, no sting and no regen; opening yourself becomes the Arcane aura, its upside purely regen ("regen is basically equal to damage"), its price being vulnerable and easier to disrupt. `c-arcane-aura` (the disrupting field) goes with it. `s-power`: not yet; regen and slots already are the power ("a level 1 arcane beam might never pierce the regen of a high level wizard").
- **Notes without a choice:** `c-prism`: no physical weakness, only help against Arcane; and the pure Shield weapon cast needs an identity, maybe with pure Sigil's: unique effects, invalid, or basic gear with spell shaping unlocked another way. `c-turnback`: does it have to turn shots back? `costs`: coated fields should drain faster, by the damage they do; wards are either a mirror or resistance today, and resistance should cost something but be cheaper than a general ward; devices cost their runes too; preloading Bindings before a fight is strong, but maybe that's how a character scales. `s-economy`: placeholders.

## Round 2 (on the page)
Cards: `r2-nova` (full charge after 0.4 × √n s, release at share c spends c × n runes and refunds the rest; should the Rock follow it?), `r2-wards` (Shield alone a general ward on all magic, full cost; with elements a specific, stronger, cheaper ward; blows pass every ward; no reflection), `r2-turnback` (barriers only block; the parry turns shots back), `r2-coated` (each bite drains about half its damage), `r2-prep` (keep preloading as pillar 7; Bindings × 5 runes is the most you can bank), `r2-aura` (field regen about 1.5×, 25 % more damage, held magic disrupted half again as easily; all damage or magic only?), `r2-dispel` (on an ally too?), `r2-weapons` (`basic` / `unique` / `invalid` / `other`; Claude: basic gear, spell shaping unlocked in the campaign), `r2-world` (pure Arcane is Nullify; Cold's world layer is the slow; pure styles cast no weather).

**Every shape that carries Arcane** (`x-*`, marked fits / unsure / no): the beam, elemental beams, the charged ring, the blast, the burst, the self dispel, the charged stone, quake, geyser and tremor with Arcane, the charged wall, the Arcane-coated field and ward, the Arcane blink, the Prism, the Arcane turret, orbitals, glyphs, the wand, Arcane as a weapon or guard extra, opening yourself and Nullify. Each says what disruption does there; three ask a question (the beam as the shield-breaker, the ring stripping a partner's ward, the turret against an enemy caster).

## Round 2: the user's answers
- **Yes:** `r2-nova` ("all charged casts should have this concept"), `r2-wards`, `r2-turnback` (with a worry: barriers take every hit, so they'd drain immensely next to a ward that only sees what reaches you), `r2-prep`, `r2-dispel` (allies too), `r2-weapons`: `basic`, `r2-world` (novel, to tune).
- **With changes:** `r2-aura`: it also stops you having wards, which fits disruption and makes you extra vulnerable; still a tempting style with allies and turrets.
- **No:** `r2-coated`. Concentration is worth about a player's HP (a ward absorbs about 1 HP per point), an enemy's HP is worth much less, so damaging fields wouldn't pay; and draining by damage would undo Fire's rune efficiency over Cold. More elements in a field would just mean more DPS and more drain. Missing a mechanism: drain the pool as turrets do, or load the coat at the start and let it wear out, or something else.
- **General:** Arcane is damage plus disruption, as Fire is damage plus burn: disruption is the added effect, never instead of damage.
- **Shapes:** fits: `x-beam`, `x-elbeam`, `x-ring`, `x-blast`, `x-self`, `x-quake`, `x-ward`, `x-blink` (a small Arcane explosion, damage and disruption), `x-prism`, `x-turret` ("like any other turret"), `x-orbitals`, `x-aura` (plus its regen), `x-world`. Unsure: `x-burst` (what spell is it? The imbued burst: the Weapon cast with elements and no Shield or Sigil, a cone toward the cursor; aimed at yourself it's the ring), `x-rock` (Magicka's Arcane stone has an area burst; ours already does, Arcane's Burst shape), `x-wall` (yes, it damages and disrupts with the stored magic), `x-field` (not the bite), `x-coats` (weapons as anti-mage weapons yes; a block that bites with disruption is odd, maybe it resists instead), `x-glyph` (damage and disruption; and an idea: dormant until something holding magic crosses it), `x-wand` (what does "Siphon unchanged" mean?).

## Round 3 (on the page)
`r3-coat` (the coat is ammunition: `ammo` / `turret` / `other`), `r3-rates` (what a point of Concentration buys: `rates` / `hp` / `other`), `r3-glyph` (the Arcane glyph dormant until magic: `dormant` / `eager` / `other`), `r3-guardcoat` (Arcane on weapons disrupts, on guards resists), `r3-siphon` (`keep` / `steal`: Siphon draws on a target's held magic), and Ice and Steam, which rounds 1 and 2 left out (the user): `r3-states` (Water's three states: liquid sets up, solid hits, gas hides), `r3-icematter` (Ice is matter: physical impact, Cold chill, out of Arcane's reach), `r3-steam` (enemies can't target inside steam from outside; casters only or everyone?), `r3-shift` (Water moves between its states across casts).

## Round 3: the user's answers
- `r3-coat`: `ammo` ("we'll change it later if we don't like it"). `r3-rates`: `rates`. `r3-glyph`: `dormant`. `r3-guardcoat`: yes. `r3-siphon`: `steal` (novel and situational, which may be what balances it; might change).
- `r3-states`: with a change: Ice is its own rune in the queue and Steam isn't; maybe it needs to be.
- `r3-icematter`: yes, physical like stone; it differs in what it's weak to, hits harder but is more frail, and pierces rather than knocks back.
- `r3-steam`: yes in theory, without a feel for the nuances yet (the casters-or-everyone question stays open). `r3-shift`: yes, "sounds interesting".

## Where it ends
The review is closed: every round is answered and folded into [the elements page](../world/elements.md), [casting-styles](../ideas/casting-styles.md) and the decision log. Still open, for the build: Steam as one rune, who steam hides you from, every number (all placeholders). Next is writing the rules into the Spell Atlas (`tools/spell-atlas/rules-c.js`) and building, each change with its 3D effect: [thread](../threads/element-identity.md).
