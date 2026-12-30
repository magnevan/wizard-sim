# Spell sounds, music and ambience

Status: active · Last touched: 2026-12-30 (the land stories; before them, the generated roads' goblins, camp and merchant; enemies' voices; before it, the opening's second half, Life and Arcane in the game, ambience, and the full charge; the Astra pass is [#339](https://github.com/magnevan/wizard-sim/issues/339))
Record: [Fire sound](../explorations/2026-11-08-fire-sound.md) (Fire, Sigil) · [sound overnight](../explorations/2026-11-14-sound-overnight.md) (the rest) · [infusion moment](../explorations/2026-11-30-infusion-moment.md) (its sound, round 2) · [sound direction](../presentation/sound.md)

## Where it stands

The public game plays the kits in `BUILT_IN_KITS` (`kits.ts`): Life, Arcane, Cold, Lightning, and Sigil's rune blop and Haste hum (temporary). Everything else plays on the dev server from the local reference kit and the Sound Lab. The user can now commit generated clips: the project is non-commercial for now (2026-12-20), so the `.reference`-only rule is lifted and nothing stays dev-only for licence reasons.

- **Fire** is finished in the dev game, waiting for the user's OK to go public.
- **Life, Shield, Cold, Arcane, Lightning** had round 1 reviewed 2026-11-14/15 (three takes per part); Life also rounds 2 and 3 and Cold's fog round 2. Marks and notes are in `game/content/audio/lab-notes.json`. Whether the picks reached `.reference/tools/kit-elements.py` is unchecked (the folder is gitignored).
- **Sigil** went well past arming: glyphs, runes, auras, turret, motes, orbitals, lens, and Haste's intro and loop through round 10 (`tools/sfx/sigil-*.json`). Haste's public hum is still the temporary one.
- **Infusion** (2026-11-30): 17 takes, then 6 "core" takes; picks are marked and the hover was re-timed to the winning take (`infusion-beats.ts`). Dev-only; Lab tab `?lab=infusion&at=free#infirmary`.
- **Music and ambience:** 27 CC0 tracks in the Lab's atmosphere tab; the opening's ambience is built but silent without `?ambience=`, waiting for the user to pick a set ([#38](https://github.com/magnevan/wizard-sim/issues/38)). His first marks: the start court was "mostly white noise", the courtyard's basin "sounds like a river", so no shaped noise and no wide water.
- **Out of date:** the kits were built for the November element-by-job list. Spell rules D, Steam, Ice, quakes, the Shield rework, Sigil devices and weapons came after; a weapon swing has no sound ([weapons.md](weapons.md)).
- **Life and Arcane** come from the Astra pass, made in code (`synth.ts`). The user picked Life's parts from four versions on 2026-12-22 ([record](../decisions/design/2026-12-22-life-and-arcane-sounds.md)). The versions stay in the Lab's Life tab.
- **Fire, the healing burst and plain kills** (2026-12-23): fixed after a playtest ([sounds](../decisions/design/2026-12-23-playtest-sounds.md), [fire](../decisions/code/2026-12-23-fire-heard-as-one.md)). In a crowd, danger to you is heard first ([record](../decisions/code/2026-12-23-danger-heard-first.md)); the user hasn't heard that in play yet.
- **The opening's second half** (2026-12-24): the hammer, wagons, wild crystal, bolts, loose ring, portals, home lanterns and letters are in the game ([first round](../decisions/design/2026-12-24-sounds-of-the-second-half.md), [second](../decisions/design/2026-12-25-portals-rip-and-letters-rustle.md)). Third round (2026-12-26): goblins' voices and charge cries, goblin glass and casters, and the gate, doors, waves, lamps and soldiers ([record](../decisions/design/2026-12-26-enemies-have-voices.md)).
- **Full charge** (2026-12-22): in the game. The user picked Latch from three versions Astra made ([record](../decisions/design/2026-12-22-full-charge-latch.md)).

## Next

- [ ] **The opening's second half, what's left:** the ice floes, a brute of ice shattering, the trough, steam, lamps coming on, the walk home (issues 694, 754, 760, 762, 765, 767, 781, 784).
- [ ] **The new enemies' charge cries,** and the falls of the sun priest and the gravedigger: made, not heard by the user yet ([record](../decisions/design/2026-12-26-the-cult-and-the-dead-have-voices.md)).
- [ ] **The generated roads** (2026-12-26): the goblins with a job, bees, war drum, road cries, camp, merchant, coins, steps by the ground, steam and arrows landing went in before the user had heard them, as he asked ([record](../decisions/design/2026-12-26-the-road-has-sounds.md), [steps](../decisions/design/2026-12-26-steps-by-the-ground.md)). Redo what he sends back.
- [ ] **Those lands' new fights and villagers** (2026-12-27): in the game, and the user hasn't marked their films yet ([record](../decisions/design/2026-12-27-fights-and-villages-are-heard.md)).
- [ ] **The land stories** (2026-12-30): the roots, walkers, pods, gang, oath, war, ox, boars, deer, wolves, spare sun, evening class, lake, the lake's land and the supper bell, its last fight and its whole land, and the lands of the oath and the spare sun, are in, not heard by the user yet ([record](../decisions/design/2026-12-29-the-land-stories-are-heard.md)). Looked for in vain on Commons (2026-12-30), so only with a new recording: a hand saw, a stag, a softer school bell. Still to come: voices for the beasts (snarl, bellow, grunt, squeal), better takes for a root drawing tight, the king's own horn, the sliding ice wagon, the chief's voice and his carriers, the troll eating and asleep (Yellowstone's sound library on Commons, public domain, has a grizzly eating and bears' voices; its files answered 429 all day on 2026-12-30), and the oath's drums.
- [ ] **Waterfalls** (2026-12-28): the opening's two falls are heard, not by the user yet ([record](../decisions/design/2026-12-28-waterfalls-are-heard.md)).
- [ ] **Repetition** (2026-12-26): the fixes are built ([record](../decisions/design/2026-12-26-no-sound-twice-the-same.md)), and the common fight sounds have four takes or more. The user hasn't heard those of 2026-12-28 yet.
- [ ] **The older sounds:** Astra scored all 172 against the user's taste on 2026-12-26. Rune keys, the rock's landing and Shield and Sigil on yourself are in ([record](../decisions/design/2026-12-26-rune-keys-and-first-spells-remade.md)). Remade but not heard by him: the Sigil's landing, the blows of Earth, Cold and Sigil on a body, a wizard going down. Next worst: Shield's held spells.
- [ ] **Life, still only Close:** the beam's contact (Grace) and stream (Canopy), and the spring's heal (Grace). The user's words are in `lab-notes.json` under `life/`.
- [ ] Hear the picked Life and Arcane clips in the casts that borrowed them on 2026-12-22 (sprays, palm, mixes, weapons), and give any that feels wrong its own layer.
- [ ] **The Astra pass ([#339](https://github.com/magnevan/wizard-sim/issues/339)).** Astra can hear; the aim is less human review. The pilot, Life and Arcane, is in the game (2026-12-22). Generate only a little for each element, then the user hears the result. The approve-before-paid-calls rule can loosen if it does. Open: a credit cap, how Astra hears (clip directly or CLAP and spectrogram prescreen), what "good enough" means.
- [ ] Carry the picks already made into the kits (`kit-elements.py`) and decide Fire's public release.
- [ ] A spell by moment list from today's game, with what already has a kept sound; the pass starts there.
- [ ] Infusion and the other kept sounds: commit the clips and wire them for the public game.
- [ ] Read **all** of `lab-notes.json`, not just recent entries. Keys are `<el>/<moment>/<kit key>/take<n>`, `atmos/<room>/<kind>/<id>` and `infusion/<beat>/take<n>`. A count of notes is a poor measure of what is wrong: some of the most-discussed sounds ended up liked.

## How to work here

- The user's game sound rules: burn ticks are silent; a charge-up plays for at least 0.3 s; loops fade over their release; circling orbitals are silent.
- `node tools/sfx/elevenlabs.mjs <list.json>`, capped at 300 calls per UTC day (`SFX_MAX_PER_DAY` overrides it for one run). About 5,692 of 10,000 credits were used by 2026-11-14 (the balance now is unchecked).
- CLAP (`.reference/tools/clap.py`) and the spectrogram sheets (`sheet.py`) catch duds before the Lab.
- The Lab mutes the groups it doesn't count as the spell's (`SPELL_GROUPS` in `lab.ts`). Add a group there when a new sound comes from a new group.
- A worktree needs its own copy of `.reference`; robocopy it back afterwards.

## Done

- 2026-11-08 Fire and its Sigil
- 2026-11-14 Round 1 for the other five elements, Sigil arming, music and ambience
- 2026-11-17 Merged to main (8650909)
- 2026-11-30 Infusion sound: two rounds, picks marked, timing fitted
- 2026-11 to 12 Sigil sound rounds through Haste's loop r10 (dates in `lab-notes.json`)
