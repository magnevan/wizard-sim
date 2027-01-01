# A wizard that thinks ahead

A scripted wizard for trying out fights, stronger and more like a person than the ones in `tools/packs/bench.ts`. Before each spell, and a few times a second for its feet, it tries its ideas in a copy of the world, looks up to three seconds on, and does the best of them (`mind.ts`). [Why, and how close it comes to a player](../../../docs/explorations/2026-12-30-a-wizard-that-thinks-ahead.md).

`node tools/wizard/run.mjs --skills player,expert --fights two-stones,the-lane --n 6`, from `game/`. It bundles the sim, plays on every core with nothing drawn, and prints a line for each fight; every fight goes to `shots/tmp/wizard.jsonl` (`--out`). A fight takes 3 to 15 s of one core.

| Flag | What it does |
| --- | --- |
| `--skills` | Levels from `SKILLS`: `best`, `expert`, `player`, `one` (`player` with a single attack), `good`, `fair`, `new`; or a pilot of the bench, such as `person` |
| `--fights` | Fights to rate, by id. Left out: the nine that were rated first |
| `--made fight.json,...` | Fights in no list, as the game master writes them ([how](../../../.claude/skills/game-master/fights.md)), instead of `--fights`. Says what is wrong with one that can't be played |
| `--trial new-combat` | Plays by the rules of a trial (`packages/client/src/trial-rules.ts`) |
| `--again 4` | Each player goes at each fight so many times and keeps what it found out; matters with `green`, how wrong it is at first about what each spell does to whom |
| `--packs` | The six road packs of `tools/packs/real.ts` instead |
| `--set '{"react":25}'` | Changes a level for this run. `{"ban":["blink"]}` takes a spell away, to see what it is worth; `["F"]` takes all with Fire; `{"only":[…]}` leaves it just those; `{"ward":"S","aura":"G"}` keeps a plain ward and Haste up; `weapon` and `turret` work the same way |
| `--rules '{"STRUCT.hasteMult":1.5}'` | Plays by other numbers for this run: any in a table of `packages/sim/src/config.ts` by its path, an enemy's as `ARCHETYPES.dead-knight.charge.damage`, `runes` for how many of each element the wizard has (Sigil and Shield stay), `tough` for times everybody's health. With `--tape` only numbers that Tune has: the recording keeps those and plays by them. |
| `--film folder` | Writes a film of each fight ([storyboards](../fights/README.md)), and a page that plays the first try of each side by side: serve the folder and open it |
| `--tape folder` | Writes a recording of each fight, which `npm run recording` makes into a page that draws it as the game does, and `replayLeg` (`packages/client/src/match-replay.ts`) plays again exactly on the same build |

**The land stories' fights** have a runner of their own: `node tools/wizard/stories.mjs --fights gang/chief,gang/village --n 4` plays a story's stops (`story/stop`: ids from `land-stories.json` and `STOPS`) on its kept land, from out of sight of the stop until it is won or he falls. `gang/chief` is the whole chase after the chief. `--grown 0,3` is how much the stop has grown after easy fights, `--beaten village,potmakers` stops that are won already, `--barn` the gang's barn behind them; `--skills`, `--set`, `--rules` (also `CHAIR` and `ARCHETYPES.<id>`) and `--tape` as above. An `unfinished` fight is one he couldn't end in `--secs`, not a hard one: he knows nothing of a story's own rules, such as what a mirror or an ox is for. For two wizards at a stop, and for more enemies with a friend, `stops.probe.ts` plays them with the simpler wizard of `tools/packs/bench.ts` (its head says how).

**It plays with a mouse:** there is one cursor, it takes time to get anywhere, and the wizard walks only towards it. So it can't walk sideways while it casts; to dodge, it lets go of the spell.

**The levels** differ in what makes a hand and an eye slow: how late it sees things, how fast it presses runes, how long it pauses, how far off it points, how many ideas it has and how badly it judges them. They share the plans of `player`, the only one measured from a person; how much quicker `good` and `expert` are, and how much slower `fair` and `new`, is a guess. All but `best` know only of enemies the screen shows, where they saw them a moment ago; with nobody in sight they walk towards where the nearest one really is. None knows that more are coming. `player` is fitted by hand to one player's pace and losses, not to which spells they like; `like.mjs` says how close it comes.

**`people.json`** holds what the same watcher (`watch.ts`) counted in that player's replayed fights. Replays only fit the build they came from.

**Is it like the player?** `node tools/wizard/run.mjs --skills player --fights $(node tools/wizard/like.mjs --fights) --n 8 --film shots/tmp/now`, then `node tools/wizard/like.mjs shots/tmp/now`, with a folder for each version to compare. It sets them beside the player's own fights (`played.json`): what was lost, how they fought, and whether they find the same fights hard. Run it before and after a change to `mind.ts`. Fights kept aside are printed apart: change nothing to please those. Win counts from before 2027-01-01 are another wizard's ([why](../../../docs/decisions/code/2027-01-01-the-scripted-wizard-judged-by-played-fights.md)).

**How far to trust it:** the page linked above. In short: of two fights the player rated far apart it puts most the right way round, and a fight where something must be held is far harder for it than for them. What it is better at is saying what a fight asks for: take a kind of spell away with `ban` and see in which fights it is missed.

**A wizard who only runs.** `node tools/wizard/circle.mjs --fights two-stones,pack-around` plays one who never casts and can't fall, running circles round the enemies at four distances, and standing still. It prints the health lost in 10 s at the distance that costs least, and the share of the time in which all enemies within 18 u are inside a third of a circle, the share of them who run on ahead of it its own way, the most that one blast of 3.5 u would catch, the share of the time it is stopped, and the share of the small ones who stand about away from it. It slips round whoever is in its way; with `--dodge 0` it runs into them. `--rules` as above, `--falls 2.5` lets an enemy drop every 2.5 s so that later groups come. `--tape <dir> --rounds 8` keeps each run as a recording.
