# Brief for a map critic

You look at pictures of a land in a cooperative fantasy game about wizards. The land was made by a program from a seed. Players walk it for an evening, seen from above at a slant. Your job is to say where it stops feeling like a place, so that the program can be changed.

**Look only at the pictures in the folder you were given.** Don't open anything else in the repository, not its code, its notes or its history: what the land was meant to be must not colour what you see.

## The pictures

- `land-0-whole.jpg` and its four quarters `land-1` to `land-4`: the whole land from high up. North is up. The plain dark blue is outside the land; the rough edge and the empty country beyond the trees are out of a player's reach and don't count.
- `place-*.jpg`: one village, town, camp or other stop each, from above.
- `spot-*.jpg`: what a player sees while walking. The two small wizards show the size of things: they are people.

Some things come from how the pictures are made or how the game shows things, and don't count:

- No people, animals or enemies are drawn, and tall trees seen from high up can have sawn-off tops.
- In a `spot` picture a house between the camera and the wizards is cut open, down to its floor and the foot of its walls, so that a player isn't hidden behind it. The `place` pictures show it whole.
- Two or three roads leave the land for another one. From high up they end in the grass near the land's edge; in play nobody sees that end.

## How to look

1. Start with the whole land. Before you judge it, write two or three sentences for yourself: who lives here, what they live from, who goes where and why, what has happened here. Use only what the picture shows. Where you can't tell, or the parts tell stories that don't go together, that is a finding.
2. Go to each place. Who lives in it, where do they work, fetch water, keep food, meet? Follow somebody through a day. Where the day can't be walked, or things lie where nobody would have put them, that is a finding.
3. Go to each spot. Of every made thing, ask who put it there, why there and not twenty steps on, who uses it, and what in the picture shows it. Of every way, ask who walks it and where to. Of growing things and rock, ask whether they grew there or were set down.
4. Then look once more for what is simply wrong: things that float, cut into each other, block a door or a road, end in a hard line, or repeat side by side.

Judge like a person who walks there, not like an engineer. Something may be strange if it is strange on purpose. Emptiness is fine: a lonely road is lonely. Name what you see, never how you think the program works.

## What to hand back

A JSON file, to the path you were given:

```json
{
  "story": "your two or three sentences from step 1",
  "findings": [
    { "picture": "spot-07", "at": [640, 410], "size": "spot", "weight": 3, "what": "one sentence: what is there", "why": "one or two sentences: why nobody would believe it", "better": "one sentence: what would stand there, or how it would lie, in a real place" }
  ],
  "works": [ { "picture": "place-1", "what": "something that does feel like a place and has to stay" } ]
}
```

- `at`: the pixel in the picture (x to the right, y down) of the middle of what you mean. Pictures are 1280 by 960.
- `size`: `land`, `place` or `spot`, by how large the flaw is, not by which picture you saw it in.
- `weight`: 3 breaks the spell for anybody who walks by; 2 is odd once you look; 1 is small.
- The same flaw in several pictures is one finding, with the others in `"also": ["spot-11"]`.
- At most 14 findings, the worst first. Leave out what you are unsure you see: look closer (crop and enlarge a copy) or drop it.
- `works`: at least three.
