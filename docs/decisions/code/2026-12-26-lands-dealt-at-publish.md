---
status: accepted
date: 2026-12-26
topic: Content pipeline
---
# A road nobody has walked is dealt when the game is published

**Since 2026-12-30** the lands are dealt every four hours by a workflow of their own, and a publish takes the newest ones ([why](2026-12-30-lands-dealt-on-a-schedule.md)). The rest of this still holds.

**Decision.** The scenario `land` ("A road nobody has walked", the lobby's first card) goes to a land made from a seed that was never used before. `game/scripts/deal-lands.mjs` deals a batch of them each time the game is published: it lays a road from a fresh seed ([how](../design/2026-12-26-roads-dealt-from-a-story.md)), compiles it, walks to everybody on it, has two test wizards play it to the end, and throws away what fails. Each is one file beside the page, `lands/<id>.json`, with the sim's room and the scene the game draws. Apart from the few that are kept (below) they are never in git, so nobody has seen them, whoever builds the game included. The page rolls one its browser hasn't had before (`client/src/lands.ts`), and the party goes there by the land's id, which works everywhere a room's name does: the invite, a late friend, a reload.

**Why at publish.** The user wants maps "generated more or less at the speed you're playing", and to show a friend "some actual random maps" on 2026-12-26. Making one takes 10 to 20 s, needs Python (the kit's compiler, with shapely), and only about one seed in eight gives a road that passes every check. A page on GitHub can't do that; a batch made beforehand looks the same to whoever plays.

**What it costs.** A publish deals for up to 14 minutes, beside the checks. A land is about 130 KB on the wire. After the next publish a land's file is gone: a page still open keeps the one it has, and a friend who comes late to it can't fetch it, so nothing is published while people play; a page reloaded on a land that is gone rolls a new one. A road worth keeping (somebody was sent its address) goes in `game/kept-lands/<id>.json.gz`, 130 KB: each publish puts it back beside the page, where its address `#<id>` finds it, but the card never rolls it. It is played by today's rules, so take it out once the stops on it have moved on. If the dealing fails, the game is published without lands and the card goes to one of the prepared roads. A dev server with no lands of its own fetches the published ones; `npm run fetch:lands` copies them all, for two copies of the game that play together, and `npm run deal:lands` makes some.

**Rejected.** Python in the browser (Pyodide): a large download and a minute or so of waiting for each land, on both machines; it is still the way to a land made the moment it is asked for, or else a server is. Lands in git: they would stop being new, and add megabytes at each change of the generator.
