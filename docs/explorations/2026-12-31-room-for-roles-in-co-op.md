# 2026-12-31: Room for roles in co-op

The user imagined "like a team of players where maybe one was focusing on a more supporting style [...] Another one took the front line keeping enemies at bay and a third was more of a fragile nuker", all of it emergent from the spells you use. "Right now the game doesn't really play like that." They are considering a weaker Blink, no friendly fire, a slower pace and more payoff up close, "but it feels like a lot". The write-up for the user, with the reasoning: [Room for co-op playstyles](https://claude.ai/artifact/EyvsAMg6QbYCym6Wwum5qf). This page holds the measurements. Nothing is decided and the game hasn't changed.

## In short

- **Support half exists, the front line doesn't.** A friend gave 30 % of the healing in the co-op evening, but the pair stood within 6 u of each other for a quarter of the fighting only.
- **Friendly fire off is the cheapest thing to try**: the host sets the three `friendly` sliders in F2 to 0. All 15 rated fights are solo, so none is touched.
- **It doesn't make a front line by itself**, and neither do cheaper wards, stronger wards or faster Concentration on top. Each took 0.06 of a health bar off what the one in front loses, too little to count on.
- **Less escape needs more toughness beside it**, so a shorter Blink comes before or with something for the one in front, and a slower pace last: that one touches every enemy and every rating.
- **It goes against pillar 3** of the [vision](../vision.md), "Co-op is a dance, with friendly fire included". If the user prefers the game without it, the pillar is rewritten.

## The co-op evening, replayed

The evening of 2026-12-28, played again from its F9 reports on its own build (every compared hash matched): 37 minutes in which a wizard and an enemy had hurt each other within the last 5 s.

| Between the two while fighting | Share of the time |
| --- | --- |
| Under 3 u | 3 % |
| 3 to 6 u | 21 % |
| 6 to 12 u | 39 % |
| Further | 36 % |

Of the health they lost, 6 % came from each other, and 2 of 18 falls had a friend's hit in the 5 s before. The user: "looking at actual friendly fire probably isn't the right call since we're actively avoiding it by staying away". So an evening with it off is compared by the distance, and by how much help came from the friend: that evening 30 % of the healing, and a ward of the friend's in 29 % of the time a wizard wore one. `game/tools/fights/pair.probe.ts` prints these for a report.

## Two scripted wizards

Nine fights with half as many enemies again, 12 tries each. `line` stays 2 u from the enemies; `aid` stays 9 u off and holds a Life beam at a friend under 70 % health. Health bars lost in a fight:

| Pair | Changed (`config.ts`) | Front | Behind | Fights won | Lasted |
| --- | --- | --- | --- | --- | --- |
| `line+aid` | nothing | 0.76 | 0.22 | 94 % | 31 s |
| `line+aid` | friendly fire 0 | 0.63 | 0.23 | 93 % | 32 s |
| `line+aid` | and `CASTING.wardGeneral` 0.5 (a plain ward's blows cost half) | 0.57 | 0.17 | 97 % | 31 s |
| `line+aid` | and `CASTING.concRegen` 15 | 0.57 | 0.18 | 98 % | 31 s |
| `line+aid` | and `STRUCT.wardSoftens` 0.875 (half as much gets through) | 0.57 | 0.18 | 94 % | 32 s |
| `line+aid` | and `RUNES.fightFor` 10 | 0.64 | 0.24 | 93 % | 32 s |
| `line+aid` | and `CASTING.wardGeneral` 0.5, `BODY.walkSpeed` 4.2 | 0.71 | 0.21 | 95 % | 30 s |
| `aid+aid` | nothing | 0.37 | 0.52 | 92 % | 41 s |
| `aid+aid` | friendly fire 0 | 0.31 | 0.46 | 92 % | 40 s |

Concentration pays for both Blink and wards, and returns three times as fast once a wizard and the enemies haven't hit each other for 5 s. So the rules refill whoever breaks off the fight. Holding a line keeps you at the slow rate, and so does shooting from behind it. What rewards the front line for what it does (Concentration or health back for a blow landed or blocked, a Blink whose blast lands where you arrive) wasn't measured: it needs new rules, not other numbers.

## How far to trust it

- One evening and one pair. The replay can't tell friendly fire apart from other reasons for standing apart.
- The scripts don't avoid each other's spells, don't plan together and hardly blink. They show who pays for standing in front, not whether it's fun.
- Two equal scripts lost 0.37 and 0.52 in the same fights, by their place alone, so differences under a tenth say little.

To run it again: `FIGHTS=two-stones,the-lane,on-his-feet,quiet-camp,three-calls,two-menders,open-ends,two-brutes,dozen N=12 WAYS=line+aid ON="2 more=0.5" RULES='{"FRIENDLY.damage":0,"FRIENDLY.push":0,"FRIENDLY.control":0}'` with `tools/challenges/party.probe.ts`.
