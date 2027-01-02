# Clips

Fights from the game to play again, shown at https://magnevan.github.io/wizard-sim/clips/. Everything here is public.

Change it only with `npm run clips` (game/scripts/clips.mjs on main), which keeps these rules:

- Each clip has a topic. It goes after 30 days unless it is kept (`npm run clips -- keep <id>`).
- Over 200 MB, the oldest that aren't kept go first.
- `npm run clips -- share` lists chosen fights under a title of their own. That list goes with the last of its clips.
- The branch is one commit, written anew at each change. Never merge it or build on it.
