import type { Round } from './challenge';

const STONES = [[-5, 1.5, -1.5, 1.5], [2, 1.5, 5.5, 1.5]] as const;

/** Fights for two wizards. Each asks what makes a fight as hard for two as another is for one: more enemies, sturdier ones, or two places to be at once. */
export const PAIRS_1: Round = {
  made: '2026-12-29', by: 'Claude', players: 2,
  fights: [
    {
      id: 'nine-bows', name: 'Nine archers and two stones', place: 'crossroads', start: [0, 5], rocks: STONES,
      groups: [
        { who: [...[-14, -10, -7, -3.5, 0, 3.5, 7, 10, 14].map((x) => ['archer', x, -11 + Math.abs(x) * 0.35] as const), ['goblin', -3, -6], ['goblin', 0, -6], ['goblin', 3, -6]] },
        { at: 9, who: [['grabber', -24, 6], ['grabber', -24, 8], ['grabber', 24, 6], ['grabber', 24, 8]] },
      ],
      guess: { looks: 4, hard: 4, fun: 3, choice: 'One draws their arrows while the other goes round behind them, or both stay at the stones and shoot it out.', why: 'Two stones on the field, with nearly twice the enemies. Two scripts lost 0.8 health bars each and 2 of 8 tries, about what one script pays in the fight it comes from.' },
    },
    {
      id: 'five-sturdy-bows', name: 'Five sturdy archers and two stones', place: 'crossroads', start: [0, 5], rocks: STONES, tough: 3,
      groups: [
        { who: [['archer', -10, -8], ['archer', -5, -10], ['archer', 0, -11], ['archer', 5, -10], ['archer', 10, -8], ['goblin', -2, -6], ['goblin', 2, -6]] },
        { at: 9, who: [['grabber', -24, 7], ['grabber', 24, 7]] },
      ],
      guess: { looks: 3, hard: 3, fun: 2, choice: 'Both on one archer until he is down, or each on their own.', why: 'The same five archers as in the fight for one, with three times the health. Two scripts won all 8 tries for 0.6 health bars each, but it took them nearly a minute. Whether that is as good a fight as more archers is what this one asks.' },
    },
    {
      id: 'brute-each-side', name: 'A brute on either side', place: 'town', sees: 7,
      groups: [{ who: [['brute', 9, 0], ['goblin', 9, -1.7], ['goblin', 9, 1.7], ['shaman', 12.5, 0, 'life'], ['archer', 13, -2.5], ['brute', -9, 0], ['goblin', -9, -1.7], ['goblin', -9, 1.7], ['shaman', -12.5, 0, 'life'], ['archer', -13, 2.5]] }],
      guess: { looks: 4, hard: 3, fun: 4, choice: 'Take a side each, and go past your brute for the one who mends him, or stand together and have the other brute at your backs.', why: 'Two scripts lost only 0.1 health bars each, but they always walk sideways, where a brute seldom hits, so I guess it is harder for players.' },
    },
    {
      id: 'an-end-each', name: 'Both ends of a passage', place: 'verge', sees: 6,
      rocks: [[-16, -3, -8, -3], [-8, -3, 0, -3], [0, -3, 8, -3], [8, -3, 16, -3], [-16, 3, -8, 3], [-8, 3, 0, 3], [0, 3, 8, 3], [8, 3, 16, 3]],
      groups: [{ who: [-1, 1].flatMap((s) => [['shieldbearer', 8.5 * s, 0], ['goblin', 9.5 * s, -1.5], ['goblin', 9.5 * s, 1.5], ['goblin', 10.5 * s, 0], ['archer', 12.5 * s, -1.2], ['archer', 12.5 * s, 1.2], ['archer', 14 * s, 0]] as const) }],
      guess: { looks: 4, hard: 5, fun: 4, choice: 'An end each, back to back, or both through one end while the other shoots at your backs.', why: 'Two scripts lost 5 of 8 tries, nearly all to the archers. A player can put up a wall or a ward first, which is the hope here.' },
    },
    {
      id: 'two-drums', name: 'A drum at either end of the street', place: 'village', start: [1.5, 3], sees: 7,
      groups: [{ who: [['war drum', -10.5, -2], ['war drum', 13.5, -2], ...[-1, 1].flatMap((s) => [['goblin', 1.5 + 11 * s, 0], ['goblin', 1.5 + 9.5 * s, -1.5], ['goblin', 1.5 + 9.5 * s, 4], ['goblin', 1.5 + 10.5 * s, 5.5], ['wheel bearer', 1.5 + 9 * s, 1.5], ['archer', 1.5 + 11 * s, -4]] as const)] }],
      guess: { looks: 3, hard: 2, fun: 4, choice: 'A drum each, alone among his goblins, or together to one while the other calls for more.', why: 'Two scripts won all 8 tries for 0.2 health bars each. The fun is a guess: there are two places to be at once.' },
    },
    {
      id: 'eight-goblins', name: 'Eight goblins', place: 'crossroads',
      groups: [
        { who: [-3.5, -2.5, -1.5, -0.5, 0.5, 1.5, 2.5, 3.5].map((y, k) => ['goblin', k % 2 ? 11 : 13, y * 1.2] as const) },
        { at: 14, who: [['archer', -25, 0], ['archer', -25, 3], ['archer', -26, 1.5], ['goblin', -23, -1], ['goblin', -23, 1], ['goblin', -23, 3], ['goblin', -23, 5]] },
        { at: 28, who: [['brute', 23, -4], ['archer', 26, -6], ['archer', 26, -2], ['brute', -23, 4], ['archer', -26, 2], ['archer', -26, 6]] },
      ],
      guess: { looks: 2, hard: 3, fun: 4, choice: 'Whether you both spend your runes on the first ones, or one of you keeps theirs for whoever comes next.', why: 'Two scripts won all 8 tries for 0.3 health bars each. The brutes come from both sides at the end, when the runes are low.' },
    },
  ],
};
