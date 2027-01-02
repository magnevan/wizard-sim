import type { Foe, Foes, Round } from './challenge';

/** `n` of a kind side by side about x, y, `gap` u apart. */
const row = (who: Foe, n: number, x: number, y: number, gap: number): Foes[] => Array.from({ length: n }, (_, k): Foes => [who, Math.round((x + (k - (n - 1) / 2) * gap) * 10) / 10, y]);

/** The harvest barn from the painting the user picked: an open floor between two great doors, and on either side of it narrow lanes between stacks of straw. why: design/2027-01-02-a-barn-whose-straw-burns */
export const BARN_1: Round = {
  made: '2027-01-02', by: 'Claude',
  fights: [
    {
      id: 'harvest-barn', name: 'The harvest barn', place: 'verge', start: [0, 7], indoors: true, sudden: true, look: 'barn',
      rocks: [
        // the barn: its door up the screen, and the one down the screen
        [-15, -9, -3.2, -9], [3.2, -9, 15, -9], [-15, 9, -3, 9], [3, 9, 15, 9], [-15, -9, -15, 9], [15, -9, 15, 9],
        // the two leaves of the door up the screen, thrown open into the barn
        [-3.25, -8.9, -3.85, -6.1], [3.25, -8.9, 3.85, -6.1],
        // the yard above it, and the track below
        [-6.5, -9, -6.5, -21], [6.5, -9, 6.5, -21], [-6.5, -21, 6.5, -21],
        [-28, 9, -15, 9], [15, 9, 28, 9], [-28, 14.5, 28, 14.5], [-28, 9, -28, 14.5], [28, 9, 28, 14.5],
        // the cart
        [-1.5, -5.2, 1.5, -5.2], [1.5, -5.2, 1.5, -2], [1.5, -2, -1.5, -2], [-1.5, -2, -1.5, -5.2],
      ],
      straw: {
        keep: 3,
        stacks: [
          [-6.5, -8.9, -4.3, -2.2], [-12.3, -8.9, -10.1, -3.6], [4.3, -8.9, 6.5, -2.2], [10.1, -8.9, 12.3, -2.8],
          [-6.5, 2.4, -4.3, 7], [-12.3, 1.4, -10.1, 7], [4.3, 1.6, 6.5, 7], [10.1, 2.2, 12.3, 7],
        ],
      },
      rule: 'They come at once. The stacks are the village\'s harvest: lose more than five of the eight and you have lost. Straw burns, by your fire or by theirs, and a burning stack lights the next one. Water or Cold puts it out.',
      groups: [
        { who: [...row('goblin', 6, 0, -10.5, 0.9), ...row('goblin', 4, 0, -11.8, 1)] },
        { at: 16, who: [...row('shieldbearer', 2, 0, -14.5, 2.5), ...row('fire pots', 1, 0, -16, 2), ...row('goblin', 4, 0, -17.5, 1.5)] },
        { at: 36, who: [...row('goblin', 3, -25, 11, 1), ...row('goblin', 3, -25, 12.5, 1), ...row('archer', 2, 0, -16, 3)] },
        { at: 56, who: [...row('brute', 1, 0, -15, 3), ...row('fire pots', 1, 0, -17, 4), ...row('goblin', 4, 0, -18.5, 1.5)] },
        { at: 78, who: [...row('archer', 2, 25, 12, 1.5), ...row('goblin', 5, 0, -16, 1.4), ...row('shieldbearer', 2, 0, -14.5, 2.5)] },
        { at: 98, who: [...row('brute', 1, 0, -15, 4), ...row('fire pots', 2, 0, -17, 4), ...row('goblin', 4, 0, -18.5, 1.5)] },
      ],
      aim: { feel: 'Tested', most: 'room', beside: 'react' },
      guess: { looks: 3, hard: 3, fun: 4, choice: 'Will you burn your own cover? A burning stack shuts a lane and hurts whoever is in it, but it is the harvest, and the lane is open floor afterwards.', why: 'The scripted player won 5 of 16 for 1.6 health bars and lost 2 to the harvest, much like the guard post; one blind to the harvest won none of 16. Three, as people put the fires out and hold a lane better than the script does.' },
    },
  ],
};
