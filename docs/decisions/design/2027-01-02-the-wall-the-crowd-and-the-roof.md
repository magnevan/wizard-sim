---
status: proposed
date: 2027-01-02
topic: Enemies
fights: [out-of-the-mine]
fights-line: A new fight indoors, a dark mine that comes down behind you while a crowd keeps you from the rock that shuts the way out
supersedes: [design/2027-01-02-a-mine-that-falls-in-behind-you]
---
# The wall, the crowd and the roof

**Decision.** The falling mine is replaced by `out-of-the-mine` ("Out of the mine", in `#challenge`). Three things want all you have at the same moment: the rock in front, the goblins who came up beside it, and the roof behind. Rules: `packages/sim/src/mine.ts`; the fight: `challenges/mine-1.ts`; how it looks: `packages/client/src/view3d/places/mine.ts`.

**Why.** The user on the recording of the first one (2027-01-02): "this is a very bad attempt." It set its problems out one after the other, in groups too small to matter, in plain blocks. They asked for "a very like dimly lit place", "screen shaking", "things sort of like collapsing as you walk past them", "some sort of marker on your on the edge of the screen", "a little side path" with a reward, and "trying to bang down a wall while like you know a constant barrage of enemies sort of hitting you", so that "you have to choose between sort of like getting that pressure down, or you know, getting the wall down so you can quickly escape".

**What it should feel like.** You are never ready. Near silence, then the crash; a first wall under attack; a breath with health in it; a turning to weigh up with the seconds in sight; then the last wall, with daylight coming through it a little more for each part you break.

**Laid out in seconds.** The first layout was 107 u long: 19 s of walking, with a side path that cost 4 s, so one Blink made it free. The user on that day's maps: "there's some general problem of scale we're having for maps". It had been drawn to fit the view, and nobody had worked out the seconds. Now each part was given its seconds first, at 5.5 u/s, with bends so that a Blink (some 20 u, two in a row) covers one stretch at most:

| Part | Seconds to walk |
| --- | --- |
| Stope, a gallery with a step in it, and the first hall | 21, then the first rock, about 8 of casting |
| The breath; half-way a dead-end pocket where blows hurt you half as much for 45 s | 6; the pocket 4.5 each way |
| The fork, straight on through a second rock | 10, and about 5 of casting under attack |
| The fork, round by the top past a light that makes spells strike twice as hard for 40 s | 26, open, three goblins, and the only health between here and the way out |
| The last hall and the last rock | 8, then about 10 of casting |
| Out | 4, at a run |

Who gets out takes 80 to 100 s. The countdown stands at 10 to 19 most of the way, so there is time for one of the two side trips and hardly for both.

**What you choose.**
- *At a wall:* runes on the rock, or on the crowd. They climb out of holes beside it, so they stand between you and it however you turn. A keg that goes off by the rock, or a brute's slam, breaks a quarter of it: bringing them there is a plan. Each quarter that goes throws down whoever of the crowd is by it, so the rock also answers the crowd, and you get a second or so to cast in peace.
- *At the pocket and the fork:* an arrow at the edge of the screen names what lies there and how many seconds away it is, to hold against the countdown.
- *The number at the left edge* is how many seconds until the roof is where you stand, always in sight, amber under 12 and red under 6 (at 20 and 10 it was amber all the way, and so warned of nothing). Off the screen it lies on the edge; on it, it rides on the roof.

**How the roof works.** It comes on all the time, 2.5 u at once, and faster while the last of you is far ahead, so a lead can't be saved up. Once the last rock gives, the whole mine goes at 15 u/s until it is 9 u behind you, and then nearly as fast as you walk: the end is a run. It kills whoever it falls on, goblins too. Only what is marked and lit hurts: the single stones ahead of it have a ring, while frames that give way behind you, dust and grit never harm.

**For a party.** One breaks the rock while another holds the crowd, which alone you can't. Each wizard past the first makes the rock 60 % harder and the crowd half as many again, and the roof goes by whoever is last.

**What the scripts showed.** They compare ways to play, and don't say how hard it is for a person. At the player's level, by the trial rules the user plays with:

| How it plays | Out |
| --- | --- |
| Weighs the crowd against the rock, straight on | 12 of 32 |
| The same, by the long way round | 7 of 32 |
| The same, into the pocket first | 7 of 32 |
| Shoots only the rock, under a ward | 0 of 32 |
| Beats everybody in sight before it goes on | 7 of 32 |
| Never aims at the rock: lets kegs, brutes and its own stray spells break it | 5 of 32 |

The script only goes round when the countdown allows it. Most goes end at the first rock or the last one.

**What two critics broke before it was built.** With burrows only behind you, a ward and your back to the wall won. Goblins came four at a time, which never looked like a crowd; they come in surges of four to seven now, with a few seconds between two to hit the rock. A marker that only shows what is off the screen vanishes when it matters most. A middle hall with no wall in it was crossed with Haste and fell out.

**What the pictures showed, held against this page.** Somebody who knew nothing of the plan read the place, the countdown, the side trips and the peak at the last wall out of five filmed plays, and couldn't tell dark goblins from a dark floor: the floor is darker now and the light on it stronger. A critic with this page beside the same pictures found that the fork didn't matter, since health lay on the way both share: it lies on the long way now, so who is hurt has a reason to go round and who isn't goes straight. The three goblins of the start walked past; now the roof comes down on them, and the first threat is the crowd out of the holes. A rock no longer stands on its last crumbs.

**What a third critic broke in the table of seconds.** Side trips were earned back by the last hall, so the roof is faster past the fork. The light lay so early on the long way that little of it was left at the last rock. Four wizards would have melted the rock. Nobody stood in your way at the start, so one hole opens ahead of you.

**What the code review found that no critic could see.** The countdown told up to 10 s too many, most of all at the last rock: it added up the paces of the stretches still to come, while the roof goes by where the last wizard is. Both use one rule now, and the scripts, who read the same number, get out more often.

**What the last look found.** A second person who knew nothing of it watched two plays that get out and would enjoy it, mostly in the last stretch. A pad of health that the wizard ran past a step away gave nothing, so things are taken from 2.5 u now. The countdown drops by eight when the last rock gives, which felt like cheating: the words under it say that all of it is coming down. Left as they are: a fight in a heap is hard to read, and the land outside is bare.

**What the look review broke.** The daylight past the last rock was hard stripes on the floor, which read as the mark of a blow: it is soft now, and goes back to the mouth once the rock is gone. The rails stopped short on the glare. An Earthquake in a gallery showed its paving out in the black, from under the rim of the rock.

**What a critic broke once it stood.** It was given only pictures of four plays, one a second, and no word of the design. It named the place, the goal and both choices, and sent it back for three things. The last rock was one long squeeze in a heap of goblins: now each quarter throws them down. The wizard was lost in the crowd: now their shape shows in gold through whoever stands before them. And the land outside looked unfinished: now it is a blaze of light that you can't see into until you are there.

**The cost.** Three things at once is a lot to read in the dark. A dark floor under lit goblins, their eyes, and no words on the ground but on the two things to pick up are there for that.

**Rejected.**
- A roof that takes a third of your health and throws you out ahead, as the first had: then the best plan is to let it.
- Shaking all the time: after ten seconds it is nothing but tiring. The view jolts when something falls, and trembles only while the roof is near.
