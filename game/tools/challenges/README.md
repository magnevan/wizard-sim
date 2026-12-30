# Fights to rate

A place in the game (`#challenge`) where a player fights made fights and rates them, so whoever makes fights learns how far their sense of one is off. The goal is a real difficulty that equals the guessed one. [Why](../../../docs/decisions/design/2026-12-28-fights-to-rate.md).

## Adding a round

1. Read the record first: `npm run fight-ratings`. It sets each rating beside its guess. Look for what your kind of fight was wrong about before.
2. Copy `packages/sim/src/challenges/round-1.ts` to a new file and put it first in `ROUNDS` (`challenges/index.ts`). A round is four to eight fights by one builder, all for one wizard or all for two. What each field means is in `challenges/challenge.ts`. `place` is one of the `PLACES` there, spots along the first road through the wilds (the `trip` room) that the fight's x and y count from; y runs down the screen. Pictures of what stands at each: `npm run check:fights -- --looks`. To add a place, find open, level ground in the trip room's picture. The screen shows about 21 u to either side of the wizard, 19 up and 10 down: the whole first group has to be in there, or nobody can say how hard it looks (a test checks). Those who come later walk in from 23 u or more to the side.
   The player walks up to a fight, as in the game: its enemies keep their places until somebody is within 8 u of one or hurts one, so there is time to ward, buff and place things. Guess with that in mind, and keep the start more than 8 u from everybody. `sudden` sends them at once, as at a night's camp: put them at the edge of the screen (15 to 18 u off) and the player has a few seconds, enough for a ward and a spell.
   Players use the time they get: in the first nine rated fights they prepared 13 to 181 s, and an opening of runes and big spells beat up to half the enemies. The scripts never do that, so a fight that waits to be walked up to is easier than they say, by one to three steps so far.
   A Blink goes over `rocks`. Where the walls are the fight, use `thorns`: a Blink stops at them, and Fire burns a way through.
3. Give each fight one question of its own. A good one has two answers that are both tempting, and differs from the rest of the round.
4. Write the guess before you try the fight with a script, then try it and change the guess only for a reason you write in `why`:
   `FIGHTS=your-id npx vitest run --config vitest.probe.config.ts tools/challenges/try.probe.ts`
5. Run `npx vitest run packages/sim/test/challenge.test.ts` (it finds enemies inside what stands at their place, taken ids and missing guesses), and `npm run check:fights`.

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

A rating told to an agent in words goes in this list, because `ratings.json` holds only what came in a report:

- `two-stones` (guessed looks 3, hard 4, fun 3), 2026-12-28, with the archers as they were before they ran and spread out in a chase (PR 1118), so keep it apart from later ratings; the user: "quite a bit harder than I expected. Somewhere between 3 and 4". They were "kind of destroyed in the beginning until I got some distance", and "If I had less room to run away it would be a lot harder". The archers backing up and spreading out made it hard. When they gave chase they came close together, with less reach than the player's beams, and that is how they were beaten.

- `on-his-feet` was rated 2026-12-30 while the turf beside that road still ended in walls nobody could see, which the player says were most of its difficulty. They are gone since (`packages/sim/src/open-ground.ts`), so it is easier now. `the-lane`, `open-ends`, `two-menders` and `hooks-in-front` were rated on closed ground too, though there the player said nothing of it.
- `quiet-camp`, `three-calls`, `two-menders`, `open-ends` and `hooks-in-front` came with a mark for cheats, which was taken off here: the Tools panel had been used before the first of them, the replays show the same runes as in the others, and the recording took each later fight for an edited one (mended in `match-log.ts`).

The ratings of a player who knew the guess already (`knew`) count only where there is no other. Those made with a cheat on don't count, and `tuned` says how many knobs of the Tune panel were changed: the recording holds which.
