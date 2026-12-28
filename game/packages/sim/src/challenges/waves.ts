import type { Round } from './challenge';

/** The same enemies twice, all at once and in waves, to learn what waves do to a fight: scripted wizards with different plans fought both, 32 tries each. */
export const WAVES: Round = {
  made: '2026-12-28', by: 'the trial of waves',
  fights: [
    {
      id: 'both-sides', name: 'Goblins, bows and a brute', place: 'crossroads',
      groups: [{ who: [['goblin', 11, -2.5], ['goblin', 11, -1.5], ['goblin', 11, -0.5], ['goblin', 11, 0.5], ['goblin', 11, 1.5], ['goblin', 11, 2.5], ['archer', -14, -1.5], ['archer', -14, 1.5], ['goblin', -11, -1.5], ['goblin', -11, -0.5], ['goblin', -11, 0.5], ['goblin', -11, 1.5], ['brute', 11, -6], ['archer', 14, -7.5], ['archer', 14, -4.5]] }],
      guess: { looks: 5, hard: 4, fun: 3, choice: 'Go for the archers through the crowd, or fight whoever is nearest.', why: 'Going for the archers the scripts fell in 19 to 25 of 100, fighting the nearest in 56.' },
    },
    {
      id: 'six-goblins', name: 'Six goblins', place: 'crossroads',
      groups: [
        { who: [['goblin', 11, -2.5], ['goblin', 11, -1.5], ['goblin', 11, -0.5], ['goblin', 11, 0.5], ['goblin', 11, 1.5], ['goblin', 11, 2.5]] },
        { at: 16, who: [['archer', -25, 1.5], ['archer', -25, 4.5], ['goblin', -23, -1.5], ['goblin', -23, -0.5], ['goblin', -23, 0.5], ['goblin', -23, 1.5]] },
        { at: 32, who: [['brute', 23, -6], ['archer', 26, -7.5], ['archer', 26, -4.5]] },
      ],
      guess: { looks: 2, hard: 2, fun: 4, choice: 'Spend everything on the first ones, or keep some runes for whoever comes next.', why: 'With 16 s between the waves a full set of runes comes back, and the scripts fell in 6 of 100 whatever they did. Waves 8 s apart were as hard as everybody at once.' },
    },
  ],
};
