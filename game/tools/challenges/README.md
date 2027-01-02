# Fights to rate

A place in the game (the hall of doors, `#lobby`, and the fights behind its doors) where a player fights made fights and rates them, so whoever makes fights learns how far their sense of one is off. The goal is a real difficulty that equals the guessed one. [Why](../../../docs/decisions/design/2026-12-28-fights-to-rate.md).

## Adding a round

1. Read the record first: `npm run fight-ratings`. It sets each rating beside its guess. Look for what your kind of fight was wrong about before.
2. Copy `packages/sim/src/challenges/round-1.ts` to a new file and put it first in `ROUNDS` (`challenges/index.ts`). A round is four to eight fights by one builder, all for one wizard or all for two. What each field means is in `challenges/challenge.ts`. `place` is one of the `PLACES` there, spots along the first road through the wilds (the `trip` room) that the fight's x and y count from; y runs down the screen. Pictures of what stands at each: `npm run check:fights -- --looks`. A fight with a place of its own names it in `look`, and the client draws that instead of the land; what is in the way there are still the fight's `rocks` (`packages/client/src/view3d/places.ts`). To add a place, find open, level ground in the trip room's picture. The screen shows about 21 u to either side of the wizard, 19 up and 10 down: the whole first group has to be in there, or nobody can say how hard it looks (a test checks). Those who come later walk in from 23 u or more to the side.
   The player walks up to a fight, as in the game: its enemies keep their places until somebody is within 8 u of one or hurts one, so there is time to ward, buff and place things. Guess with that in mind, and keep the start more than 8 u from everybody. `sudden` sends them at once, as at a night's camp: put them at the edge of the screen (15 to 18 u off) and the player has a few seconds, enough for a ward and a spell.
   `spent` starts the player low, as if they came from another fight: the Concentration they have left and the elements whose runes are gone.
   Players use the time they get: in the first nine rated fights they prepared 13 to 181 s, and an opening of runes and big spells beat up to half the enemies. The scripts never do that, so a fight that waits to be walked up to is easier than they say, by one to three steps so far.
   `ready` gives them that many seconds to make ready, and then the enemies come. Say in `rule` how long.
   Ground to start from: `LAYOUTS` (`challenges/layouts.ts`), each with what it does to a fight ([the library](../pieces/README.md)). With `indoors`, neither spells nor Blinks go through its rocks.
   A Blink goes over `rocks` outdoors. Where the walls are the fight, use `thorns`: a Blink stops at them, and Fire burns a way through.
   `twist` gives a fight a rule of its own (`packages/sim/src/twists.ts`), and `rule` says it in words the player reads before the fight. [Why](../../../docs/decisions/design/2027-01-01-six-fights-with-a-rule-of-their-own.md).
   `sends` has more come every so many seconds for as long as one of a kind stands, so that clearing the small ones settles nothing. With `roams` they come in beside the screen of wherever the wizards are. Let the last to come be ones who run at you: an archer, a drummer or a brute left over is a slow end. [Why](../../../docs/decisions/design/2027-01-02-more-come-while-they-stand.md).
   `apprentice`, `wizard` and `master wizard` are enemy wizards, who take seats nobody plays: three at most, and with friends one fewer for each (a cult priest stands in). [Why](../../../docs/decisions/design/2027-01-02-enemy-wizards-cast-as-you-do.md).
   `water` floods a walled hall but for its walkways (`dry`): it is waded and frozen as on the generated lands, whoever `sends` has the dead rise from it at `rises`, and a group with `next` comes through the `gate` once the one before has lost its caller (`challenges/cistern-1.ts`). [Why](../../../docs/decisions/design/2027-01-02-a-flooded-cistern.md).
   `step` makes a fight one of several of the same kind in rising steps (`challenges/edge-1.ts`): the room then offers the next step by how the last one went (`packages/client/src/challenge-steps.ts`), unless the kind is laid to `rest`, as the four there are. Won once is won, whatever the number of goes (`goes`); `could` holds what the player said after a loss: could they have won it?
3. Give each fight one question of its own. A good one has two answers that are both tempting, and differs from the rest of the round.
   Say what it is meant to feel like and which pressure it is about in `aim`, and check that a film of it agrees: `node tools/wizard/run.mjs --skills player --n 6 --fights your-id --film shots/tmp/films`, then `node tools/fights/pressures.mjs shots/tmp/films` ([what it counts](../fights/README.md)).
4. Write the guess before you try the fight with a script, then try it and change the guess only for a reason you write in `why`:
   `FIGHTS=your-id npx vitest run --config vitest.probe.config.ts tools/challenges/try.probe.ts`
5. Run `npx vitest run packages/sim/test/challenge.test.ts` (it finds enemies inside what stands at their place, taken ids and missing guesses), and `npm run check:fights`.
6. **What does it take to win?** `node tools/wizard/run.mjs --skills player,one --fights your-id --n 8`. `one` has a single attack, and no walls, glyphs, turrets or weapons. If it wins as often, the fight asks nothing of your choice of spell, which is no fault in itself: what won the user's fights was movement, and this doesn't test that ([why, and what this can't tell](../../../docs/decisions/design/2027-01-01-a-fight-one-spell-solves.md)). More enemies never made a fight less solved.
7. **Does running circles win it?** `node tools/wizard/circle.mjs --fights your-id` has a wizard who never casts and can't fall run circles round them, and says what that costs and how often all enemies are on one side of them. The fights to which the user gave a 1 for fun cost 0.3 to 0.45 health bars in 10 s, those with a 4 cost 0.6 to 1. It is a warning, not a measure of fun. Few enemies at the right places cost more than many ([why](../../../docs/decisions/design/2027-01-01-threats-from-more-than-one-side.md)).

Rules that keep the ratings honest:
- The name tells what a player can see, never how hard it is or what comes later.
- Never change a fight that has been rated: ratings are tied to its layout (`setupOf`), and a changed one starts over. Make a new fight with a new id. Never change its guess either.
- A round is made and guessed for one wizard, or for two with `players: 2`. The enemies are the same however many play, and only ratings by as many as it was made for count against the guess. What a second wizard is worth: [the measurements](../../../docs/explorations/2026-12-29-what-a-friend-is-worth.md). For a round for two, try it with `ON=2 FIGHTS=your-id npx vitest run --config vitest.probe.config.ts tools/challenges/party.probe.ts`.

## How far to trust the scripts

They rank fights better than they tell how hard one is. `person` is nearest to the player (a ward once hurt, one Life rune to heal), but it doesn't plan, and it loses more to crowds. How much it differs from one plan to another says more about whether there is a choice. Nothing here measures fun.

A slower wizard that thinks ahead, prepares, dodges and plays at several levels of skill is in [`tools/wizard`](../wizard/README.md). `node tools/wizard/run.mjs --skills player,fair,expert --fights your-id --n 5` shows who can win a fight and what it costs them.

## The ratings

Saving a rating sends an ordinary report ([reports inbox](../../../tools/reports-inbox/README.md)) with that fight's recording alone. Its text begins with `RATED FIGHT`, and the answers are in the file's `rated` field. Download the `.json.gz` files and run

- `npm run fight-ratings -- <files or folder>` to see them beside the guesses,
- the same with `--save` to add them to `ratings.json`, and commit that,
- `npm run report -- <file>` to play one again and see who did the harm.

A rating may hold `line`: [the pressure the player felt](../../../docs/decisions/design/2027-01-02-draw-the-pressure-over-the-replay.md), drawn while the fight was shown again. `v` has a value from 0 (none) to 100 (too much) every quarter of a second, the first at `from` s of the fight, and null where nothing was drawn. A hand is late by up to about two seconds.

## A fight's log, and what is out of date

`npm run fight-log -- [ids]` prints each fight's story in order: its guess, its ratings, the notes on it, and between them the changes to the game that touch it. Read it before you use an old rating.

The player sees the same log in the fights room (the Log button by a fight they have rated) and can add a note there. It arrives as a report whose text begins with `NOTE ON A FIGHT`; `npm run fight-ratings -- <files> --save` puts it in `notes.json`.

- **Notes** are lines of `notes.json`, as many to a fight as there are: what the player said of it in chat (their own words, `by: "the player"`), or what somebody measured or saw. Give `build`, the commit it is about, when you know it. Never change or remove one because the game has moved on: add another.
- **Changes** are decision records with `fights:` in their head ([how](../../../docs/decisions/README.md)). A rating has the changes its build had, by git's history and not by the clock.
- **"3 changes since" doesn't mean a rating is wrong.** To see how much they matter, play the fight with scripts on both builds and write the result as a note: `FIGHTS=id WAYS=person,bare N=40` with `try.probe.ts`, here and in a worktree at the rating's commit. That worktree needs a `node_modules` folder with its own `@wizard-sim` links, or it quietly plays today's rules. The scripts cast few kinds of spell, so a change to one they don't use won't show.
- **A recording of an old fight** plays again only on its own build (`npm run report` names it). A shared clip carries its build and always plays.

About the first ratings:

- `quiet-camp`, `three-calls`, `two-menders`, `open-ends` and `hooks-in-front` came with a mark for cheats, which was taken off here: the Tools panel had been used before the first of them, the replays show the same runes as in the others, and the recording took each later fight for an edited one (mended in `match-log.ts`).

Ratings with `trial` were fought by other rules, picked with the switch above the list of fights (`packages/client/src/trial-rules.ts`: a trial is a name and a set of Tune knobs). They stand in the fight's log and don't count against the guess. Fight by fight they are to be set beside ratings by today's rules, given close together.

Ratings with `made` are of fights the [game master](../../../.claude/skills/game-master/fights.md) made while somebody played. They are in no round, so the rating carries the whole fight, and `npm run fight-ratings` lists them apart. One worth keeping is copied into a round with an id of its own.

The ratings of a player who knew the guess already (`knew`) count only where there is no other. Those made with a cheat on don't count, and `tuned` says how many knobs of the Tune panel were changed: the recording holds which.
