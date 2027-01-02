# Making the next fight while somebody plays

For whoever is in the hall of doors (`#lobby`) or in one of its fights on the dev server, alone or with friends. You read how the last fight went and make the next one. Your fight waits behind the great door of the hall, and the card after a rating offers it.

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

## With friends

- **Getting them in:** "Play with a friend" in `npm run servers` (`f`; `tools/servers/README.md`) gives the user this dev server and the friend a built copy, by a link. The host picks the hall of doors in the lobby. Start you at the host's computer: you sit beside the page on this machine, and the friend needs nothing.
- `look` says how many play. Write `"players": 2` in the fight, also for three or four; then your guess is for two, `try` sends two scripted wizards, and the flaws count the second one's place. Without it you are told so.
- Everybody walks onto the door's step, so a fight waits until they are all done with the last.
- Each rates on their own page: `PLAYER 1 RATED`, `PLAYER 2 RATED`. Wait for both before you make the next. When they disagree, ask why: one of them may have had nothing to do.
- **Two change a fight.** They split the enemies, one draws and one casts, and one gets the other up. So a single threat is easier than it looks, and what makes it a fight for two is a reason to part: a bell to hold while the door is held, threats from two sides, a heart that one of them gives up.
- A pickup goes to who takes it; `boon` with `to: "wizards"` is for all. `stand` counts anybody.
- They fight by today's rules until whoever hosts picks others in the hall's book, which then hold for everybody. `look` names the rules that are on: give the same to `try` with `--rules`.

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

- Every field, place and enemy: `game/packages/sim/src/challenges/challenge.ts`. Layouts: `layouts.ts` beside it. What `twist` can be: `packages/sim/src/twists.ts`. Rooms, things to take and events: below. A step, a push or the closing hedge can't be made here.
- x runs right and y **down** the screen, from the middle of the place. They see about 21 u to the sides, 19 up and 10 down. The first group is in view and 8 u or more away; who comes later begins 23 u or more to a side, or farther than 20 up, and walks in.
- `layout` brings rocks, walls and the start; `shift` moves all of it. At `verge` a room has to sit low (`[0, 6]`), or later groups start in view.
- Give an element to shamans only. A cult priest or necromancer with one doesn't cast it, and a priest with one may only stand there (#1265).
- `sees`, `sudden` or `ready` decide how it begins: they wait for you, they are on you, or you have so many seconds.
- `"sends": { "while": "dead knight", "every": 13, "most": 12, "groups": [[["skeleton", 24, 0], ["skeleton", 24, 2]]] }` brings more, a group for each dead knight who stands, from either side in turn, until none does. Say so in the `rule`. `"roams": true` lets later groups come in beside the screen of where they are by then.
- `players: 2` is for a fight made for two (With friends, above).
- A new `id` for every fight, also for one you changed after they played it. The name and the rule say what can be seen, never how hard it is.

## Rooms, things and what happens

A fight can bring its own rooms, things made of plain shapes, and acts: what happens, and when. All of it is data in the same JSON, so **nothing in the code has to change** for an idea. Every field with its meaning: `game/packages/sim/src/challenges/set-piece.ts`. Read it once before your first.

```json
"dark": true, "start": [-10, 0], "sees": 5,
"rooms": [{ "from": [-14, -5], "to": [-4, 5], "floor": "stone" }, { "from": [-4, -8], "to": [12, 6], "floor": "tiles" }],
"doors": [{ "at": [-4, 0] }],
"things": [
  { "id": "heart", "label": "35 health", "lies": 12, "moves": "floats", "parts": [{ "shape": "gem", "size": [0.6, 0.8, 0.6], "at": [0, 0.5, 0], "color": "#ff4a6a", "glows": true }] },
  { "id": "moss", "at": [[0, 4]], "label": "Runes", "again": 20, "parts": [{ "shape": "disc", "size": [1.2, 0.15, 1.2], "color": "#4fb8a8", "glows": true }] }],
"acts": [
  { "when": { "falls": "any", "nth": 4 }, "does": [{ "do": "put", "thing": "heart" }] },
  { "when": { "take": "heart" }, "does": [{ "do": "heal", "health": 35 }] },
  { "when": { "take": "moss" }, "does": [{ "do": "boon", "kind": "runes", "by": 2, "secs": 8 }] },
  { "when": { "at": 40 }, "does": [{ "do": "say", "text": "A drum, far below. Everybody quickens." }, { "do": "boon", "kind": "pace", "by": 1.3, "secs": 15, "to": "all" }] }]
```

- **Night**: `night: true` has the fight drawn at night, each wizard with a light; nothing else changes. Shades are fought by night.
- **Rooms** (at most 12) make a fight indoors: spells and Blinks stop at the walls. Each needs a door, and only what stands in a room can be walked to. `dark` paints everything outside the rooms black and lights them as under ground; without it they stand in the daylight of the place. About 31 u to the sides, 21 up and 16 down of the middle of `verge` can be used. From inside one room they see into the next, so rooms hide nobody: `sees` decides who wakes when.
- **Doors** are open gaps unless `shut`. One with an `id` is an iron gate that only an act moves; one with a `bar` is wooden, the wizard bars it by standing there, and brutes break it.
- **Things** are 1 to 12 plain shapes. A wizard is 1.8 u tall. A label is for what the player has to know before they choose ("35 health"), never for decoration. Glow is for what can be taken. `solid` ones are cover.
- **Acts.** A pickup is a thing and an act `take`; something they have to stay by is `stand`; a clock is `at`, with `every` to repeat. `boon` goes to whoever did it unless you give `to`: `wizards`, `foes` or `all`. What bursts or brings enemies shows a ring first.
- With an act that does `win`, beating everybody doesn't win: say in the rule what does.
- **What an act can't do yet:** move a thing or a wall, carry something, follow a wizard, give a new spell, count, or ask for two things at once (chain with `after`, or a gate that the first opens). If an idea needs one of these, make the nearest that works, tell them afterwards, and file it.
- One set piece that changes what they do beats five that decorate. Give it a price: the heart lies where the archers shoot, the well heals and draws a blast.
- `try` plays it with a scripted wizard who goes for pickups, bells and gates. If it never wins, a gate may not open or a thing can't be reached.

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
