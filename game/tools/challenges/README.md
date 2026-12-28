# Fights to rate

A place in the game (`#challenge`) where a player fights made fights and rates them, so whoever makes fights learns how far their sense of one is off. The goal is a real difficulty that equals the guessed one. [Why](../../../docs/decisions/design/2026-12-28-fights-to-rate.md).

## Adding a round

1. Read the record first: `npm run fight-ratings`. It sets each rating beside its guess. Look for what your kind of fight was wrong about before.
2. Copy `packages/sim/src/challenges/round-1.ts` to a new file and put it first in `ROUNDS` (`challenges/index.ts`). A round is four to eight fights by one builder. What each field means is in `challenges/challenge.ts`. The field is 64 x 44 u of open ground; the screen shows about 46 x 26 u round the wizard, y runs down the screen.
3. Give each fight one question of its own. A good one has two answers that are both tempting, and differs from the rest of the round.
4. Write the guess before you try the fight with a script, then try it and change the guess only for a reason you write in `why`:
   `FIGHTS=your-id npx vitest run --config vitest.probe.config.ts tools/challenges/try.probe.ts`
5. Run `npx vitest run packages/sim/test/challenge.test.ts` (it finds enemies in rock, taken ids and missing guesses), and `npm run check:fights`.

Rules that keep the ratings honest:
- The name tells what a player can see, never how hard it is or what comes later.
- Never change a fight that has been rated: ratings are tied to its layout (`setupOf`), and a changed one starts over. Make a new fight with a new id. Never change its guess either.
- Guess for one wizard. With friends the enemies are the same, and those ratings are kept apart.

## How far to trust the scripts

They rank fights better than they tell how hard one is. `person` is nearest to the player (a ward once hurt, one Life rune to heal), but it doesn't plan, and it loses more to crowds. How much it differs from one plan to another says more about whether there is a choice. Nothing here measures fun.

## The ratings

Saving a rating sends an ordinary report ([reports inbox](../../../tools/reports-inbox/README.md)) with that fight's recording alone. Its text begins with `RATED FIGHT`, and the answers are in the file's `rated` field. Download the `.json.gz` files and run

- `npm run fight-ratings -- <files or folder>` to see them beside the guesses,
- the same with `--save` to add them to `ratings.json`, and commit that,
- `npm run report -- <file>` to play one again and see who did the harm.

The ratings of a player who knew the guess already (`knew`) count only where there is no other.
