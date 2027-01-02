# Audio sources

Every recording the game uses, where it came from, and its licence, so nothing is fetched twice. **Look here before downloading or generating any sound.** After adding a source, add a line below in the same change.

The rules, from the user (2026-11-06): prefer free libraries and packs, tuned with local tools. Don't use anything whose licence can't be confirmed. Don't use recordings or sounds from Magicka itself.

## How it fits together

- `sources/` holds the originals: each Kenney file as it came, and short excerpts of each Commons recording in `sources/commons/cuts/`, named for the clip they feed. The full Commons recordings are too big to keep; the table has each one's URL, and `bank.json` has the cut's start and length.
- `bank.json` lists every clip: what it's cut from and how it's tuned.
- `npm run audio:bank` tunes them with local ffmpeg (silence trimmed, levels set, loops made seamless) into `packages/client/public/audio/`, mono Ogg Vorbis, and writes `packages/client/src/audio/bank.gen.ts`. Never edit those by hand.
- `npm run audio:bank -- --originals <dir>` re-cuts the Commons excerpts from full downloads. Only needed for a new or moved cut.
- `npm run sound-gallery` then rebuilds the Sound Gallery's files.

Sounds not listed here are made in code (`packages/client/src/audio/synth.ts`): whooshes, the sub thump, electric buzz and zaps, shimmer and stingers.

## Sources

### Kenney (CC0 1.0)

Licence read on each pack's own page at kenney.nl on 2026-11-06, and in each pack's `License.txt`, kept beside its files.

| Folder | Pack | Page | Used for |
|---|---|---|---|
| `sources/kenney-impact-sounds/` | Impact Sounds 1.0 | https://kenney.nl/assets/impact-sounds | Footsteps, punches, pick on rock, breaking glass, bells and plate |
| `sources/kenney-rpg-audio/` | RPG Audio | https://kenney.nl/assets/rpg-audio | Chop, slice, cloth |
| `sources/kenney-sci-fi-sounds/` | Sci-fi Sounds | https://kenney.nl/assets/sci-fi-sounds | Jet roar (Fire), force field (Shield), explosion |
| `sources/kenney-interface-sounds/` | Interface Sounds | https://kenney.nl/assets/interface-sounds | Menu open, close, tick, confirm, error |

**Where the bytes came from:** kenney.nl refuses scripted downloads, and its zip links aren't on the page. CC0 allows redistribution, so the files came from the unmodified copies in https://github.com/series-ai/jam-ready-assets (`kenney-*/audio`), which keep Kenney's `License.txt`. Only the files `bank.json` uses are kept. Downloading the packs from kenney.nl by hand and comparing them would close this gap.

### Wikimedia Commons (public domain or CC0)

Licence read per file from the Commons API on 2026-11-06. "PD" is Commons' public-domain tag; most of these came to Commons from pdsounds.org. Rows with a later date had theirs read then, on the file's own page.

| Recording | Licence | Author | Page | Used for |
|---|---|---|---|---|
| Assorted gravel rock and stones | PD | stephan | https://commons.wikimedia.org/wiki/File:Assorted_gravel_rock_and_stones.ogg | Earth's rumble |
| Bones breaking wood fire ice crackling | PD | stephan | https://commons.wikimedia.org/wiki/File:Bones_breaking_wood_fire_ice_crackling.ogg | Cold's creak |
| Clonk debris falling off table | PD | stephan | https://commons.wikimedia.org/wiki/File:Clonk_debris_falling_off_table.ogg | Debris |
| Dry grass burning in open fireplace | PD | ezwa | https://commons.wikimedia.org/wiki/File:Dry_grass_burning_in_open_fireplace.ogg | Fire's crackle |
| Water bubbles chortling | PD | stephan | https://commons.wikimedia.org/wiki/File:Water_bubbles_chortling.ogg | Water's gurgle |
| Water over rocks as tide recedes | PD | earthcalling | https://commons.wikimedia.org/wiki/File:Water_over_rocks_as_tide_recedes.ogg | Water's rush |
| Bathtub water splashes | PD | gradha | https://commons.wikimedia.org/wiki/File:Bathtub_water_splashes.ogg | Splashes |
| Thunder and rain on a veranda | PD | ezwa | https://commons.wikimedia.org/wiki/File:Thunder_and_rain_on_a_v.ogg | Thunder crack |
| Monster growls, Monster growls 2 | PD | stilgar | https://commons.wikimedia.org/wiki/File:Monster_growls.ogg, https://commons.wikimedia.org/wiki/File:Monster_growls_2.ogg | Enemy voices |
| Explosion 10 | PD | tcpp | https://commons.wikimedia.org/wiki/File:Explosion_10.ogg | Boom |
| Explosion-LS100155 | PD | Fg2 | https://commons.wikimedia.org/wiki/File:Explosion-LS100155.ogg | Boom |
| Gong or bell vibrant (short) | CC0 | from pdsounds.org | https://commons.wikimedia.org/wiki/File:Gong_or_bell_vibrant_(short).ogg | Sigil's gong |
| Wolf howls | PD | US Fish and Wildlife Service | https://commons.wikimedia.org/wiki/File:Wolf_howls.ogg | The wolves' howl on the lamps' land |
| Dog | PD | from pdsounds.org | https://commons.wikimedia.org/wiki/File:Dog.ogg | The ox's footfalls, deer that start and run, a wolf's leap and bite |
| Yellowstone sound library: Grizzly Bear Eating 001 and 003 | PD | NPS & MSU Acoustic Atlas, Jennifer Jerrett | https://commons.wikimedia.org/wiki/Category:Yellowstone_sound_library | The supper bell's troll eating (`troll-eats-*`, 2026-12-30, by Astra, not heard by the user yet) |
| Yellowstone sound library: American Robin 001 | PD | NPS & MSU Acoustic Atlas, Jennifer Jerrett | https://commons.wikimedia.org/wiki/File:Yellowstone_sound_library_-_American_Robin_-_001.mp3 | The robin's song (`bird-robin-*`, 2027-01-02). All birdsong here was cut and cleaned of hiss by Astra, which approved each take; a second listener who wasn't told what they were for passed them too |
| Yellowstone sound library: Lazuli Bunting 001 | PD | NPS & MSU Acoustic Atlas, Jennifer Jerrett | https://commons.wikimedia.org/wiki/File:Yellowstone_sound_library_-_Lazuli_Bunting_-_001.mp3 | The finch's song (`bird-finch-*`) |
| Bird singing | PD | jc | https://commons.wikimedia.org/wiki/File:Bird_singing.ogg | The blue tit's song (`bird-tit-*`) |
| Herd of goats bleating | PD | stephan (pdsounds.org) | https://commons.wikimedia.org/wiki/File:Herd_of_goats_bleating.ogg | The goats on the supper bell's sledge |

Commons rate-limits hard: a burst of searches or quick downloads gets a 429 with `retry-after: 600`. Send one request a minute with a descriptive user agent.

### Wikimedia Commons (CC BY 4.0: these need a credit)

Licence read from the Commons API on 2026-11-06. Kept whole in `sources/commons-fire/`; `scripts/make-fire-kit.py` slows and reshapes them into `sources/made/`.

| Recording | Licence | Author | Page | Used for |
|---|---|---|---|---|
| WWS Bonfireburning | CC BY 4.0 | Work With Sounds / Werstas | https://commons.wikimedia.org/wiki/File:WWS_Bonfireburning.ogg | Fire's roar, its dying breath, a burning body |
| WWS Bonfireignition | CC BY 4.0 | Work With Sounds / Werstas | https://commons.wikimedia.org/wiki/File:WWS_Bonfireignition.ogg | Fire catching, bursts, blooms |

### Made for the game (2026-11-11)

Synthesized locally with numpy. The scripts live in the gitignored `.reference/tools/` folder, as they sit beside the Sound Lab's working files.

| File | Made by | Used for |
|---|---|---|
| `sources/made/rune-blop.ogg` | `rune-blops.py`, take 1: a sine gliding up, like a drop of water | Steam or Ice made in the queue, each at its own pitch |
| `sources/made/haste-hum.ogg` | `haste-hums.py`, take 3: noise shaped to the average spectrum of a reference thrum, under a 24 Hz vibration | Haste's loop. **Temporary:** it's derived from a reference recording that isn't ours. The user chose to ship it as is and to replace the whole Haste sound later (2026-11-11). |

`sources/made/sword-draw.mp3` and `sword-hit-1` to `3` (2026-12-22): made by Astra, by ear, from foley generated for this game with ElevenLabs sound effects, layered with the bank's own cloth and punch.

`sources/made/arrow-body-1.mp3`, `arrow-body-2` and `arrow-wall-1` (2026-12-22): made by Astra, by ear, from foley generated for this game with ElevenLabs sound effects.

`sources/made/vine-hit-1.mp3` to `3`, `vine-break-1` and `2` (2026-12-23): made by Astra, by ear, from recordings already here and a cut generated for this game with ElevenLabs sound effects.

`sources/made/lantern-light.mp3` (2026-12-22): made by Astra, by ear, from a wick catching, generated for this game with ElevenLabs sound effects.

`sources/made/hammer-rise.ogg`, `hammer-blow`, `crystal-wild` and `ring-grind` (2026-12-24): from foley generated for this game with ElevenLabs sound effects, trimmed and evened out. `lightning-warn`, `crystal-falter`, `ring-land`, `lantern-home` and `wagon-roll` (same day): layered from those and recordings already here. Made by measurement, not by ear; the user heard them on films of the game before they went in, except `wagon-roll`, which was rebuilt after his note on it.

`sources/made/ring-land.ogg` (a new take), `portal-rip`, `letter-lift` and `letter-open` (2026-12-25): from foley generated for this game with ElevenLabs sound effects, trimmed and re-ordered; `ring-land` also has the grind under it. `portal-snap` (same day): layered from recordings already here. Made by measurement; the user heard them on films of the game before they went in.

`sources/made/goblin-*.ogg`, `shield-*`, `archer-*`, `brute-*`, `cry-*`, `caster-*`, `glass-*`, `crystal-flash`, `ring-clang-*`, `gate-open`, `gust`, `doors-shut`, `wave-*`, `lamp-out-*` and `soldiers-come` (2026-12-26): made by Astra, by ear, from foley and voices generated for this game with ElevenLabs sound effects and recordings already here. The user heard them on films of the game before they went in.

`sources/made/sword-swing-*.ogg`, `sword-sweep-*`, `sword-hit-4` to `6`, `sleeve-*`, `thud-*`, `scuff-*`, `fire-burst-4` to `6`, and the later takes of the goblins', brute's, shield goblins' and archers' moves (2026-12-26): made by Astra, by ear, from foley and voices generated for this game with ElevenLabs sound effects and recordings already here.

`sources/made/cultist-*.ogg`, `bruiser-*`, `priest-*`, `skeleton-*`, `necromancer-*`, `knight-*`, `grabber-*`, `imp-*`, `rune-press-*`, `spell-shield-self-*` and `spell-sigil-self-*` (2026-12-26): made by Astra, by ear, from foley and voices generated for this game with ElevenLabs sound effects and recordings already here.

`sources/made/horn.ogg` (2026-12-22) is `python scripts/make-horn.py content/audio/sources/made/horn.wav`, saved as Ogg: two bugle blasts, the second higher, heard as the battery's well runs dry. Synthesised from nothing (numpy, scipy); the design is Astra's and the person picked it from four.

### The opening's ambience (2026-12-22)

In `sources/ambience/`. `python scripts/make-ambience.py --src content/audio/sources/ambience --out packages/client/public/audio/ambience` cuts and mixes them into the looping layers; `ambience.json` in the client's audio folder says which place plays what. The failing shield is made in code there. The sound design (what is cut from where, and the balance) is Astra's.

| File | Licence | Author | Page | Used for |
|---|---|---|---|---|
| `out-birdswind.ogg` ("Birds and Wind") | CC0 | Spring Spring | opengameart.org | Leaves, wind, birds |
| `out-wind.ogg` ("wind1") | CC0 | Luke.RUSTLTD | opengameart.org | Wind |
| `in-stone.ogg` ("Loopable Dungeon Ambience") | CC0 | JaggedStone | opengameart.org | Single drops in the basins |
| `birds`, `sea`, `river`, `armillary`, `vines`, `roots`, `lamp` `.mp3` | Generated for this game | ElevenLabs sound effects, 2026-12-22 | | The layers of those names; `birds` also leaves, `sea` also a splash in the basin |
| `d-*.mp3` (twelve: binding-ready, sigil-blocked, shield-blocked, concentration-low, dispel-unravel, coat-fizzle, charged-burst, steam-hiss, ui-pickup, ui-hover, ui-swap, ui-reset) | Generated for this game | ElevenLabs sound effects, 2026-12-22; one of two takes picked from spectrograms and loudness, not by ear | | Spell rule set D cues and the rebind screen |

The three OpenGameArt files are the ones the user downloaded by hand in November for the Sound Lab's atmosphere tab; no agent fetched them.

## Looked at and not used

- **OpenGameArt:** its robots.txt disallows Claude's agents by name (`Claude-Code`, `Claude-User`, `ClaudeBot`), so agents should not fetch from it. It has good CC0 packs ("Spell Sounds Starter Pack" and others). The user can download one by hand, drop it in `sources/` and add it here.
- **Kenney's donation pack on GitHub** (`ismetcabbar9-oss/kenney-audio-assets`): a 2014 copy of a paid pack, so its provenance isn't clear.
- **Aggregator repos claiming "CC0 sound effects":** skipped, since the licence couldn't be traced to each sound's author.
- **Commons `Bubbles.wav`:** someone saying the word. `Chime (1) Sample.wav`: unclear origin. `Alien technology scanning device.ogg` and `Emptying syringe in water slow.ogg` are PD and fine, but nothing uses them yet.

**Agents: don't fetch from OpenGameArt.** Its robots.txt disallows Claude's agents. The user can add its packs by hand.

`sources/made/floe-grind.ogg`, `floe-sinks`, `road-opens`, `cheer-two`, `cheer-small` and `evening-birds` (2026-12-26): made by Astra, by ear, from recordings generated for this game with ElevenLabs sound effects and recordings already here. The user heard them on films of the game before they went in.

`sources/made/drum-*.ogg`, `pot-*`, `ballista-*`, `wheel-*`, `hive-stir-*`, `bees-*`, `cry-goblin-7` to `12`, `camp-*`, `trap-*`, `coins-*`, `buy-*`, `horse-*` and `wagon-creak-*` (2026-12-26): made by Astra, by ear, from recordings generated for this game with ElevenLabs sound effects and recordings already here. The user has **not** heard them yet; he reviews them after they went in. What plays when: `packages/client/src/audio/job-sounds.ts` and `camp-sounds.ts`.

`sources/made/sp-*.ogg` (2026-12-26): the spells' own recordings, made by Astra, by ear, from foley generated for this game with ElevenLabs sound effects and recordings already here. The user heard them on films of the game before they went in. What plays when, and how loud: `packages/client/src/audio/spell-clips.ts`.

`sources/made/foot-grass-*.ogg`, `foot-dirt-*`, `foot-leaves-*`, `foot-snow-*`, `foot-water-*`, `steam-puff-*`, `steam-boil-*` and `steam-cloud-loop` (2026-12-26): made by Astra, by ear, from footsteps generated for this game with ElevenLabs sound effects and recordings already here.

`sources/made/fall-loop-*.ogg` (2026-12-27), and `arc-hop-*`, `shield-hit-2`, `sp-nova-fire-3` and the newest takes of the skeleton's, knight's, cultist's and bruiser's blows, `punch-*`, `shield-hit-*` and `sp-*` (2026-12-28; decision record 2026-12-26-no-sound-twice-the-same): made by Astra, by ear, from foley generated for this game with ElevenLabs sound effects and recordings already here. The user has **not** heard them yet.

`sources/made/grave-call.ogg`, `grave-wave` and `grave-alone` (2026-12-29): the necromancer in the pauses of his fight, made by Astra, by ear, from recordings generated for this game and already here. `grave-wave` is the end of `grave-call`, for a call cut short. The user heard them on a film of the pauses before they went in.

`sources/made/root-*.ogg`, `yoke-breaks-1`, `walker-*`, `pod-*`, `ham-lands-*`, `chair-*`, `chief-sulks-1` and `antlers-off-*` (2026-12-29): the land stories, made by Astra, by ear, from recordings generated for this game with ElevenLabs sound effects and recordings already here. The user has **not** heard them yet. What plays when: `packages/client/src/audio/furrow-sounds.ts`, `job-sounds.ts` and `stag-sounds.ts`.

`sources/made/door-*`, `doors-walk`, `ring-*`, `fork-jab-*`, `king-*`, `hands-up-*`, `ranks-march`, `gate-*`, `ice-cracks-*`, `ice-side-falls-*`, `own-ice-cracks-*`, `ice-melts`, `bucket-freezes-*`, `ram-swing-*` and `boar-crash-*` (2026-12-30): made by Astra, by ear, from recordings already here. The user has **not** heard them yet. `wolf-howl-1`, `wolf-lunge-*`, `wolf-bite-*`, `deer-*` and `ox-step-*` of the same day are cut from the two animal recordings in the Commons table above.

`sources/made/mirror-*`, `chalk-lands-*`, `arcane-*`, `shield-breaks-1`, `shield-shuts-*`, `staff-breaks-1`, `hill-slides-1`, `fork-stamps-*`, `pole-drops-1`, `stag-strikes-*`, `church-bell-*`, `wave-piles-1`, `wave-rolls-*`, `lane-shuts-*`, `arm-stops-*`, `arm-drops-1`, `stone-torn-1`, `lord-climbs-*`, `lord-dives-1`, `ox-bell-*`, `pike-*`, `crossbow-*`, `bed-drops-*`, `rod-fills-*`, `rods-dark-*`, `caster-water-1` and `caster-earth-*` (2026-12-30, the second set): made by Astra, by ear, from recordings already here. The user has **not** heard them yet.

`sources/made/shield-knock-*`, `shield-crack-*`, `guard-breaks-*` and `rock-stops-*` (2026-12-30): a hit stopped by a goblin's shield, the shield giving way, a shot broken on rock. Cut and layered from Kenney's Impact Sounds and RPG Audio, partly by Astra, and each one passed a listener who wasn't told what it was. The user heard them in recordings of the game before they went in.

`sources/made/link-*`, `troll-fists-*`, `lid-off-*`, `lids-shake-*`, `stew-*`, `leg-breaks-*`, `gravestone-lands-*`, `line-breaks-1`, `stone-on-shield-*` and `horn-thrown-1` (2026-12-30, the third set): made by Astra, by ear, from recordings already here and more of Kenney's Impact Sounds and RPG Audio (pots, plate, wood and metal; CC0, same packs as in the table above). Those came as MP3s from the npm package `game-sound-effects` 0.2.6, folders `impact-sounds` and `rpg-audio` only, which its README names as Kenney's and CC0; its other folders were not used. The user has **not** heard them yet.

`sources/made/link-hilt-*`, `goat-bleat-*`, `goats-loose-*`, `quilt-*`, `pot-drops-*`, `pot-set-*`, `pot-pulled-*` and `watchman-falls-*` (2026-12-30, the fourth set): made by Astra, by ear, from the goats in the Commons table above, Kenney's two packs and recordings already here. The user has **not** heard them yet.

`sources/made/blow-*.ogg` (2027-01-02, the second set): the three blows of the sword and the maul, made by Astra, by ear, from recordings already here and Kenney's Impact Sounds and RPG Audio (cloth, plate, wood and knives). Pitched so that a phone's speaker plays them. The user heard them in recorded fights: "I think the new sounds are good".

`sources/made/blow-thrust-*`, `blow-jab-*`, `blow-lunge-*`, `blow-crack-*`, `blow-snap-*`, `blow-whipcrack-*` and `arm-swap-*` (2027-01-02): the spear's and the whip's three blows, and changing weapons, made by Astra, by ear, from recordings already here and Kenney's RPG Audio (chop, book, belt, cloth and leather). The user heard them in recorded fights: "sounds are fine".
