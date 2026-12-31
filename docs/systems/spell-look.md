# Spell look: the element cards

What each element looks like in the 3D game, one card per element, written when its first effects pass closed. Phase 2 of [spell effects in 3D](../threads/spell-effects-3d.md) (rune combinations) reads from these cards: a combined spell takes its carrier's card and borrows from each extra's.

Power sources, banners and icons take the same colours and shapes, in short form in [art direction](../presentation/art-direction.md#the-elements).

The general rules every effect follows (a life of start, run, end and aftermath; narrow and strong over wide and soft; no hard edges; a dark layer on pale stone; impacts by motion and timing; concepts as breakdowns) are in [lessons from the first four](../explorations/2026-11-26-spell-effects-lessons.md). What each element *is* comes from [elements](../world/elements.md); this page is only how it looks. Exact values live in the code under `game/packages/client/src/view3d/fx/`; the numbers below are there to orient, so check the file before quoting one.

Status: first-pass cards for all eight elements and Steam (2026-11-30; Ice 2026-12-02), and Shield's force field (2026-12-06). They show on the [Spell Effects Review](https://claude.ai/artifact/Kwh9yrDCTVmnXQRcHQ6vxT)'s Cards tab with each element's clips (`tools/spell-fx-review/cards.mjs` builds it from this page). The user, 2026-11-30, on the cards and the first combination: "these all look pretty reasonable".

## Keeping them apart

- **Lightning** is pale lavender (`#c7a8ff`), never Arcane's magenta.
- **Life** is warm spring green and gold-white, never Arcane's pink, Earth's brown or a flat neon green.
- **Water** is foam white, aqua and deep teal: never purple, never glowing, no light of its own.
- **Ice** is hard glassy matter (`#cdf3ff`), kept apart from Cold's mist and frost.
- **Earth** has no light at all: its weight is its dark values.
- **Lightning** bolts never move once fired; **Fire** never stops moving. That contrast is a big part of telling them apart.

## Fire

What consumes and transforms. Files: `fire.ts` (the spray), `fire-wave.ts` (the ring and burst, one animation), `fire-floor.ts` (the patch), `body-burn.ts` (Burning, Burn).

- **Palette:** white-yellow at the source, through orange to a deep red going out (ramp `#fff4c0` → `#6a1a20`, `art/px.ts`), with near-black soot and smoke. Lights warm orange (`0xffc070` at the hands, `0xff7a2a` further out).
- **Material:** hollow, bright-edged flames as 8-frame burn-out flipbooks (the spray), ray-marched burning gas (ring, burst, patch, bodies), dark smoke, ash flakes, char with glowing cracks.
- **Motion:** rapid and raging, never drifting ("a lot more rapid movement"). Flames grow and redden as they travel; the ring is one travelling wave with gas rolling behind its front; the patch is a rolling glow across cracks with licks that detach.
- **Residue:** ash flakes that flutter down cooling to grey (about 3 s); soot blotches; a warm brown char bed that goes ashy grey (about 3 s after a 14 s floor goes out).
- **On bodies:** Burning is the patch's gas clinging as a sheath, thick low, a crown of tongues past the head, orange to red (no white-hot). No hit flash on burn ticks.
- **Verdicts:** spray "Looks much better" (round 10); ring and burst "We can close on this spell"; patch "Looks good"; Burning "pretty good already"; 2026-11-28: polish less, cover every element.
- **Open:** the spray's heat haze, an impact particle, smoke and ash off burning bodies.

## Cold

What stills and preserves. Files: `cold.ts` (the ring and the burst's fan), `fire.ts` element `cold` (the Frost spray), `zone-fog.ts` (Freezing fog), `body-frost.ts` (Chilled, Frozen), `statuses.ts` (glints, breath).

- **Palette:** white and pale cyan to a deep steel blue (ramp `#ffffff` → `#163e7a`), a dark steel line at the foot of the teeth for contrast. Lights pale ice blue (`0xd8f4ff` flash, `0x8fd4ff` on the front).
- **Material:** thin glassy serrated ice teeth in one band with toon facets; a wall of snow powder riding over them; a ragged mist veil; a grey-blue rime film with white veins.
- **Motion:** a snow blast wave at constant speed, the teeth breaking one by one where it stops, flakes settling. Chilled glints twinkle stepped at 1.7 Hz; Frozen is still ("nothing moves in ice").
- **Residue:** rime held about 1.1 s then melting unevenly (about 3 s in all); settling flakes; a cold glaze under the spray.
- **On bodies:** Chilled is a thin mist sinking down the body and pooling at the feet, glints, cold breath; Frozen is a still faceted glassy crust.
- **Verdicts:** the ring concept "the vibe is good", "a bit intense"; "looks good for now"; cold-1: "these all seem fine for a first pass".
- **Open:** the spray and fog read "a little flat and white"; Frozen not yet seen in a clip; flipbooks for frost.

## Arcane

The deep field: raw magic, concentrated. Files: `arcane.ts` (the beam), `arcane-nova.ts` (nova, burst, release), `zone-sigil.ts` (the blast's fuse: low rune stones coming up round its edge, [record](../decisions/design/2026-12-29-placed-arcane-rune-stones.md)).

- **Palette:** magenta to white-hot (ramp `#ffffff` → `#4a1450`), a dark violet rim line so it reads on stone. Lights violet-magenta (`0xd050ff`, `0xff50f0`). Saturated, covering magenta, since added light washes to pale pink.
- **Material:** a plasma core (borderless white-hot centre, ridged-noise tendrils, wisps); discrete magic circles, runes and glyph rings; translucent magenta shards; a pressure shell on release.
- **Motion:** narrow strong pulses travelling the beam, a swelling bulge at the staff; the nova a magic circle stepping out in four quick steps with afterimage rings ("discrete", not organic); a release is a burst of compressed magic thrown out under drag, never a fast move that stops.
- **Residue:** the beam goes out in 0.14 s, then its core turns to a band of smoke that widens, curls into strands and thins (about 1.6 s), "like a candle that goes out".
- **On bodies:** no status of its own; a hit is a spark fan and a glowing hit cloud, never a stamp.
- **Verdicts:** beam "quite good", then the smoke after it; nova "a less organic and more discrete magical shockwave"; release "like a tank of compressed magic exploded"; closing "looks good, lets keep going".
- **Open:** the charge waits for an Area cast to hold in the sim; disruption on a hit waits for rule set D.

## Earth

What holds and endures. Files: `earth.ts`, `earth-impact.ts`, `rock-mesh.ts`, `dust-mesh.ts` (the rock), `earth-ground.ts` (Earthquake, Stone burst, Geyser, Bruise).

- **Palette:** sandy ochre to dark brown (ramp `#e0c8a0` → `#33261c`), stone `#7a634d`, paving in the floor's own colour with dark earth seams. No light.
- **Material:** toon-shaded low-poly boulders with a dark rim, casting shadows; noise-eroded dust meshes and low sandy veils (no sprites); grit and gravel; the ground itself, as floor tiles that lift and tip, and painted crack sheets.
- **Motion:** heavy. The rock tumbles, its dust wake hangs where it passed; a quake's crest runs out lifting tiles, which drop flat behind it; spines punch up one after another, then crumble. Heavy hits shake the view.
- **Residue:** gravel lying a few seconds, dust settling (about 1.7 s), cracks (about 3.2 s), a geyser's crater.
- **On bodies:** none of its own; recoil away from the blow. Bruise does damage, no knockdown.
- **Verdicts:** rock chips good, "ground impact is still very circular"; burst "looks good"; quake "ring looks great"; cracks needed painting ("looks like a drawing"); closing "Looks good, let's move on".
- **Open:** the dust trail still a tube; the big goblin's knockdown (#25); impacts by surface.

## Water

What flows and fills. Files: `fire.ts` element `water` and `water-sheet.ts` (the spray), `water.ts` (the Splash ring, burst, Douse, Rain), `wet-ground.ts` (standing water and ice) in `wet-look.ts`'s look, `art/model-pose.ts` `wet` (Wet).

- **Palette:** white foam, pale aqua, deep teal in the body, a darker wet floor (ramp `#e0f6ff` → `#163a7a`). "Never purple, never glowing." Almost no light (one weak `0x9fdcff`).
- **Material:** liquid, not gas: one continuous translucent sheet with a dense blue middle, streaks along the flow, torn white breakup and beads on its edges; foam walls torn into spray; streaks of rain.
- **Motion:** straight or parabolic, the core faster than the edges, a narrow rope at the hands opening into the fan; it ends where the water ends, with no fade. Splashes thrown back from what it hits, drops falling about 0.5 s.
- **Residue:** a floor left dark and damp, drying from its edges (about 3.4 s after a ring), with no shine; standing water, which is the ground gone wet with some sky in it, water in the joints, an edge bright in places and fading out between them, and slush on snow ([how](../decisions/code/2026-12-24-wet-ground-reads-the-ground.md)); drops in the air flying on after release.
- **On bodies:** Wet is a darker, bluer, glossy body with runnels of light sliding down and drips, drying over about 25 s.
- **Verdicts:** spray "reads a bit as gaseous" (fixed over five rounds), then "looks good. keep"; ring, rain and Douse "Fine for now"; "lets not go hyper deep on this first pass".
- **Open:** Water's other states (Steam, Ice) and changes between them; dark spots under wet feet.

## Lightning

What leaps and connects. File: `lightning.ts` (Arc, Discharge, Strike, Shock, the fork, Stunned).

- **Palette:** white cores in a pale lavender glow (`#c7a8ff`, ramp `#ffffff` → `#4a2aa0`); charged air a deeper violet. Lights lavender (`0xb8a8ff`, `0xc8b8ff`).
- **Material:** jagged bolts that split and rejoin, parallel twin streaks, forks ending in the air; ionised air as a glowing veined haze; hair-thin filaments round a hit.
- **Motion:** still frames that die. A bolt never moves once fired; it flashes and fades as an afterimage, and a held arc fires new ones (4 a second) on jittered beats. More runes, thicker and more branched bolts.
- **Residue:** haze along each recent bolt's path (about 1.6 s), a scorch star where a discharge or strike lands (about 3.2 s).
- **On bodies:** Stunned is arcs crawling over the body to the floor, inside a faint breathing pocket of charged air.
- **Verdicts:** moving bolts "look like a rope wiggling"; "significantly better... more or less happy"; haze "tex 3 is perfect"; closing "looks good. Lets move on".
- **Open:** the strike's surge across water, the wet body's net, Shock's smoking hat.

## Life

What grows. File: `life.ts` (the beam, Healing ring, palm, spring, Heal, Healed).

- **Palette:** warm spring green and gold-white (`#5fe07a`, ramp `#e8ffd8` → `#0e3a1e`), gold cords and edges. Lights pale yellow-green (`0xc8f0a0`).
- **Material:** a thin gold-white core with a river of pollen motes of mixed sizes, gold cords looping round it, leaves of light tumbling outside; a rolling wall of green-gold air; grass and flowers grown from the floor; a blossom of petals.
- **Motion:** flowing and growing: pollen streams along the beam, cords swing widest mid-way, the spring grows from the middle out and wilts with the zone.
- **Residue:** a brief green glow under the ring's front; the spring's greened floor while it lasts; motes finishing their flight after the beam ends.
- **On bodies:** Healed is motes rising with a soft rim glow for 0.9 s (added light only).
- **Verdicts:** beam "missing the 'chords'... different sized particles", then built; ring "Too faint, but a good first pass"; closing "Fine for now. Let's move on".
- **Open:** Healed is subtle in a crowd; the beam has no impact flourish.

## Steam

Fire + Water: Water's gas state carrying Fire's heat (under rule set C a mix, `spec.scald`; under D its own rune). Files: `fire.ts` element `steam` (the Scalding spray), `steam.ts` (the Steam ring, burst, Scald and scalded bodies), `zone-fog.ts` with `steam` (the Steam cloud, and the Steam veil worn as an aura: thick enough to hide a wizard, who stays a faint shape inside).

- **Palette:** warm white lit (cream, pale peach), cool grey in its rolls, a peach heat only where it's born; never blue. Light: none but a faint warm glow at its source (`0xffc8a0`, `0xffd8b8`).
- **Material:** billowing vapour from the smoke sheet's painted puffs, with grey shading so it reads as a body rather than a flat white fog; a few scalding droplets; thin rising curls.
- **Motion:** buoyant. It rises where Cold's mist sinks: puffs swell about four times and climb faster the longer they live; the ring is a low wall rolling out that boils up into billows; the cloud wells up in columns that merge overhead.
- **Residue:** wisps rising and drifting for a couple of seconds after it ends; damp, darkened stone drying from its edge (about 3 s), with no sheen and no beads.
- **On bodies:** curls of steam rising off anyone the steam last hit, fading over 2.5 s; the flames are Burning's own.
- **The mix:** more Water, denser and wetter (more puffs and droplets, a darker floor); more Fire, thinner and clearer, peach heat, a few embers, a drier floor (the spray; `SprayIn.heat`).
- **Verdicts:** the spray, its concepts and its mix "Build from it" (`combo-1`); "these all look pretty reasonable".
- **Open:** heat shimmer; the cloud hides nobody yet (the sim's open question), so it doesn't need to look like cover.

## Ice

Water's solid state: hard, sharp matter that hits, kept apart from Cold's mist and frost. Files: `ice-stream.ts` (the Shard stream), `ice-spikes.ts` (the Ice ring, Ice burst, Caltrops, Impale), `ice-bodies.ts` (the shatter, Caltrops dust, melting chunks), `art/model-pose.ts` `frozen` (a frozen body), `body-frost.ts` (the rime at a frozen body's feet).

- **Palette:** clear ice, deep teal in its body to white at its edges (`#0f5a70` → `#2a93b0` → `#78cde2` → `#e9fbff`), `#cdf3ff` as its one colour; a bright cold rim. Lights pale ice blue (`0xbff4ff`), only on a shatter and on a frozen body.
- **Material:** flat-shaded glassy shards (roughness 0.12) with a fresnel rim; the stream's shards as painted sprites stretched by their speed; a breath-like mist left by the shards, with small crystals in it; broken paving under spikes, never stamped marks.
- **Motion:** quick, chaotic flight like hail: shards crystallise out of the air, arc out in lanes and race onto the aim, ending on the ground where you aim with a burst of glitter and a puff. Spikes shoot up behind a fast front in rows, stand, and shatter inside-out. Ice itself never moves: a frozen body holds the pose it froze in.
- **Residue:** glitter drifting on in the shards' direction; frost on the floor turning damp and drying (about 1.6 s after the spikes go); fallen chunks resting, shrinking as they melt and leaving a wet patch that dries from its edge.
- **On bodies:** a shard that hits bursts as on the ground (nothing sticks in a body: pierced is not a status). Frozen is the body itself turned to glassy ice, a pale blue with facets and glints, a rime round its feet. Shattered (Earth on the frozen): clear chunks thrown away from the blow, tumbling, sliding and melting. Walking through Caltrops kicks up a little paving dust and ice chips.
- **Verdicts:** the stream "it's not beams of ice, its individual shards flying... Its little bit like hail hitting - chaotic", its mist "a result of the shards", then "Ok, that's great. I think we can close on shards now"; the ring "looks pretty good" once its outer spikes grew; Caltrops and Impale "these look good"; bodies "looks great" (`ice-12`).
- **Open:** sound for the Caltrops stab (later, the user: "we'll work on sound later").

## Shield

Shield is a casting style, not an element: the caster's will to refuse, held by concentration ([elements](../world/elements.md#shield-earth-and-arcane-against-each-other)). Its one material is the force field, a pane of glass, which its barriers share and its wards and guards will take from. Files: `force-field.ts` (every barrier, ring and drawn wall, and the coated fields on it), the wall-hit note in sim `walls.ts` ([record](../decisions/code/2026-12-05-force-field.md)).

- **Palette:** clear glass faintly tinted amber-gold, its lines inked: a wide amber band (`#7f3800`) darkening the stone with a hot gold core (`#ffb229`) to white-hot, because gold brighter than the pale paving can only be white. Lights warm gold (`0xffd38a`; `0xffd890` on a hit).
- **Material:** a clear pane 4.9 u tall (well over a wizard) standing on a ruled band etched in the floor (a hot core line, a rule each side, glyph dashes, the field's light spilling over the stone), with motes rising off it. Its top is a soft wavering crest with a gold haze of wisps above, never a cut edge. Slow diagonal glints cross it. One cast is one surface: hits, cracks and flashes cross the joins between its segments.
- **Motion:** calm until touched. The raise: the seam draws from its middle out, the pane erupts out of it with streaks of light, overshoots and settles with a wobble, a shock ring runs out over the floor. An enemy hit is loud: a flash at the point, a ring running out over the glass, the pane flexing. An ally's spell is quiet and physical: the glass bends (a shot drags it into a tent that springs back, a held beam dips it like a lens) and refracts what's behind it, drawing nothing of its own. As concentration drains, cracks spread from where it was hit and it flickers and opens gaps; at the reserve the whole cast shatters at once.
- **Residue:** the shards tumble and dissolve before they land; the seam lingers about 1.6 s, fading. A dismissed or drained field sinks back into its seam.
- **Coats:** a coated field is the same glass with its element laid on it as a surface layer (the lead coat's look, a lesser coat's parts sparser), the crest, edges and seam always drawn over it (round `shield-3`, waiting on the user's pick).
- **Verdicts:** the glass pane picked from six materials ("2 looks pretty good. I think how it looks in motion will be key"); breaking whole, taller, more ground (`shield-2`); allies' spells bending the glass "this looks beautiful"; the raise and crest "this looks good" ([record](../decisions/design/2026-12-05-shield-glass-pane.md)).
- **Open:** how hard a blow drains the pool waits for the casters' regen balance; the coats (`shield-3`); stone and ice walls, wards, Blink and the guards.

## For combinations

**The second element dominates** (the user, 2026-12-01; [decision](../decisions/design/2026-12-01-second-element-dominates.md)). The carrier gives the spell its **shape**, path and timing (the sim's); the extra element gives it most of its **look**: palette, material, motion and residue. Arcane + Fire is a fire beam, not an Arcane beam infused with fire; Earth + Fire is a fireball, not a rock on fire. The carrier's rendering can still lend parts (Arcane's pulses along the beam, the rock's trail and impact grit), but the extra is free to take over. The reason: visual diversity, so not every beam reads Arcane.

- **One extra:** draw the extra element's card in the carrier's shape, then borrow what keeps the shape readable from the carrier's card.
  - **The Fire beam** (2026-12-31, [decision](../decisions/design/2026-12-31-fire-beam-furnace-jet.md)). A furnace jet: Arcane's straight white thread and racing pulses, Fire torn back along it, and live fluid fire that flies on past what it hits and hangs behind a swing.
  - **Arcs** (2026-12-02, rounds `combo-12` to `combo-15`, [decision](../decisions/design/2026-12-02-carried-arcs.md)). The carrier's structure stays whole: Lightning's strike rhythm and every strand of its bolt (`boltStrands()` in `fx/lightning.ts`). The extra supplies the material of each strand and what lingers between strikes.
    - Flame arc: molten golden lightning, an amber heated-air band and grinding-metal sparks (`fx/arc-flame.ts`).
    - Frost arc: rime lightning with ferns and parallel rime threads (`fx/arc-frost.ts`).
    - Rejected: a single channel dressed in the extra, and flames hanging in mid-air.
- **Two or more extras:** worked through case by case (the user: "it gets more tricky, we have to work through it"). Each round records what it chose here.
  - **Beams, two extras** (2026-12-02, rounds `combo-7` to `combo-11`): the more numerous extra sets the look (rules-c.js `lookOf`), and **the lesser one draws its own beam's signature parts, scaled by its share of the runes** (`fx/beam-mix.ts`). The balance should "roughly match the rune, though in a 50/50 split it's ok that one side dominates a bit" (the user). Approved on Fire + Lightning (`combo-10`: "This approach looks good"): Lightning's near-parallel filaments beside the core, arches of struck bolts along the jet, floor strikes, a crown of arcs over the held body. Rejected on the way: a faint accent of filaments ("too faint") and a blend of the two into one material ("doesn't feel like the right way of mixing"). Applied to the other pairs in `combo-11` and kept ("These are good"): Lightning round Cold's vapour; Fire's and Cold's own volumes as a sheath round Lightning's rail.

*Superseded:* the weapons' rule ([elemental weapons](../explorations/2026-11-21-elemental-weapons.md)) was the first precedent proposed: the first extra changes only the carrier's material and each further extra adds one small effect. The user chose the opposite weight for spells; weapons had their own rule until 2026-12-26, when [added elements break out of weapons and held shields, and light a glyph's frame](../decisions/design/2026-12-26-added-elements-glow-from-inside.md) replaced it.
