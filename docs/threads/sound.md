# Spell sounds, music and ambience

Status: active · Last touched: 2026-12-22 (Life and Arcane in the game, ambience, and the full charge in the Lab; the Astra pass is [#339](https://github.com/magnevan/wizard-sim/issues/339))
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
- **Full charge** (2026-12-22): three versions made by Astra in `synth.ts` (Bell, Latch, Bloom), each for Arcane, the Rock and the heal-stone. They play only in the Lab's Full charge tab (`?lab=charge#practice`); the game is silent there until the user picks one ([record](../decisions/design/2026-12-22-dispel-boil-full-looks.md)).

## Next

- [ ] **Full charge:** the user picks Bell, Latch or Bloom; then wire it in `director.ts` (`EV.chargeFull`) and drop `fullStudy`. The nova and burst have no charge rise in the game, only in this Lab tab: decide it with the pick.
- [ ] **Life, still only Close:** the beam's contact (Grace) and stream (Canopy), and the spring's heal (Grace). The user's words are in `lab-notes.json` under `life/`.
- [ ] Life + Fire's healing spray and the Arcane burst have no takes of the new sounds in the Lab.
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
