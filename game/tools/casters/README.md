# Enemy casters as plain shapes

A page on which the user fights small groups with a caster among them, drawn as dots, with the caster as it is today or as proposed. For judging what each caster should do before it is built ([why](../../../docs/decisions/design/2027-01-01-a-job-for-each-caster.md)).

- `field.ts`: the six fights (`SCENES`), the proposal's numbers (`IDEA`) and what the player has (`HANDS`: a shot, a burst, a Blink). Bodies move by the game's own rules with the surrounding trials on ([the chase page](../chase/README.md)). "Today" is the game's own casters; "Idea" is a sketch that lives only here.
- `index.html`: the page.
- `node tools/casters/build.mjs` writes both to `shots/casters`. To give it to the user, put `index.html` and `casters.js` on an artifact.
- `node tools/casters/build.mjs --try fire,cold` has a script play those fights twelve times each way, shooting the caster first or whoever is nearest, and prints what it cost.

The page has its own shot, burst and health, so its numbers say nothing about how hard the game would be. The script always walks round fire, so it can't say what the wall of fire is worth.
