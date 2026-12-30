import type { Round } from './challenge';

/**
 * A trial: a brute who throws the goblins beside him, so that keeping away from him isn't free. The
 * fight is `on-his-feet` with four goblins abreast of him where that has two out to the sides, and four more who run to him later, so that the ratings can be set side by side.
 * why: design/2026-12-30-a-brute-who-throws-goblins
 */
export const HURLS_1: Round = {
  made: '2026-12-30', by: 'Claude',
  fights: [
    {
      id: 'he-throws', name: 'The brute and the goblins beside him', place: 'verge', start: [0, 5.5], sees: 7, hurls: true,
      rocks: [[-4, -8, 4, -8]],
      groups: [{ who: [['brute', 0, -4], ['goblin', -2.2, -4], ['goblin', 2.2, -4], ['goblin', -4, -4], ['goblin', 4, -4], ['shieldbearer', -5.5, -6], ['shieldbearer', 5.5, -6], ['shaman', 0, -10.5, 'life']] },
        { left: 3, at: 14, who: [['goblin', -23, -3], ['goblin', -24, -4], ['goblin', 23, -3], ['goblin', 24, -4]] }],
      guess: { looks: 3, hard: 3, fun: 4, choice: 'Take the goblins from him before he can throw them, or go for him and live with who lands behind you.', why: 'The brute without the throw was rated 2. The careful script won 8 of 8 for a third of a health bar; one without a ward lost 2 of 8 and a whole bar, half of it to the brute, who does next to nothing to whoever can walk away from him. The fun is a guess.' },
    },
  ],
};
