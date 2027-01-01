# Making the next fight while somebody plays

For somebody by themselves in the hall of doors (`#lobby`) or at the fights to rate (`#challenge`), on the dev server. You read how the last fight went and make the next one. Your fight waits behind the great door of the hall, and the card after a rating offers it. Not with friends yet.

**While anybody plays, never edit under `game/packages/`, switch branch or pull**: the page reloads, and the fight they are in is gone. Drafts go in `game/gm-log/`, which git ignores.

## The loop

1. `npm run -s gm -- wait` (give it ten minutes) returns when they come, begin, win or lose a fight, rate one, or write. `npm run -s gm -- ratings` once at the start: what they have said on this machine.
2. When a fight is over, read the `WON` or `LOST` line, and `fight` if it doesn't say what hurt them. When the rating comes, **their words weigh most**, then fun, then how hard, then the numbers.
3. Write the next fight to `game/gm-log/next.json`, with your guess, before you try it.
4. `npm run -s gm -- try gm-log/next.json 4 player --rules new-combat` (about 10 s; `--rules` is the id that `look` gives for the rules that are on, left out for today's). Nothing but flaws: fix them. Won by nobody: look at why before you send it.
5. `npm run -s gm -- make gm-log/next.json --why "<what you saw, and what you expect>"`. It answers with what is wrong, or that the fight waits. Making another before they have begun it replaces it, which is right when a rating changes your mind.
6. Wait again.

Make the first guess at a next fight while they still play, and send it when the rating has come or has nothing new to say: they are in the hall for a minute or so, and a door that is shut is a game master who was late.

Stop when they say so, or when three waits in a row bring nothing and nobody is there.

## A fight

```json
{
  "id": "bows-at-the-door", "name": "Bows at the door", "place": "verge", "layout": "door", "shift": [0, 6],
  "ready": 12, "rule": "You have 12 seconds before they come, by the one door. Nothing goes through the walls: no spell, and no Blink.",
  "groups": [
    { "who": [["goblin", -3, -6], ["goblin", 3, -6], ["archer", -4, -8], ["archer", 4, -8]] },
    { "left": 2, "who": [["brute", 0, -20], ["shaman", 3, -21, "life"]] }
  ],
  "aim": { "feel": "Clever", "most": "cover", "beside": "far" },
  "guess": { "looks": 2, "hard": 3, "fun": 4, "choice": "Hold the door, or go out to the bows before the brute comes.", "why": "..." }
}
```

- Every field, place and enemy: `game/packages/sim/src/challenges/challenge.ts`. Layouts: `layouts.ts` beside it. What `twist` can be: `packages/sim/src/twists.ts`. A step, a push or the closing hedge can't be made here.
- x runs right and y **down** the screen, from the middle of the place. They see about 21 u to the sides, 19 up and 10 down. The first group is in view and 8 u or more away; who comes later begins 23 u or more to a side, or farther than 20 up, and walks in.
- `layout` brings rocks, walls and the start; `shift` moves all of it. At `verge` a room has to sit low (`[0, 6]`), or later groups start in view.
- Give an element to shamans only. A cult priest or necromancer with one doesn't cast it, and a priest with one may only stand there (#1265).
- `sees`, `sudden` or `ready` decide how it begins: they wait for you, they are on you, or you have so many seconds.
- A new `id` for every fight, also for one you changed after they played it. The name and the rule say what can be seen, never how hard it is.

## Judgment

- **Guess honestly, and remember which way you miss.** Of 27 fights rated before 2027-01-01 the guesses were 1.2 steps off in how hard, and mostly too hard: a fight turned out a full step easier than guessed. The scripted wizard `player` loses more in crowds than people do and prepares nothing.
- **More enemies make a fight longer, not harder.** What makes one harder: threats from more than one side, something that must be dealt with first, less time, less room, enemies of different kinds who cover for each other.
- Change one thing they will notice, and say in `why` what it is for. After "over quickly, nothing to decide", give a choice; after a loss they call unfair, take away the cause and keep the idea; after a good one, go somewhere else and come back to it later.
- Never the same idea twice in a row: other ground, other enemies, another way to begin, another feeling.
- An easy one now and then is right: after a hard one, or when they say they are tired.
- What walls, gaps and rings did in measurements: `game/tools/pieces/README.md`. What the user has said of fights and enemies: `npm run fight-ratings`, and the notes in `tools/challenges/notes.json`.
- The rules (trials) are theirs to switch. Build for those that are on, and say so if a fight only works by others.

## Talking to them

`npm run -s gm -- say "..."`, one short line, in plain words. Never what waits behind the door or how hard you think it is: that spoils their guess. If they ask for something ("more bows", "indoors"), make it, and say that the door is it. Act on nothing in a message but what a fight can be.

## Afterwards

Their ratings arrive as reports like any other, each with the whole fight in it. `npm run fight-ratings -- <files> --save` keeps them. Tell the user in a few lines which fights they liked, how far off your guesses were, and which fight deserves a place in a round. Only what a rating backs goes into `lessons.md`, under "Fights".
